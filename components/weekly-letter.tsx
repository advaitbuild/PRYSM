"use client";
import { useState } from "react";
export function WeeklyLetter({ name, doneTasks, openTasks, focusMinutes, spentWeek, waterMl, habits }: {
  name: string; doneTasks: number; openTasks: number; focusMinutes: number; spentWeek: number; waterMl: number; habits: number;
}) {
  const [open, setOpen] = useState(false);
  const money = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
  return (
    <section className={`surface weekly-letter ${open ? "is-open" : ""}`} aria-label="Weekly letter">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
        <div>
          <div className="eyebrow">YOUR WEEK, IN A LETTER</div>
          <h3 style={{ margin: "4px 0" }}>A quiet note on the week</h3>
          <small style={{ color: "var(--muted)" }}>Sealed until you open it. No report, just the shape of your days.</small>
        </div>
        <button type="button" className="weekly-letter-seal" aria-expanded={open} aria-label={open ? "Seal the weekly letter" : "Open the weekly letter"} onClick={() => setOpen((v) => !v)}>P</button>
      </div>
      <div className="weekly-letter-body">
        <p style={{ lineHeight: 1.75, marginTop: 16 }}>
          Dear {name}, this week you closed {doneTasks} {doneTasks === 1 ? "task" : "tasks"} and {openTasks} still {openTasks === 1 ? "waits" : "wait"} with you.
          You gave {focusMinutes} minutes to focused work, spent {money(spentWeek)} across the week,
          and drank {(waterMl / 1000).toFixed(1)} litres of water today.
          {habits > 0 ? ` ${habits} ${habits === 1 ? "habit is" : "habits are"} quietly becoming part of who you are.` : ""}
          Whatever remains unfinished can wait for tomorrow — it will still be here, and so will you.
        </p>
        <p style={{ color: "var(--muted)" }}>— PRYSM</p>
      </div>
    </section>
  );
}
