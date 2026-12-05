import "server-only";

/**
 * Anonymous identity for now: the browser keeps a random user id and sends it in a header.
 * DEMO: replaced by real sign-in (JoyID / email) before launch.
 */
export function uid(req: Request): string | null {
  const v = req.headers.get("x-gigearn-uid");
  return v && /^u_[A-Za-z0-9]{12,40}$/.test(v) ? v : null;
}

export const bad = (error: string, status = 400) => Response.json({ error }, { status });

export async function body<T>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}
