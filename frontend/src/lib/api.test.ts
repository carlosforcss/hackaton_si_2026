import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError, apiFetch } from "./api";

function mockFetch(response: Response | Error) {
  const fetchMock = vi.fn(async () => {
    if (response instanceof Error) throw response;
    return response;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  document.cookie = "tt_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
});

describe("apiFetch", () => {
  it("rejects with the backend error code", async () => {
    mockFetch(
      new Response(JSON.stringify({ error: { code: "auth.invalid_credentials", message: "x" } }), {
        status: 401,
      }),
    );
    await expect(apiFetch("/api/auth/login", { method: "POST" })).rejects.toMatchObject({
      name: "ApiRequestError",
      status: 401,
      code: "auth.invalid_credentials",
    });
  });

  it("falls back to http.<status> for unparsable bodies", async () => {
    mockFetch(new Response("<html>", { status: 502 }));
    await expect(apiFetch("/api/x")).rejects.toMatchObject({ status: 502, code: "http.502" });
  });

  it("sends the CSRF header on unsafe methods only", async () => {
    document.cookie = "tt_csrf=abc123; path=/";
    const fetchMock = mockFetch(new Response(null, { status: 204 }));

    await apiFetch("/api/auth/logout", { method: "POST" });
    await apiFetch("/api/auth/me");

    const [, post] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const [, get] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect((post.headers as Record<string, string>)["X-CSRF-Token"]).toBe("abc123");
    expect((get.headers as Record<string, string>)["X-CSRF-Token"]).toBeUndefined();
  });

  it("maps a network failure to the network code", async () => {
    mockFetch(new TypeError("Failed to fetch"));
    const error = await apiFetch("/api/x").catch((e) => e);
    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error).toMatchObject({ status: 0, code: "network" });
  });
});
