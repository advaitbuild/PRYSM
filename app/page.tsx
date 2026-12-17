"use client";

import { useMemo, useState } from "react";
import {
  Activity, ArrowUpRight, Bell, CalendarDays, Check, ChevronDown, CircleHelp,
  Command, Compass, Cpu, FolderKanban, Home, Inbox, Layers3, Menu, MessageSquare,
  MoreHorizontal, Plus, Search, Settings2, Sparkles, Target, TrendingUp, X,
  Zap, Clock3, CheckCircle2, Circle, Trash2
} from "lucide-react";

type Task = { id: number; title: string; area: string; done: boolean; time: string };
const initialTasks: Task[] = [
  { id: 1, title: "Review dealer performance summary", area: "Work", done: false, time: "10:30 AM" },
  { id: 2, title: "Finish PRYSM foundation", area: "Personal", done: false, time: "12:00 PM" },
  { id: 3, title: "整理 monthly expense tracker", area: "Finance", done: true, time: "Yesterday" },
  { id: 4, title: "Plan next week's priorities", area: "Personal", done: false, time: "4:00 PM" },
];

const nav = [
  { label: "Overview", icon: Home },
  { label: "My tasks", icon: CheckCircle2, count: "4" },
  { label: "Projects", icon: FolderKanban },
  { label: "Calendar", icon: CalendarDays },
  { label: "Inbox", icon: Inbox, count: "2" },
];

export default function Dashboard() {
  const [tasks, setTasks] = useState(initialTasks);
  const [active, setActive] = useState("Overview");
  const [query, setQuery] = useState("");
  const [newTask, setNewTask] = useState("");
  const [adding, setAdding] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const remaining = tasks.filter(t => !t.done).length;
  const visibleTasks = useMemo(() => tasks.filter(t => t.title.toLowerCase().includes(query.toLowerCase())), [tasks, query]);

  function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!newTask.trim()) return;
    setTasks(prev => [{ id: Date.now(), title: newTask.trim(), area: "Personal", done: false, time: "Just now" }, ...prev]);
    setNewTask(""); setAdding(false);
  }

  return (
    <main className="shell">
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand"><div className="brand-mark"><span /></div><span>PRYSM</span><span className="brand-beta">BETA</span><button className="mobile-close" onClick={() => setMenuOpen(false)}><X size={18}/></button></div>
        <div className="workspace"><div className="workspace-avatar">A</div><div><b>Personal space</b><small>Free workspace</small></div><ChevronDown size={15}/></div>
        <div className="nav-label">WORKSPACE</div>
        <nav>{nav.map(item => <button key={item.label} className={`nav-item ${active === item.label ? "active" : ""}`} onClick={() => {setActive(item.label);setMenuOpen(false);}}><item.icon size={17}/><span>{item.label}</span>{item.count && <em>{item.count}</em>}</button>)}</nav>
        <div className="nav-label projects-label">YOUR SPACE</div>
        <button className="nav-item" onClick={() => setNotice("Your personal notes space is coming soon.")}><Layers3 size={17}/><span>Notes & resources</span></button>
        <button className="nav-item" onClick={() => setNotice("AI assistant integration is not connected yet.")}><Sparkles size={17}/><span>AI assistant</span><span className="soon">SOON</span></button>
        <div className="sidebar-bottom"><div className="upgrade-card"><div className="upgrade-icon"><Zap size={16}/></div><b>Make room for more.</b><p>Your command centre, evolving with you.</p><button onClick={() => setNotice("More PRYSM capabilities will be added in upcoming releases.")}>Explore PRYSM <ArrowUpRight size={14}/></button></div><button className="nav-item" onClick={() => setNotice("Settings are not available in this prototype.")}><Settings2 size={17}/><span>Settings</span></button><div className="profile"><div className="profile-avatar">A</div><div><b>Advait</b><small>Personal account</small></div><MoreHorizontal size={18}/></div></div>
      </aside>

      <section className="main-panel">
        <header className="topbar"><div className="top-left"><button className="mobile-menu" onClick={() => setMenuOpen(true)}><Menu size={19}/></button><span className="crumb">Workspace</span><span className="slash">/</span><b>{active}</b></div><div className="top-actions"><label className="searchbox"><Search size={16}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search tasks..." /><kbd>⌘ K</kbd></label><button className="icon-btn" onClick={() => setNotice("You're all caught up.")} aria-label="Notifications"><Bell size={18}/><i/></button><div className="top-avatar">A</div></div></header>

        <div className="content">
          <div className="welcome-row"><div><div className="eyebrow"><span className="live-dot"/> THURSDAY, DECEMBER 17, 2026</div><h1>Good afternoon, Advait<span className="wave">✳</span></h1><p className="subheading">A little clarity goes a long way. Here's your overview.</p></div><button className="date-button"><CalendarDays size={16}/> Today <ChevronDown size={14}/></button></div>

          <div className="hero-card"><div className="hero-orb orb-one"/><div className="hero-orb orb-two"/><div className="hero-copy"><div className="hero-tag"><Sparkles size={13}/> YOUR DAILY BRIEF</div><h2>Make today<br/><span>count.</span></h2><p>You have {remaining} priorities waiting. Start with what matters most.</p><button className="hero-button" onClick={() => {setActive("My tasks");document.getElementById("tasks")?.scrollIntoView({behavior:"smooth"});}}>View priorities <ArrowUpRight size={16}/></button></div><div className="hero-visual"><div className="orbit orbit-a"/><div className="orbit orbit-b"/><div className="prism"><div className="prism-inner"/></div><div className="visual-caption"><span className="live-dot"/> SYSTEMS IN SYNC</div></div><div className="hero-index">01 <span>/ 04</span></div></div>

          <div className="section-heading"><div><div className="eyebrow">AT A GLANCE</div><h2>Your overview</h2></div><button className="subtle-btn" onClick={() => setNotice("Overview metrics are sample data in this prototype.")}>View insights <ArrowUpRight size={15}/></button></div>
          <div className="stats-grid"><Stat icon={<Target size={17}/>} label="Open priorities" value={String(remaining).padStart(2,"0")} change="Across your workspace" tone="violet"/><Stat icon={<Activity size={17}/>} label="Focus time" value="2.4h" change="Sample activity data" tone="blue"/><Stat icon={<TrendingUp size={17}/>} label="Completion rate" value="68%" change="Sample activity data" tone="green"/><Stat icon={<Cpu size={17}/>} label="Active projects" value="03" change="Connect your projects" tone="amber"/></div>

          <div className="lower-grid">
            <section className="panel tasks-panel" id="tasks"><div className="panel-head"><div><div className="eyebrow">STAY ON TRACK</div><h3>Today's priorities</h3></div><button className="add-button" onClick={() => setAdding(true)}><Plus size={16}/> Add task</button></div>
              {adding && <form className="add-form" onSubmit={addTask}><input autoFocus value={newTask} onChange={e => setNewTask(e.target.value)} placeholder="What needs to get done?" /><button type="submit"><Check size={16}/></button><button type="button" className="cancel-add" onClick={() => setAdding(false)}><X size={16}/></button></form>}
              <div className="task-list">{visibleTasks.map(task => <div className={`task-row ${task.done ? "task-done" : ""}`} key={task.id}><button className="check-task" onClick={() => setTasks(prev => prev.map(t => t.id === task.id ? {...t,done:!t.done}:t))} aria-label="Toggle task">{task.done ? <CheckCircle2 size={19}/> : <Circle size={19}/>}</button><div className="task-info"><b>{task.title}</b><small>{task.area}</small></div><span className="task-time"><Clock3 size={13}/>{task.time}</span><button className="delete-task" onClick={() => setTasks(prev => prev.filter(t => t.id !== task.id))} aria-label="Delete task"><Trash2 size={15}/></button></div>)}
              {visibleTasks.length === 0 && <div className="empty-state">No matching tasks. Add one to get started.</div>}</div><div className="task-footer"><span>{tasks.filter(t=>t.done).length} of {tasks.length} completed</span><div className="progress"><i style={{width:`${tasks.length ? tasks.filter(t=>t.done).length/tasks.length*100 : 0}%`}}/></div><span>{tasks.length ? Math.round(tasks.filter(t=>t.done).length/tasks.length*100):0}%</span></div>
            </section>
            <section className="panel focus-panel"><div className="panel-head"><div><div className="eyebrow">STAY INTENTIONAL</div><h3>Focus space</h3></div><button className="dots-btn" onClick={() => setNotice("Focus tools are on the roadmap.")}><MoreHorizontal size={19}/></button></div><div className="focus-art"><div className="focus-ring ring-one"/><div className="focus-ring ring-two"/><div className="focus-core"><Compass size={27}/></div></div><div className="focus-text"><b>Find your flow.</b><p>A quieter space for your most important work. Focus sessions are coming soon.</p></div><button className="focus-cta" onClick={() => setNotice("Focus timer will be available in a future release.")}>Explore focus mode <ArrowUpRight size={15}/></button></section>
          </div>
          <footer className="footer"><span>PRYSM <span className="footer-dot">·</span> YOUR SPACE, IN FOCUS</span><span><CircleHelp size={13}/> Built to bring things together.</span></footer>
        </div>
      </section>
      {notice && <div className="toast"><span>{notice}</span><button onClick={() => setNotice("")}><X size={15}/></button></div>}
    </main>
  );
}

function Stat({icon,label,value,change,tone}:{icon:React.ReactNode;label:string;value:string;change:string;tone:string}) {
  return <div className="stat-card"><div className={`stat-icon ${tone}`}>{icon}</div><span className="stat-label">{label}</span><strong>{value}</strong><small>{change}</small></div>;
}