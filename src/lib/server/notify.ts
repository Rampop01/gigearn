import "server-only";
import { all, get, newId, run } from "./db";

/*
  In-app notifications: a bell in the header shows them, and the browser checks every 30 seconds.
  Each event has a key (e.g. "paid:<payout id>") so it notifies once, however often the code that
  noticed it runs. notify() never throws: a notification must not break what caused it.
*/

export type Notification = { id: string; title: string; body: string | null; href: string | null; read: boolean; at: number };

export async function notify(uid: string, key: string, n: { title: string; body?: string; href?: string }) {
  try {
    await run(
      "INSERT INTO notifications (id, uid, key, title, body, href, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (key) DO NOTHING",
      newId("ntf"),
      uid,
      key,
      n.title.slice(0, 160),
      n.body?.slice(0, 400) ?? null,
      n.href ?? null,
      Date.now(),
    );
  } catch (e) {
    console.error("notify", key, (e as Error).message);
  }
}

export async function notifications(uid: string) {
  const rows = await all<{ id: string; title: string; body: string | null; href: string | null; read_at: number | null; created_at: number }>(
    "SELECT id, title, body, href, read_at, created_at FROM notifications WHERE uid = ? ORDER BY created_at DESC LIMIT 30",
    uid,
  );
  const unread = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM notifications WHERE uid = ? AND read_at IS NULL", uid))?.n ?? 0;
  return {
    unread: Number(unread),
    items: rows.map((r): Notification => ({ id: r.id, title: r.title, body: r.body, href: r.href, read: r.read_at !== null, at: Number(r.created_at) })),
  };
}

export async function markAllRead(uid: string) {
  await run("UPDATE notifications SET read_at = ? WHERE uid = ? AND read_at IS NULL", Date.now(), uid);
}

const title = async (studyId: string) => (await get<{ title: string }>("SELECT title FROM studies WHERE id = ?", studyId))?.title ?? studyId;
const ckb = (n: number) => `${Math.round(n * 100) / 100} CKB`;

/** The worker was paid over Fiber. */
export async function notifyPaid(p: { id: string; worker: string; study_id: string; amount: number; seconds?: number | null }) {
  await notify(p.worker, `paid:${p.id}`, {
    title: `+${ckb(p.amount)} paid over Fiber`,
    body: `For “${await title(p.study_id)}”${p.seconds ? `, in ${p.seconds.toFixed(2)}s` : ""}.`,
    href: `/work/task/${p.study_id}`,
  });
}

/** A researcher's project filled every place: tell them once. */
export async function notifyIfFilled(studyId: string) {
  const s = await get<{ owner: string; title: string; places: number; approved: number }>(
    "SELECT s.owner, s.title, s.places, (SELECT COUNT(*) FROM submissions x WHERE x.study_id = s.id AND x.status = 'approved') AS approved FROM studies s WHERE s.id = ?",
    studyId,
  );
  if (!s || Number(s.approved) < s.places) return;
  await notify(s.owner, `filled:${studyId}`, {
    title: "Your project is complete",
    body: `All ${s.places} places in “${s.title}” are done. Download your results, then close it to get any unused budget back.`,
    href: `/studio/${studyId}`,
  });
}
