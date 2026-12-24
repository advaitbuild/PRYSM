// Optimistic UI for frequent, low-risk actions only (likes, stars, toggles,
// pin/mute/archive, saves). Never use for payments, bookings, deletions or
// anything involving money — those wait for the server.
//
// apply() updates the screen immediately, request() runs in the background,
// and on failure rollback() restores the previous state and onError shows a
// short message. A request that resolves with an `error` field (Supabase
// style) counts as failure, as does a thrown error.
export async function runOptimistic(options: {
  apply: () => void;
  request: () => PromiseLike<{ error?: unknown } | unknown>;
  rollback: () => void;
  onError?: () => void;
}): Promise<boolean> {
  options.apply();
  try {
    const result = await options.request();
    const error = result && typeof result === "object" && "error" in result
      ? (result as { error?: unknown }).error
      : null;
    if (error) throw error;
    return true;
  } catch {
    options.rollback();
    options.onError?.();
    return false;
  }
}
