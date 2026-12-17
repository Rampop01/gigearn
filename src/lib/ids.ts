/**
 * The worker ID shown to workers and researchers, e.g. W-K3M9X2. It's derived from the
 * account id, which stays private: that id is what a browser uses to act as the worker.
 */
export const participantCode = (id: string) => `W-${id.slice(2, 8).toUpperCase()}`;

/** A researcher's own completion code: 4 to 32 letters or numbers, dashes and spaces allowed. */
export const CODE_OK = /^(?=(?:[^A-Za-z0-9]*[A-Za-z0-9]){4,32}[^A-Za-z0-9]*$)[A-Za-z0-9 _-]+$/;
export const CODE_HINT = "A completion code is 4 to 32 letters or numbers";

/** A fresh completion code like K7M2-QX9P, made in the browser (no 0/O or 1/I to mix up). */
export function newCode(): string {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const b = crypto.getRandomValues(new Uint8Array(8));
  const s = Array.from(b, (x) => A[x % A.length]).join("");
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}

/** What to paste into the survey's last page. */
export const confirmationText = (code: string) => `Thanks! Your GigEarn completion code is ${code}. Paste it on GigEarn to get paid.`;
