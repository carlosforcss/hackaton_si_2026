import { useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { normalizeDefinition, type FlowDefinition } from "../../lib/definition";
import { parseErrors, type ParsedError } from "../../lib/definitionErrors";
import { designerReducer, type DesignerAction } from "../../lib/designerReducer";
import { fetchVersion, saveDraft, validateDefinition, type VersionDetail } from "../../lib/flows";
import { useMe } from "../../lib/useMe";
import { errorText } from "../errorMessage";

export interface DesignerState {
  query: UseQueryResult<VersionDetail>;
  version: VersionDetail | undefined;
  definition: FlowDefinition;
  dispatch: (action: DesignerAction) => void;
  loaded: boolean;
  /** Draft version, loaded, and the user is an administrator. */
  editable: boolean;
  save: SaveState;
  persist: (changelog?: string) => Promise<boolean>;
  flush: () => Promise<boolean>;
  errors: ParsedError[];
  setErrors: (errors: ParsedError[]) => void;
  validating: boolean;
  markPublished: (published: { version: number }) => void;
}

const SAVE_DELAY_MS = 1500;
const VALIDATE_DELAY_MS = 300;

export type SavePhase = "idle" | "dirty" | "saving" | "saved" | "error";
export type SaveState = { phase: SavePhase; savedAt?: number; error?: string };

/**
 * Draft state of one case-type version: loads it, applies pure reducer actions, autosaves 1.5 s after the
 * last edit (local state is kept when a save fails) and re-validates 300 ms after the last edit.
 */
export function useDesigner(versionId: string | undefined): DesignerState {
  const client = useQueryClient();
  const me = useMe();
  const query = useQuery({
    queryKey: ["version", versionId],
    queryFn: () => fetchVersion(versionId as string),
    enabled: versionId !== undefined,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  const [definition, dispatchRaw] = useReducer(designerReducer, undefined, () => normalizeDefinition(null));
  const [loaded, setLoaded] = useState(false);
  const [revision, setRevision] = useState(0);
  const [save, setSave] = useState<SaveState>({ phase: "idle" });
  const [errors, setErrors] = useState<ParsedError[]>([]);
  const [validating, setValidating] = useState(false);

  const definitionRef = useRef(definition);
  definitionRef.current = definition;
  const revisionRef = useRef(0);
  revisionRef.current = revision;
  const savedRevision = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const inflight = useRef<Promise<boolean>>(Promise.resolve(true));

  const version = query.data;
  const editable = loaded && version?.status === "draft" && me.data?.is_admin === true;

  useEffect(() => {
    if (!version || loaded) return;
    dispatchRaw({ type: "replaceDefinition", definition: normalizeDefinition(version.definition) });
    setLoaded(true);
  }, [version, loaded]);

  const dispatch = useCallback((action: DesignerAction) => {
    dispatchRaw(action);
    setRevision((current) => current + 1);
  }, []);

  /** Writes the latest definition; resolves false when the request failed (local state is kept). */
  const persist = useCallback(
    (changelog?: string): Promise<boolean> => {
      if (!versionId) return Promise.resolve(false);
      const run = async (): Promise<boolean> => {
        const startedAt = revisionRef.current;
        setSave((current) => ({ ...current, phase: "saving", error: undefined }));
        try {
          await saveDraft(versionId, definitionRef.current, changelog);
          savedRevision.current = startedAt;
          setSave(
            revisionRef.current === startedAt
              ? { phase: "saved", savedAt: Date.now() }
              : { phase: "dirty", savedAt: Date.now() },
          );
          return true;
        } catch (error) {
          setSave((current) => ({ ...current, phase: "error", error: errorText(error) }));
          return false;
        }
      };
      inflight.current = inflight.current.then(run, run);
      return inflight.current;
    },
    [versionId],
  );

  useEffect(() => {
    if (!editable || revision === 0 || revision === savedRevision.current) return;
    setSave((current) => (current.phase === "saving" ? current : { ...current, phase: "dirty", error: undefined }));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void persist(), SAVE_DELAY_MS);
    return () => clearTimeout(timer.current);
  }, [revision, editable, persist]);

  /** Writes pending edits now (before publishing); resolves false on failure. */
  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    if (revisionRef.current === savedRevision.current) return inflight.current;
    return persist();
  }, [persist]);

  useEffect(() => {
    if (save.phase !== "dirty" && save.phase !== "saving") return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [save.phase]);

  // Validation: only the server knows the catalog, so it is asked after every pause in editing.
  const validationRun = useRef(0);
  useEffect(() => {
    if (!loaded || !editable) return;
    const run = ++validationRun.current;
    setValidating(true);
    const handle = setTimeout(async () => {
      try {
        const result = await validateDefinition(definitionRef.current);
        if (run === validationRun.current) setErrors(parseErrors(result.errors, definitionRef.current));
      } catch {
        // Keep the previous observations; the save indicator already reports connectivity problems.
      } finally {
        if (run === validationRun.current) setValidating(false);
      }
    }, VALIDATE_DELAY_MS);
    return () => clearTimeout(handle);
  }, [definition, loaded, editable]);

  const markPublished = useCallback(
    (published: { version: number }) => {
      client.setQueryData<VersionDetail>(["version", versionId], (current) =>
        current ? { ...current, status: "published", version: published.version } : current,
      );
      void client.invalidateQueries({ queryKey: ["case-types"] });
    },
    [client, versionId],
  );

  return {
    query,
    version,
    definition,
    dispatch,
    loaded,
    editable,
    save,
    persist,
    flush,
    errors,
    setErrors,
    validating,
    markPublished,
  };
}

