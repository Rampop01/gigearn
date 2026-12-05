import "server-only";

/** The Fiber lab endpoints have no auth yet: only enabled in development (or with LAB_ENABLED=1). */
export function labDisabled(): Response | null {
  if (process.env.NODE_ENV === "production" && process.env.LAB_ENABLED !== "1") {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  return null;
}
