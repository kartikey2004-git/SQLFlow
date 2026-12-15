import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { config, proxy } from "./proxy";

const request = (path: string, cookie?: string) =>
  new NextRequest(`http://localhost:3000${path}`, cookie ? { headers: { cookie } } : undefined);

describe("proxy", () => {
  it("redirects visitors without a session to login and remembers where they were going", () => {
    const response = proxy(request("/assignments/12"));
    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("next")).toBe("/assignments/12");
  });

  it("lets visitors with a session cookie through", () => {
    const response = proxy(request("/settings/account", "better-auth.session_token=abc"));
    expect(response.headers.get("location")).toBeNull();
    expect(response.status).toBe(200);
  });

  it("accepts the __Secure- prefixed cookie used over HTTPS", () => {
    const response = proxy(request("/settings/sessions", "__Secure-better-auth.session_token=abc"));
    expect(response.headers.get("location")).toBeNull();
  });

  it("is not fooled by unrelated cookies", () => {
    const response = proxy(request("/settings/account", "theme=dark; other.session_token=abc"));
    expect(response.status).toBe(307);
  });

  it("only guards single assignments and settings, not the public list", () => {
    expect(config.matcher).toEqual(["/assignments/:id", "/settings/:path*"]);
  });
});
