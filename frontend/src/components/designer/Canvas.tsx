import { useDraggable, useDroppable } from "@dnd-kit/core";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { t } from "../../i18n";
import type { FlowDefinition, FlowStep } from "../../lib/definition";
import { stepRequirementKeys, stepsByStage } from "../../lib/definition";
import type { DesignerAction } from "../../lib/designerReducer";
import { assigneeLabel, StepCard } from "../domain/StepCard";
import { Button, IconButton } from "../ui";
import { Connectors } from "./Connectors";
import { NO_STAGE, stepElementId, type Selection } from "./selection";

export type DropTarget = { stage: string; index: number };

type Column = { key: string; stage: { key: string; name: string } | null; steps: FlowStep[] };

type Props = {
  definition: FlowDefinition;
  selection: Selection;
  onSelect: (selection: Selection) => void;
  /** Moves keyboard focus to the inspector (Enter on a step). */
  onOpenInspector: () => void;
  errorKeys: Set<string>;
  readOnly: boolean;
  dispatch: (action: DesignerAction) => void;
  /** Dispatches a removal and offers "Deshacer". */
  onRemove: (action: DesignerAction, title: string) => void;
  dropTarget: DropTarget | null;
  showAllDependencies: boolean;
};

function DraggableStep({
  step,
  definition,
  selected,
  hasError,
  readOnly,
  onSelect,
  onKeyDown,
  onHover,
}: {
  step: FlowStep;
  definition: FlowDefinition;
  selected: boolean;
  hasError: boolean;
  readOnly: boolean;
  onSelect: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  onHover: (hovered: boolean) => void;
}) {
  const id = `step:${step.key}`;
  const drag = useDraggable({ id, data: { type: "step", key: step.key }, disabled: readOnly });
  const drop = useDroppable({ id });
  const roleLabels = useMemo(
    () => Object.fromEntries(definition.party_roles.map((role) => [role.role, role.label])),
    [definition.party_roles],
  );
  const requirementLabels = useMemo(
    () => new Map(definition.requirements.map((requirement) => [requirement.key, requirement.label])),
    [definition.requirements],
  );
  const fulfills = stepRequirementKeys(step).map((key) => requirementLabels.get(key) ?? key);
  return (
    <StepCard
      {...drag.listeners}
      ref={(node) => {
        drag.setNodeRef(node);
        drop.setNodeRef(node);
      }}
      id={stepElementId(step.key)}
      data-step-key={step.key}
      name={step.name || step.key}
      kind={step.kind}
      assignee={assigneeLabel(step.assignee, roleLabels)}
      fulfills={fulfills}
      needsReview={step.review?.required === true}
      selected={selected}
      hasError={hasError}
      onSelect={onSelect}
      onKeyDown={onKeyDown}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
      className={drag.isDragging ? "designer-step-dragging" : undefined}
    />
  );
}

function ColumnView({
  column,
  stageIndex,
  stageCount,
  children,
  dropTarget,
  readOnly,
  dispatch,
  onRemove,
}: {
  column: Column;
  stageIndex: number;
  stageCount: number;
  children: (step: FlowStep, index: number) => React.ReactNode;
  dropTarget: DropTarget | null;
  readOnly: boolean;
  dispatch: (action: DesignerAction) => void;
  onRemove: Props["onRemove"];
}) {
  const droppable = useDroppable({ id: `col:${column.key}` });
  const line = dropTarget && dropTarget.stage === column.key ? dropTarget.index : -1;
  const stage = column.stage;
  return (
    <section
      ref={droppable.setNodeRef}
      className={`designer-column ${droppable.isOver ? "designer-column-over" : ""}`}
      aria-label={stage ? stage.name : t("designer.canvas.noStage")}
    >
      <header className="designer-column-head">
        {stage && <span className="designer-column-number num">{stageIndex + 1}</span>}
        {stage ? (
          <input
            className="designer-column-name t-ui"
            value={stage.name}
            aria-label={t("designer.canvas.stageName")}
            disabled={readOnly}
            onChange={(event) => dispatch({ type: "renameStage", key: stage.key, name: event.target.value })}
          />
        ) : (
          <h3 className="t-ui designer-column-name">{t("designer.canvas.noStage")}</h3>
        )}
        {!stage && !readOnly && (
          <div className="row designer-column-tools">
            <IconButton
              icon={Trash2}
              size="compact"
              label={t("designer.canvas.noStageRemove")}
              onClick={() => onRemove({ type: "removeSteps", keys: column.steps.map((step) => step.key) }, t("designer.toast.unstagedRemoved"))}
            />
          </div>
        )}
        {stage && !readOnly && (
          <div className="row designer-column-tools">
            <IconButton
              icon={ChevronLeft}
              size="compact"
              label={t("designer.canvas.stageLeft")}
              disabled={stageIndex <= 0}
              onClick={() => dispatch({ type: "moveStage", key: stage.key, toIndex: stageIndex - 1 })}
            />
            <IconButton
              icon={ChevronRight}
              size="compact"
              label={t("designer.canvas.stageRight")}
              disabled={stageIndex >= stageCount - 1}
              onClick={() => dispatch({ type: "moveStage", key: stage.key, toIndex: stageIndex + 1 })}
            />
            <IconButton
              icon={Trash2}
              size="compact"
              label={t("designer.canvas.stageRemove")}
              onClick={() => onRemove({ type: "removeStage", key: stage.key }, t("designer.toast.stageRemoved", { name: stage.name }))}
            />
          </div>
        )}
      </header>
      <div className="designer-column-body">
        {column.steps.map((step, index) => (
          <div key={step.key} className="designer-step-slot">
            {line === index && <div className="designer-drop-line" aria-hidden="true" />}
            {children(step, index)}
            {!readOnly && (
              <IconButton
                className="designer-step-remove"
                icon={Trash2}
                size="compact"
                label={t("designer.canvas.stepRemove", { name: step.name || step.key })}
                onClick={() => onRemove({ type: "removeStep", key: step.key }, t("designer.toast.stepRemoved", { name: step.name }))}
              />
            )}
          </div>
        ))}
        {line === column.steps.length && <div className="designer-drop-line" aria-hidden="true" />}
        {column.steps.length === 0 && <p className="t-small ink-3 designer-column-empty">{t("designer.canvas.emptyColumn")}</p>}
      </div>
    </section>
  );
}

/** Stages as numbered columns with draggable step cards, dependency connectors and the keyboard alternative to dragging. */
export function Canvas({
  definition,
  selection,
  onSelect,
  onOpenInspector,
  errorKeys,
  readOnly,
  dispatch,
  onRemove,
  dropTarget,
  showAllDependencies,
}: Props) {
  const contentRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);

  const columns: Column[] = useMemo(() => {
    const groups = stepsByStage(definition);
    const result: Column[] = [];
    const loose = groups.get(NO_STAGE) ?? [];
    if (loose.length) result.push({ key: NO_STAGE, stage: null, steps: loose });
    for (const stage of definition.stages) result.push({ key: stage.key, stage, steps: groups.get(stage.key) ?? [] });
    return result;
  }, [definition]);

  useEffect(() => {
    if (!pendingFocus.current) return;
    document.getElementById(stepElementId(pendingFocus.current))?.focus();
    pendingFocus.current = null;
  }, [definition]);

  const selectedKey = selection?.type === "step" ? selection.key : null;
  const layoutKey = useMemo(
    () => `${columns.map((column) => `${column.key}:${column.steps.map((step) => `${step.key}/${step.name.length}`).join(",")}`).join("|")}#${selectedKey}`,
    [columns, selectedKey],
  );

  function focusStep(key: string) {
    onSelect({ type: "step", key });
    document.getElementById(stepElementId(key))?.focus();
  }

  function onStepKeyDown(event: KeyboardEvent<HTMLDivElement>, step: FlowStep, columnIndex: number, rowIndex: number) {
    if (event.target !== event.currentTarget) return;
    const key = event.key;
    if (key === "Enter") {
      event.preventDefault();
      onSelect({ type: "step", key: step.key });
      onOpenInspector();
      return;
    }
    if ((key === "Delete" || key === "Backspace") && !readOnly) {
      event.preventDefault();
      onRemove({ type: "removeStep", key: step.key }, t("designer.toast.stepRemoved", { name: step.name }));
      return;
    }
    const deltas: Record<string, [number, number] | undefined> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    const delta = deltas[key];
    if (!delta) return;
    event.preventDefault();
    const [dx, dy] = delta;
    const column = columns[columnIndex];
    if (event.altKey) {
      if (readOnly) return;
      if (dx === 0) {
        const toIndex = rowIndex + dy;
        if (toIndex < 0 || toIndex >= column.steps.length) return;
        pendingFocus.current = step.key;
        dispatch({ type: "moveStep", key: step.key, toStage: column.key || undefined, toIndex });
      } else {
        const target = columns[columnIndex + dx];
        if (!target) return;
        pendingFocus.current = step.key;
        dispatch({
          type: "moveStep",
          key: step.key,
          toStage: target.key || undefined,
          toIndex: Math.min(rowIndex, target.steps.length),
        });
      }
      return;
    }
    if (dx === 0) {
      const next = column.steps[rowIndex + dy];
      if (next) focusStep(next.key);
      return;
    }
    for (let index = columnIndex + dx; index >= 0 && index < columns.length; index += dx) {
      const target = columns[index].steps;
      if (target.length) {
        focusStep(target[Math.min(rowIndex, target.length - 1)].key);
        return;
      }
    }
  }

  const stageIndexes = new Map(definition.stages.map((stage, index) => [stage.key, index]));

  return (
    <div className="designer-canvas" role="region" aria-label={t("designer.canvas.label")}>
      <div className="designer-canvas-content" ref={contentRef}>
        {columns.map((column, columnIndex) => (
          <ColumnView
            key={column.key || "__none__"}
            column={column}
            stageIndex={column.stage ? (stageIndexes.get(column.stage.key) ?? 0) : -1}
            stageCount={definition.stages.length}
            dropTarget={dropTarget}
            readOnly={readOnly}
            dispatch={dispatch}
            onRemove={onRemove}
          >
            {(step, rowIndex) => (
              <DraggableStep
                step={step}
                definition={definition}
                selected={selectedKey === step.key}
                hasError={errorKeys.has(step.key)}
                readOnly={readOnly}
                onSelect={() => onSelect({ type: "step", key: step.key })}
                onKeyDown={(event) => onStepKeyDown(event, step, columnIndex, rowIndex)}
                onHover={(on) => setHovered(on ? step.key : null)}
              />
            )}
          </ColumnView>
        ))}
        {!readOnly && (
          <div className="designer-add-stage">
            <Button
              variant="secondary"
              icon={Plus}
              onClick={() => dispatch({ type: "addStage", name: t("designer.canvas.newStage", { n: definition.stages.length + 1 }) })}
            >
              {t("designer.canvas.addStage")}
            </Button>
          </div>
        )}
        <Connectors
          containerRef={contentRef}
          steps={definition.steps}
          activeKey={hovered ?? selectedKey}
          showAll={showAllDependencies}
          layoutKey={layoutKey}
        />
      </div>
    </div>
  );
}
