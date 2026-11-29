from datetime import date
from typing import Annotated, Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints, model_validator

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Note = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
OptionalText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]


class CasePartyIn(BaseModel):
    party_id: UUID
    role: Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_]{1,62}$")]
    is_primary: bool = False


class CaseOpen(BaseModel):
    case_type_id: UUID
    title: Name
    parties: list[CasePartyIn] = Field(min_length=1, max_length=20)
    attributes: dict[str, Any] = Field(default_factory=dict)


class DocumentValidate(BaseModel):
    issued_at: date | None = None
    expires_at: date | None = None


class DocumentReject(BaseModel):
    note: Note


class FieldConfirm(BaseModel):
    value_id: UUID | None = None
    value: Any = None

    @model_validator(mode="after")
    def exactly_one(self) -> "FieldConfirm":
        if (self.value_id is None) == (self.value is None):
            raise ValueError("Provide either value_id or value")
        return self


class StepSubmission(BaseModel):
    data: dict[str, Any] = Field(default_factory=dict)
    decision: Literal["approve", "reject", "request_changes"] | None = None
    note: Note | None = None


class StepChanges(BaseModel):
    note: Note


class StepAuthorize(BaseModel):
    note: Note | None = None


class CaseTypeCreate(BaseModel):
    key: Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_]{1,62}$")]
    folio_prefix: Annotated[str, StringConstraints(pattern=r"^[A-Z]{2,6}$")]
    definition: dict[str, Any]
    changelog: str | None = None


class VersionCreate(BaseModel):
    definition: dict[str, Any]
    changelog: str | None = None


class VersionSave(BaseModel):
    definition: dict[str, Any]
    changelog: str | None = None


class DefinitionCheck(BaseModel):
    definition: dict[str, Any]


DocumentTypeKey = Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_]{1,62}$")]
PartyKinds = Annotated[list[Literal["individual", "legal_entity"]], Field(min_length=1, max_length=2)]


class DocumentTypeCreate(BaseModel):
    key: DocumentTypeKey
    name: Name
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)] = ""
    applies_to: PartyKinds
    ownership: Literal["party", "case"]
    max_age_days: int | None = Field(None, ge=1)
    has_expiry: bool = False


class DocumentTypeUpdate(BaseModel):
    name: Name | None = None
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)] | None = None
    applies_to: PartyKinds | None = None
    max_age_days: int | None = Field(None, ge=1)
    has_expiry: bool | None = None


class PartyCreate(BaseModel):
    kind: Literal["individual", "legal_entity"]
    legal_name: Name
    display_name: OptionalText | None = None
    tax_id: Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, max_length=13)] | None = None
    national_id: Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, max_length=18)] | None = None
    email: OptionalText | None = None
    phone: OptionalText | None = None

    @model_validator(mode="after")
    def clean(self) -> "PartyCreate":
        if self.national_id and self.kind != "individual":
            raise ValueError("CURP only applies to individuals")
        return self


class ContactCreate(BaseModel):
    full_name: Name
    email: OptionalText | None = None
    phone: OptionalText | None = None

    @model_validator(mode="after")
    def needs_channel(self) -> "ContactCreate":
        if not (self.email or self.phone):
            raise ValueError("Email or phone is required")
        return self


class AgentMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)]


class AgentConversation(BaseModel):
    messages: Annotated[list[AgentMessage], Field(min_length=1, max_length=24)]


class AgentInterview(AgentConversation):
    @model_validator(mode="after")
    def ends_with_user(self) -> "AgentInterview":
        if self.messages[-1].role != "user":
            raise ValueError("The last message must come from the user")
        return self


class AgentPlanRequest(AgentConversation):
    previous_plan_id: Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{32}$")] | None = None
    feedback: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)] | None = None


class PortalInvite(BaseModel):
    """Share a case with an external person of one of its parties: an existing
    contact, or a new one created on the spot."""

    party_id: UUID
    participant_id: UUID | None = None
    contact: ContactCreate | None = None

    @model_validator(mode="after")
    def one_recipient(self) -> "PortalInvite":
        if (self.participant_id is None) == (self.contact is None):
            raise ValueError("Give either participant_id or contact")
        return self


class PortalDecision(BaseModel):
    decision: Literal["approve", "reject", "request_changes"]
    note: Note | None = None
