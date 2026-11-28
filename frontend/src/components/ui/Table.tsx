import { flexRender, getCoreRowModel, useReactTable, type ColumnDef } from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { t } from "../../i18n";
import { Skeleton } from "./Skeleton";

export type TableColumn<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** CSS grid track, default `1fr`. */
  width?: string;
  align?: "right";
  /** Role of the column in the stacked (<768 px) layout; `hide` drops it. Default `hide`. */
  mobile?: "primary" | "identifier" | "status" | "hide";
};

type Props<T> = {
  rows: T[];
  columns: TableColumn<T>[];
  getRowId: (row: T) => string;
  /** Accessible name of the table. */
  label: string;
  onRowClick?: (row: T) => void;
  /** Hover/focus actions at the right edge. */
  rowActions?: (row: T) => ReactNode;
  loading?: boolean;
  empty?: ReactNode;
  /** `J`/`K` move focus between rows while focus is inside the table. */
  keyboardNav?: boolean;
  /** Adds a CSS class to a row (e.g. group separators). */
  rowClassName?: (row: T) => string | undefined;
};

const VIRTUALIZE_AFTER = 100;

/** Records table: sticky header on --surface-sunken, horizontal rules only, whole row clickable. */
export function Table<T>({ rows, columns, getRowId, label, onRowClick, rowActions, loading, empty, keyboardNav, rowClassName }: Props<T>) {
  const defs: ColumnDef<T>[] = columns.map((column) => ({
    id: column.key,
    header: column.header,
    cell: (info) => column.cell(info.row.original),
  }));
  const model = useReactTable({ data: rows, columns: defs, getCoreRowModel: getCoreRowModel(), getRowId });
  const body = model.getRowModel().rows;
  const scrollRef = useRef<HTMLDivElement>(null);
  const virtual = body.length > VIRTUALIZE_AFTER;
  const virtualizer = useVirtualizer({
    count: body.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 44,
    overscan: 12,
    enabled: virtual,
  });

  const template = [...columns.map((column) => column.width ?? "minmax(0, 1fr)"), ...(rowActions ? ["auto"] : [])].join(" ");

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!keyboardNav || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea, select, [contenteditable]")) return;
    const key = event.key.toLowerCase();
    if (key !== "j" && key !== "k") return;
    const rowEls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[data-row]"));
    const index = rowEls.indexOf(target.closest("[data-row]") as HTMLElement);
    const next = rowEls[Math.min(rowEls.length - 1, Math.max(0, index + (key === "j" ? 1 : -1)))];
    if (next) {
      event.preventDefault();
      next.focus();
    }
  }

  function renderRow(row: (typeof body)[number], style?: React.CSSProperties) {
    const original = row.original;
    const clickable = Boolean(onRowClick);
    return (
      <div
        key={row.id}
        role="row"
        data-row=""
        data-row-id={row.id}
        className={`tbl-row ${clickable ? "tbl-row-click" : ""} ${rowClassName?.(original) ?? ""}`}
        style={{ gridTemplateColumns: template, ...style }}
        tabIndex={clickable ? 0 : undefined}
        onClick={clickable ? () => onRowClick?.(original) : undefined}
        onKeyDown={
          clickable
            ? (event) => {
                if (event.key === "Enter" && event.target === event.currentTarget) onRowClick?.(original);
              }
            : undefined
        }
      >
        {columns.map((column) => (
          <div
            key={column.key}
            role="cell"
            className={`tbl-cell tbl-m-${column.mobile ?? "hide"}`}
            style={column.align === "right" ? { textAlign: "right", justifyContent: "flex-end" } : undefined}
          >
            {column.cell(original)}
          </div>
        ))}
        {rowActions && (
          <div role="cell" className="tbl-actions" onClick={(event) => event.stopPropagation()}>
            {rowActions(original)}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="tbl" role="table" aria-label={label} onKeyDown={onKeyDown}>
      <div role="rowgroup" className="tbl-head">
        <div role="row" className="tbl-row tbl-header-row" style={{ gridTemplateColumns: template }}>
          {columns.map((column) => (
            <div
              key={column.key}
              role="columnheader"
              className="tbl-cell tbl-header t-small"
              style={column.align === "right" ? { justifyContent: "flex-end" } : undefined}
            >
              {column.header}
            </div>
          ))}
          {rowActions && <div role="columnheader" className="tbl-actions" aria-hidden="true" />}
        </div>
      </div>
      <div role="rowgroup" ref={scrollRef} className={virtual ? "tbl-body tbl-virtual" : "tbl-body"}>
        {loading ? (
          <div className="tbl-loading">
            <Skeleton rows={5} height={20} />
          </div>
        ) : body.length === 0 ? (
          <div className="tbl-empty">{empty ?? <p className="ink-3">{t("table.empty")}</p>}</div>
        ) : virtual ? (
          <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
            {virtualizer.getVirtualItems().map((item) =>
              renderRow(body[item.index], { position: "absolute", top: 0, left: 0, right: 0, transform: `translateY(${item.start}px)` }),
            )}
          </div>
        ) : (
          body.map((row) => renderRow(row))
        )}
      </div>
    </div>
  );
}

export { flexRender };
