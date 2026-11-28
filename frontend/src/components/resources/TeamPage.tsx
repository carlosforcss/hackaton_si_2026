import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCw, X } from "lucide-react";
import { useState } from "react";
import { t, tEnum } from "../../i18n";
import { fetchUsers, type Member } from "../../lib/users";
import { toast } from "../../lib/toast";
import { useMe } from "../../lib/useMe";
import { resendInvitation, revokeInvitation, useInvitations, type Invitation } from "../../mocks/invitations";
import { Providers } from "../Providers";
import { AppShell } from "../shell/AppShell";
import { PageHeader } from "../shell/PageHeader";
import { Avatar, Button, Chip, DefinitionList, EmptyState, IconButton, MockNotice, RelativeTime, Sheet, StatusBadge, Table, type TableColumn } from "../ui";
import { CreateUserForm } from "./CreateUserForm";
import { InviteTeamSheet } from "./InviteTeamSheet";

export default function TeamPage() {
  return (
    <Providers>
      <AppShell>
        <TeamContent />
      </AppShell>
    </Providers>
  );
}

const memberColumns: TableColumn<Member>[] = [
  {
    key: "name",
    header: t("team.col.name"),
    width: "minmax(0, 1.4fr)",
    mobile: "primary",
    cell: (member) => (
      <span className="row">
        <Avatar name={member.full_name || member.email} />
        <span>{member.full_name || member.email}</span>
      </span>
    ),
  },
  { key: "email", header: t("team.col.email"), width: "minmax(0, 1.4fr)", mobile: "identifier", cell: (member) => member.email },
  {
    key: "roles",
    header: t("team.col.roles"),
    width: "minmax(0, 1.6fr)",
    mobile: "status",
    cell: (member) => (
      <span className="res-chips">
        {member.is_admin && <StatusBadge kind="case" value="open" tone="brand" label={t("team.admin")} />}
        {member.roles.map((role) => (
          <Chip key={role}>{tEnum("resources.role", role)}</Chip>
        ))}
        {!member.is_admin && member.roles.length === 0 && <span className="ink-3">{t("team.noRoles")}</span>}
      </span>
    ),
  },
];

function TeamContent() {
  const client = useQueryClient();
  const me = useMe();
  const isAdmin = me.data?.is_admin === true;
  const users = useQuery({ queryKey: ["users"], queryFn: fetchUsers });
  const invitations = useInvitations().filter((item) => item.kind === "team");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const inviteColumns: TableColumn<Invitation>[] = [
    { key: "email", header: t("team.pending.col.email"), width: "minmax(0, 1.6fr)", mobile: "primary", cell: (item) => item.email ?? t("common.dash") },
    { key: "role", header: t("team.pending.col.role"), cell: (item) => <Chip>{tEnum("resources.role", item.role)}</Chip> },
    { key: "status", header: t("team.pending.status"), mobile: "status", cell: () => <StatusBadge kind="case" value="on_hold" label={t("team.pending.status")} /> },
    { key: "sent", header: t("team.pending.col.sent"), cell: (item) => <RelativeTime value={item.sentAt} /> },
  ];

  return (
    <div className="res-page">
      <PageHeader
        title={t("team.title")}
        description={t("team.description")}
        primary={isAdmin ? <Button variant="primary" onClick={() => setInviteOpen(true)}>{t("team.invite")}</Button> : undefined}
        secondary={isAdmin ? <Button onClick={() => setCreateOpen(true)}>{t("team.createUser")}</Button> : undefined}
      />

      <section className="res-section">
        <h2 className="t-h2">{t("team.members.title")}</h2>
        {users.isError ? (
          <EmptyState title={t("resources.loadError")} action={<Button onClick={() => void users.refetch()}>{t("common.retry")}</Button>} />
        ) : (
          <Table
            label={t("team.members.table")}
            rows={users.data ?? []}
            columns={memberColumns}
            getRowId={(member) => String(member.id)}
            loading={users.isLoading}
            empty={<EmptyState title={t("team.empty")} />}
          />
        )}
      </section>

      <section className="res-section">
        <h2 className="t-h2">{t("team.pending.title")}</h2>
        <Table
          label={t("team.pending.table")}
          rows={invitations}
          columns={inviteColumns}
          getRowId={(item) => item.id}
          empty={<EmptyState title={t("team.pending.empty")} />}
          rowActions={
            isAdmin
              ? (item) => (
                  <>
                    <IconButton
                      icon={RotateCw}
                      size="compact"
                      label={t("team.pending.resend", { email: item.email ?? "" })}
                      onClick={() => {
                        resendInvitation(item.id);
                        toast({ title: t("team.pending.resent") });
                      }}
                    />
                    <IconButton
                      icon={X}
                      size="compact"
                      label={t("team.pending.revoke", { email: item.email ?? "" })}
                      onClick={() => {
                        revokeInvitation(item.id);
                        toast({ title: t("team.pending.revoked") });
                      }}
                    />
                  </>
                )
              : undefined
          }
        />
        <MockNotice />
      </section>

      <section className="res-section">
        <h2 className="t-h2">{t("team.roles.title")}</h2>
        <DefinitionList
          columns={1}
          items={[
            { label: t("resources.role.admin"), value: t("team.roles.admin") },
            { label: t("resources.role.gestor"), value: t("team.roles.gestor") },
            { label: t("resources.role.analista"), value: t("team.roles.analista") },
            { label: t("resources.role.comite"), value: t("team.roles.comite") },
            { label: t("resources.role.lectura"), value: t("team.roles.lectura") },
          ]}
        />
      </section>

      <InviteTeamSheet open={inviteOpen} onOpenChange={setInviteOpen} />
      <Sheet open={createOpen} onOpenChange={setCreateOpen} width={480} title={t("team.createSheet.title")} description={t("team.createSheet.description")}>
        <CreateUserForm onCreated={() => void client.invalidateQueries({ queryKey: ["users"] })} />
      </Sheet>
    </div>
  );
}
