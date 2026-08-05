import type { Context, MiddlewareHandler } from "hono";

/** When unset/empty, auth is disabled (local dogfood + CI). */
export function createWebAuthMiddleware(webToken?: string): MiddlewareHandler {
  return async (c, next) => {
    const denied = checkWebAuth(c, webToken);
    if (denied) return denied;
    return next();
  };
}

export function checkWebAuth(c: Context, webToken?: string): Response | undefined {
  const token = webToken?.trim();
  if (!token) return undefined;

  const auth = c.req.header("Authorization")?.trim();
  if (auth !== `Bearer ${token}`) {
    return c.json(
      { error: "unauthorized", message: "Missing or invalid Authorization Bearer token" },
      401,
    );
  }
  return undefined;
}
