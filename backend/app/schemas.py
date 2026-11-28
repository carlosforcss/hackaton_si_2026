from typing import Annotated

from pydantic import (
    AfterValidator,
    BaseModel,
    EmailStr,
    Field,
    StringConstraints,
    field_validator,
)

from app.utils.security import (
    PASSWORD_MAX_BYTES,
    normalize_email,
    validate_new_password,
)

NormalizedEmail = Annotated[EmailStr, AfterValidator(normalize_email)]
FullName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
RoleKey = Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_]{1,62}$")]
EntityName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class _NewPassword(BaseModel):
    password: str

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str) -> str:
        return validate_new_password(value)


class UserLogin(BaseModel):
    email: NormalizedEmail
    password: str

    @field_validator("password")
    @classmethod
    def check_length(cls, value: str) -> str:
        if not 1 <= len(value.encode("utf-8")) <= PASSWORD_MAX_BYTES:
            raise ValueError("Password length out of range")
        return value


class EntityRegister(_NewPassword):
    entity_name: EntityName
    email: NormalizedEmail
    full_name: FullName | None = None


class UserCreate(_NewPassword):
    # Any other body field (e.g. entity_id) is ignored: the entity always comes
    # from the calling administrator.
    email: NormalizedEmail
    is_admin: bool = False
    full_name: FullName | None = None
    roles: list[RoleKey] = Field(default_factory=list, max_length=20)


class UserRead(BaseModel):
    id: int
    email: str
    full_name: str
    roles: list[str]
    is_admin: bool
    entity_id: int
    entity_name: str


class RedeemRequest(BaseModel):
    token: str = Field(min_length=20, max_length=200)


class GrantRead(BaseModel):
    resource_type: str
    resource_id: str
