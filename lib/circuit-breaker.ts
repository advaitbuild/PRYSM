/**
 * Per-instance circuit breaker for upstream services (Google, YouTube).
 *
 * After `failureThreshold` consecutive failures the circuit opens for
 * `cooldownMs`: calls short-circuit immediately with a clean
 * CircuitOpenError instead of hammering a struggling upstream.
 * After the cooldown one half-open trial call is allowed; success
 * closes the circuit, failure re-opens it for another cooldown.
 *
 * Honest limit: state is in-memory per server instance. On Vercel
 * each warm instance keeps its own breaker, so this bounds retry
 * storms per instance rather than globally — no Redis needed.
 */

export class CircuitOpenError extends Error {
  code = "circuit_open";
  constructor(service: string) {
    super(`${service} is unavailable right now. Try again in a moment.`);
    this.name = "CircuitOpenError";
  }
}

type BreakerState = {
  failures: number;
  openedAt: number | null;
  trialInFlight: boolean;
};

const breakers = new Map<string, BreakerState>();

export type BreakerOptions = {
  failureThreshold?: number;
  cooldownMs?: number;
  /** Decide whether a resolved value counts as a failure (e.g. HTTP 5xx). */
  isFailure?: (value: never) => boolean;
};

function stateFor(name: string): BreakerState {
  let state = breakers.get(name);
  if (!state) {
    state = { failures: 0, openedAt: null, trialInFlight: false };
    breakers.set(name, state);
  }
  return state;
}

export function circuitStatus(name: string) {
  const state = stateFor(name);
  return {
    failures: state.failures,
    open: state.openedAt !== null,
    openedAt: state.openedAt,
  };
}

/** Test hook: forget all breaker state. */
export function resetCircuits() {
  breakers.clear();
}

export async function withCircuitBreaker<T>(
  name: string,
  serviceLabel: string,
  fn: () => Promise<T>,
  options: BreakerOptions = {},
): Promise<T> {
  const threshold = options.failureThreshold ?? 5;
  const cooldownMs = options.cooldownMs ?? 30_000;
  const state = stateFor(name);

  if (state.openedAt !== null) {
    const elapsed = Date.now() - state.openedAt;
    if (elapsed < cooldownMs || state.trialInFlight) {
      throw new CircuitOpenError(serviceLabel);
    }
    // Half-open: exactly one trial call goes through.
    state.trialInFlight = true;
    try {
      const value = await fn();
      if (options.isFailure?.(value as never)) throw new Error("upstream failure");
      state.failures = 0;
      state.openedAt = null;
      return value;
    } catch (error) {
      state.openedAt = Date.now();
      state.failures = threshold;
      throw error;
    } finally {
      state.trialInFlight = false;
    }
  }

  try {
    const value = await fn();
    if (options.isFailure?.(value as never)) {
      state.failures += 1;
      if (state.failures >= threshold) state.openedAt = Date.now();
    } else {
      state.failures = 0;
    }
    return value;
  } catch (error) {
    state.failures += 1;
    if (state.failures >= threshold) state.openedAt = Date.now();
    throw error;
  }
}
