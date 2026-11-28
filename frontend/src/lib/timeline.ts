export type Timeline = {
  /** Resolves after `ms`; after `cancel()` it never resumes, so an awaiting chain simply stops. */
  step: (ms: number) => Promise<void>;
  cancel: () => void;
  readonly cancelled: boolean;
};

/** Sequencing helper for scripted demos: `await tl.step(150)` between visual beats, `tl.cancel()` on unmount or replay. */
export function createTimeline(): Timeline {
  let cancelled = false;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  return {
    step(ms) {
      if (cancelled) return new Promise<void>(() => {});
      return new Promise<void>((resolve) => {
        const id = setTimeout(() => {
          timers.delete(id);
          resolve();
        }, ms);
        timers.add(id);
      });
    },
    cancel() {
      cancelled = true;
      timers.forEach(clearTimeout);
      timers.clear();
    },
    get cancelled() {
      return cancelled;
    },
  };
}
