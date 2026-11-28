import { useEffect, useState } from "react";
import { t, tEnum } from "../i18n";
import { fetchInbox, type InboxItem } from "../lib/cases";
import { dateOnly } from "../lib/format";
import { Alert, StatusBadge } from "./common";
import { errorText } from "./errorMessage";

export default function Inbox() {
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchInbox().then(setItems).catch((err) => setError(errorText(err)));
  }, []);

  if (error) return <Alert>{error}</Alert>;
  if (items === null) return <p>{t("common.loading")}</p>;

  return (
    <section>
      <h2>{t("inbox.title")}</h2>
      {items.length === 0 ? (
        <p className="muted">{t("inbox.empty")}</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>{t("inbox.col.case")}</th>
              <th>{t("inbox.col.step")}</th>
              <th>{t("inbox.col.status")}</th>
              <th>{t("inbox.col.due")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.step_id}>
                <td>
                  <strong>{item.folio}</strong>
                  <div className="muted">{item.titular ?? item.title}</div>
                </td>
                <td>{item.step_name}</td>
                <td><StatusBadge scope="status.step" value={item.status} /></td>
                <td>
                  <span className={`due due-${item.due_state}`}>{tEnum("inbox.due", item.due_state)}</span>
                  {item.due_at && <div className="muted">{dateOnly(item.due_at)}</div>}
                </td>
                <td>
                  <a className="button-link" href={`/expediente?id=${item.case_id}`}>
                    {t(item.action === "review" ? "inbox.review" : "inbox.execute")}
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
