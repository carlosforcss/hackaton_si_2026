import { apiFetch } from "./api";
import type { User } from "./auth";

export type Member = {
  id: number;
  email: string;
  full_name: string;
  roles: string[];
  is_admin: boolean;
  created_at: string;
};

export const fetchUsers = () => apiFetch<Member[]>("/api/users");

export function createUser(body: {
  email: string;
  password: string;
  is_admin: boolean;
  full_name?: string;
  roles?: string[];
}): Promise<User> {
  return apiFetch<User>("/api/users", { method: "POST", body: JSON.stringify(body) });
}
