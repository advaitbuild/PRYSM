"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ArrowUp, CheckCircle2, GripVertical, Plus, Trash2 } from "lucide-react";

type BoardTask = { id: string; title: string; area: string; due: string; priority: "High" | "Medium" | "Low"; done: boolean; status?: string; createdAt?: string; completedAt?: string; dueTime?: string; projectId?: string };
type FocusSession = { id: string; date: string; minutes: number; taskTitle?: string };
export type TimeBlock = { id: string; taskId?: string; title: string; date: string; startTime: string; endTime: string };

const localDateKey = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
};
const statusOf = (task: BoardTask) => task.done ? "Completed" : task.status || "To Do";
const taskDateKey = (value: string) => {
  if (value === "Today") return localDateKey();
  if (value === "Tomorrow") {
    const date = new Date(localDateKey() + "T12:00:00");
    date.setDate(date.getDate() + 1);
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  }
  return /^\\d{4}-\\d{2}-\\d{2}$/.test(value) ? value : "";
};

export function KanbanBoard({ tasks, columns, onColumnsChange, onMove, onEdit, onDelete, onAddTask }: {
  tasks: BoardTask[]; columns: string[]; onColumnsChange: (columns: string[]) => void;
  onMove: (taskId: string, status: string) => void; onEdit: (task: BoardTask) => void;
  onDelete: (taskId: string) => void; onAddTask: () => void;
}) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [newColumn, setNewColumn] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("All priorities");
  const [areaFilter, setAreaFilter] = useState("All categories");
  const safeColumns = columns.length ? columns : ["To Do", "In Progress", "On Hold", "Completed"];
  const areas = Array.from(new Set(tasks.map((task) => task.area).filter(Boolean))).sort();
  const visibleTasks = tasks.filter((task) => (priorityFilter === "All priorities" || task.priority === priorityFilter) && (areaFilter === "All categories" || task.area === areaFilter));
  const addColumn = () => {
    const name = newColumn.trim();
    if (!name || safeColumns.some((column) => column.toLowerCase() === name.toLowerCase())) return;
    onColumnsChange([...safeColumns, name]);
    setNewColumn("");
  };
  const removeColumn = (column: string) => {
    if (safeColumns.length <= 2 || column === "Completed" || column === "To Do") return;
    onColumnsChange(safeColumns.filter((item) => item !== column));
    tasks.filter((task) => statusOf(task) === column).forEach((task) => onMove(task.id, "To Do"));
  };
  return <section className="productivity-page">
    <div className="productivity-toolbar">
      <div><span className="eyebrow">VISUAL WORKFLOW</span><p>Move work forward. Drag a card between stages or change its status from the card.</p></div>
      <div className="kanban-toolbar-actions"><div className="kanban-filter-row"><label>Priority<select value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}><option>All priorities</option><option>High</option><option>Medium</option><option>Low</option></select></label><label>Category<select value={areaFilter} onChange={(event) => setAreaFilter(event.target.value)}><option>All categories</option>{areas.map((area) => <option key={area}>{area}</option>)}</select></label></div><button className="primary-button" onClick={onAddTask}><Plus size={15}/> Add task</button></div>
    </div>
    <div className="kanban-board" aria-label="Kanban board">
      {safeColumns.map((column) => {
        const items = visibleTasks.filter((task) => statusOf(task) === column);
        return <section className="kanban-column" key={column} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); if (draggedId) onMove(draggedId, column); setDraggedId(null); }}>
          <div className="kanban-column-head"><div><span className="kanban-column-dot"/><b>{column}</b><em>{items.length}</em></div>{column !== "Completed" && safeColumns.length > 2 && <button className="icon-quiet" title={"Remove " + column} aria-label={"Remove " + column} onClick={() => removeColumn(column)}><Trash2 size={13}/></button>}</div>
          <div className="kanban-card-list">
            {items.map((task) => <article className={"kanban-card " + (draggedId === task.id ? "is-dragging" : "")} key={task.id} draggable onDragStart={() => setDraggedId(task.id)} onDragEnd={() => setDraggedId(null)}>
              <div className="kanban-card-top"><span className={"priority priority-" + task.priority.toLowerCase()}>{task.priority}</span><GripVertical size={15}/></div>
              <button className="kanban-card-title" onClick={() => onEdit(task)}>{task.title}</button>
              <div className="kanban-card-meta"><span>{task.area}</span>{task.due && <span>{task.due}</span>}</div>
              <div className="kanban-card-actions">
                <select aria-label={"Move " + task.title} value={statusOf(task)} onChange={(event) => onMove(task.id, event.target.value)}>{safeColumns.map((name) => <option key={name}>{name}</option>)}</select>
                <button className="icon-quiet" aria-label="Edit task" onClick={() => onEdit(task)}><ArrowUp size={13}/></button>
                <button className="icon-quiet" aria-label="Delete task" onClick={() => onDelete(task.id)}><Trash2 size={13}/></button>
              </div>
            </article>)}
            {items.length === 0 && <div className="kanban-empty">Drop a task here</div>}
          </div>
        </section>;
      })}
      <form className="kanban-add-column" onSubmit={(event) => { event.preventDefault(); addColumn(); }}>
        <input aria-label="New column name" placeholder="New column..." value={newColumn} onChange={(event) => setNewColumn(event.target.value)} maxLength={32}/>
        <button className="outline-button" type="submit" disabled={!newColumn.trim()}><Plus size={14}/> Add column</button>
      </form>
    </div>
  </section>;
}

export function TimeBlocking({ tasks, blocks, onAdd, onDelete }: {
  tasks: BoardTask[]; blocks: TimeBlock[]; onAdd: (block: Omit<TimeBlock, "id">) => void; onDelete: (id: string) => void;
}) {
  const [date, setDate] = useState(localDateKey());
  const [taskId, setTaskId] = useState("");
  const [title, setTitle] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [error, setError] = useState("");
  const dayBlocks = useMemo(() => blocks.filter((block) => block.date === date).sort((a, b) => a.startTime.localeCompare(b.startTime)), [blocks, date]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const linkedTask = tasks.find((task) => task.id === taskId);
    const blockTitle = linkedTask?.title ?? title.trim();
    if (!blockTitle) { setError("Choose a task or enter a commitment title."); return; }
    if (startTime >= endTime) { setError("End time must be later than start time."); return; }
    const overlaps = dayBlocks.some((block) => startTime < block.endTime && endTime > block.startTime);
    if (overlaps) { setError("This time overlaps another commitment. Choose a free slot."); return; }
    onAdd({ date, taskId: taskId || undefined, title: blockTitle, startTime, endTime });
    setTitle(""); setTaskId(""); setError("");
  };
  return <section className="productivity-page">
    <div className="productivity-toolbar"><div><span className="eyebrow">PLAN YOUR DAY</span><p>Turn priorities into realistic calendar blocks. Overlapping commitments are prevented.</p></div><label className="timeblock-date">Planning date<input type="date" value={date} onChange={(event) => setDate(event.target.value)}/></label></div>
    <div className="timeblock-layout">
      <form className="surface timeblock-form" onSubmit={submit}>
        <div className="eyebrow">NEW TIME BLOCK</div><h3>Reserve time for what matters.</h3>
        <label>Link a task<select value={taskId} onChange={(event) => { setTaskId(event.target.value); if (event.target.value) setTitle(""); }}><option value="">No linked task</option>{tasks.filter((task) => !task.done).map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select></label>
        {!taskId && <label>Commitment title<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Deep work, meeting..." maxLength={120}/></label>}
        <div className="timeblock-time-fields"><label>Starts<input type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)}/></label><label>Ends<input type="time" value={endTime} onChange={(event) => setEndTime(event.target.value)}/></label></div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary-button" type="submit"><Plus size={15}/> Add to day</button>
      </form>
      <section className="surface timeblock-agenda"><div className="surface-head"><div><div className="eyebrow">DAILY TIMELINE</div><h3>{new Date(date + "T12:00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</h3></div><span>{dayBlocks.length} blocks</span></div>
        {dayBlocks.length ? dayBlocks.map((block) => <div className="timeblock-row" key={block.id}><div className="timeblock-time"><b>{block.startTime}</b><span>{block.endTime}</span></div><div className="timeblock-mark"/><div className="timeblock-copy"><b>{block.title}</b><small>{block.taskId ? "Linked task" : "Personal commitment"} · {Math.round((Number(block.endTime.slice(0, 2)) * 60 + Number(block.endTime.slice(3)) - Number(block.startTime.slice(0, 2)) * 60 - Number(block.startTime.slice(3))))} min</small></div><button className="icon-quiet" aria-label={"Remove " + block.title} onClick={() => onDelete(block.id)}><Trash2 size={14}/></button></div>) : <div className="kanban-empty">Your day is clear. Add a block to start planning.</div>}
      </section>
    </div>
  </section>;
}

export function ProductivityAnalytics({ tasks, focusSessions, blocks }: { tasks: BoardTask[]; focusSessions: FocusSession[]; blocks: TimeBlock[] }) {
  const today = localDateKey();
  const completed = tasks.filter((task) => task.done).length;
  const open = tasks.length - completed;
  const overdue = tasks.filter((task) => { const due = taskDateKey(task.due); return !task.done && !!due && (due < today || (due === today && !!task.dueTime && task.dueTime < new Date().toTimeString().slice(0, 5))); }).length;
  const focusMinutes = focusSessions.reduce((sum, session) => sum + session.minutes, 0);
  const recentDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today + "T12:00:00"); date.setDate(date.getDate() - (6 - index));
    const key = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
    return { key, label: date.toLocaleDateString("en-IN", { weekday: "short" }), minutes: focusSessions.filter((session) => session.date === key).reduce((sum, session) => sum + session.minutes, 0), completed: tasks.filter((task) => task.completedAt?.slice(0, 10) === key).length, blocks: blocks.filter((block) => block.date === key).length };
  });
  const maxMinutes = Math.max(60, ...recentDays.map((day) => day.minutes));
  const rate = tasks.length ? Math.round(completed / tasks.length * 100) : 0;
  const weeklyCompleted = recentDays.reduce((sum, day) => sum + day.completed, 0);
  const productiveDays = recentDays.filter((day) => day.completed > 0 || day.minutes > 0).length;
  const monthlyCompleted = tasks.filter((task) => task.completedAt?.slice(0, 7) === today.slice(0, 7)).length;
  return <section className="productivity-page">
    <div className="productivity-toolbar"><div><span className="eyebrow">YOUR MOMENTUM</span><p>A clear picture of completed work, pending tasks and time invested in focus.</p></div></div>
    <div className="analytics-metrics">
      <div className="surface analytics-metric"><span>COMPLETION RATE</span><strong>{rate}%</strong><small>{completed} of {tasks.length} tasks completed</small></div>
      <div className="surface analytics-metric"><span>OPEN TASKS</span><strong>{open}</strong><small>Across all categories</small></div>
      <div className="surface analytics-metric"><span>OVERDUE</span><strong>{overdue}</strong><small>Unfinished past-due tasks</small></div>
      <div className="surface analytics-metric"><span>FOCUS TIME</span><strong>{(focusMinutes / 60).toFixed(1)}h</strong><small>{focusSessions.length} completed sessions</small></div>
    </div>
    <div className="surface analytics-chart"><div className="surface-head"><div><div className="eyebrow">LAST 7 DAYS</div><h3>Focus activity</h3></div><span>Minutes</span></div><div className="analytics-bars">{recentDays.map((day) => <div className="analytics-bar" key={day.key}><b>{day.minutes || "—"}</b><div className="analytics-bar-track"><i style={{ height: Math.max(day.minutes ? 5 : 0, day.minutes / maxMinutes * 100) + "%" }}/></div><small>{day.label}</small><em>{day.completed} done · {day.blocks} blocks</em></div>)}</div></div>
    <div className="analytics-period-summary"><div className="surface"><span>COMPLETED · LAST 7 DAYS</span><strong>{weeklyCompleted}</strong></div><div className="surface"><span>PRODUCTIVE DAYS · LAST 7 DAYS</span><strong>{productiveDays}/7</strong></div><div className="surface"><span>COMPLETED · THIS MONTH</span><strong>{monthlyCompleted}</strong></div></div>\n    <div className="surface analytics-note"><CheckCircle2 size={17}/><p>Completion history starts tracking when a task is marked complete. Older tasks remain included in the overall completion rate, but are not assigned invented historical dates.</p></div>
  </section>;
}
