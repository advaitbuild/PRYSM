"use client";

import { useMemo, useState } from "react";
import { Cake, CheckCircle2, Pencil, Plus, Trash2, X } from "lucide-react";
import {
  birthdayLabel,
  daysUntilBirthday,
  isValidMonthDay,
  sortedByNextBirthday,
  type Person,
} from "@/lib/people";

export { sanitizePeople, sortedByNextBirthday, daysUntilBirthday, nextBirthdayKey, birthdayLabel, type Person } from "@/lib/people";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type Props = {
  people: Person[];
  setPeople: (updater: (previous: Person[]) => Person[]) => void;
  todayKey: string;
  notify: (message: string) => void;
};

export function PeopleBirthdays({ people, setPeople, todayKey, notify }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState("");
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const [relation, setRelation] = useState("");
  const [note, setNote] = useState("");
  const [lastContacted, setLastContacted] = useState("");
  const [search, setSearch] = useState("");

  const sorted = useMemo(() => sortedByNextBirthday(people, todayKey), [people, todayKey]);
  const visible = sorted.filter((p) =>
    (p.name + " " + (p.relation ?? "") + " " + (p.note ?? "")).toLowerCase().includes(search.trim().toLowerCase()),
  );
  const thisWeek = sorted.filter((p) => daysUntilBirthday(p.monthDay, todayKey) <= 7);
  const thisMonth = sorted.filter((p) => daysUntilBirthday(p.monthDay, todayKey) <= 30);

  const resetForm = () => {
    setEditingId(null);
    setName(""); setDay(""); setMonth(""); setYear("");
    setRelation(""); setNote(""); setLastContacted("");
    setFormOpen(false);
  };

  const openEditor = (person: Person) => {
    setEditingId(person.id);
    setName(person.name);
    setMonth(String(Number(person.monthDay.slice(0, 2))));
    setDay(String(Number(person.monthDay.slice(3, 5))));
    setYear(person.birthYear ? String(person.birthYear) : "");
    setRelation(person.relation ?? "");
    setNote(person.note ?? "");
    setLastContacted(person.lastContacted ?? "");
    setFormOpen(true);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const monthDay = `${String(Number(month)).padStart(2, "0")}-${String(Number(day)).padStart(2, "0")}`;
    if (!name.trim() || !isValidMonthDay(monthDay)) {
      notify("Naam aur sahi birthday date daalo (din + mahina).");
      return;
    }
    const birthYear = year.trim() ? Number(year) : undefined;
    if (birthYear !== undefined && (!Number.isInteger(birthYear) || birthYear < 1900 || birthYear > Number(todayKey.slice(0, 4)))) {
      notify("Birth year sahi nahi lag raha — khaali bhi chhod sakte ho.");
      return;
    }
    const record: Person = {
      id: editingId ?? crypto.randomUUID(),
      name: name.trim(),
      monthDay,
      birthYear,
      relation: relation.trim() || undefined,
      note: note.trim() || undefined,
      lastContacted: lastContacted || undefined,
    };
    if (editingId) {
      setPeople((previous) => previous.map((p) => (p.id === editingId ? record : p)));
      notify(`${record.name} update ho gaya.`);
    } else {
      setPeople((previous) => [record, ...previous]);
      notify(`${record.name} ka birthday add ho gaya · ${birthdayLabel(record, todayKey)}`);
    }
    resetForm();
  };

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">APNE LOG, APNI DATES</div>
          <h1>People &amp; Birthdays</h1>
          <p>Birthdays yaad rakho, waqt pe message karo. ⌘K se bhi add hota hai — “birthday Mom 14 Mar”.</p>
        </div>
        <button className="primary-button" onClick={() => { resetForm(); setFormOpen(true); }}>
          <Plus size={15} /> Add person
        </button>
      </div>

      <div className="reminder-summary">
        <div className="surface"><span className="eyebrow">IS HAFTE</span><strong>{thisWeek.length}</strong><small>Birthday agle 7 din mein</small></div>
        <div className="surface"><span className="eyebrow">AGLE 30 DIN</span><strong>{thisMonth.length}</strong><small>Upcoming birthdays</small></div>
        <div className="surface"><span className="eyebrow">TOTAL PEOPLE</span><strong>{people.length}</strong><small>{people.length ? "Sab sync ho rahe hain" : "Pehla naam add karo"}</small></div>
      </div>

      {formOpen && (
        <form className="surface people-form" onSubmit={submit} aria-label={editingId ? "Edit person" : "Add person"}>
          <div className="surface-head">
            <div><div className="eyebrow">{editingId ? "EDIT PERSON" : "NEW PERSON"}</div><h3>{editingId ? "Details badlo" : "Kiska birthday yaad rakhna hai?"}</h3></div>
            <button type="button" className="icon-quiet" onClick={resetForm} aria-label="Close form"><X size={16} /></button>
          </div>
          <div className="people-form-grid">
            <label>Naam<input autoFocus required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Mom, Vaibhav bhai" maxLength={120} /></label>
            <label>Relation (optional)<input value={relation} onChange={(e) => setRelation(e.target.value)} placeholder="Family, Dost, Bhai…" maxLength={80} /></label>
            <label>Din<input required type="number" min="1" max="31" value={day} onChange={(e) => setDay(e.target.value)} placeholder="14" /></label>
            <label>Mahina
              <select required value={month} onChange={(e) => setMonth(e.target.value)}>
                <option value="">Chuno</option>
                {MONTH_NAMES.map((label, index) => <option key={label} value={index + 1}>{label}</option>)}
              </select>
            </label>
            <label>Saal (optional)<input type="number" min="1900" max={todayKey.slice(0, 4)} value={year} onChange={(e) => setYear(e.target.value)} placeholder="Pata ho toh" /></label>
            <label>Last baat kab hui (optional)<input type="date" value={lastContacted} onChange={(e) => setLastContacted(e.target.value)} /></label>
            <label className="people-form-wide">Note (optional)<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Gift idea, pasand, kuch bhi" maxLength={500} /></label>
          </div>
          <div className="dialog-actions">
            <button type="button" className="outline-button" onClick={resetForm}>Cancel</button>
            <button type="submit" className="primary-button">{editingId ? "Save changes" : "Add to PRYSM"}</button>
          </div>
        </form>
      )}

      <section className="surface reminder-list">
        <div className="surface-head">
          <div><div className="eyebrow">UPCOMING</div><h3>Birthdays, sabse paas wala pehle</h3></div>
          {people.length > 3 && (
            <input className="people-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Naam dhundo…" aria-label="Search people" />
          )}
        </div>
        {visible.map((person) => {
          const days = daysUntilBirthday(person.monthDay, todayKey);
          return (
            <div className={`reminder-row people-row ${days === 0 ? "is-today" : days <= 7 ? "is-soon" : ""}`} key={person.id}>
              <div className="reminder-mark"><Cake size={16} /></div>
              <div className="reminder-copy">
                <b>{person.name}{person.relation ? <small className="people-relation"> · {person.relation}</small> : null}</b>
                <small>
                  {birthdayLabel(person, todayKey)}
                  {person.note ? ` · ${person.note}` : ""}
                  {person.lastContacted ? ` · last baat ${person.lastContacted}` : ""}
                </small>
              </div>
              <span className={days === 0 ? "reminder-date overdue" : "reminder-date"}>
                {days === 0 ? "Aaj 🎂" : days === 1 ? "Kal" : `${days} din`}
              </span>
              <button
                className="icon-quiet"
                title="Aaj baat ho gayi"
                aria-label={`Mark ${person.name} contacted today`}
                onClick={() => {
                  setPeople((previous) => previous.map((p) => (p.id === person.id ? { ...p, lastContacted: todayKey } : p)));
                  notify(`${person.name} se baat note kar li.`);
                }}
              >
                <CheckCircle2 size={14} />
              </button>
              <button className="icon-quiet" aria-label={`Edit ${person.name}`} onClick={() => openEditor(person)}><Pencil size={14} /></button>
              <button
                className="icon-quiet"
                aria-label={`Delete ${person.name}`}
                onClick={() => {
                  if (window.confirm(`${person.name} ko People se hata dein?`)) {
                    setPeople((previous) => previous.filter((p) => p.id !== person.id));
                    notify(`${person.name} hata diya.`);
                  }
                }}
              >
                <Trash2 size={14} />
              </button>
            </div>
          );
        })}
        {people.length === 0 && (
          <div className="empty-state">
            Abhi koi nahi hai. Pehla birthday add karo — yahan se, ya ⌘K dabaa ke “birthday Mom 14 Mar” type karo.
          </div>
        )}
        {people.length > 0 && visible.length === 0 && <div className="empty-state">Is naam ka koi nahi mila.</div>}
      </section>
    </>
  );
}
