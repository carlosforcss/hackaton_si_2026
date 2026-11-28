import { useState } from "react";
import { t } from "../../i18n";
import type { Contact } from "../../lib/cases";
import { toast } from "../../lib/toast";
import { addInvitation, inviteLink, type Invitation } from "../../mocks/invitations";
import { Button, Field, Input, MockNotice, SegmentedControl, Select, Sheet } from "../ui";

type Channel = Invitation["channel"];

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Known contacts of the party or case; the sheet always allows "Otra persona". */
  contacts?: Contact[];
  /** What the invitation is about, e.g. "Parte Abarrotes La Norteña" or "Expediente CPY-2026-000042". */
  caseOrPartyLabel: string;
};

const OTHER = "";

/** Participant invitation (mock): generates a `/p/<token>` link and records it in `mocks/invitations`. */
export function InviteSheet({ open, onOpenChange, contacts = [], caseOrPartyLabel }: Props) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width={480}
      title={t("invite.title")}
      description={t("invite.description", { context: caseOrPartyLabel })}
    >
      <InviteForm contacts={contacts} context={caseOrPartyLabel} onClose={() => onOpenChange(false)} />
    </Sheet>
  );
}

function InviteForm({ contacts, context, onClose }: { contacts: Contact[]; context: string; onClose: () => void }) {
  const [contactId, setContactId] = useState(contacts[0]?.id ?? OTHER);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [channel, setChannel] = useState<Channel>("email");
  const [errors, setErrors] = useState<{ name?: string; channel?: string }>({});
  const [created, setCreated] = useState<Invitation | null>(null);

  const contact = contacts.find((item) => item.id === contactId);

  function submit() {
    const recipient = contact
      ? { name: contact.full_name, email: contact.email, phone: contact.phone }
      : { name: name.trim(), email: email.trim() || null, phone: phone.trim() || null };
    const next: typeof errors = {};
    if (!recipient.name) next.name = t("invite.errorName");
    if (!(channel === "email" ? recipient.email : recipient.phone)) next.channel = t("invite.errorChannel");
    setErrors(next);
    if (next.name || next.channel) return;
    setCreated(addInvitation({ kind: "participant", channel, name: recipient.name, email: recipient.email, phone: recipient.phone, context }));
  }

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      toast({ title: t("invite.copied") });
    } catch {
      // Clipboard unavailable (insecure context): the link stays visible to copy by hand.
    }
  }

  if (created) {
    const link = inviteLink(created.token);
    const recipient = (created.channel === "email" ? created.email : created.phone) ?? created.name ?? "";
    return (
      <div className="res-form">
        <div className="res-invite-link">
          <span className="field-label">{t("invite.linkLabel")}</span>
          <span className="res-invite-url">{link}</span>
          <p className="res-hint">{t("invite.sentVia", { channel: t(`invite.channel.${created.channel}`), recipient })}</p>
        </div>
        <div className="row-wrap">
          <Button variant="primary" onClick={() => void copy(link)}>
            {t("invite.copy")}
          </Button>
          <Button variant="ghost" onClick={() => setCreated(null)}>
            {t("invite.again")}
          </Button>
          <span className="spacer" />
          <Button onClick={onClose}>{t("invite.done")}</Button>
        </div>
        <MockNotice />
      </div>
    );
  }

  return (
    <form
      className="res-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {contacts.length > 0 && (
        <Field label={t("invite.contact")} required>
          {(control) => (
            <Select {...control} value={contactId} onChange={(event) => setContactId(event.target.value)}>
              {contacts.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.full_name}
                </option>
              ))}
              <option value={OTHER}>{t("invite.contactOther")}</option>
            </Select>
          )}
        </Field>
      )}
      {!contact && (
        <>
          <Field label={t("invite.name")} required error={errors.name}>
            {(control) => <Input {...control} value={name} onChange={(event) => setName(event.target.value)} autoComplete="off" />}
          </Field>
          <Field label={t("invite.email")} required={false}>
            {(control) => <Input {...control} type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="off" />}
          </Field>
          <Field label={t("invite.phone")} required={false}>
            {(control) => <Input {...control} type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="off" />}
          </Field>
        </>
      )}
      <div className="res-fieldset">
        <span className="res-legend">{t("invite.channel")}</span>
        <div>
          <SegmentedControl<Channel>
            label={t("invite.channel")}
            value={channel}
            onValueChange={setChannel}
            options={[
              { value: "email", label: t("invite.channel.email") },
              { value: "whatsapp", label: t("invite.channel.whatsapp") },
            ]}
          />
        </div>
        {errors.channel && (
          <p className="field-error" role="alert">
            {errors.channel}
          </p>
        )}
      </div>
      <div className="row-wrap">
        <Button type="submit" variant="primary">
          {t("invite.generate")}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          {t("resources.cancel")}
        </Button>
      </div>
      <MockNotice />
    </form>
  );
}
