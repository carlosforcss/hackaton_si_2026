import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { t, tEnum } from "../../i18n";
import { fetchCases, fetchCaseTypes, fetchInbox, type CaseListItem, type FieldSpec } from "../../lib/cases";
import { isNumericField } from "../../lib/fieldValues";
import { filterParams, readSavedFilters, writeSavedFilters, type SavedFilter } from "../../lib/savedFilters";
import { useMe } from "../../lib/useMe";
import { useUrlState } from "../../lib/useUrlState";
import { assigneeLabel } from "../domain/StepCard";
import { DiasHabiles } from "../moments/DiasHabiles";
import { Providers } from "../Providers";
import { useDebounced } from "../resources/useDebounced";
import { AppShell } from "../shell/AppShell";
import { PageHeader } from "../shell/PageHeader";
import { Button, EmptyState, Field, Identifier, Input, Popover, Select, StatusBadge, Table, Tabs, type TableColumn } from "../ui";
import { NewCaseSheet } from "./NewCaseSheet";

const PAGE = 25;
/** The "En revisión" view is assembled client-side, so it reads one wide page. */
const REVIEW_PAGE = 100;
const STATUSES = ["open", "completed", "on_hold", "rejected", "cancelled", "draft"];
const API_KEYS: Record<string, true> = { q: true, type: true, status: true, stage: true, manager: true, due_before: true };
const SHEET_KEYS: Record<string, true> = { nuevo: true, party: true };

type View = { value: string; label: string; query: string };

export default function CasesPage() {
  return (
    <Providers>
      <AppShell width="list">
        <CasesContent />
      </AppShell>
    </Providers>
  );
}

function localDate(offsetDays: number): string {
  const day = new Date();
  day.setDate(day.getDate() + offsetDays);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
}

function CasesContent() {
  const url = useUrlState();
  const me = useMe();
  const { params } = url;

  const typesQuery = useQuery({ queryKey: ["case-types"], queryFn: fetchCaseTypes });
  const [saved, setSaved] = useState<SavedFilter[]>([]);
  useEffect(() => setSaved(readSavedFilters()), []);

  // Search text: seeded once from the URL, then written back (debounced) while typing.
  const [search, setSearch] = useState("");
  const seeded = useRef(false);
  useEffect(() => {
    if (!url.ready || seeded.current) return;
    seeded.current = true;
    setSearch(params.get("q") ?? "");
  }, [url.ready, params]);
  const debouncedSearch = useDebounced(search, 250).trim();
  useEffect(() => {
    if (!seeded.current) return;
    if ((params.get("q") ?? "") !== debouncedSearch) url.update({ q: debouncedSearch || null, offset: null });
  }, [debouncedSearch]);

  const typeKey = params.get("type") ?? "";
  const status = params.get("status") ?? "";
  const stage = params.get("stage") ?? "";
  const dueBefore = params.get("due_before") ?? "";
  const review = params.get("review") === "1";
  const offset = Math.max(0, Number(params.get("offset")) || 0);
  const nuevo = params.get("nuevo") === "1";

  const selectedType = (typesQuery.data ?? []).find((item) => item.key === typeKey);
  const definition = selectedType?.current_version?.definition;
  const filterable: FieldSpec[] = useMemo(() => (definition?.fields ?? []).filter((field) => field.filterable), [definition]);
  const attrParam = (field: FieldSpec) => (isNumericField(field) ? `attr.${field.key}.gte` : `attr.${field.key}`);

  const apiParams = useMemo(() => {
    const out = new URLSearchParams({ limit: String(review ? REVIEW_PAGE : PAGE), offset: review ? "0" : String(offset) });
    params.forEach((value, key) => {
      if (API_KEYS[key] === true || key.startsWith("attr.")) out.append(key, value);
    });
    return out;
  }, [params, review, offset]);

  const query = useQuery({
    queryKey: ["cases", apiParams.toString(), review],
    enabled: url.ready,
    placeholderData: (previous) => previous,
    queryFn: async () => {
      if (!review) return fetchCases(apiParams);
      // "En revisión": cases with a step awaiting this user's review. The list endpoint cannot filter on step state.
      const [inbox, list] = await Promise.all([fetchInbox(), fetchCases(apiParams)]);
      const waiting = new Set(inbox.filter((item) => item.action === "review").map((item) => item.case_id));
      const items = list.items.filter((item) => waiting.has(item.id));
      return { items, total: items.length };
    },
  });

  // ── Views (saved filters as tabs) ──
  const weekEnd = useMemo(() => localDate(8), []);
  const views: View[] = useMemo(() => {
    const list: View[] = [{ value: "all", label: t("cases.tab.all"), query: "" }];
    // `ready` flips after hydration: the cached user must not change the prerendered tab list.
    if (url.ready && me.data) list.push({ value: "mine", label: t("cases.tab.mine"), query: `manager=${me.data.id}` });
    list.push(
      { value: "week", label: t("cases.tab.week"), query: new URLSearchParams({ status: "open", due_before: weekEnd }).toString() },
      { value: "review", label: t("cases.tab.review"), query: "review=1" },
    );
    for (const item of saved) list.push({ value: `saved:${item.id}`, label: item.name, query: item.query });
    return list;
  }, [url.ready, me.data, weekEnd, saved]);

  const current = filterParams(params).toString();
  const activeView = url.ready ? views.find((view) => filterParams(view.query).toString() === current) : undefined;
  const activeSaved = activeView?.value.startsWith("saved:") ? saved.find((item) => `saved:${item.id}` === activeView.value) : undefined;

  function filterKeys(): string[] {
    const keys: string[] = [];
    params.forEach((_value, key) => {
      if (key !== "q" && SHEET_KEYS[key] !== true) keys.push(key);
    });
    return keys;
  }

  function selectView(value: string) {
    const view = views.find((item) => item.value === value);
    if (view) url.replaceKeys(filterKeys(), new URLSearchParams(view.query));
  }

  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  function saveFilter() {
    const name = saveName.trim();
    if (!name) return;
    const next = [...saved, { id: crypto.randomUUID(), name, query: current }];
    setSaved(next);
    writeSavedFilters(next);
    setSaveOpen(false);
    setSaveName("");
  }
  function removeSaved(item: SavedFilter) {
    const next = saved.filter((entry) => entry.id !== item.id);
    setSaved(next);
    writeSavedFilters(next);
  }

  function clearFilters() {
    setSearch("");
    url.replaceKeys([...filterKeys(), "q"], new URLSearchParams());
  }

  // ── Back restores filters (URL) and scroll position ──
  const restored = useRef(false);
  useEffect(() => {
    window.history.scrollRestoration = "manual";
    let frame = 0;
    const onScroll = () => {
      if (!restored.current || frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        sessionStorage.setItem(scrollKey(), String(window.scrollY));
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.cancelAnimationFrame(frame);
      window.history.scrollRestoration = "auto";
    };
  }, []);
  useEffect(() => {
    if (restored.current || (!query.data && !query.isError)) return;
    restored.current = true;
    const y = Number(sessionStorage.getItem(scrollKey())) || 0;
    if (y > 0) window.requestAnimationFrame(() => window.scrollTo(0, y));
  }, [query.data, query.isError]);

  function openCase(item: CaseListItem) {
    sessionStorage.setItem(scrollKey(), String(window.scrollY));
    window.location.assign(`/expedientes/${item.id}`);
  }

  const columns: TableColumn<CaseListItem>[] = [
    {
      key: "case",
      header: t("cases.col.case"),
      width: "minmax(0, 2fr)",
      mobile: "primary",
      cell: (item) => (
        <div className="con-stack">
          <span className="con-primary">{item.title}</span>
          <span className="row">
            <Identifier value={item.folio} />
            <span className="con-sub">{item.case_type_name}</span>
          </span>
        </div>
      ),
    },
    {
      key: "next",
      header: t("cases.col.next"),
      width: "minmax(0, 2fr)",
      mobile: "identifier",
      cell: (item) => <NextCell item={item} />,
    },
    { key: "titular", header: t("cases.col.titular"), cell: (item) => item.titular ?? t("common.dash") },
    { key: "status", header: t("cases.col.status"), mobile: "status", cell: (item) => <StatusBadge kind="case" value={item.status} /> },
    {
      key: "progress",
      header: t("cases.col.progress"),
      width: "minmax(0, 0.9fr)",
      cell: (item) => {
        const percent = Math.round(Number(item.progress));
        return (
          <span className="con-progress">
            <span className="con-progress-track" aria-hidden="true">
              <span className="con-progress-fill" style={{ width: `${Math.max(0, Math.min(100, percent))}%` }} />
            </span>
            <span className="num ink-2">{t("cases.progress", { percent })}</span>
          </span>
        );
      },
    },
    {
      key: "due",
      header: t("cases.col.due"),
      width: "minmax(0, 1.2fr)",
      cell: (item) =>
        item.due_at && (item.status === "open" || item.status === "on_hold") ? <DiasHabiles due={item.due_at} /> : t("common.dash"),
    },
  ];

  const items = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const searching = current !== "" || debouncedSearch !== "";

  return (
    <div className="con-page">
      <PageHeader
        title={t("cases.title")}
        description={t("cases.description")}
        primary={
          <Button variant="primary" onClick={() => url.update({ nuevo: "1" }, "push")}>
            {t("cases.new")}
          </Button>
        }
      />

      <Tabs
        label={t("cases.tabs.label")}
        items={views.map((view) => ({ value: view.value, label: view.label }))}
        value={activeView?.value ?? ""}
        onValueChange={selectView}
      />

      <div className="con-toolbar">
        <div className="con-search">
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("cases.search")}
            aria-label={t("cases.search")}
          />
        </div>
        <div className="con-filter">
          <Field label={t("cases.filter.type")}>
            {(control) => (
              <Select
                {...control}
                value={typeKey}
                onChange={(event) => {
                  const changes: Record<string, string | null> = { type: event.target.value || null, stage: null, offset: null };
                  params.forEach((_value, key) => {
                    if (key.startsWith("attr.")) changes[key] = null;
                  });
                  url.update(changes);
                }}
              >
                <option value="">{t("common.all")}</option>
                {(typesQuery.data ?? []).map((item) => (
                  <option key={item.id} value={item.key}>
                    {item.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <div className="con-filter">
          <Field label={t("cases.filter.status")}>
            {(control) => (
              <Select {...control} value={status} onChange={(event) => url.update({ status: event.target.value || null, offset: null })}>
                <option value="">{t("common.all")}</option>
                {STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {tEnum("status.case", value)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        {definition?.stages && definition.stages.length > 0 && (
          <div className="con-filter">
            <Field label={t("cases.filter.stage")}>
              {(control) => (
                <Select {...control} value={stage} onChange={(event) => url.update({ stage: event.target.value || null, offset: null })}>
                  <option value="">{t("common.all")}</option>
                  {definition.stages?.map((item) => (
                    <option key={item.key} value={item.key}>
                      {item.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
        )}
        <div className="con-filter">
          <Field label={t("cases.filter.dueBefore")}>
            {(control) => (
              <Input {...control} type="date" value={dueBefore} onChange={(event) => url.update({ due_before: event.target.value || null, offset: null })} />
            )}
          </Field>
        </div>
        {filterable.map((field) => (
          <div className="con-filter" key={field.key}>
            <AttrFilter
              spec={field}
              label={isNumericField(field) ? t("cases.filter.min", { label: field.label }) : field.label}
              value={params.get(attrParam(field)) ?? ""}
              onChange={(value) => url.update({ [attrParam(field)]: value || null, offset: null })}
            />
          </div>
        ))}
        <div className="con-filter-actions">
          {searching && (
            <Button variant="ghost" onClick={clearFilters}>
              {t("cases.empty.clear")}
            </Button>
          )}
          {activeSaved && (
            <Button variant="ghost" onClick={() => removeSaved(activeSaved)}>
              {t("cases.filter.remove", { name: activeSaved.name })}
            </Button>
          )}
          {current !== "" && !activeView && (
            <Popover
              open={saveOpen}
              onOpenChange={setSaveOpen}
              width={280}
              trigger={<Button>{t("cases.filter.save")}</Button>}
            >
              <form
                className="con-save"
                onSubmit={(event) => {
                  event.preventDefault();
                  saveFilter();
                }}
              >
                <Field label={t("cases.filter.saveName")}>
                  {(control) => <Input {...control} value={saveName} maxLength={40} onChange={(event) => setSaveName(event.target.value)} autoComplete="off" />}
                </Field>
                <Button type="submit" variant="primary" disabled={saveName.trim() === ""}>
                  {t("cases.filter.saveConfirm")}
                </Button>
              </form>
            </Popover>
          )}
        </div>
      </div>

      {query.isError ? (
        <EmptyState title={t("cases.loadError")} action={<Button onClick={() => void query.refetch()}>{t("common.retry")}</Button>} />
      ) : (
        <Table
          label={t("cases.table")}
          rows={items}
          columns={columns}
          getRowId={(item) => item.id}
          loading={!url.ready || query.isLoading}
          onRowClick={openCase}
          keyboardNav
          empty={
            searching ? (
              <EmptyState
                title={t("cases.empty.filtered")}
                action={
                  <Button variant="ghost" onClick={clearFilters}>
                    {t("cases.empty.clear")}
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title={t("cases.empty")}
                action={
                  <Button variant="primary" onClick={() => url.update({ nuevo: "1" }, "push")}>
                    {t("cases.new")}
                  </Button>
                }
              />
            )
          }
        />
      )}

      {!review && total > PAGE && (
        <nav className="con-pager" aria-label={t("cases.pager")}>
          <Button disabled={offset === 0} onClick={() => url.update({ offset: offset <= PAGE ? null : String(offset - PAGE) })}>
            {t("common.previous")}
          </Button>
          <span className="ink-2 num">{t("common.page", { from: offset + 1, to: Math.min(offset + PAGE, total), total })}</span>
          <Button disabled={offset + PAGE >= total} onClick={() => url.update({ offset: String(offset + PAGE) })}>
            {t("common.next")}
          </Button>
        </nav>
      )}

      <NewCaseSheet
        open={nuevo}
        partyId={params.get("party")}
        onOpenChange={(open) => {
          if (!open) url.update({ nuevo: null, party: null });
        }}
      />
    </div>
  );
}

/** Scroll position is stored per list URL (filters and page), ignoring the sheet parameters. */
function scrollKey(): string {
  const params = new URLSearchParams(window.location.search);
  for (const key of Object.keys(SHEET_KEYS)) params.delete(key);
  return `folio.scroll:${window.location.pathname}?${params.toString()}`;
}

function NextCell({ item }: { item: CaseListItem }) {
  const next = item.next_step;
  if (!next) return <span className="ink-3">{item.status === "completed" ? t("cases.next.done") : t("cases.next.none")}</span>;
  return (
    <div className="con-stack">
      <span className="con-primary">{next.name}</span>
      <span className="con-sub">{assigneeLabel(next.assignee)}</span>
      {next.due_at && (
        <span className="con-sub">
          <DiasHabiles due={next.due_at} />
        </span>
      )}
    </div>
  );
}

function AttrFilter({
  spec,
  label,
  value,
  onChange,
}: {
  spec: FieldSpec;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field label={label}>
      {(control) => {
        if (spec.type === "enum" || spec.type === "boolean") {
          const options = spec.type === "enum" ? (spec.options ?? []).map((option) => ({ value: option, text: option })) : [
            { value: "true", text: t("common.yes") },
            { value: "false", text: t("common.no") },
          ];
          return (
            <Select {...control} value={value} onChange={(event) => onChange(event.target.value)}>
              <option value="">{t("common.all")}</option>
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.text}
                </option>
              ))}
            </Select>
          );
        }
        return (
          <Input
            {...control}
            type={isNumericField(spec) ? "number" : spec.type === "date" ? "date" : "text"}
            step={spec.type === "integer" ? 1 : isNumericField(spec) ? "any" : undefined}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        );
      }}
    </Field>
  );
}
