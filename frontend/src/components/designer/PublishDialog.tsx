import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { t } from "../../i18n";
import { ApiRequestError } from "../../lib/api";
import { fetchCases, fetchCaseTypes } from "../../lib/cases";
import { normalizeDefinition, type FlowDefinition } from "../../lib/definition";
import { diffCount, diffDefinitions, type CollectionDiff } from "../../lib/definitionDiff";
import { publishVersion, saveDraft, type VersionDetail } from "../../lib/flows";
import { toast } from "../../lib/toast";
import { errorText } from "../errorMessage";
import { Button, Dialog, Field, Skeleton, Textarea } from "../ui";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  version: VersionDetail;
  definition: FlowDefinition;
  /** Writes pending autosave edits and resolves false when that failed. */
  flush: () => Promise<boolean>;
  onPublished: (published: { version: number }) => void;
  /** Server-side `definition.invalid`: the observations list takes over. */
  onInvalid: (errors: string[]) => void;
};

function DiffGroup<T extends { key: string; name?: string; label?: string }>({ title, diff }: { title: string; diff: CollectionDiff<T> }) {
  const name = (item: T) => item.name || item.label || item.key;
  const rows = [
    ...diff.added.map((item) => ({ id: `a-${item.key}`, kind: "added" as const, text: name(item) })),
    ...diff.modified.map((change) => ({ id: `m-${change.key}`, kind: "modified" as const, text: name(change.after) })),
    ...diff.removed.map((item) => ({ id: `r-${item.key}`, kind: "removed" as const, text: name(item) })),
  ];
  if (rows.length === 0) return null;
  return (
    <section className="stack-2">
      <h3 className="t-ui">{title}</h3>
      <ul className="publish-diff">
        {rows.map((row) => (
          <li key={row.id} className={`publish-diff-${row.kind}`}>
            <span className="publish-diff-kind">{t(`designer.publish.${row.kind}`)}</span>
            <span>{row.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The only non-destructive dialog: diff against the published version, required reason, then publish. */
export function PublishDialog({ open, onOpenChange, version, definition, flush, onPublished, onInvalid }: Props) {
  const [changelog, setChangelog] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const caseTypes = useQuery({ queryKey: ["case-types"], queryFn: fetchCaseTypes, enabled: open });
  const caseType = caseTypes.data?.find((item) => item.id === version.case_type_id);
  const published = caseType?.current_version ?? null;
  const openCasesQuery = useQuery({
    queryKey: ["cases", "open-count", version.key],
    queryFn: () => fetchCases(new URLSearchParams({ type: version.key, status: "open", limit: "1" })),
    enabled: open && published !== null,
  });

  const diff = useMemo(
    () => diffDefinitions(published ? normalizeDefinition(published.definition) : normalizeDefinition({}), definition),
    [published, definition],
  );
  const loading = caseTypes.isPending;
  const openCases = openCasesQuery.data?.total;

  async function confirm() {
    const note = changelog.trim();
    setTouched(true);
    if (!note) return;
    setBusy(true);
    setError(undefined);
    try {
      if (!(await flush())) throw new Error("save");
      await saveDraft(version.id, definition, note);
      const result = await publishVersion(version.id);
      toast({ title: t("designer.toast.published") });
      onPublished({ version: result.version });
      onOpenChange(false);
    } catch (failure) {
      const errors = failure instanceof ApiRequestError ? failure.details?.errors : undefined;
      if (failure instanceof ApiRequestError && failure.code === "definition.invalid" && Array.isArray(errors)) {
        onOpenChange(false);
        onInvalid(errors.filter((item): item is string => typeof item === "string"));
      } else {
        setError(failure instanceof ApiRequestError ? errorText(failure) : t("designer.publish.saveFailed"));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !busy && onOpenChange(next)}
      wide
      title={t("designer.publish.title")}
      description={published ? t("designer.publish.intro", { version: published.version }) : t("designer.publish.first")}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" onClick={() => void confirm()} loading={busy} disabled={loading}>
            {t("designer.publish.confirm")}
          </Button>
        </>
      }
    >
      <div className="stack-4">
        {loading ? (
          <Skeleton height={20} rows={3} />
        ) : diffCount(diff) === 0 ? (
          <p className="ink-2">{t("designer.publish.noChanges")}</p>
        ) : (
          <div className="stack-3 publish-diff-scroll">
            <DiffGroup title={t("designer.rail.steps")} diff={diff.steps} />
            <DiffGroup title={t("designer.rail.documents")} diff={diff.requirements} />
            <DiffGroup title={t("designer.rail.fields")} diff={diff.fields} />
          </div>
        )}
        <Field
          label={t("designer.publish.reason")}
          required
          helper={t("designer.publish.reasonHelp")}
          error={touched && !changelog.trim() ? t("designer.publish.reasonRequired") : undefined}
        >
          {(props) => <Textarea {...props} rows={3} value={changelog} disabled={busy} onChange={(event) => setChangelog(event.target.value)} />}
        </Field>
        {published && openCases !== undefined && openCases > 0 && (
          <p className="t-ui">
            {openCases === 1
              ? t("designer.publish.continuesOne", { version: published.version })
              : t("designer.publish.continues", { n: openCases, version: published.version })}
          </p>
        )}
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
