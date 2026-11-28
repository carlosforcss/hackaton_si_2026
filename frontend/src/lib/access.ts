import { apiFetch } from "./api";

export type Grant = { resource_type: string; resource_id: string };

export function redeemLink(token: string): Promise<Grant> {
  return apiFetch<Grant>("/api/access/redeem", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}
