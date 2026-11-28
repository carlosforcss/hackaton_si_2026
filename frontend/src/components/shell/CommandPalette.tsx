import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useQuery } from "@tanstack/react-query";
import { Command } from "cmdk";
import { Building2, FileText, FolderOpen, Search, Users, Workflow, Zap, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { t } from "../../i18n";
import { apiFetch } from "../../lib/api";
import { fetchCases, fetchCaseTypes, type CaseListItem, type CaseType, type Party } from "../../lib/cases";
import { addRecent, getRecents, type Recent, type RecentKind } from "../../lib/recents";
import { Icon } from "../ui";
import { INVITE_EVENT } from "./nav";

type Props = { open: boolean; onOpenChange: (open: boolean) => void };

type DocumentTypeRow = { key: string; name: string };
type UserRow = { id: number; full_name: string; email: string };

const CASE_PATH = /^\/expedientes\/[0-9a-f-]{36}$/;
const KIND_ICON: Record<RecentKind, LucideIcon> = { case: FolderOpen, party: Building2, flow: Workflow };

function normalize(value: string): string {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

function useDebounced(value: string, ms: number): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

function Row({ id, icon, children, hint, onSelect }: { id: string; icon: LucideIcon; children: ReactNode; hint?: ReactNode; onSelect: () => void }) {
  return (
    <Command.Item value={id} className="palette-item" onSelect={onSelect}>
      <Icon icon={icon} />
      <span className="palette-item-label">{children}</span>
      {hint && <span className="palette-item-hint ink-3">{hint}</span>}
    </Command.Item>
  );
}

export function CommandPalette({ open, onOpenChange }: Props) {
  const [query, setQuery] = useState("");
  const debounced = useDebounced(query.trim(), 200);
  const needle = normalize(query.trim());
  const remote = open && debounced.length >= 2;

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  const recents = useMemo(() => (open ? getRecents() : []), [open]);
  const pathname = open ? window.location.pathname : "";

  const cases = useQuery({
    queryKey: ["palette", "cases", debounced],
    queryFn: () => fetchCases(new URLSearchParams({ q: debounced, limit: "5" })),
    enabled: remote,
  });
  const parties = useQuery({
    queryKey: ["palette", "parties", debounced],
    queryFn: () => apiFetch<Party[]>(`/api/parties?${new URLSearchParams({ q: debounced, limit: "5" })}`),
    enabled: remote,
  });
  const flows = useQuery({ queryKey: ["case-types"], queryFn: fetchCaseTypes, enabled: open });
  const documents = useQuery({
    queryKey: ["document-types"],
    queryFn: () => apiFetch<DocumentTypeRow[]>("/api/document-types"),
    enabled: open,
  });
  const people = useQuery({ queryKey: ["users"], queryFn: () => apiFetch<UserRow[]>("/api/users"), enabled: open });

  function go(href: string, recent?: Recent) {
    if (recent) addRecent(recent);
    onOpenChange(false);
    window.location.assign(href);
  }

  const matches = (text: string) => needle === "" || normalize(text).includes(needle);

  const actions: { id: string; label: string; run: () => void }[] = [
    { id: "agent", label: t("shell.palette.action.agent"), run: () => go("/inicio") },
    { id: "open-case", label: t("shell.palette.action.openCase"), run: () => go("/expedientes?nuevo=1") },
    { id: "create-flow", label: t("shell.palette.action.createFlow"), run: () => go("/flujos/nuevo") },
    { id: "go-pending", label: t("shell.palette.action.goPending"), run: () => go("/pendientes") },
  ];
  if (CASE_PATH.test(pathname)) {
    actions.push({
      id: "invite",
      label: t("shell.palette.action.invite"),
      run: () => {
        onOpenChange(false);
        window.dispatchEvent(new CustomEvent(INVITE_EVENT));
      },
    });
  }

  const shownRecents = recents.filter((item) => matches(item.label));
  const shownActions = actions.filter((item) => matches(item.label));
  const shownCases: CaseListItem[] = remote ? (cases.data?.items ?? []) : [];
  const shownParties: Party[] = remote ? (parties.data ?? []) : [];
  const shownFlows: CaseType[] = needle ? (flows.data ?? []).filter((flow) => matches(flow.name)).slice(0, 5) : [];
  const shownDocuments = needle ? (documents.data ?? []).filter((doc) => matches(doc.name)).slice(0, 5) : [];
  const shownPeople = needle
    ? (people.data ?? []).filter((person) => matches(`${person.full_name} ${person.email}`)).slice(0, 5)
    : [];

  const total =
    shownRecents.length + shownActions.length + shownCases.length + shownParties.length +
    shownFlows.length + shownDocuments.length + shownPeople.length;
  const searching = remote && (cases.isFetching || parties.isFetching);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="overlay" />
        <DialogPrimitive.Content className="palette" aria-describedby={undefined}>
          <DialogPrimitive.Title className="visually-hidden">{t("shell.palette.title")}</DialogPrimitive.Title>
          <Command shouldFilter={false} loop label={t("shell.palette.title")}>
            <div className="palette-input">
              <Icon icon={Search} size={20} />
              <Command.Input
                value={query}
                onValueChange={setQuery}
                placeholder={t("shell.palette.placeholder")}
                aria-label={t("shell.palette.placeholder")}
              />
            </div>
            <Command.List className="palette-list">
              {total === 0 && (
                <p className="palette-empty ink-3" role="status">
                  {searching ? t("shell.palette.searching") : t("shell.palette.empty", { query: query.trim() })}
                </p>
              )}
              {shownRecents.length > 0 && (
                <Command.Group heading={t("shell.palette.recents")}>
                  {shownRecents.map((item) => (
                    <Row key={`${item.kind}:${item.id}`} id={`recent:${item.kind}:${item.id}`} icon={KIND_ICON[item.kind]} onSelect={() => go(item.href, item)}>
                      {item.label}
                    </Row>
                  ))}
                </Command.Group>
              )}
              {shownActions.length > 0 && (
                <Command.Group heading={t("shell.palette.actions")}>
                  {shownActions.map((action) => (
                    <Row key={action.id} id={`action:${action.id}`} icon={Zap} onSelect={action.run}>
                      {action.label}
                    </Row>
                  ))}
                </Command.Group>
              )}
              {shownCases.length > 0 && (
                <Command.Group heading={t("shell.palette.cases")}>
                  {shownCases.map((item) => (
                    <Row
                      key={item.id}
                      id={`case:${item.id}`}
                      icon={FolderOpen}
                      hint={<span className="mono">{item.folio}</span>}
                      onSelect={() => go(`/expedientes/${item.id}`, { kind: "case", id: item.id, label: `${item.folio} ${item.title}`, href: `/expedientes/${item.id}` })}
                    >
                      {item.title}
                    </Row>
                  ))}
                </Command.Group>
              )}
              {shownParties.length > 0 && (
                <Command.Group heading={t("shell.palette.parties")}>
                  {shownParties.map((item) => (
                    <Row
                      key={item.id}
                      id={`party:${item.id}`}
                      icon={Building2}
                      hint={item.tax_id ? <span className="mono">{item.tax_id}</span> : undefined}
                      onSelect={() => go(`/partes/${item.id}`, { kind: "party", id: item.id, label: item.legal_name, href: `/partes/${item.id}` })}
                    >
                      {item.legal_name}
                    </Row>
                  ))}
                </Command.Group>
              )}
              {shownFlows.length > 0 && (
                <Command.Group heading={t("shell.palette.flows")}>
                  {shownFlows.map((item) => {
                    const href = item.current_version ? `/flujos/${item.current_version.id}` : "/flujos";
                    return (
                      <Row key={item.id} id={`flow:${item.id}`} icon={Workflow} onSelect={() => go(href, item.current_version ? { kind: "flow", id: item.id, label: item.name, href } : undefined)}>
                        {item.name}
                      </Row>
                    );
                  })}
                </Command.Group>
              )}
              {shownDocuments.length > 0 && (
                <Command.Group heading={t("shell.palette.documents")}>
                  {shownDocuments.map((item) => (
                    <Row key={item.key} id={`document:${item.key}`} icon={FileText} onSelect={() => go("/documentos")}>
                      {item.name}
                    </Row>
                  ))}
                </Command.Group>
              )}
              {shownPeople.length > 0 && (
                <Command.Group heading={t("shell.palette.people")}>
                  {shownPeople.map((item) => (
                    <Row key={item.id} id={`person:${item.id}`} icon={Users} hint={item.email} onSelect={() => go("/equipo")}>
                      {item.full_name || item.email}
                    </Row>
                  ))}
                </Command.Group>
              )}
            </Command.List>
            <footer className="palette-footer ink-3">
              <span>{t("shell.palette.hintMove")}</span>
              <span>{t("shell.palette.hintOpen")}</span>
              <span>{t("shell.palette.hintClose")}</span>
            </footer>
          </Command>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
