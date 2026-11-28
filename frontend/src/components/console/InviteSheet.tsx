import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { t } from "../../i18n";
import type { CasePartyView } from "../../lib/cases";
import { formatDateLong, formatDateUi } from "../../lib/format";
import { fetchInvitations, issueInvitation, revokeInvitation, type InvitationInput, type IssuedInvitation } from "../../lib/portal";
import { toast } from "../../lib/toast";
import { errorText } from "../errorMessage";
import { Button, Combobox, Field, Input, Sheet } from "../ui";
import { liveKey, viewKey } from "./case/useCaseBundle";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  caseId: string;
  parties: CasePartyView[];
  /** What the link is about, e.g. "Expediente CPY-2026-000042". */
  context: string;
};

const OTHER = "other";

/** Shares the case with an external person: issues a personal `/p/<token>` link to copy and send. */
export function InviteSheet({ open, onOpenChange, caseId, parties, context }: Props) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} width={480} title={t("invite.title")} description={t("invite.description", { context })}>
      <InviteForm caseId={caseId} parties={parties} onClose={() => onOpenChange(false)} />
    </Sheet>
  );
}

function InviteForm({ caseId, parties, onClose }: { caseId: string; parties: CasePartyView[]; onClose: () => void }) {
  const client = useQueryClient();
  const [partyId, setPartyId] = useState(parties[0]?.party_id ?? "");
  /** null = the party's first contact. */
  const [contactChoice, setContactChoice] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<{ name?: string; channel?: string }>({});
  const [issued, setIssued] = useState<IssuedInvitation | null>(null);

  const party = parties.find((item) => item.party_id === partyId);
  const contacts = party?.contacts ?? [];
  const contact = contactChoice === OTHER ? undefined : (contacts.find((item) => item.id === contactChoice) ?? contacts[0]);

  const invitations = useQuery({ queryKey: ["invitations", caseId], queryFn: () => fetchInvitations(caseId) });
  const refreshAll = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ["invitations", caseId] }),
      client.invalidateQueries({ queryKey: viewKey(caseId) }),
      client.invalidateQueries({ queryKey: liveKey(caseId) }),
    ]);

  const issue = useMutation({
    mutationFn: (body: InvitationInput) => issueInvitation(caseId, body),
    onSuccess: (link) => {
      setIssued(link);
      void refreshAll();
    },
  });
  const revoke = useMutation({
    mutationFn: (participantId: string) => revokeInvitation(caseId, participantId),
    onSuccess: () => {
      toast({ title: t("invite.revoked") });
      void refreshAll();
    },
  });

  function submit() {
    if (!party) return;
    const next: typeof errors = {};
    if (!contact) {
      if (!name.trim()) next.name = t("invite.errorName");
      if (!email.trim() && !phone.trim()) next.channel = t("invite.errorChannel");
    }
    setErrors(next);
    if (next.name || next.channel) return;
    issue.mutate(
      contact
        ? { party_id: party.party_id, participant_id: contact.id }
        : { party_id: party.party_id, contact: { full_name: name.trim(), email: email.trim() || undefined, phone: phone.trim() || undefined } },
    );
  }

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      toast({ title: t("invite.copied") });
    } catch {
      // Clipboard unavailable (insecure context): the link stays visible to copy by hand.
    }
  }

  const history = invitations.data ?? [];
  const issuedList = history.length > 0 && (
    <section className="stack-3">
      <h3 className="t-h3">{t("invite.issued")}</h3>
      <ul className="res-invites">
        {history.map((item) => {
          const live = !item.revoked && !item.expired;
          const state = item.revoked
            ? t("invite.issued.revoked")
            : item.expired
              ? t("invite.issued.expired", { date: formatDateUi(item.expires_at) })
              : t("invite.issued.active", { date: formatDateUi(item.expires_at) });
          return (
            <li key={item.participant_id} className="res-invite-row">
              <div className="stack-2">
                <span className="t-ui">{item.full_name}</span>
                <span className="t-small ink-2">
                  {state}
                  {live && ` · ${item.last_used_at ? t("invite.issued.used", { date: formatDateUi(item.last_used_at) }) : t("invite.issued.neverUsed")}`}
                </span>
              </div>
              {live && (
                <Button
                  variant="ghost"
                  size="compact"
                  aria-label={t("invite.revoke.label", { name: item.full_name })}
                  loading={revoke.isPending && revoke.variables === item.participant_id}
                  onClick={() => revoke.mutate(item.participant_id)}
                >
                  {t("invite.revoke")}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {revoke.isError && (
        <p className="field-error" role="alert">
          {errorText(revoke.error)}
        </p>
      )}
    </section>
  );

  if (issued) {
    const link = issued;
    const url = `${window.location.origin}${link.path}`;
    const message = t("invite.message", { name: link.participant.full_name.split(" ")[0], link: url });
    return (
      <div className="res-form">
        <div className="res-invite-link">
          <span className="field-label">{t("invite.linkLabel")}</span>
          <span className="res-invite-url">{url}</span>
          <p className="res-hint">{t("invite.steps", { steps: link.steps.join(", ") })}</p>
          <p className="res-hint">{t("invite.validUntil", { date: formatDateLong(link.expires_at) })}</p>
        </div>
        <div className="row-wrap">
          <Button variant="primary" onClick={() => void copy(url)}>
            {t("invite.copy")}
          </Button>
          <Button href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
            {t("invite.whatsapp")}
          </Button>
          <Button href={`mailto:?subject=${encodeURIComponent(t("invite.mail.subject"))}&body=${encodeURIComponent(message)}`}>
            {t("invite.mail")}
          </Button>
        </div>
        <div className="row-wrap">
          <Button variant="ghost" onClick={() => setIssued(null)}>
            {t("invite.again")}
          </Button>
          <span className="spacer" />
          <Button onClick={onClose}>{t("invite.done")}</Button>
        </div>
        {issuedList}
      </div>
    );
  }

  return (
    <div className="res-form">
      <form
        className="res-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Field label={t("invite.party")} required>
          {(control) => (
            <Combobox
              id={control.id}
              value={partyId}
              onValueChange={(value) => {
                setPartyId(value);
                setContactChoice(null);
              }}
              options={parties.map((item) => ({ value: item.party_id, label: `${item.legal_name} · ${item.role_label}` }))}
            />
          )}
        </Field>
        <Field label={t("invite.contact")} required>
          {(control) => (
            <Combobox
              id={control.id}
              value={contact?.id ?? OTHER}
              onValueChange={setContactChoice}
              options={[...contacts.map((item) => ({ value: item.id, label: item.full_name })), { value: OTHER, label: t("invite.contactOther") }]}
            />
          )}
        </Field>
        {!contact && (
          <>
            <Field label={t("invite.name")} required error={errors.name}>
              {(control) => <Input {...control} value={name} onChange={(event) => setName(event.target.value)} autoComplete="off" />}
            </Field>
            <Field label={t("invite.email")} required={false} error={errors.channel}>
              {(control) => <Input {...control} type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="off" />}
            </Field>
            <Field label={t("invite.phone")} required={false}>
              {(control) => <Input {...control} type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="off" />}
            </Field>
          </>
        )}
        {issue.isError && (
          <p className="field-error" role="alert">
            {errorText(issue.error)}
          </p>
        )}
        <div className="row-wrap">
          <Button type="submit" variant="primary" loading={issue.isPending}>
            {t("invite.generate")}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            {t("resources.cancel")}
          </Button>
        </div>
      </form>
      {issuedList}
    </div>
  );
}
