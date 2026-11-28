import { useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { t, type MessageKey } from "../../i18n";
import { fetchCaseTypes, fetchCases } from "../../lib/cases";
import { useMe } from "../../lib/useMe";
import { fetchUsers } from "../../lib/users";
import { useInvitations } from "../../mocks/invitations";
import { useProgress } from "../../mocks/onboarding";
import { Button, Icon, Skeleton } from "../ui";

export type SetupItem = { key: "publish" | "invite" | "openCase"; done: boolean; href: string };

export type SetupProgress = {
  /** True while any of the three source queries has not answered yet. */
  isLoading: boolean;
  /** True when any source query failed, so completion cannot be computed. */
  isError: boolean;
  items: SetupItem[];
  doneCount: number;
  complete: boolean;
};

/**
 * "Configuración inicial" progress, computed from real data: a published flow exists, the team has more than one
 * user (or a pending team invitation exists in the mock layer), and at least one expediente exists.
 */
export function useSetupProgress(): SetupProgress {
  const me = useMe();
  const progress = useProgress(me.data?.id);
  const invitations = useInvitations();
  const caseTypes = useQuery({ queryKey: ["case-types"], queryFn: fetchCaseTypes });
  const users = useQuery({ queryKey: ["users"], queryFn: fetchUsers });
  const cases = useQuery({ queryKey: ["cases", "setup-total"], queryFn: () => fetchCases(new URLSearchParams({ limit: "1" })) });

  const published = (caseTypes.data ?? []).some((type) => type.current_version !== null);
  const invited = (users.data?.length ?? 0) > 1 || invitations.some((item) => item.kind === "team");
  const hasCase = (cases.data?.total ?? 0) > 0;

  const items: SetupItem[] = [
    { key: "publish", done: published, href: progress.flowId ? `/flujos/${progress.flowId}` : "/flujos" },
    { key: "invite", done: invited, href: "/equipo" },
    { key: "openCase", done: hasCase, href: "/expedientes?nuevo=1" },
  ];
  const doneCount = items.filter((item) => item.done).length;
  const queries = [caseTypes, users, cases];
  return {
    isLoading: queries.some((query) => query.isPending),
    isError: queries.some((query) => query.isError),
    items,
    doneCount,
    complete: doneCount === items.length,
  };
}

/** Checklist card for the top of Pendientes. Renders nothing once complete or when progress cannot be computed. */
export function SetupChecklist() {
  const setup = useSetupProgress();
  if (setup.isLoading) {
    return (
      <div role="status" aria-label={t("setup.loading")}>
        <Skeleton height={176} />
      </div>
    );
  }
  if (setup.isError || setup.complete) return null;
  return (
    <section className="setup" aria-labelledby="setup-title">
      <header className="setup-head">
        <div>
          <h2 id="setup-title" className="t-h3">
            {t("setup.title")}
          </h2>
          <p className="ink-2">{t("setup.description")}</p>
        </div>
        <span className="num ink-2">{t("setup.progress", { done: setup.doneCount, total: setup.items.length })}</span>
      </header>
      <ul>
        {setup.items.map((item) => (
          <li key={item.key} className="setup-item" data-done={item.done}>
            <span className="setup-mark" aria-hidden="true">
              {item.done && <Icon icon={Check} />}
            </span>
            <span className="setup-label">{t(`setup.${item.key}` as MessageKey)}</span>
            {item.done ? (
              <span className="ink-3">{t("setup.done")}</span>
            ) : (
              <Button size="compact" href={item.href}>
                {t("setup.go")}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
