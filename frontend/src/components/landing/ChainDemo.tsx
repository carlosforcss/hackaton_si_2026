import { useEffect, useState } from "react";
import { t } from "../../i18n";
import { buildChain, verifyChain, type Chained } from "../../lib/chain";
import { formatDateTimeUi } from "../../lib/format";
import { CHAIN_DEMO_ALTERABLE_SEQ, CHAIN_DEMO_ROWS, type ChainDemoRow } from "../../mocks/chainDemo";
import { Button, Check, Identifier, StatusBadge } from "../ui";

type Verdict = { ok: true; events: number } | { ok: false; brokenAt: number };

const ORIGINAL_TEXT = CHAIN_DEMO_ROWS.find((row) => row.seq === CHAIN_DEMO_ALTERABLE_SEQ)?.text ?? "";

/** A real SHA-256 chain over eight bitácora rows; one row can be edited to watch verification fail at its number. */
export function ChainDemo() {
  const [chain, setChain] = useState<Chained<ChainDemoRow>[] | null>(null);
  const [altering, setAltering] = useState(false);
  const [edited, setEdited] = useState(ORIGINAL_TEXT);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    void buildChain(CHAIN_DEMO_ROWS).then((rows) => current && setChain(rows));
    return () => {
      current = false;
    };
  }, []);

  function toggle(on: boolean) {
    setAltering(on);
    setEdited(ORIGINAL_TEXT);
    setVerdict(null);
  }

  async function verify() {
    if (!chain) return;
    setBusy(true);
    const rows = chain.map((row) => (altering && row.seq === CHAIN_DEMO_ALTERABLE_SEQ ? { ...row, text: edited } : row));
    const result = await verifyChain(rows);
    setVerdict(result.ok ? { ok: true, events: rows.length } : { ok: false, brokenAt: result.brokenAt ?? 0 });
    setBusy(false);
  }

  const brokenAt = verdict && !verdict.ok ? verdict.brokenAt : null;

  return (
    <div className="chain-demo stack-4">
      <div className="chain-demo__scroll">
        <table className="chain-table">
          <caption className="visually-hidden">{t("landing.trace.tableLabel")}</caption>
          <thead>
            <tr>
              <th scope="col">{t("landing.trace.col.seq")}</th>
              <th scope="col">{t("landing.trace.col.date")}</th>
              <th scope="col">{t("landing.trace.col.actor")}</th>
              <th scope="col">{t("landing.trace.col.event")}</th>
              <th scope="col">{t("landing.trace.col.hash")}</th>
            </tr>
          </thead>
          <tbody>
            {CHAIN_DEMO_ROWS.map((row, index) => {
              const hashed = chain?.[index];
              const editable = altering && row.seq === CHAIN_DEMO_ALTERABLE_SEQ;
              return (
                <tr key={row.seq} data-broken={row.seq === brokenAt || undefined} data-editable={editable || undefined}>
                  <td className="num">{row.seq}</td>
                  <td className="num">{formatDateTimeUi(row.occurred_at)}</td>
                  <td>{row.actor}</td>
                  <td>
                    {editable ? (
                      <input
                        className="control chain-table__input"
                        value={edited}
                        aria-label={t("landing.trace.editLabel", { n: row.seq })}
                        onChange={(event) => {
                          setEdited(event.target.value);
                          setVerdict(null);
                        }}
                      />
                    ) : (
                      row.text
                    )}
                  </td>
                  <td>{hashed ? <Identifier value={hashed.hash} hash /> : <span className="ink-3">{t("common.dash")}</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="chain-demo__actions">
        <Button variant="secondary" onClick={() => void verify()} loading={busy} disabled={!chain}>
          {t("landing.trace.verify")}
        </Button>
        <Check label={t("landing.trace.alter")} checked={altering} onChange={(event) => toggle(event.target.checked)} />
      </div>

      {altering && !verdict && <p className="t-small ink-2">{t("landing.trace.alterHint", { n: CHAIN_DEMO_ALTERABLE_SEQ })}</p>}

      <div className="chain-demo__verdict" aria-live="polite">
        {verdict && (
          <StatusBadge
            kind="value"
            value={verdict.ok ? "confirmed" : "rejected"}
            tone={verdict.ok ? "success" : "danger"}
            label={verdict.ok ? t("landing.trace.ok", { n: verdict.events }) : t("landing.trace.broken", { n: verdict.brokenAt })}
          />
        )}
      </div>
    </div>
  );
}
