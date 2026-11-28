import { apiFetch } from "./api";
import type { User } from "./auth";

export function createUser(body: {
  email: string;
  password: string;
  is_admin: boolean;
  full_name?: string;
  roles?: string[];
}): Promise<User> {
  return apiFetch<User>("/api/users", { method: "POST", body: JSON.stringify(body) });
}
