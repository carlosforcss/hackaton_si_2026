// Structural diff of two definitions for the publish dialog: added / removed / modified by `key`.
import type { FlowDefinition, FlowField, FlowStep, Requirement } from "./definition";

export type Change<T> = { key: string; before: T; after: T };
export type CollectionDiff<T> = { added: T[]; removed: T[]; modified: Change<T>[] };
export type DefinitionDiff = {
  steps: CollectionDiff<FlowStep>;
  requirements: CollectionDiff<Requirement>;
  fields: CollectionDiff<FlowField>;
};

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export const deepEqual = (a: unknown, b: unknown) => canonical(a) === canonical(b);

function diffByKey<T extends { key: string }>(previous: T[], next: T[]): CollectionDiff<T> {
  const before = new Map(previous.map((item) => [item.key, item]));
  const after = new Map(next.map((item) => [item.key, item]));
  const diff: CollectionDiff<T> = { added: [], removed: [], modified: [] };
  for (const item of next) {
    const old = before.get(item.key);
    if (!old) diff.added.push(item);
    else if (!deepEqual(old, item)) diff.modified.push({ key: item.key, before: old, after: item });
  }
  for (const item of previous) if (!after.has(item.key)) diff.removed.push(item);
  return diff;
}

export function diffDefinitions(previous: FlowDefinition, next: FlowDefinition): DefinitionDiff {
  return {
    steps: diffByKey(previous.steps, next.steps),
    requirements: diffByKey(previous.requirements, next.requirements),
    fields: diffByKey(previous.fields, next.fields),
  };
}

export function diffCount(diff: DefinitionDiff): number {
  return (Object.values(diff) as CollectionDiff<unknown>[]).reduce(
    (total, group) => total + group.added.length + group.removed.length + group.modified.length,
    0,
  );
}
