import { useState } from "react";
import { t } from "../../i18n";
import { toast } from "../../lib/toast";
import { addInvitation } from "../../mocks/invitations";
import { Button, Field, Input, MockNotice, Select, Sheet } from "../ui";

/** Roles an invitation can carry; the stored value matches `users.roles` (`admin` maps to `is_admin`). */
export const INVITE_ROLES = ["admin", "gestor", "analista", "comite_credito", "lectura"] as const;

type Props = { open: boolean; onOpenChange: (open: boolean) => void };

/** Team invitation (mock): stored in this browser until the server supports invitations. */
export function InviteTeamSheet({ open, onOpenChange }: Props) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} width={480} title={t("team.inviteSheet.title")}>
      <InviteTeamForm onDone={() => onOpenChange(false)} />
    </Sheet>
  );
}

function InviteTeamForm({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>("gestor");
  const [error, setError] = useState<string | undefined>();

  return (
    <form
      className="res-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
          setError(t("team.inviteSheet.errorEmail"));
          return;
        }
        addInvitation({ kind: "team", channel: "email", email: email.trim(), role });
        toast({ title: t("team.inviteSheet.sent") });
        onDone();
      }}
    >
      <Field label={t("team.inviteSheet.email")} required error={error}>
        {(control) => <Input {...control} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />}
      </Field>
      <Field label={t("team.inviteSheet.role")} required>
        {(control) => (
          <Select {...control} value={role} onChange={(e) => setRole(e.target.value)}>
            {INVITE_ROLES.map((value) => (
              <option key={value} value={value}>
                {t(`resources.role.${value}`)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div className="row-wrap">
        <Button type="submit" variant="primary">
          {t("team.inviteSheet.send")}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          {t("resources.cancel")}
        </Button>
      </div>
      <MockNotice />
    </form>
  );
}
