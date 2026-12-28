"use client";
export function FinanceFlow({ daily, monthLabel }: { daily: number[]; monthLabel: string }) {
  const max = Math.max(1, ...daily);
  const w = 720, h = 180, pad = 16;
  const pts = daily.map((v, i) => [pad + (i / Math.max(1, daily.length - 1)) * (w - pad * 2), h - pad - (v / max) * (h - pad * 2)] as const);
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const area = `${line} L${w - pad},${h - pad} L${pad},${h - pad} Z`;
  return (
    <section className="surface finance-flow" aria-label="Spending flow">
      <div className="surface-head"><div><div className="eyebrow">THE MONTH, FLOWING</div><h3>Spending flow · {monthLabel}</h3></div></div>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Daily spending flow for ${monthLabel}`}>
        <path d={area} fill="color-mix(in srgb, var(--accent) 16%, transparent)" />
        <path className="finance-flow-line" d={line} fill="none" stroke="var(--accent)" strokeWidth="2.4" strokeLinecap="round" />
        {pts.map((p, i) => daily[i] > 0 ? <circle key={i} cx={p[0]} cy={p[1]} r="3" fill="var(--brass)"><title>{`Day ${i + 1}: ₹${Math.round(daily[i]).toLocaleString("en-IN")}`}</title></circle> : null)}
      </svg>
      <small style={{ color: "var(--muted)" }}>Each point is one day. Hover a point to see its spending.</small>
    </section>
  );
}
