/**
 * The worker ID shown to workers and researchers, e.g. W-K3M9X2. It's derived from the
 * account id, which stays private: that id is what a browser uses to act as the worker.
 */
export const participantCode = (id: string) => `W-${id.slice(2, 8).toUpperCase()}`;
