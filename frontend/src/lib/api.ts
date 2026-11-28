export type FieldError = { field: string; code: string };

export class ApiRequestError extends Error {
  status: number;
  code: string;
  fields?: FieldError[];
  /** Extra members of the error body (e.g. `blockers`, `errors`, `reason`). */
  details?: Record<string, unknown>;

  constructor(status: number, code: string, fields?: FieldError[], details?: Record<string, unknown>) {
    super(code);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.details = details;
  }
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const CSRF_COOKIE_PATTERN = /(?:^|;\s*)((?:__Host-)?tt_csrf)=([^;]*)/;

function csrfHeader(method: string | undefined): Record<string, string> {
  if (SAFE_METHODS.has((method ?? "GET").toUpperCase())) return {};
  const match = CSRF_COOKIE_PATTERN.exec(document.cookie);
  return match ? { "X-CSRF-Token": decodeURIComponent(match[2]) } : {};
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      credentials: "same-origin",
      ...init,
      headers: {
        ...(init.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
        ...csrfHeader(init.method),
        ...(init.headers as Record<string, string> | undefined),
      },
    });
  } catch {
    throw new ApiRequestError(0, "network");
  }

  if (!response.ok) {
    let code = `http.${response.status}`;
    let fields: FieldError[] | undefined;
    let details: Record<string, unknown> | undefined;
    try {
      const body = await response.json();
      if (typeof body?.error?.code === "string") {
        code = body.error.code;
        fields = body.error.fields;
        details = body.error;
      }
    } catch {
      // Unparsable body: keep the http.<status> code.
    }
    throw new ApiRequestError(response.status, code, fields, details);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
