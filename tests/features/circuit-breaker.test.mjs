import test from "node:test";
import assert from "node:assert/strict";
import { withCircuitBreaker, circuitStatus, resetCircuits, CircuitOpenError } from "../../lib/circuit-breaker.ts";

test("circuit opens after repeated failures and short-circuits", async () => {
  resetCircuits();
  let calls = 0;
  const fail = async () => { calls += 1; throw new Error("upstream 500"); };
  for (let i = 0; i < 3; i++) {
    await assert.rejects(withCircuitBreaker("t1", "Test", fail, { failureThreshold: 3, cooldownMs: 60_000 }));
  }
  assert.equal(circuitStatus("t1").open, true);
  await assert.rejects(
    withCircuitBreaker("t1", "Test", fail, { failureThreshold: 3, cooldownMs: 60_000 }),
    CircuitOpenError,
  );
  assert.equal(calls, 3); // 4th call never reached the upstream
});

test("half-open trial after cooldown closes on success", async () => {
  resetCircuits();
  const fail = async () => { throw new Error("down"); };
  for (let i = 0; i < 2; i++) {
    await assert.rejects(withCircuitBreaker("t2", "Test", fail, { failureThreshold: 2, cooldownMs: 10 }));
  }
  assert.equal(circuitStatus("t2").open, true);
  await new Promise((r) => setTimeout(r, 20));
  const value = await withCircuitBreaker("t2", "Test", async () => "ok", { failureThreshold: 2, cooldownMs: 10 });
  assert.equal(value, "ok");
  assert.equal(circuitStatus("t2").open, false);
  assert.equal(circuitStatus("t2").failures, 0);
});

test("HTTP 5xx results count as failures via isFailure", async () => {
  resetCircuits();
  const fiveHundred = async () => ({ status: 503 });
  const opts = { failureThreshold: 2, cooldownMs: 60_000, isFailure: (v) => v.status >= 500 };
  await withCircuitBreaker("t3", "Test", fiveHundred, opts);
  await withCircuitBreaker("t3", "Test", fiveHundred, opts);
  assert.equal(circuitStatus("t3").open, true);
  await assert.rejects(withCircuitBreaker("t3", "Test", fiveHundred, opts), CircuitOpenError);
});
