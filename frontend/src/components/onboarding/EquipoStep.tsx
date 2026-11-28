import { Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { t, type MessageKey } from "../../i18n";
import { addInvitation, invitationsStore, revokeInvitation } from "../../mocks/invitations";
import { getProgress, INVITE_ROLES, reachStep, updateProgress, type InviteRole } from "../../mocks/onboarding";
import { emailSchema } from "../auth/schemas";
import { Button, Field, IconButton, Input, MockNotice, Select } from "../ui";
import { StepFooter } from "./StepFooter";
import type { InviteRow, StepProps } from "./types";
import { useDebouncedSave } from "./useDebouncedSave";

const DEFAULT_ROLE: InviteRole = "gestor";

/** Registers each row as a pending team invitation (mock), replacing an earlier one for the same email. */
function syncInvitations(rows: { email: string; role: InviteRole }[]) {
  for (const row of rows) {
    const existing = invitationsStore
      .get()
      .find((item) => item.kind === "team" && item.email?.toLowerCase() === row.email.toLowerCase());
    if (existing?.role === row.role) continue;
    if (existing) revokeInvitation(existing.id);
    addInvitation({ kind: "team", channel: "email", email: row.email, role: row.role });
  }
}

export function EquipoStep({ userId, userEmail, go, setDrafts }: StepProps) {
  const nextId = useRef(1);
  const [rows, setRows] = useState<InviteRow[]>(() => {
    const saved = getProgress(userId).invites;
    const initial = saved.length > 0 ? saved : [{ email: "", role: DEFAULT_ROLE }];
    return initial.map((row) => ({ ...row, id: nextId.current++ }));
  });
  const [errors, setErrors] = useState<Record<number, MessageKey>>({});

  useEffect(() => setDrafts({ rows }), [rows, setDrafts]);
  useEffect(() => () => setDrafts({ rows: null }), [setDrafts]);

  const persisted = useMemo(
    () => rows.filter((row) => row.email.trim() !== "").map((row) => ({ email: row.email.trim(), role: row.role })),
    [rows],
  );
  const flush = useDebouncedSave(persisted, (invites) => updateProgress(userId, { invites }));

  function patch(id: number, change: Partial<InviteRow>) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...change } : row)));
    setErrors((current) => {
      const { [id]: _removed, ...rest } = current;
      return rest;
    });
  }

  function validate(): boolean {
    const found: Record<number, MessageKey> = {};
    const seen = new Set<string>();
    for (const row of rows) {
      const email = row.email.trim().toLowerCase();
      if (email === "") continue;
      if (!emailSchema.safeParse(email).success) found[row.id] = "onboarding.equipo.errors.email";
      else if (email === userEmail.toLowerCase()) found[row.id] = "onboarding.equipo.errors.own";
      else if (seen.has(email)) found[row.id] = "onboarding.equipo.errors.duplicate";
      seen.add(email);
    }
    setErrors(found);
    return Object.keys(found).length === 0;
  }

  function proceed() {
    reachStep(userId, 3);
    go("flujo");
  }

  return (
    <form
      className="onb-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!validate()) return;
        flush();
        syncInvitations(persisted);
        proceed();
      }}
    >
      <div className="onb-rows">
        {rows.map((row) => {
          const error = errors[row.id];
          return (
            <div key={row.id} className="onb-row">
              <Field label={t("onboarding.equipo.email")} required={false} error={error ? t(error) : undefined}>
                {(control) => (
                  <Input
                    {...control}
                    type="email"
                    autoComplete="off"
                    value={row.email}
                    onChange={(event) => patch(row.id, { email: event.target.value })}
                  />
                )}
              </Field>
              <Field label={t("onboarding.equipo.role")}>
                {(control) => (
                  <Select
                    {...control}
                    value={row.role}
                    onChange={(event) => patch(row.id, { role: event.target.value as InviteRole })}
                  >
                    {INVITE_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {t(`onboarding.role.${role}` as MessageKey)}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              {rows.length > 1 && (
                <IconButton
                  className="onb-row-remove"
                  icon={Trash2}
                  label={row.email.trim() ? t("onboarding.equipo.remove", { email: row.email.trim() }) : t("onboarding.equipo.removeRow")}
                  onClick={() => setRows((current) => current.filter((item) => item.id !== row.id))}
                />
              )}
            </div>
          );
        })}
      </div>
      <div>
        <Button
          icon={Plus}
          onClick={() => setRows((current) => [...current, { id: nextId.current++, email: "", role: DEFAULT_ROLE }])}
        >
          {t("onboarding.equipo.add")}
        </Button>
      </div>
      <MockNotice message="onboarding.equipo.mock" />
      <StepFooter onBack={() => go("tipos")} skip={{ label: t("onboarding.skip"), onClick: proceed }} />
    </form>
  );
}
