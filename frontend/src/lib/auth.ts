import { ApiRequestError, apiFetch } from "./api";

export type User = {
  id: number;
  email: string;
  full_name: string;
  roles: string[];
  is_admin: boolean;
  entity_id: number;
  entity_name: string;
};

export function login(email: string, password: string): Promise<User> {
  return apiFetch<User>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function registerEntity(body: {
  entity_name: string;
  full_name?: string;
  email: string;
  password: string;
}): Promise<User> {
  return apiFetch<User>("/api/auth/register-entity", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function logout(): Promise<void> {
  return apiFetch<void>("/api/auth/logout", { method: "POST" });
}

export async function fetchMe(): Promise<User | null> {
  try {
    return await apiFetch<User>("/api/auth/me");
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 401) return null;
    throw error;
  }
}

export function logoutAll(): Promise<void> {
  return apiFetch<void>("/api/auth/logout-all", { method: "POST" });
}

/** Post-login destination from `?next=`: only same-origin absolute paths are honored. */
export function safeNext(value: string | null | undefined, fallback = "/pendientes"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}
