// Email-based flows do not exist on the server yet; these resolve after a short delay
// so the screens behave like the real thing. Every screen using them shows <MockNotice>.
const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function requestMagicLink(_email: string): Promise<void> {
  await delay(400);
}

/** Accepts any six digits. */
export async function verifyCode(code: string): Promise<boolean> {
  await delay(400);
  return /^\d{6}$/.test(code);
}

/** Always succeeds, so the UI never reveals whether an account exists. */
export async function requestRecovery(_email: string): Promise<void> {
  await delay(400);
}
