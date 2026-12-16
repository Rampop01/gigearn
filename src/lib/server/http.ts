import "server-only";

import { readToken } from "./auth";

/**
 * Who is asking: the signed-in JoyID account when the browser sends a valid session token,
 * otherwise the anonymous id this browser keeps (see src/lib/server/auth.ts).
 */
export function uid(req: Request): string | null {
  const session = readToken(req.headers.get("x-gigearn-auth"));
  if (session) return session.uid;
  return anonUid(req);
}

export function anonUid(req: Request): string | null {
  const v = req.headers.get("x-gigearn-uid");
  return v && /^u_[A-Za-z0-9]{12,40}$/.test(v) ? v : null;
}

export function session(req: Request) {
  return readToken(req.headers.get("x-gigearn-auth"));
}

export const bad = (error: string, status = 400) => Response.json({ error }, { status });

export async function body<T>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}
