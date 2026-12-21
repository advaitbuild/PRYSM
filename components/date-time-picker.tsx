"use client";

/* PRYSM date & time pickers — Quiet Luxury replacement for the native
   browser controls. Values stay in the exact native formats the app
   already stores: date "YYYY-MM-DD", time "HH:mm" (24h),
   datetime "YYYY-MM-DDTHH:mm". */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3 } from "lucide-react";

type BaseProps = {
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  placeholder?: string;
  className?: string;
};

const pad = (n: number) => String(n).padStart(2, "0");
export const dateKeyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseKey = (key: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || "");
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
};
const todayKey = () => dateKeyOf(new Date());
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function formatDateValue(key: string) {
  const d = parseKey(key);
  if (!d) return "";
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}
export function formatTimeValue(value: string) {
  const m = /^(\d{1,2}):(\d{2})/.exec(value || "");
  if (!m) return "";
  const h = Number(m[1]);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${m[2]} ${suffix}`;
}

/* ---------- popover shell: fixed, clamped, flips up, Esc/outside close ---------- */
function usePopover(width: number, estHeight: number) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; width: number }>({ left: 0, top: 0, width });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  const place = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const w = Math.min(width, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left, window.innerWidth - w - 12));
    const below = r.bottom + 8;
    const top = below + estHeight > window.innerHeight - 12 && r.top - estHeight - 8 > 12
      ? r.top - estHeight - 8
      : Math.min(below, Math.max(12, window.innerHeight - estHeight - 12));
    setPos({ left, top, width: w });
  }, [width, estHeight]);

  const toggle = useCallback(() => {
    setOpen((v) => {
      if (!v) place();
      return !v;
    });
  }, [place]);
  const close = useCallback((refocus = false) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    place();
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (popRef.current?.contains(t) || triggerRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); close(true); }
    };
    const onScroll = () => place();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onScroll);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, place, close]);

  return { open, setOpen, toggle, close, pos, triggerRef, popRef };
}

function Trigger({ props, display, icon, pop }: {
  props: BaseProps; display: string; icon: "date" | "time";
  pop: ReturnType<typeof usePopover>;
}) {
  const hiddenRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    hiddenRef.current?.setCustomValidity(
      props.required && !props.value && !props.disabled ? "Please choose a value." : "",
    );
  }, [props.required, props.value, props.disabled]);
  return (
    <span className={`prysm-picker ${props.className ?? ""}`}>
      <button
        type="button"
        ref={pop.triggerRef}
        className={`prysm-picker-trigger${display ? "" : " is-empty"}`}
        disabled={props.disabled}
        aria-label={props.ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={pop.open}
        onClick={pop.toggle}
      >
        <span>{display || props.placeholder || (icon === "date" ? "Select date" : "Select time")}</span>
        {icon === "date" ? <CalendarDays size={16} aria-hidden /> : <Clock3 size={16} aria-hidden />}
      </button>
      {props.required && (
        <input ref={hiddenRef} className="prysm-picker-validity" tabIndex={-1} aria-hidden="true"
          value={props.value} readOnly required={!props.disabled} />
      )}
    </span>
  );
}

function Popover({ pop, label, children }: {
  pop: ReturnType<typeof usePopover>; label: string; children: React.ReactNode;
}) {
  if (!pop.open || typeof document === "undefined") return null;
  return createPortal(
    <div ref={pop.popRef} className="prysm-picker-pop" role="dialog" aria-label={label}
      style={{ left: pop.pos.left, top: pop.pos.top, width: pop.pos.width }}>
      {children}
    </div>,
    document.body,
  );
}

/* ---------- calendar grid ---------- */
function CalendarGrid({ value, min, max, onPick, onClear, required }: {
  value: string; min?: string; max?: string;
  onPick: (key: string) => void; onClear?: () => void; required?: boolean;
}) {
  const selected = parseKey(value);
  const [view, setView] = useState(() => {
    const base = selected ?? new Date();
    return { year: base.getFullYear(), month: base.getMonth() };
  });
  const [focusKey, setFocusKey] = useState(value || todayKey());
  const gridRef = useRef<HTMLDivElement>(null);
  const tKey = todayKey();

  useEffect(() => {
    const d = parseKey(focusKey);
    if (d && (d.getFullYear() !== view.year || d.getMonth() !== view.month)) {
      setView({ year: d.getFullYear(), month: d.getMonth() });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);

  const cells = useMemo(() => {
    const first = new Date(view.year, view.month, 1);
    const lead = (first.getDay() + 6) % 7; // Monday-first
    const start = new Date(view.year, view.month, 1 - lead);
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      return { key: dateKeyOf(d), day: d.getDate(), inMonth: d.getMonth() === view.month };
    });
  }, [view]);

  const disabledKey = (key: string) => (!!min && key < min) || (!!max && key > max);
  const move = (deltaDays: number) => {
    const d = parseKey(focusKey) ?? new Date();
    d.setDate(d.getDate() + deltaDays);
    setFocusKey(dateKeyOf(d));
    requestAnimationFrame(() => {
      gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${dateKeyOf(d)}"]`)?.focus();
    });
  };
  const shiftMonth = (delta: number) => {
    setView((v) => {
      const d = new Date(v.year, v.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  return (
    <div className="prysm-cal">
      <div className="prysm-cal-head">
        <button type="button" className="prysm-cal-nav" aria-label="Previous month" onClick={() => shiftMonth(-1)}>
          <ChevronLeft size={16} />
        </button>
        <div className="prysm-cal-title">{MONTHS[view.month]} <span>{view.year}</span></div>
        <button type="button" className="prysm-cal-nav" aria-label="Next month" onClick={() => shiftMonth(1)}>
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="prysm-cal-week" aria-hidden="true">
        {WEEKDAYS.map((d) => <span key={d}>{d}</span>)}
      </div>
      <div className="prysm-cal-grid" ref={gridRef} role="grid" aria-label={`${MONTHS[view.month]} ${view.year}`}
        onKeyDown={(e) => {
          const map: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
          if (e.key in map) { e.preventDefault(); move(map[e.key]); }
          else if (e.key === "PageUp") { e.preventDefault(); shiftMonth(-1); }
          else if (e.key === "PageDown") { e.preventDefault(); shiftMonth(1); }
        }}>
        {cells.map((c) => (
          <button
            key={c.key} type="button" data-day={c.key}
            tabIndex={c.key === focusKey ? 0 : -1}
            disabled={disabledKey(c.key)}
            aria-label={formatDateValue(c.key)}
            aria-pressed={c.key === value}
            className={[
              "prysm-cal-day",
              c.inMonth ? "" : "is-outside",
              c.key === value ? "is-selected" : "",
              c.key === tKey ? "is-today" : "",
            ].join(" ")}
            onFocus={() => setFocusKey(c.key)}
            onClick={() => onPick(c.key)}
          >
            {c.day}
          </button>
        ))}
      </div>
      <div className="prysm-cal-foot">
        {!required && onClear
          ? <button type="button" className="prysm-picker-link" onClick={onClear}>Clear</button>
          : <span />}
        <button type="button" className="prysm-picker-link is-strong" disabled={disabledKey(tKey)}
          onClick={() => onPick(tKey)}>
          Today
        </button>
      </div>
    </div>
  );
}

/* ---------- time columns ---------- */
function TimeColumns({ value, onPick }: { value: string; onPick: (value: string) => void }) {
  const m = /^(\d{1,2}):(\d{2})/.exec(value || "");
  const hour24 = m ? Number(m[1]) : 10;
  const minute = m ? Number(m[2]) : 0;
  const suffix = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const minutes = useMemo(() => {
    const base = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
    return base.includes(minute) ? base : [...base, minute].sort((a, b) => a - b);
  }, [minute]);
  const emit = (h12: number, min: number, suf: string) => {
    const h = suf === "AM" ? h12 % 12 : (h12 % 12) + 12;
    onPick(`${pad(h)}:${pad(min)}`);
  };
  const col = (label: string, items: number[], current: number, pick: (n: number) => void, fmt: (n: number) => string) => (
    <div className="prysm-time-col" role="listbox" aria-label={label}>
      <span className="prysm-time-label">{label}</span>
      <div className="prysm-time-scroll">
        {items.map((n) => (
          <button key={n} type="button" role="option" aria-selected={n === current}
            className={`prysm-time-opt${n === current ? " is-selected" : ""}`}
            ref={n === current ? (el) => el?.scrollIntoView({ block: "center" }) : undefined}
            onClick={() => pick(n)}>
            {fmt(n)}
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <div className="prysm-time">
      {col("Hour", [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], hour12, (n) => emit(n, minute, suffix), (n) => String(n))}
      {col("Minute", minutes, minute, (n) => emit(hour12, n, suffix), (n) => pad(n))}
      <div className="prysm-time-col" role="listbox" aria-label="AM or PM">
        <span className="prysm-time-label">&nbsp;</span>
        <div className="prysm-time-scroll is-short">
          {["AM", "PM"].map((s) => (
            <button key={s} type="button" role="option" aria-selected={s === suffix}
              className={`prysm-time-opt${s === suffix ? " is-selected" : ""}`}
              onClick={() => emit(hour12, minute, s)}>
              {s}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------- public components ---------- */
export function DatePicker(props: BaseProps) {
  const pop = usePopover(320, 392);
  return (
    <>
      <Trigger props={props} display={formatDateValue(props.value)} icon="date" pop={pop} />
      <Popover pop={pop} label={props.ariaLabel || "Choose a date"}>
        <CalendarGrid value={props.value} min={props.min} max={props.max} required={props.required}
          onPick={(key) => { props.onChange(key); pop.close(true); }}
          onClear={() => { props.onChange(""); pop.close(true); }} />
      </Popover>
    </>
  );
}

export function TimePicker(props: BaseProps) {
  const pop = usePopover(272, 308);
  return (
    <>
      <Trigger props={props} display={formatTimeValue(props.value)} icon="time" pop={pop} />
      <Popover pop={pop} label={props.ariaLabel || "Choose a time"}>
        <TimeColumns value={props.value} onPick={(v) => props.onChange(v)} />
        <div className="prysm-cal-foot">
          {!props.required
            ? <button type="button" className="prysm-picker-link" onClick={() => { props.onChange(""); pop.close(true); }}>Clear</button>
            : <span />}
          <button type="button" className="prysm-picker-link is-strong" onClick={() => pop.close(true)}>Done</button>
        </div>
      </Popover>
    </>
  );
}

export function DateTimePicker(props: BaseProps) {
  const pop = usePopover(320, 520);
  const [datePart, timePart] = (props.value || "").split("T");
  const display = datePart
    ? formatDateValue(datePart) + (timePart ? ` · ${formatTimeValue(timePart)}` : "")
    : "";
  const emit = (date: string, time: string) => props.onChange(date ? `${date}T${time || "09:00"}` : "");
  return (
    <>
      <Trigger props={{ ...props, placeholder: props.placeholder || "Select date & time" }} display={display} icon="date" pop={pop} />
      <Popover pop={pop} label={props.ariaLabel || "Choose a date and time"}>
        <CalendarGrid value={datePart || ""} min={props.min?.slice(0, 10)} max={props.max?.slice(0, 10)} required={props.required}
          onPick={(key) => emit(key, timePart || "")}
          onClear={() => { props.onChange(""); pop.close(true); }} />
        <div className="prysm-picker-divider" />
        <TimeColumns value={timePart || ""} onPick={(t) => emit(datePart || todayKey(), t)} />
        <div className="prysm-cal-foot">
          <span />
          <button type="button" className="prysm-picker-link is-strong" onClick={() => pop.close(true)}>Done</button>
        </div>
      </Popover>
    </>
  );
}

export function MonthPicker(props: BaseProps) {
  const pop = usePopover(300, 300);
  const parsed = /^(\d{4})-(\d{2})$/.exec(props.value || "");
  const [year, setYear] = useState(parsed ? Number(parsed[1]) : new Date().getFullYear());
  useEffect(() => { if (parsed) setYear(Number(parsed[1])); }, [props.value]); // eslint-disable-line react-hooks/exhaustive-deps
  const display = parsed ? `${MONTHS[Number(parsed[2]) - 1]} ${parsed[1]}` : "";
  return (<>
    <Trigger props={{ ...props, placeholder: props.placeholder || "Select month" }} display={display} icon="date" pop={pop} />
    <Popover pop={pop} label={props.ariaLabel || "Select month"}>
      <div className="prysm-cal">
        <div className="prysm-cal-head">
          <button type="button" className="prysm-cal-nav" aria-label="Previous year" onClick={() => setYear(y => y - 1)}><ChevronLeft size={16} /></button>
          <div className="prysm-cal-title">{year}</div>
          <button type="button" className="prysm-cal-nav" aria-label="Next year" onClick={() => setYear(y => y + 1)}><ChevronRight size={16} /></button>
        </div>
        <div className="prysm-month-grid" role="grid" aria-label={`Months in ${year}`}>
          {MONTHS.map((name, i) => {
            const key = `${year}-${pad(i + 1)}`;
            const selected = props.value === key;
            return <button key={key} type="button" role="gridcell" aria-selected={selected}
              className={`prysm-month-cell${selected ? " is-selected" : ""}`}
              onClick={() => { props.onChange(key); pop.close(true); }}>{name.slice(0, 3)}</button>;
          })}
        </div>
      </div>
    </Popover>
  </>);
}
