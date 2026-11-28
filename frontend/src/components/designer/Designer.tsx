import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { t, tEnum } from "../../i18n";
import { ApiRequestError } from "../../lib/api";
import type { StepKind } from "../../lib/cases";
import { stepsByStage } from "../../lib/definition";
import { errorKeys, parseErrors, type ElementRef } from "../../lib/definitionErrors";
import { slugKey, type DesignerAction } from "../../lib/designerReducer";
import { fetchDocumentTypes } from "../../lib/documentTypes";
import { createDraft, existingDraftId } from "../../lib/flows";
import { formatRelative } from "../../lib/format";
import { toast } from "../../lib/toast";
import { fetchUsers } from "../../lib/users";
import { assigneeLabel, KIND_ICON, StepCard } from "../domain/StepCard";
import { errorText } from "../errorMessage";
import { Button, Check, EmptyState, Icon, Skeleton, StatusBadge } from "../ui";
import { AgentHook, type AgentHookHandle } from "./AgentHook";
import { Canvas, type DropTarget } from "./Canvas";
import { Inspector } from "./Inspector";
import { LeftRail } from "./LeftRail";
import { ObservationsSheet } from "./ObservationsSheet";
import { PublishDialog } from "./PublishDialog";
import { NO_STAGE, type RailTab, type Selection } from "./selection";
import { TestSheet } from "./TestSheet";
import { useDesigner } from "./useDesigner";

type ActiveDrag = { type: "step"; key: string } | { type: "library"; kind: StepKind } | null;

/** Cards win over their column; the column catches drops on empty space. */
const collisions: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const cards = hits.filter((hit) => String(hit.id).startsWith("step:"));
  if (cards.length) return cards.slice(0, 1);
  return hits.length ? hits : rectIntersection(args);
};

function Workspace({ versionId }: { versionId: string }) {
  const designer = useDesigner(versionId);
  const { definition, dispatch, editable, version, errors } = designer;
  const documentTypes = useQuery({ queryKey: ["document-types"], queryFn: fetchDocumentTypes });
  const users = useQuery({ queryKey: ["users"], queryFn: fetchUsers });

  const [selection, setSelection] = useState<Selection>(null);
  const [tab, setTab] = useState<RailTab>("steps");
  const [observationsOpen, setObservationsOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [active, setActive] = useState<ActiveDrag>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const [creatingDraft, setCreatingDraft] = useState(false);
  const inspectorRef = useRef<HTMLElement>(null);
  const agentRef = useRef<AgentHookHandle>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  const readOnly = !editable;
  const stepErrors = useMemo(() => errorKeys(errors, "step"), [errors]);
  const requirementErrors = useMemo(() => errorKeys(errors, "requirement"), [errors]);
  const fieldErrors = useMemo(() => errorKeys(errors, "field"), [errors]);

  function focusInspector() {
    requestAnimationFrame(() => {
      const control = inspectorRef.current?.querySelector<HTMLElement>("input:not([disabled]), select:not([disabled]), textarea:not([disabled])");
      (control ?? inspectorRef.current)?.focus();
    });
  }

  /** Dispatches a removal and offers "Deshacer" (restores the snapshot taken before it). */
  function removeWithUndo(action: DesignerAction, title: string) {
    const snapshot = definition;
    dispatch(action);
    setSelection(null);
    toast({ title, undo: () => dispatch({ type: "replaceDefinition", definition: snapshot }) });
  }

  function addStepAt(kind: StepKind, stage: string | undefined, index?: number) {
    const name = tEnum("kind", kind);
    const key = slugKey(name, definition.steps.map((step) => step.key));
    let target = stage;
    if (target === undefined && definition.stages.length === 0) {
      const stageName = t("designer.canvas.newStage", { n: 1 });
      dispatch({ type: "addStage", name: stageName });
      target = slugKey(stageName, []);
    }
    dispatch({ type: "addStep", kind, name, stage: target, index });
    setSelection({ type: "step", key });
  }

  /** "Agregar" button: after the selected step, or at the end of the first stage. */
  function addStepFromLibrary(kind: StepKind) {
    const groups = stepsByStage(definition);
    const selected = selection?.type === "step" ? definition.steps.find((step) => step.key === selection.key) : undefined;
    if (selected) {
      const stage = selected.stage && groups.has(selected.stage) ? selected.stage : NO_STAGE;
      const index = (groups.get(stage) ?? []).findIndex((step) => step.key === selected.key) + 1;
      return addStepAt(kind, stage || undefined, index);
    }
    addStepAt(kind, definition.stages[0]?.key);
  }

  function targetFor(event: DragOverEvent | DragEndEvent): DropTarget | null {
    const over = event.over;
    if (!over) return null;
    const id = String(over.id);
    const groups = stepsByStage(definition);
    if (id.startsWith("col:")) {
      const stage = id.slice(4);
      return { stage, index: groups.get(stage)?.length ?? 0 };
    }
    const key = id.slice(5);
    for (const [stage, steps] of groups) {
      const index = steps.findIndex((step) => step.key === key);
      if (index < 0) continue;
      const moved = event.active.rect.current.translated;
      const below = moved ? moved.top + moved.height / 2 > over.rect.top + over.rect.height / 2 : false;
      return { stage, index: index + (below ? 1 : 0) };
    }
    return null;
  }

  function onDragStart(event: DragStartEvent) {
    const id = String(event.active.id);
    setActive(id.startsWith("lib:") ? { type: "library", kind: id.slice(4) as StepKind } : { type: "step", key: id.slice(5) });
  }

  function onDragEnd(event: DragEndEvent) {
    const target = targetFor(event) ?? dropTarget;
    const dragged = active;
    setActive(null);
    setDropTarget(null);
    if (!target || !dragged) return;
    if (dragged.type === "library") return addStepAt(dragged.kind, target.stage || undefined, target.index);
    for (const [stage, steps] of stepsByStage(definition)) {
      const current = steps.findIndex((step) => step.key === dragged.key);
      if (current < 0) continue;
      const toIndex = stage === target.stage && current < target.index ? target.index - 1 : target.index;
      if (stage === target.stage && toIndex === current) return;
      dispatch({ type: "moveStep", key: dragged.key, toStage: target.stage || undefined, toIndex });
      return setSelection({ type: "step", key: dragged.key });
    }
  }

  function go(ref: ElementRef) {
    if (ref.type === "step") {
      setTab("steps");
      setSelection({ type: "step", key: ref.key });
    } else if (ref.type === "requirement") {
      setTab("documents");
      setSelection({ type: "requirement", key: ref.key });
    } else if (ref.type === "field") {
      setTab("fields");
      setSelection({ type: "field", key: ref.key });
    } else if (ref.type === "party_roles") {
      setTab("roles");
      setSelection(definition.party_roles[0] ? { type: "role", key: definition.party_roles[0].role } : null);
    } else {
      setSelection(null);
    }
    focusInspector();
  }

  function labelFor(ref: ElementRef): string | null {
    if (ref.type === "step") return definition.steps.find((step) => step.key === ref.key)?.name || ref.key;
    if (ref.type === "requirement") return definition.requirements.find((item) => item.key === ref.key)?.label || ref.key;
    if (ref.type === "field") return definition.fields.find((item) => item.key === ref.key)?.label || ref.key;
    if (ref.type === "party_roles") return t("designer.rail.roles");
    return t("designer.observations.root");
  }

  async function createBorrador() {
    if (!version) return;
    setCreatingDraft(true);
    try {
      const draft = await createDraft(version.case_type_id, definition);
      window.location.assign(`/flujos/${draft.id}`);
    } catch (error) {
      const existing = existingDraftId(error);
      if (existing) return window.location.assign(`/flujos/${existing}`);
      toast({ title: error instanceof ApiRequestError ? errorText(error) : t("errors.unknown") });
      setCreatingDraft(false);
    }
  }

  function onPublishClick() {
    if (errors.length > 0) setObservationsOpen(true);
    else setPublishOpen(true);
  }

  if (designer.query.isError) {
    return (
      <div className="designer-state">
        <EmptyState
          title={errorText(designer.query.error)}
          action={
            <Button href="/flujos" variant="secondary">
              {t("designer.back")}
            </Button>
          }
        />
      </div>
    );
  }

  if (!designer.loaded || !version) {
    return (
      <div className="designer">
        <div className="designer-header">
          <Skeleton width={320} height={32} />
        </div>
        <div className="designer-workspace">
          <div className="designer-rail-pane">
            <Skeleton height={36} rows={6} />
          </div>
          <div className="designer-center">
            <Skeleton height={160} rows={3} />
          </div>
          <div className="designer-inspector">
            <Skeleton height={36} rows={6} />
          </div>
        </div>
      </div>
    );
  }

  const published = version.status !== "draft";
  const saveText =
    designer.save.phase === "saving"
      ? t("common.saving")
      : designer.save.phase === "dirty"
        ? t("designer.save.dirty")
        : designer.save.phase === "error"
          ? (designer.save.error ?? t("errors.unknown"))
          : designer.save.savedAt
            ? t("designer.save.saved", { when: formatRelative(designer.save.savedAt, now).text })
            : null;
  const activeStep = active?.type === "step" ? definition.steps.find((step) => step.key === active.key) : undefined;
  const roleLabels = Object.fromEntries(definition.party_roles.map((role) => [role.role, role.label]));
  const observationLabel = t(errors.length === 1 ? "designer.observations.one" : "designer.observations.many", { n: errors.length });
  const partyRoleErrors = errors.some((error) => error.elementRef.type === "party_roles");

  return (
    <div className="designer">
      <header className="designer-header">
        <Button href="/flujos" variant="ghost" size="compact" icon={ArrowLeft}>
          {t("designer.back")}
        </Button>
        <h1 className="t-h2 designer-title">{definition.name || version.name}</h1>
        <StatusBadge
          kind="flow"
          value={version.status}
          label={t(published ? "designer.version.published" : "designer.version.draft", { n: version.version })}
        />
        {saveText && (
          <span className={`t-small designer-save ${designer.save.phase === "error" ? "designer-save-error" : "ink-2"}`} aria-live="polite">
            {saveText}
            {designer.save.phase === "error" && (
              <>
                {" "}
                <Button variant="link" onClick={() => void designer.persist()}>
                  {t("common.retry")}
                </Button>
              </>
            )}
          </span>
        )}
        <span className="spacer" />
        {!published && editable && (
          <Button
            variant="ghost"
            className={errors.length > 0 ? "designer-observations-danger" : undefined}
            onClick={() => setObservationsOpen(true)}
          >
            {errors.length > 0 ? observationLabel : t("designer.observations.zero")}
          </Button>
        )}
        <Button variant="secondary" onClick={() => setTestOpen(true)}>
          {t("designer.test.open")}
        </Button>
        {!published && editable && (
          <Button variant="primary" onClick={onPublishClick}>
            {t("designer.publish.open")}
          </Button>
        )}
      </header>

      {readOnly && (
        <div className="designer-banner" role="status">
          <p className="spacer">{published ? t("designer.banner.published") : t("designer.banner.notAdmin")}</p>
          {published && designer.version && (
            <Button loading={creatingDraft} onClick={() => void createBorrador()}>
              {t("designer.banner.createDraft")}
            </Button>
          )}
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={collisions}
        onDragStart={onDragStart}
        onDragOver={(event) => setDropTarget(targetFor(event))}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          setActive(null);
          setDropTarget(null);
        }}
      >
        <div className="designer-workspace">
          <div className="designer-rail-pane">
            <LeftRail
              definition={definition}
              tab={tab}
              onTabChange={setTab}
              selection={selection}
              onSelect={setSelection}
              dispatch={dispatch}
              onAddStep={addStepFromLibrary}
              readOnly={readOnly}
              documentTypes={documentTypes.data ?? []}
              errorKeys={{ requirement: requirementErrors, field: fieldErrors }}
              partyRoleErrors={partyRoleErrors}
            />
          </div>
          <div className="designer-center">
            <div className="designer-toolbar">
              <AgentHook ref={agentRef} dispatch={dispatch} />
              <Check label={t("designer.canvas.showAll")} checked={showAll} onChange={(event) => setShowAll(event.target.checked)} />
            </div>
            <Canvas
              definition={definition}
              selection={selection}
              onSelect={setSelection}
              onOpenInspector={focusInspector}
              errorKeys={stepErrors}
              readOnly={readOnly}
              dispatch={dispatch}
              onRemove={removeWithUndo}
              dropTarget={dropTarget}
              showAllDependencies={showAll}
            />
          </div>
          <Inspector
            ref={inspectorRef}
            definition={definition}
            selection={selection}
            onSelect={setSelection}
            dispatch={dispatch}
            readOnly={readOnly}
            onRemove={removeWithUndo}
            documentTypes={documentTypes.data ?? []}
            users={users.data ?? []}
          />
        </div>
        <DragOverlay dropAnimation={null}>
          {activeStep && (
            <StepCard
              name={activeStep.name || activeStep.key}
              kind={activeStep.kind}
              assignee={assigneeLabel(activeStep.assignee, roleLabels)}
              className="designer-step-overlay"
            />
          )}
          {active?.type === "library" && (
            <div className="designer-library-item designer-step-overlay">
              <span className="designer-library-icon" aria-hidden="true">
                <Icon icon={KIND_ICON[active.kind]} />
              </span>
              <span className="t-ui">{tEnum("kind", active.kind)}</span>
            </div>
          )}
        </DragOverlay>
      </DndContext>

      <ObservationsSheet open={observationsOpen} onOpenChange={setObservationsOpen} errors={errors} onGo={go} labelFor={labelFor} />
      <PublishDialog
        open={publishOpen}
        onOpenChange={setPublishOpen}
        version={version}
        definition={definition}
        flush={designer.flush}
        onPublished={designer.markPublished}
        onInvalid={(messages) => {
          designer.setErrors(parseErrors(messages, definition));
          setObservationsOpen(true);
        }}
      />
      <TestSheet open={testOpen} onOpenChange={setTestOpen} definition={definition} />
    </div>
  );
}

/** Visual editor of one version of a flow (`/flujos/<versionId>`). */
export function Designer({ versionId }: { versionId: string | undefined }) {
  if (!versionId) {
    return (
      <div className="designer">
        <Skeleton height={32} rows={2} />
      </div>
    );
  }
  return <Workspace key={versionId} versionId={versionId} />;
}
