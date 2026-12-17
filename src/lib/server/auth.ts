import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { ccc } from "@ckb-ccc/core";
import { get, run } from "./db";
import { signInMessage } from "@/lib/signin-message";

/*
  Sign-in with JoyID (passkeys). The browser signs a short message with JoyID. The server checks
  the signature, then asks JoyID that the key which signed belongs to the address claimed (the
  same check as @joyid/ckb's verifyCredential, so a second phone on the same JoyID account signs
  in to the same GigEarn account). It answers with a session token the browser sends with each
  request. Without a token you are the anonymous browser id, as before.
*/

const JOYID_API = process.env.JOYID_API ?? "https://api.testnet.joyid.dev/api/v1";
const SESSION_MS = 30 * 24 * 3_600_000;
const SIGN_WINDOW_MS = 10 * 60_000;

function secret(): Buffer {
  const s = process.env.AUTH_SECRET ?? process.env.TREASURY_PRIVATE_KEY;
  if (!s) throw new Error("AUTH_SECRET is not set");
  return createHash("sha256").update(`gigearn-session:${s}`).digest();
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const mac = (payload: string) => createHmac("sha256", secret()).update(payload).digest();

/** Account ids look like a_ followed by 24 hex characters, derived from the JoyID address. */
export const accountId = (address: string) => `a_${createHash("sha256").update(address).digest("hex").slice(0, 24)}`;


export type Session = { uid: string; address: string };

export function readToken(token: string | null): Session | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const want = mac(payload);
  const got = Buffer.from(sig, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const p = JSON.parse(Buffer.from(payload, "base64url").toString()) as Session & { exp: number };
    return p.exp > Date.now() && /^a_[0-9a-f]{24}$/.test(p.uid) ? { uid: p.uid, address: p.address } : null;
  } catch {
    return null;
  }
}

function issue(s: Session): string {
  const payload = b64(JSON.stringify({ ...s, exp: Date.now() + SESSION_MS }));
  return `${payload}.${b64(mac(payload))}`;
}

type Sig = { signature: string; identity: string; signType: string };

/** Check a JoyID sign-in and return a session for that address. */
export async function signIn(address: string, at: string, sig: Sig): Promise<Session & { token: string }> {
  if (!/^ckt1[0-9a-z]{40,140}$/.test(address)) throw new Error("A CKB testnet address is required");
  const t = Date.parse(at);
  if (!Number.isFinite(t) || Math.abs(Date.now() - t) > SIGN_WINDOW_MS) throw new Error("That sign-in is too old. Try again");
  if (sig.signType !== "JoyId") throw new Error("Sign in with JoyID");

  const signature = new ccc.Signature(sig.signature, sig.identity, ccc.SignerSignType.JoyId);
  if (!(await ccc.Signer.verifyMessage(signInMessage(address, at), signature).catch(() => false))) throw new Error("The signature doesn't check out");

  // the key that signed must be one of this JoyID account's keys
  const { publicKey } = JSON.parse(sig.identity) as { publicKey: string };
  const res = await fetch(`${JOYID_API}/credentials/${address}`, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error("Couldn't reach JoyID to confirm the address. Try again");
  const { credentials = [] } = (await res.json()) as { credentials?: { ckb_address: string; public_key: string }[] };
  const pk = publicKey.replace(/^0x/, "").toLowerCase();
  const ok = credentials.some((c) => c.ckb_address === address && [c.public_key, c.public_key.slice(2)].map((x) => x.replace(/^0x/, "").toLowerCase()).includes(pk));
  if (!ok) throw new Error("That key doesn't belong to this JoyID address");

  const uid = accountId(address);
  const now = Date.now();
  await run("INSERT INTO accounts (uid, address, created_at, seen_at) VALUES (?, ?, ?, ?) ON CONFLICT (uid) DO UPDATE SET seen_at = EXCLUDED.seen_at", uid, address, now, now);
  return { uid, address, token: issue({ uid, address }) };
}

/*
  The first time a browser signs in, what it did anonymously moves to the account: its projects,
  submissions, payouts, reports, cash-outs and its wallet (this browser's Fiber node). A project
  done both anonymously and on the account stays with the account's submission.
*/
export async function adopt(anon: string, uid: string) {
  if (!/^u_[A-Za-z0-9]{12,40}$/.test(anon) || anon === uid) return;
  if (await get("SELECT 1 FROM adopted WHERE anon = ?", anon)) return;
  await run("UPDATE studies SET owner = ? WHERE owner = ?", uid, anon);
  await run("UPDATE submissions SET worker = ? WHERE worker = ? AND study_id NOT IN (SELECT study_id FROM submissions WHERE worker = ?)", uid, anon, uid);
  await run("UPDATE payouts SET worker = ? WHERE worker = ? AND submission_id IN (SELECT id FROM submissions WHERE worker = ?)", uid, anon, uid);
  await run("UPDATE reports SET worker = ? WHERE worker = ?", uid, anon);
  await run("UPDATE reports SET owner = ? WHERE owner = ?", uid, anon);
  await run("UPDATE cashouts SET uid = ? WHERE uid = ?", uid, anon);
  await run("UPDATE wallet_nodes SET uid = ? WHERE uid = ?", uid, anon);
  await run("UPDATE notifications SET uid = ? WHERE uid = ?", uid, anon);
  await run("UPDATE naira_waitlist SET uid = ? WHERE uid = ? AND NOT EXISTS (SELECT 1 FROM naira_waitlist WHERE uid = ?)", uid, anon, uid);
  // this browser's node becomes the account's wallet
  if (await get("SELECT 1 FROM wallets WHERE uid = ?", anon)) {
    await run("DELETE FROM wallets WHERE uid = ?", uid);
    await run("UPDATE wallets SET uid = ? WHERE uid = ?", uid, anon);
  }
  await run("INSERT INTO adopted (anon, uid, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING", anon, uid, Date.now());
}
