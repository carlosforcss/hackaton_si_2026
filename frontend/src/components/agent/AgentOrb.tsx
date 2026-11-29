type Props = {
  /** `thinking` spins and pulses faster; `done` settles into a calm green. */
  state?: "idle" | "thinking" | "done";
  size?: "sm" | "md" | "lg";
};

/** The assistant's presence: a glowing sphere inside a slowly turning ring. Decorative. */
export function AgentOrb({ state = "idle", size = "md" }: Props) {
  return (
    <span className="agent-orb" data-state={state} data-size={size} aria-hidden="true">
      <span className="agent-orb-ring" />
      <span className="agent-orb-core" />
    </span>
  );
}
