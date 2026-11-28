import { MoreHorizontal, Plus, Search, Settings, Trash2 } from "lucide-react";
import { useState } from "react";
import { t, tEnum } from "../../i18n";
import { toast } from "../../lib/toast";
import { seedPeople } from "../../mocks/seed";
import { DIAS_FROM, SYSTEM_CASE_ROWS, type SystemCaseRow } from "../../mocks/systemSample";
import {
  Avatar,
  Button,
  Check,
  Chip,
  Combobox,
  DefinitionList,
  Dialog,
  EmptyState,
  Field,
  Icon,
  IconButton,
  Identifier,
  Input,
  Kbd,
  MockNotice,
  Popover,
  RelativeTime,
  SegmentedControl,
  Select,
  Sheet,
  Skeleton,
  StatusBadge,
  Stepper,
  Table,
  Tabs,
  Textarea,
  Tooltip,
  type TableColumn,
} from "../ui";
import type { StatusKind } from "../ui/StatusBadge";
import { DiasHabiles } from "../moments/DiasHabiles";
import { Block, Matrix, Section, Specimen } from "./Specimen";

// ── Buttons ───────────────────────────────────────────────────────────────

const BUTTON_STATES = ["default", "hover", "active", "focus", "disabled", "loading"] as const;
type ButtonState = (typeof BUTTON_STATES)[number];
const BUTTON_VARIANTS = ["primary", "secondary", "ghost", "danger", "link"] as const;

function stateProps(state: ButtonState): { className?: string; disabled?: boolean; loading?: boolean } {
  switch (state) {
    case "hover":
      return { className: "force-hover" };
    case "active":
      return { className: "force-active" };
    case "focus":
      return { className: "force-focus" };
    case "disabled":
      return { disabled: true };
    case "loading":
      return { loading: true };
    default:
      return {};
  }
}

export function ButtonsSection() {
  return (
    <Section id="buttons">
      <Block title={t("system.buttons.variants")} note={t("system.buttons.variantsNote")}>
        <Matrix
          columns={BUTTON_STATES.map((state) => tEnum("system.state", state))}
          rows={BUTTON_VARIANTS.map((variant) => ({
            label: tEnum("system.buttonVariant", variant),
            cells: BUTTON_STATES.map((state) => (
              <Button key={state} variant={variant} icon={variant === "link" ? undefined : Plus} {...stateProps(state)}>
                {t("system.buttons.sample")}
              </Button>
            )),
          }))}
        />
      </Block>
      <Block title={t("system.buttons.sizes")}>
        <div className="sys-card row-wrap sys-pad">
          <Button variant="primary" size="compact">{t("system.buttons.sample")}</Button>
          <Button variant="primary" size="default">{t("system.buttons.sample")}</Button>
          <Button variant="primary" size="large">{t("system.buttons.sample")}</Button>
          <Button variant="secondary" size="compact">{t("system.buttons.sample")}</Button>
          <Button variant="secondary" size="default">{t("system.buttons.sample")}</Button>
          <Button variant="secondary" size="large">{t("system.buttons.sample")}</Button>
        </div>
      </Block>
      <Block title={t("system.buttons.icons")} note={t("system.buttons.iconsNote")}>
        <div className="sys-card row-wrap sys-pad">
          <IconButton icon={Settings} label={t("system.buttons.iconLabel")} size="compact" />
          <IconButton icon={Settings} label={t("system.buttons.iconLabel")} />
          <IconButton icon={Settings} label={t("system.buttons.iconLabel")} variant="secondary" />
          <IconButton icon={Search} label={t("system.buttons.iconLabel")} className="force-focus" />
          <IconButton icon={Trash2} label={t("system.buttons.iconLabel")} disabled />
          <Button variant="link" href="#buttons">{t("system.buttons.anchor")}</Button>
        </div>
      </Block>
    </Section>
  );
}

// ── Fields ────────────────────────────────────────────────────────────────

export function FieldsSection() {
  const [person, setPerson] = useState(String(seedPeople.ana.id));
  const [checked, setChecked] = useState(true);
  const personOptions = Object.values(seedPeople).map((p) => ({ value: String(p.id), label: p.full_name }));
  return (
    <Section id="fields">
      <Block title={t("system.fields.input")} note={t("system.fields.inputNote")}>
        <div className="sys-grid">
          <Specimen label={tEnum("system.state", "default")}>
            <Field label={t("system.fields.label")}>{(c) => <Input {...c} placeholder={t("system.fields.placeholder")} />}</Field>
          </Specimen>
          <Specimen label={tEnum("system.state", "hover")}>
            <Field label={t("system.fields.label")}>{(c) => <Input {...c} className="force-hover" placeholder={t("system.fields.placeholder")} />}</Field>
          </Specimen>
          <Specimen label={tEnum("system.state", "focus")}>
            <Field label={t("system.fields.label")}>{(c) => <Input {...c} className="force-focus" placeholder={t("system.fields.placeholder")} />}</Field>
          </Specimen>
          <Specimen label={tEnum("system.state", "filled")}>
            <Field label={t("system.fields.label")}>{(c) => <Input {...c} defaultValue={t("system.fields.value")} />}</Field>
          </Specimen>
          <Specimen label={tEnum("system.state", "disabled")}>
            <Field label={t("system.fields.label")}>{(c) => <Input {...c} defaultValue={t("system.fields.value")} disabled />}</Field>
          </Specimen>
          <Specimen label={tEnum("system.state", "error")}>
            <Field label={t("system.fields.label")} error={t("system.fields.error")}>
              {(c) => <Input {...c} defaultValue={t("system.fields.wrong")} />}
            </Field>
          </Specimen>
        </div>
      </Block>
      <Block title={t("system.fields.anatomy")}>
        <div className="sys-grid">
          <Specimen label={t("system.fields.required")}>
            <Field label={t("system.fields.label")} helper={t("system.fields.helper")}>{(c) => <Input {...c} />}</Field>
          </Specimen>
          <Specimen label={t("system.fields.optional")}>
            <Field label={t("system.fields.label")} required={false}>{(c) => <Input {...c} />}</Field>
          </Specimen>
          <Specimen label={t("system.fields.textarea")}>
            <Field label={t("system.fields.note")} required={false}>{(c) => <Textarea {...c} />}</Field>
          </Specimen>
          <Specimen label={t("system.fields.select")}>
            <Field label={t("system.fields.type")}>
              {(c) => (
                <Select {...c} defaultValue="legal_entity">
                  <option value="individual">{t("system.fields.optionIndividual")}</option>
                  <option value="legal_entity">{t("system.fields.optionLegal")}</option>
                </Select>
              )}
            </Field>
          </Specimen>
          <Specimen label={t("system.fields.selectError")}>
            <Field label={t("system.fields.type")} error={t("system.fields.selectErrorText")}>
              {(c) => (
                <Select {...c} defaultValue="">
                  <option value="">{t("system.fields.choose")}</option>
                  <option value="individual">{t("system.fields.optionIndividual")}</option>
                </Select>
              )}
            </Field>
          </Specimen>
          <Specimen label={t("system.fields.combobox")}>
            <Field label={t("system.fields.person")}>
              {(c) => <Combobox {...c} value={person} onValueChange={setPerson} options={personOptions} placeholder={t("system.fields.choose")} />}
            </Field>
          </Specimen>
        </div>
      </Block>
      <Block title={t("system.fields.checks")}>
        <div className="sys-grid">
          <Specimen label={tEnum("system.state", "default")}>
            <Check label={t("system.fields.checkLabel")} />
          </Specimen>
          <Specimen label={tEnum("system.state", "checked")}>
            <Check label={t("system.fields.checkLabel")} checked={checked} onChange={(event) => setChecked(event.target.checked)} />
          </Specimen>
          <Specimen label={tEnum("system.state", "disabled")}>
            <Check label={t("system.fields.checkLabel")} disabled />
          </Specimen>
          <Specimen label={t("system.fields.radio")}>
            <div className="stack-2">
              <Check type="radio" name="sys-radio" label={t("system.fields.radioA")} defaultChecked />
              <Check type="radio" name="sys-radio" label={t("system.fields.radioB")} />
            </div>
          </Specimen>
        </div>
      </Block>
    </Section>
  );
}

// ── Status and chips ──────────────────────────────────────────────────────

const STATUS_VALUES: Record<StatusKind, string[]> = {
  step: ["blocked", "ready", "in_progress", "in_review", "changes_requested", "completed", "skipped", "cancelled"],
  document: ["pending", "in_review", "valid", "rejected", "expired", "waived"],
  value: ["suggested", "confirmed", "rejected", "superseded"],
  case: ["draft", "open", "on_hold", "completed", "cancelled", "rejected"],
  flow: ["draft", "published", "archived"],
};
const TONES = ["neutral", "brand", "success", "warning", "danger"] as const;

export function StatusSection() {
  return (
    <Section id="status">
      {(Object.keys(STATUS_VALUES) as StatusKind[]).map((kind) => (
        <Block key={kind} title={tEnum("system.statusKind", kind)}>
          <div className="sys-card row-wrap sys-pad">
            {STATUS_VALUES[kind].map((value) => (
              <StatusBadge key={value} kind={kind} value={value} />
            ))}
          </div>
        </Block>
      ))}
      <Block title={t("system.status.tones")} note={t("system.status.tonesNote")}>
        <div className="sys-card row-wrap sys-pad">
          {TONES.map((tone) => (
            <StatusBadge key={tone} kind="case" value="open" tone={tone} label={tEnum("system.tone", tone)} />
          ))}
          <StatusBadge kind="flow" value="draft" tone="neutral" label={t("common.comingSoon")} />
        </div>
      </Block>
      <Block title={t("system.status.chips")}>
        <div className="sys-card row-wrap sys-pad">
          <Chip>{t("system.status.chipA")}</Chip>
          <Chip>{t("system.status.chipB")}</Chip>
          <Chip>{tEnum("stepcard.role", "analista")}</Chip>
        </div>
      </Block>
    </Section>
  );
}

// ── Identifiers, definition list and small pieces ─────────────────────────

const SAMPLE_HASH = "e231bcad768025853abb8e18fac3dbc633c5101e8feeabdccaae8b6b69ae357c";

export function IdentifiersSection() {
  const [now] = useState(() => Date.now());
  const items = [
    { label: t("system.def.folio"), value: <Identifier value="CPY-2026-000001" />, mono: false },
    { label: t("system.def.holder"), value: seedPeople.ana.full_name },
    { label: t("system.def.rfc"), value: "TNO150301AB1", mono: true },
    { label: t("system.def.opened"), value: t("system.def.openedValue") },
  ];
  return (
    <Section id="identifiers">
      <Block title={t("system.identifiers.identifier")} note={t("system.identifiers.identifierNote")}>
        <div className="sys-card row-wrap sys-pad">
          <Specimen label={t("system.identifiers.folio")}>
            <Identifier value="CPY-2026-000001" />
          </Specimen>
          <Specimen label={t("system.identifiers.rfc")}>
            <Identifier value="TNO150301AB1" />
          </Specimen>
          <Specimen label={t("system.identifiers.hash")}>
            <Identifier value={SAMPLE_HASH} hash />
          </Specimen>
        </div>
      </Block>
      <Block title={t("system.identifiers.deflist")} note={t("system.identifiers.deflistNote")}>
        <div className="sys-stack">
          <Specimen label={t("system.identifiers.columns", { n: 4 })}>
            <DefinitionList items={items} columns={4} />
          </Specimen>
          <Specimen label={t("system.identifiers.columns", { n: 2 })}>
            <DefinitionList items={items} columns={2} />
          </Specimen>
          <Specimen label={t("system.identifiers.columns", { n: 1 })}>
            <DefinitionList items={items} columns={1} />
          </Specimen>
        </div>
      </Block>
      <Block title={t("system.identifiers.small")}>
        <div className="sys-grid">
          <Specimen label={t("system.identifiers.avatar")}>
            <div className="row-wrap">
              {[24, 28, 32, 40].map((size) => (
                <Avatar key={size} name={seedPeople.luis.full_name} size={size} />
              ))}
            </div>
          </Specimen>
          <Specimen label={t("system.identifiers.kbd")}>
            <div className="row-wrap">
              <Kbd>⌘</Kbd>
              <Kbd>K</Kbd>
              <Kbd>J</Kbd>
              <Kbd>?</Kbd>
            </div>
          </Specimen>
          <Specimen label={t("system.identifiers.icon")}>
            <div className="row-wrap">
              <Icon icon={Search} size={16} label={t("system.buttons.iconLabel")} />
              <Icon icon={Search} size={20} label={t("system.buttons.iconLabel")} />
            </div>
          </Specimen>
          <Specimen label={t("system.identifiers.relative")}>
            <div className="stack-2">
              <RelativeTime value={now - 30_000} />
              <RelativeTime value={now - 3 * 60_000} />
              <RelativeTime value={now - 5 * 3_600_000} />
              <RelativeTime value={now - 2 * 86_400_000} />
              <RelativeTime value={null} />
            </div>
          </Specimen>
        </div>
      </Block>
    </Section>
  );
}

// ── Table ─────────────────────────────────────────────────────────────────

export function TableSection() {
  const columns: TableColumn<SystemCaseRow>[] = [
    { key: "folio", header: t("system.table.folio"), width: "160px", mobile: "identifier", cell: (row) => <Identifier value={row.folio} /> },
    { key: "title", header: t("system.table.title"), width: "minmax(0, 2fr)", mobile: "primary", cell: (row) => row.title },
    { key: "titular", header: t("system.table.titular"), cell: (row) => <span className="ink-2">{row.titular}</span> },
    { key: "status", header: t("system.table.status"), width: "140px", mobile: "status", cell: (row) => <StatusBadge kind="case" value={row.status} /> },
    {
      key: "due",
      header: t("system.table.due"),
      width: "minmax(0, 1.4fr)",
      cell: (row) => (row.status === "completed" ? <span className="ink-3">{t("common.dash")}</span> : <DiasHabiles due={row.due} from={DIAS_FROM} />),
    },
  ];
  return (
    <Section id="table">
      <Block title={t("system.table.populated")} note={t("system.table.populatedNote")}>
        <Table
          rows={SYSTEM_CASE_ROWS}
          columns={columns}
          getRowId={(row) => row.id}
          label={t("system.table.label")}
          keyboardNav
          onRowClick={(row) => toast({ title: t("system.table.opened", { folio: row.folio }) })}
          rowActions={() => <IconButton icon={MoreHorizontal} label={t("common.more")} size="compact" />}
        />
      </Block>
      <div className="sys-grid sys-grid-2">
        <Block title={t("system.table.loading")}>
          <Table rows={[]} columns={columns.slice(0, 3)} getRowId={(row) => row.id} label={t("system.table.label")} loading />
        </Block>
        <Block title={t("system.table.empty")}>
          <Table
            rows={[]}
            columns={columns.slice(0, 3)}
            getRowId={(row) => row.id}
            label={t("system.table.label")}
            empty={<EmptyState title={t("system.table.emptyText")} action={<Button variant="secondary" icon={Plus}>{t("system.table.emptyAction")}</Button>} />}
          />
        </Block>
      </div>
    </Section>
  );
}

// ── Navigation ────────────────────────────────────────────────────────────

const TAB_KEYS = ["steps", "documents", "data", "log"] as const;
const STEPPER_KEYS = ["organization", "types", "team", "flow", "summary"] as const;

export function NavigationSection() {
  const [tab, setTab] = useState<string>("steps");
  const [step, setStep] = useState<string>("types");
  const [segment, setSegment] = useState<"light" | "dark" | "system">("light");
  return (
    <Section id="navigation">
      <Block title={t("system.nav.tabs")} note={t("system.nav.tabsNote")}>
        <div className="sys-card sys-pad">
          <Tabs
            label={t("system.nav.tabsLabel")}
            value={tab}
            onValueChange={setTab}
            items={TAB_KEYS.map((key) => ({
              value: key,
              label: tEnum("moments.presence.section", key),
              count: key === "documents" ? 8 : undefined,
              content: <p className="t-ui ink-2">{t("system.nav.tabContent", { name: tEnum("moments.presence.section", key) })}</p>,
            }))}
          />
        </div>
      </Block>
      <Block title={t("system.nav.stepper")} note={t("system.nav.stepperNote")}>
        <div className="sys-card sys-pad">
          <Stepper
            label={t("system.nav.stepperLabel")}
            current={step}
            reached={2}
            onSelect={setStep}
            steps={STEPPER_KEYS.map((key) => ({ key, label: tEnum("system.stepper", key) }))}
          />
        </div>
      </Block>
      <Block title={t("system.nav.segmented")}>
        <div className="sys-card row-wrap sys-pad">
          <Specimen label={tEnum("system.state", "default")}>
            <SegmentedControl
              label={t("system.nav.segmentedLabel")}
              value={segment}
              onValueChange={setSegment}
              options={(["light", "dark", "system"] as const).map((value) => ({ value, label: tEnum("system.theme", value) }))}
            />
          </Specimen>
          <Specimen label={tEnum("system.state", "disabled")}>
            <SegmentedControl
              label={t("system.nav.segmentedLabel")}
              value={segment}
              onValueChange={setSegment}
              disabled
              options={(["light", "dark", "system"] as const).map((value) => ({ value, label: tEnum("system.theme", value) }))}
            />
          </Specimen>
        </div>
      </Block>
    </Section>
  );
}

// ── Overlays ──────────────────────────────────────────────────────────────

export function OverlaysSection() {
  const [sheet, setSheet] = useState<480 | 640 | null>(null);
  const [dialog, setDialog] = useState(false);
  const [popover, setPopover] = useState(false);
  return (
    <Section id="overlays">
      <Block title={t("system.overlays.sheets")} note={t("system.overlays.sheetsNote")}>
        <div className="sys-card row-wrap sys-pad">
          <Button variant="secondary" onClick={() => setSheet(480)}>{t("system.overlays.sheet480")}</Button>
          <Button variant="secondary" onClick={() => setSheet(640)}>{t("system.overlays.sheet640")}</Button>
        </div>
      </Block>
      <Block title={t("system.overlays.dialog")} note={t("system.overlays.dialogNote")}>
        <div className="sys-card row-wrap sys-pad">
          <Button variant="danger" icon={Trash2} onClick={() => setDialog(true)}>{t("system.overlays.dialogOpen")}</Button>
        </div>
      </Block>
      <Block title={t("system.overlays.light")} note={t("system.overlays.lightNote")}>
        <div className="sys-card row-wrap sys-pad">
          <Popover
            open={popover}
            onOpenChange={setPopover}
            align="start"
            width={280}
            trigger={<Button variant="secondary">{t("system.overlays.popover")}</Button>}
          >
            <div className="stack-2">
              <p className="t-h3">{t("system.overlays.popoverTitle")}</p>
              <p className="t-small ink-2">{t("system.overlays.popoverBody")}</p>
            </div>
          </Popover>
          <Tooltip content={t("system.overlays.tooltipText")}>
            <Button variant="secondary">{t("system.overlays.tooltip")}</Button>
          </Tooltip>
          <Button variant="secondary" onClick={() => toast({ title: t("system.overlays.toastTitle") })}>{t("system.overlays.toast")}</Button>
          <Button variant="secondary" onClick={() => toast({ title: t("system.overlays.toastUndoTitle"), undo: () => toast({ title: t("system.overlays.toastUndone") }) })}>
            {t("system.overlays.toastUndo")}
          </Button>
        </div>
      </Block>

      <Sheet
        open={sheet !== null}
        onOpenChange={(open) => !open && setSheet(null)}
        width={sheet ?? 480}
        title={t("system.overlays.sheetTitle")}
        description={t("system.overlays.sheetDescription")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setSheet(null)}>{t("common.cancel")}</Button>
            <Button variant="primary" onClick={() => setSheet(null)}>{t("common.save")}</Button>
          </>
        }
      >
        <div className="stack-4">
          <Field label={t("system.fields.label")}>{(c) => <Input {...c} />}</Field>
          <Field label={t("system.fields.note")} required={false}>{(c) => <Textarea {...c} />}</Field>
        </div>
      </Sheet>
      <Dialog
        open={dialog}
        onOpenChange={setDialog}
        title={t("system.overlays.dialogTitle")}
        description={t("system.overlays.dialogDescription")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(false)}>{t("common.cancel")}</Button>
            <Button variant="danger" onClick={() => setDialog(false)}>{t("common.delete")}</Button>
          </>
        }
      />
    </Section>
  );
}

// ── Feedback ──────────────────────────────────────────────────────────────

export function FeedbackSection() {
  return (
    <Section id="feedback">
      <div className="sys-grid sys-grid-2">
        <Block title={t("system.feedback.empty")} note={t("system.feedback.emptyNote")}>
          <div className="sys-card">
            <EmptyState
              title={t("system.feedback.emptyText")}
              action={<Button variant="primary" icon={Plus}>{t("system.feedback.emptyAction")}</Button>}
              secondary={<Button variant="ghost">{t("system.feedback.emptySecondary")}</Button>}
            />
          </div>
        </Block>
        <Block title={t("system.feedback.skeleton")} note={t("system.feedback.skeletonNote")}>
          <div className="sys-card sys-pad stack-4">
            <Skeleton width="40%" height={28} />
            <Skeleton rows={3} height={16} />
            <Skeleton width={120} height={36} />
          </div>
        </Block>
      </div>
      <Block title={t("system.feedback.mock")} note={t("system.feedback.mockNote")}>
        <div className="sys-card sys-pad">
          <MockNotice />
        </div>
      </Block>
    </Section>
  );
}
