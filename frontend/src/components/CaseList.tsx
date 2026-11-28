import { useCallback, useEffect, useMemo, useState } from "react";
import { t, tEnum } from "../i18n";
import {
  fetchCaseTypes,
  fetchCases,
  type CaseListItem,
  type CaseType,
  type FieldSpec,
} from "../lib/cases";
import { fetchMe, type User } from "../lib/auth";
import { dateOnly } from "../lib/format";
import { Alert, FieldInput, ProgressBar, StatusBadge } from "./common";
import { errorText } from "./errorMessage";

const PAGE = 25;
const STATUSES = ["open", "completed", "on_hold", "rejected", "cancelled", "draft"];
const NUMERIC = ["integer", "number", "money"];

export default function CaseList() {
  const [me, setMe] = useState<User | null>(null);
  const [types, setTypes] = useState<CaseType[]>([]);
  const [q, setQ] = useState("");
  const [typeKey, setTypeKey] = useState("");
  const [status, setStatus] = useState("");
  const [stage, setStage] = useState("");
  const [mine, setMine] = useState(false);
  const [dueBefore, setDueBefore] = useState("");
  const [attrs, setAttrs] = useState<Record<string, string>>({});
  const [offset, setOffset] = useState(0);
  const [items, setItems] = useState<CaseListItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchMe()
      .then((user) => (user === null ? window.location.assign("/login") : setMe(user)))
      .catch((err) => setError(errorText(err)));
    fetchCaseTypes().then(setTypes).catch((err) => setError(errorText(err)));
  }, []);

  const selectedType = types.find((type) => type.key === typeKey);
  const definition = selectedType?.current_version?.definition;
  const filterable: FieldSpec[] = useMemo(
    () => (definition?.fields ?? []).filter((field) => field.filterable),
    [definition],
  );

  const params = useMemo(() => {
    const search = new URLSearchParams({ limit: String(PAGE), offset: String(offset) });
    if (q.trim()) search.set("q", q.trim());
    if (typeKey) search.set("type", typeKey);
    if (status) search.set("status", status);
    if (stage) search.set("stage", stage);
    if (mine && me) search.set("manager", String(me.id));
    if (dueBefore) search.set("due_before", dueBefore);
    for (const field of filterable) {
      const raw = attrs[field.key];
      if (!raw) continue;
      search.set(NUMERIC.includes(field.type) ? `attr.${field.key}.gte` : `attr.${field.key}`, raw);
    }
    return search;
  }, [q, typeKey, status, stage, mine, me, dueBefore, attrs, filterable, offset]);

  const load = useCallback(() => {
    if (!me) return;
    fetchCases(params)
      .then((result) => {
        setItems(result.items);
        setTotal(result.total);
        setError(null);
      })
      .catch((err) => setError(errorText(err)));
  }, [params, me]);

  useEffect(() => {
    const timer = setTimeout(load, 200);
    return () => clearTimeout(timer);
  }, [load]);

  function reset(setter: () => void) {
    setter();
    setOffset(0);
  }

  return (
    <section>
      <div className="page-head">
        <h1>{t("cases.title")}</h1>
        <a className="button-link primary" href="/expedientes/nuevo">{t("cases.new")}</a>
      </div>

      <div className="filters">
        <label className="wide-field">
          {t("common.search")}
          <input
            type="search"
            placeholder={t("cases.search")}
            value={q}
            onChange={(e) => reset(() => setQ(e.target.value))}
          />
        </label>
        <label>
          {t("cases.filter.type")}
          <select
            value={typeKey}
            onChange={(e) =>
              reset(() => {
                setTypeKey(e.target.value);
                setStage("");
                setAttrs({});
              })
            }
          >
            <option value="">{t("common.all")}</option>
            {types.map((type) => (
              <option key={type.id} value={type.key}>{type.name}</option>
            ))}
          </select>
        </label>
        <label>
          {t("cases.filter.status")}
          <select value={status} onChange={(e) => reset(() => setStatus(e.target.value))}>
            <option value="">{t("common.all")}</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>{tEnum("status.case", value)}</option>
            ))}
          </select>
        </label>
        {definition?.stages && (
          <label>
            {t("cases.filter.stage")}
            <select value={stage} onChange={(e) => reset(() => setStage(e.target.value))}>
              <option value="">{t("common.all")}</option>
              {definition.stages.map((item) => (
                <option key={item.key} value={item.key}>{item.name}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          {t("cases.filter.dueBefore")}
          <input type="date" value={dueBefore} onChange={(e) => reset(() => setDueBefore(e.target.value))} />
        </label>
        {filterable.map((field) => (
          <FieldInput
            key={field.key}
            spec={field}
            label={NUMERIC.includes(field.type) ? t("cases.filter.min", { label: field.label }) : field.label}
            value={attrs[field.key] ?? ""}
            onChange={(value) => reset(() => setAttrs({ ...attrs, [field.key]: value }))}
          />
        ))}
        <label className="checkbox">
          <input type="checkbox" checked={mine} onChange={(e) => reset(() => setMine(e.target.checked))} />
          {t("cases.filter.mine")}
        </label>
      </div>

      {error && <Alert>{error}</Alert>}
      {items === null ? (
        <p>{t("common.loading")}</p>
      ) : items.length === 0 ? (
        <p className="muted">{t("common.noResults")}</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>{t("cases.col.folio")}</th>
              <th>{t("cases.col.title")}</th>
              <th>{t("cases.col.titular")}</th>
              <th>{t("cases.col.manager")}</th>
              <th>{t("cases.col.progress")}</th>
              <th>{t("cases.col.due")}</th>
              <th>{t("cases.col.status")}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td><a href={`/expediente?id=${item.id}`}><strong>{item.folio}</strong></a></td>
                <td>
                  {item.title}
                  <div className="muted">{item.case_type_name}</div>
                </td>
                <td>{item.titular ?? "—"}</td>
                <td>{item.manager_name}</td>
                <td className="progress-cell">
                  <ProgressBar percent={Number(item.progress)} />
                  <span className="muted">{Math.round(Number(item.progress))}%</span>
                </td>
                <td>{dateOnly(item.due_at)}</td>
                <td><StatusBadge scope="status.case" value={item.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {total > PAGE && (
        <p className="actions">
          <button type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>
            {t("common.previous")}
          </button>
          <span className="muted">
            {t("common.page", { from: offset + 1, to: Math.min(offset + PAGE, total), total })}
          </span>
          <button type="button" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>
            {t("common.next")}
          </button>
        </p>
      )}
    </section>
  );
}
