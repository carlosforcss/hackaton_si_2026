import { t, type MessageKey } from "../../i18n";
import { Dialog, Kbd } from "../ui";
import { useIsMac } from "./useSession";

type Row = { keys: string[]; label: MessageKey };

const REVIEW: Row[] = [
  { keys: ["J", "K"], label: "shell.shortcuts.move" },
  { keys: ["A"], label: "shell.shortcuts.approve" },
  { keys: ["R"], label: "shell.shortcuts.reject" },
];

function Rows({ rows }: { rows: Row[] }) {
  return (
    <ul className="shortcut-list">
      {rows.map((row) => (
        <li key={row.label} className="shortcut-row">
          <span>{t(row.label)}</span>
          <span className="row">
            {row.keys.map((key) => (
              <Kbd key={key}>{key}</Kbd>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const mac = useIsMac();
  const general: Row[] = [
    { keys: [t(mac ? "shell.search.shortcutMac" : "shell.search.shortcutOther")], label: "shell.shortcuts.palette" },
    { keys: ["?"], label: "shell.shortcuts.help" },
  ];
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t("shell.shortcuts.title")}>
      <div className="stack-4">
        <section className="stack-2">
          <h3 className="t-h3">{t("shell.shortcuts.general")}</h3>
          <Rows rows={general} />
        </section>
        <section className="stack-2">
          <h3 className="t-h3">{t("shell.shortcuts.review")}</h3>
          <Rows rows={REVIEW} />
        </section>
      </div>
    </Dialog>
  );
}
