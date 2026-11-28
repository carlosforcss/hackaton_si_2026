export type FieldError = { field: string; code: string };

export class ApiRequestError extends Error {
  status: number;
  code: string;
  fields?: FieldError[];

  constructor(status: number, code: string, fields?: FieldError[]) {
    super(code);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
    this.fields = fields;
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
        "Content-Type": "application/json",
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
    try {
      const body = await response.json();
      if (typeof body?.error?.code === "string") {
        code = body.error.code;
        fields = body.error.fields;
      }
    } catch {
      // Unparsable body: keep the http.<status> code.
    }
    throw new ApiRequestError(response.status, code, fields);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
