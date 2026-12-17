"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  Activity, ArrowDownLeft, ArrowUpRight, Bell, CalendarDays, Check, CheckCircle2,
  ChevronLeft, ChevronRight, Circle, Clock3, Command, Compass, CreditCard, FolderKanban,
  Home, Inbox, LayoutGrid, ListTodo, Menu, MessageSquare, MoreHorizontal, NotebookPen, Cloud,
  Plus, Search, Settings2, Sparkles, Target, Timer, TrendingUp, Wallet, X, Zap,
  Trash2, Play, Pause, RotateCcw, PanelLeftClose, SlidersHorizontal, CircleHelp, LogOut, Pencil
} from "lucide-react";

type Task = { id: string; title: string; area: string; due: string; priority: "High"|"Medium"|"Low"; done: boolean };
type Project = { id: string; name: string; category: string; progress: number; color: string };
type Note = { id: string; title: string; body: string; updated: string };
type Expense = { id: string; title: string; category: string; amount: number; date: string };
const seedTasks: Task[] = [
 {id:"t1",title:"Review dealer performance summary",area:"Work",due:"Today",priority:"High",done:false},
 {id:"t2",title:"Finish PRYSM foundation",area:"Personal",due:"Today",priority:"High",done:false},
 {id:"t3",title:"Update monthly expense tracker",area:"Finance",due:"Today",priority:"Medium",done:false},
 {id:"t4",title:"Plan next week's priorities",area:"Personal",due:"Tomorrow",priority:"Low",done:true}
];
const seedProjects: Project[] = [
 {id:"p1",name:"PRYSM Command Centre",category:"Personal product",progress:35,color:"violet"},
 {id:"p2",name:"Dealer Performance MIS",category:"Work",progress:72,color:"blue"},
 {id:"p3",name:"Personal Finance Tracker",category:"Finance",progress:58,color:"green"}
];
const seedNotes: Note[] = [{id:"n1",title:"PRYSM — product direction",body:"One place to manage work, personal priorities, projects, money and ideas. Keep it fast, useful and calm.",updated:"Today"},{id:"n2",title:"Ideas to explore",body:"Voice-first assistant\nSmart daily brief\nCalendar integrations\nExpense insights",updated:"Yesterday"}];
const seedExpenses: Expense[] = [{id:"e1",title:"Lunch",category:"Food",amount:240,date:"Today"},{id:"e2",title:"Metro",category:"Travel",amount:60,date:"Today"},{id:"e3",title:"Coffee",category:"Food",amount:140,date:"Yesterday"}];
const money = (n:number) => new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(n);
const today = () => {const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
const dateInputValue = (value:string) => {if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value;const d=new Date(today()+"T12:00:00");if(value==="Tomorrow")d.setDate(d.getDate()+1);else if(value!=="Today")return "";return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
const dueLabel = (value:string) => {if(!value)return "No due date";if(value==="Today"||value==="Tomorrow"||value==="This week"||value==="Someday")return value;const d=new Date(value+"T12:00:00");if(Number.isNaN(d.getTime()))return value;const t=new Date(today()+"T12:00:00");const diff=Math.round((d.getTime()-t.getTime())/86400000);if(diff===0)return "Today";if(diff===1)return "Tomorrow";return d.toLocaleDateString("en-IN",{day:"numeric",month:"short",year:d.getFullYear()===t.getFullYear()?undefined:"numeric"});};
const isOverdue = (task:Task) => !task.done && /^\d{4}-\d{2}-\d{2}$/.test(task.due) && task.due<today();

export default function Dashboard() {
 const [view,setView]=useState("Overview");
 const [tasks,setTasks]=useState<Task[]>(seedTasks);
 const [projects,setProjects]=useState<Project[]>(seedProjects);
 const [notes,setNotes]=useState<Note[]>(seedNotes);
 const [expenses,setExpenses]=useState<Expense[]>(seedExpenses);
 const [query,setQuery]=useState("");
 const [modal,setModal]=useState<"task"|"project"|"expense"|"note"|null>(null);
 const [commandOpen,setCommandOpen]=useState(false);
 const [mobileOpen,setMobileOpen]=useState(false);
 const [notice,setNotice]=useState("");
 const [focusSeconds,setFocusSeconds]=useState(25*60);
 const [focusRunning,setFocusRunning]=useState(false);
 const [focusMode,setFocusMode]=useState("Focus");
 const [month,setMonth]=useState(new Date());
 const [selectedNote,setSelectedNote]=useState<string|null>(null);
 const [formTitle,setFormTitle]=useState("");
 const [formExtra,setFormExtra]=useState("");
 const [formAmount,setFormAmount]=useState("");
 const [formCategory,setFormCategory]=useState("Personal");
 const [formPriority,setFormPriority]=useState<"High"|"Medium"|"Low">("Medium");
 const [hydrated,setHydrated]=useState(false);
 const [cloudUserId,setCloudUserId]=useState<string|null>(null);
 const [accountOpen,setAccountOpen]=useState(false);
 const [priorityFilter,setPriorityFilter]=useState("All priorities");
 const [statusFilter,setStatusFilter]=useState("All tasks");
 const [areaFilter,setAreaFilter]=useState("All categories");
 const [editingTaskId,setEditingTaskId]=useState<string|null>(null);
 const [accountEmail,setAccountEmail]=useState("");

 useEffect(()=>{
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!url||!anon){try{const saved=localStorage.getItem("prysm-v1");if(saved){const d=JSON.parse(saved);setTasks(d.tasks??seedTasks);setProjects(d.projects??seedProjects);setNotes(d.notes??seedNotes);setExpenses(d.expenses??seedExpenses);}}catch{}setHydrated(true);return;}
  try{const saved=localStorage.getItem("prysm-v1");if(saved){const d=JSON.parse(saved);setTasks(d.tasks??seedTasks);setProjects(d.projects??seedProjects);setNotes(d.notes??seedNotes);setExpenses(d.expenses??seedExpenses);}}catch{}
  const supabase=createClient(url,anon);
  let alive=true;
  supabase.auth.getSession().then(async({data})=>{
   if(!alive)return;
   const user=data.session?.user;
   setAccountEmail(user?.email??"");
   if(!user){window.location.replace("/login");return;}
   const {data:cloud,error}=await supabase.from("workspace_state").select("payload").eq("user_id",user.id).maybeSingle();
   if(!alive)return;
   if(error){setNotice(`Cloud load failed: ${error.message}${error.code?` (code ${error.code})`:""}`);}
   if(cloud?.payload){const d=cloud.payload as {tasks?:Task[];projects?:Project[];notes?:Note[];expenses?:Expense[]};setTasks(d.tasks??[]);setProjects(d.projects??[]);setNotes(d.notes??[]);setExpenses(d.expenses??[]);}
   setCloudUserId(user.id);setHydrated(true);
  });
  const {data:listener}=supabase.auth.onAuthStateChange((_event,session)=>{if(!session)window.location.replace("/login");});
  return()=>{alive=false;listener.subscription.unsubscribe();};
 },[]);
 useEffect(()=>{
  if(!hydrated)return;
  const payload={tasks,projects,notes,expenses};
  localStorage.setItem("prysm-v1",JSON.stringify(payload));
  if(!cloudUserId)return;
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;const anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!url||!anon)return;
  const timer=window.setTimeout(()=>{const supabase=createClient(url,anon);supabase.from("workspace_state").upsert({user_id:cloudUserId,payload,updated_at:new Date().toISOString()},{onConflict:"user_id"}).then(({error})=>{if(error)setNotice(`Cloud sync failed: ${error.message}${error.code?` (code ${error.code})`:""}. Changes remain on this device.`);});},700);
  return()=>window.clearTimeout(timer);
 },[tasks,projects,notes,expenses,hydrated,cloudUserId]);
 useEffect(()=>{if(!focusRunning)return;const id=window.setInterval(()=>setFocusSeconds(s=>{if(s<=1){setFocusRunning(false);setNotice("Focus session complete. Take a short break.");return 0;}return s-1;}),1000);return()=>window.clearInterval(id);},[focusRunning]);
 useEffect(()=>{const handler=(e:KeyboardEvent)=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"){e.preventDefault();setCommandOpen(v=>!v)}if(e.key==="Escape"){setModal(null);setCommandOpen(false);setMobileOpen(false)}};window.addEventListener("keydown",handler);return()=>window.removeEventListener("keydown",handler)},[]);
 const openTasks=tasks.filter(t=>!t.done).length;
 const doneTasks=tasks.filter(t=>t.done).length;
 const spent=expenses.reduce((a,e)=>a+e.amount,0);
 const taskAreas=useMemo(()=>Array.from(new Set(tasks.map(t=>t.area).filter(Boolean))).sort(),[tasks]);
 const filteredTasks=useMemo(()=>tasks.filter(t=>(t.title+" "+t.area+" "+dueLabel(t.due)).toLowerCase().includes(query.toLowerCase())&&(priorityFilter==="All priorities"||t.priority===priorityFilter)&&(areaFilter==="All categories"||t.area===areaFilter)&&(statusFilter==="All tasks"||(statusFilter==="Open"&&!t.done)||(statusFilter==="Completed"&&t.done)||(statusFilter==="Overdue"&&isOverdue(t)))),[tasks,query,priorityFilter,areaFilter,statusFilter]);
 const fmtTime=(s:number)=>String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0");
 function resetForm(){setFormTitle("");setFormExtra("");setFormAmount("");setFormCategory("Personal");setFormPriority("Medium");setEditingTaskId(null);setModal(null)}
 function openTaskEditor(task:Task){setEditingTaskId(task.id);setFormTitle(task.title);setFormExtra(dateInputValue(task.due));setFormCategory(task.area);setFormPriority(task.priority);setModal("task");}
 function submitForm(e:React.FormEvent){e.preventDefault();if(!formTitle.trim())return;
  if(modal==="task"){if(editingTaskId){setTasks(p=>p.map(t=>t.id===editingTaskId?{...t,title:formTitle.trim(),area:formCategory,due:formExtra,priority:formPriority}:t));}else{setTasks(p=>[{id:crypto.randomUUID(),title:formTitle.trim(),area:formCategory,due:formExtra,priority:formPriority,done:false},...p]);}}
  if(modal==="project")setProjects(p=>[{id:crypto.randomUUID(),name:formTitle.trim(),category:formCategory,progress:0,color:"violet"},...p]);
  if(modal==="note"){const n={id:crypto.randomUUID(),title:formTitle.trim(),body:formExtra,updated:"Just now"};setNotes(p=>[n,...p]);setSelectedNote(n.id);}
  if(modal==="expense")setExpenses(p=>[{id:crypto.randomUUID(),title:formTitle.trim(),category:formCategory,amount:Number(formAmount)||0,date:"Today"},...p]);
  resetForm();
 }
 const nav=[{name:"Overview",icon:Home},{name:"Tasks",icon:ListTodo,badge:String(openTasks)},{name:"Projects",icon:FolderKanban},{name:"Calendar",icon:CalendarDays},{name:"Notes",icon:NotebookPen},{name:"Finance",icon:Wallet},{name:"Focus",icon:Timer}];
 const go=(name:string)=>{setView(name);setMobileOpen(false);setQuery("");};
 const activeNote=notes.find(n=>n.id===selectedNote);

 return <main className="app-shell">
  <aside className={`sidebar ${mobileOpen?"sidebar-open":""}`}>
   <div className="brand"><span>PRYSM</span><button className="close-mobile" onClick={()=>setMobileOpen(false)}><X size={17}/></button></div>
   <div className="workspace-switch"><div className="workspace-avatar">A</div><div><b>Personal space</b><small>Private workspace</small></div><span className="coming">PERSONAL</span></div>
   <div className="nav-caption">COMMAND CENTRE</div><nav>{nav.map(item=><button key={item.name} className={`nav-link ${view===item.name?"selected":""}`} onClick={()=>go(item.name)}><item.icon size={17}/><span>{item.name}</span>{item.badge&&<em>{item.badge}</em>}</button>)}</nav>
   <div className="nav-caption space-caption">QUICK ACCESS</div>
   <button className="nav-link" onClick={()=>setCommandOpen(true)}><Command size={17}/><span>Command palette</span><kbd>⌘ K</kbd></button>
   <div className="nav-link" style={{cursor:"default"}}><Cloud size={17}/><span>Cloud workspace</span><i className="coming">{cloudUserId?"SYNCED":"LOCAL"}</i></div>
   <div className="sidebar-bottom"><div className="sidebar-promo"><div className="promo-icon"><Zap size={16}/></div><b>Your life, in focus.</b><p>One calm place for everything that moves you forward.</p><span>PRYSM COMMAND CENTRE</span></div><button className="nav-link" onClick={()=>{window.location.href="/settings"}}><Settings2 size={17}/><span>Settings</span></button><div className="user-profile"><div className="user-avatar">A</div><div><b>{accountEmail||"Your account"}</b><small>{cloudUserId?"Cloud workspace":"Local workspace"}</small></div><button className="profile-settings" onClick={()=>{window.location.href="/settings"}} aria-label="Open settings"><Settings2 size={16}/></button></div></div>
  </aside>
  <section className="main-area">
   <header className="topbar"><div className="crumbs"><button className="mobile-trigger" onClick={()=>setMobileOpen(true)}><Menu size={19}/></button><span>Workspace</span><b>/</b><strong>{view}</strong></div><div className="top-tools"><label className="global-search"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search this space..."/><kbd>⌘ K</kbd></label><button className="top-icon" onClick={()=>setNotice("You're all caught up.")}><Bell size={18}/><i/></button><div className="account-wrap"><button className="top-avatar" onClick={()=>setAccountOpen(v=>!v)} aria-label="Account menu" aria-expanded={accountOpen}>A</button>{accountOpen&&<div className="account-menu"><div className="account-menu-user"><b>{accountEmail||"PRYSM account"}</b><small>{cloudUserId?"Cloud workspace":"Local workspace"}</small></div><button onClick={()=>{setAccountOpen(false);window.location.href="/settings"}}><Settings2 size={15}/> Settings</button><button className="signout-action" onClick={async()=>{const url=process.env.NEXT_PUBLIC_SUPABASE_URL;const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;if(url&&key){const supabase=createClient(url,key);const {error}=await supabase.auth.signOut();if(error){setNotice("Sign out failed: "+error.message);return;}}window.location.href="/login";}}><LogOut size={15}/> Sign out</button></div>}</div></div></header>
   <div className="page-content">
    {view==="Overview"&&<><div className="welcome-line"><div><div className="eyebrow"><span className="pulse"/> THURSDAY, DECEMBER 17, 2026</div><h1>Good afternoon, Advait <span>✳</span></h1><p className="muted">Your space is ready. Let's make today count.</p></div><button className="outline-button" onClick={()=>go("Calendar")}><CalendarDays size={15}/> Open calendar</button></div>
     <section className="hero-banner"><div className="hero-glow"/><div className="hero-copy"><div className="hero-label"><Sparkles size={13}/> THE DAILY BRIEF</div><h2>Clarity creates<br/><span>momentum.</span></h2><p>You have <b>{openTasks} open priorities</b> across your workspace. Pick one and move it forward.</p><button className="primary-button" onClick={()=>go("Tasks")}>See my priorities <ArrowUpRight size={15}/></button></div><div className="hero-art"><div className="orbit orbit1"/><div className="orbit orbit2"/><div className="crystal"><div/></div><small><span className="pulse"/> YOUR SYSTEM IS READY</small></div><div className="hero-counter">01 <span>/ 07</span></div></section>
     <div className="section-title"><div><div className="eyebrow">YOUR WORLD, AT A GLANCE</div><h2>Overview</h2></div><span className="updated">{cloudUserId?"Synced to your cloud workspace":"Saved on this device"}</span></div>
     <div className="metrics-grid"><Metric icon={<Target/>} label="Open priorities" value={String(openTasks).padStart(2,"0")} sub={`${doneTasks} completed`} tone="purple"/><Metric icon={<FolderKanban/>} label="Active projects" value={String(projects.length).padStart(2,"0")} sub="Your current initiatives" tone="blue"/><Metric icon={<Wallet/>} label="Tracked expenses" value={money(spent)} sub={`${expenses.length} entries recorded`} tone="green"/><Metric icon={<Activity/>} label="Completion" value={tasks.length?Math.round(doneTasks/tasks.length*100)+"%":"0%"} sub="Based on your task list" tone="amber"/></div>
     <div className="overview-grid"><section className="surface tasks-surface"><div className="surface-head"><div><div className="eyebrow">MAKE PROGRESS</div><h3>Today's priorities</h3></div><button className="text-action" onClick={()=>setModal("task")}><Plus size={15}/> Add task</button></div><TaskList tasks={filteredTasks.slice(0,5)} toggle={id=>setTasks(p=>p.map(t=>t.id===id?{...t,done:!t.done}:t))} remove={id=>setTasks(p=>p.filter(t=>t.id!==id))} edit={openTaskEditor}/><button className="view-all" onClick={()=>go("Tasks")}>View all tasks <ArrowUpRight size={14}/></button></section>
      <section className="surface projects-surface"><div className="surface-head"><div><div className="eyebrow">WHAT YOU'RE BUILDING</div><h3>Projects</h3></div><button className="icon-quiet" onClick={()=>go("Projects")}><ArrowUpRight size={16}/></button></div>{projects.slice(0,3).map(p=><div className="project-mini" key={p.id}><div className={`project-symbol ${p.color}`}><FolderKanban size={16}/></div><div className="project-info"><b>{p.name}</b><small>{p.category}</small><div className="thin-progress"><i style={{width:p.progress+"%"}}/></div></div><span>{p.progress}%</span></div>)}<button className="view-all" onClick={()=>go("Projects")}>Explore projects <ArrowUpRight size={14}/></button></section></div>
     <div className="bottom-grid"><section className="surface"><div className="surface-head"><div><div className="eyebrow">RECENT THOUGHTS</div><h3>Notes</h3></div><button className="text-action" onClick={()=>setModal("note")}><Plus size={15}/> New note</button></div>{notes.slice(0,2).map(n=><button className="note-row" key={n.id} onClick={()=>{setSelectedNote(n.id);go("Notes")}}><NotebookPen size={16}/><span><b>{n.title}</b><small>{n.updated}</small></span><ChevronRight size={15}/></button>)}</section><section className="surface spending-surface"><div className="surface-head"><div><div className="eyebrow">MONEY SNAPSHOT</div><h3>Recent spending</h3></div><button className="icon-quiet" onClick={()=>go("Finance")}><ArrowUpRight size={16}/></button></div><div className="spend-total">{money(spent)}</div><span className="muted tiny">{cloudUserId?"Synced to your cloud workspace":"Tracked in this workspace"}</span><div className="spend-cats">{["Food","Travel","Personal"].map(cat=><div key={cat}><span>{cat}</span><b>{money(expenses.filter(e=>e.category===cat).reduce((a,e)=>a+e.amount,0))}</b></div>)}</div></section></div>
    </>}
    {view==="Tasks"&&<><PageHeading eyebrow="GET IT OUT OF YOUR HEAD" title="Tasks" desc="Capture, organise and finish what matters." action="Add task" onAction={()=>setModal("task")}/><div className="surface full-surface"><div className="task-filters"><label><span>Priority</span><select className="priority-filter" value={priorityFilter} onChange={e=>setPriorityFilter(e.target.value)}><option>All priorities</option><option>High</option><option>Medium</option><option>Low</option></select></label><label><span>Status</span><select className="priority-filter" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option>All tasks</option><option>Open</option><option>Completed</option><option>Overdue</option></select></label><label><span>Category</span><select className="priority-filter" value={areaFilter} onChange={e=>setAreaFilter(e.target.value)}><option>All categories</option>{taskAreas.map(area=><option key={area}>{area}</option>)}</select></label><span className="task-count">{filteredTasks.length} shown · {openTasks} open · {doneTasks} completed</span></div><TaskList tasks={filteredTasks} toggle={id=>setTasks(p=>p.map(t=>t.id===id?{...t,done:!t.done}:t))} remove={id=>setTasks(p=>p.filter(t=>t.id!==id))} edit={openTaskEditor} detailed/></div></>}
    {view==="Projects"&&<><PageHeading eyebrow="THINK BIGGER, BUILD BETTER" title="Projects" desc="A clear view of the things you're moving forward." action="New project" onAction={()=>setModal("project")}/><div className="project-grid">{projects.map(p=><div className="surface project-card" key={p.id}><div className={`project-symbol large ${p.color}`}><FolderKanban size={20}/></div><div className="project-card-top"><span>{p.category}</span><button className="icon-quiet" onClick={()=>setProjects(v=>v.filter(x=>x.id!==p.id))}><Trash2 size={15}/></button></div><h3>{p.name}</h3><p>Keep your next milestone visible and your momentum steady.</p><div className="project-progress-label"><span>Progress</span><b>{p.progress}%</b></div><input className="progress-slider" type="range" min="0" max="100" value={p.progress} onChange={e=>setProjects(v=>v.map(x=>x.id===p.id?{...x,progress:Number(e.target.value)}:x))}/></div>)}</div></>}
    {view==="Calendar"&&<><PageHeading eyebrow="SEE THE BIGGER PICTURE" title="Calendar" desc="A lightweight view of your month and upcoming priorities."/><div className="surface calendar-surface"><div className="calendar-head"><div><h3>{month.toLocaleDateString("en-IN",{month:"long",year:"numeric"})}</h3><small>Tasks scheduled by due date</small></div><div><button className="icon-quiet" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))}><ChevronLeft/></button><button className="icon-quiet" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))}><ChevronRight/></button></div></div><CalendarGrid month={month} tasks={tasks}/></div></>}
    {view==="Notes"&&<><PageHeading eyebrow="THINK IT. SAVE IT." title="Notes" desc="A home for ideas, references and things worth remembering." action="New note" onAction={()=>setModal("note")}/><div className="notes-layout"><div className="surface notes-list">{notes.map(n=><button key={n.id} className={`note-select ${selectedNote===n.id?"note-active":""}`} onClick={()=>setSelectedNote(n.id)}><NotebookPen size={16}/><span><b>{n.title}</b><small>{n.updated}</small></span></button>)}{notes.length===0&&<Empty text="Your notes will appear here."/>}</div><div className="surface note-editor">{activeNote?<><div className="note-editor-top"><span>PERSONAL NOTE</span><button className="icon-quiet" onClick={()=>setNotes(p=>p.filter(n=>n.id!==activeNote.id))}><Trash2 size={15}/></button></div><h2>{activeNote.title}</h2><textarea value={activeNote.body} onChange={e=>setNotes(p=>p.map(n=>n.id===activeNote.id?{...n,body:e.target.value,updated:"Edited just now"}:n))} placeholder="Start writing..."/><small className="muted">{cloudUserId?"Changes sync automatically to your cloud workspace.":"Changes save on this device."}</small></>:<Empty text="Select a note or create a new one."/>}</div></div></>}
    {view==="Finance"&&<><PageHeading eyebrow="KNOW WHERE IT GOES" title="Finance tracker" desc="A simple spending log. Your entries stay in this browser." action="Add expense" onAction={()=>setModal("expense")}/><div className="finance-summary"><div className="surface finance-total"><span className="eyebrow">RECORDED SPENDING</span><strong>{money(spent)}</strong><small>{expenses.length} expense entries</small></div><div className="surface finance-total"><span className="eyebrow">AVERAGE ENTRY</span><strong>{money(expenses.length?spent/expenses.length:0)}</strong><small>Across recorded expenses</small></div></div><div className="surface full-surface"><div className="surface-head"><div><div className="eyebrow">YOUR TRANSACTIONS</div><h3>Recent expenses</h3></div></div>{expenses.length?expenses.map(e=><div className="expense-row" key={e.id}><div className="expense-icon"><CreditCard size={16}/></div><div className="expense-info"><b>{e.title}</b><small>{e.category} · {e.date}</small></div><strong>{money(e.amount)}</strong><button className="icon-quiet" onClick={()=>setExpenses(p=>p.filter(x=>x.id!==e.id))}><Trash2 size={15}/></button></div>):<Empty text="No expenses yet. Add your first entry."/>}</div></>}
    {view==="Focus"&&<><PageHeading eyebrow="PROTECT YOUR ATTENTION" title="Focus mode" desc="A simple focus timer to help you work in deliberate blocks."/><div className="surface focus-surface"><div className="focus-tabs">{["Focus","Short break","Long break"].map((m,i)=><button className={focusMode===m?"focus-tab-active":""} onClick={()=>{setFocusMode(m);setFocusRunning(false);setFocusSeconds([25,5,15][i]*60)}} key={m}>{m}</button>)}</div><div className="timer-face"><div className="timer-ring"><span>{fmtTime(focusSeconds)}</span><small>{focusMode.toUpperCase()}</small></div></div><div className="timer-controls"><button className="primary-button" onClick={()=>setFocusRunning(v=>!v)}>{focusRunning?<Pause size={16}/>:<Play size={16}/>} {focusRunning?"Pause":"Start session"}</button><button className="outline-button" onClick={()=>{setFocusRunning(false);setFocusSeconds(focusMode==="Focus"?1500:focusMode==="Short break"?300:900)}}><RotateCcw size={15}/> Reset</button></div><p className="muted">Timer runs while this page is open. Keep one thing in focus.</p></div></>}
   </div>
   <footer className="footer"><span>PRYSM <i>·</i> YOUR SPACE, IN FOCUS</span><span><span className="pulse"/> {cloudUserId?"Cloud workspace · Sync enabled":"Local workspace · Data saved on this device"}</span></footer>
  </section>
  {modal&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)resetForm()}}><form className="dialog" onSubmit={submitForm}><div className="dialog-head"><div><div className="eyebrow">QUICK CAPTURE</div><h3>{modal==="task"?(editingTaskId?"Edit task":"Create a task"):modal==="project"?"Create a project":modal==="note"?"Create a note":"Add an expense"}</h3></div><button type="button" className="icon-quiet" onClick={resetForm}><X/></button></div><label>Title<input autoFocus required value={formTitle} onChange={e=>setFormTitle(e.target.value)} placeholder={modal==="task"?"What needs doing?":modal==="project"?"Project name":modal==="note"?"Note title":"What did you spend on?"}/></label>{modal!=="project"&&modal!=="expense"&&<label>{modal==="task"?"Due":"Content"}{modal==="task"?<input type="date" value={formExtra} onChange={e=>setFormExtra(e.target.value)}/>:<textarea value={formExtra} onChange={e=>setFormExtra(e.target.value)} placeholder="Write your thoughts..."/>}</label>}{modal==="expense"&&<label>Amount (₹)<input type="number" min="0" step="1" required value={formAmount} onChange={e=>setFormAmount(e.target.value)} placeholder="0"/></label>}<label>Category<select value={formCategory} onChange={e=>setFormCategory(e.target.value)}>{(modal==="expense"?["Food","Travel","Shopping","Bills","Health","Personal","Other"]:["Work","Personal","Finance","Learning","Other"]).map(c=><option key={c}>{c}</option>)}</select></label>{modal==="task"&&<label>Priority<select value={formPriority} onChange={e=>setFormPriority(e.target.value as "High"|"Medium"|"Low")}><option>High</option><option>Medium</option><option>Low</option></select></label>}<div className="dialog-actions"><button type="button" className="outline-button" onClick={resetForm}>Cancel</button><button className="primary-button" type="submit">{editingTaskId?"Save changes":"Save to PRYSM"} <ArrowUpRight size={15}/></button></div></form></div>}
  {commandOpen&&<div className="overlay command-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setCommandOpen(false)}}><div className="command-box"><div className="command-search"><Search size={18}/><input autoFocus placeholder="Jump to a space or create something..." onChange={e=>setQuery(e.target.value)}/><kbd>ESC</kbd></div><div className="command-label">NAVIGATE</div>{nav.filter(n=>n.name.toLowerCase().includes(query.toLowerCase())).map(n=><button className="command-item" key={n.name} onClick={()=>{go(n.name);setCommandOpen(false)}}><n.icon size={17}/>{n.name}<ArrowUpRight size={14}/></button>)}<div className="command-label">CREATE</div>{[{label:"New task",icon:ListTodo,type:"task" as const},{label:"New project",icon:FolderKanban,type:"project" as const},{label:"New note",icon:NotebookPen,type:"note" as const},{label:"Add expense",icon:Wallet,type:"expense" as const}].map(a=><button className="command-item" key={a.type} onClick={()=>{setModal(a.type);setCommandOpen(false)}}><a.icon size={17}/>{a.label}<Plus size={14}/></button>)}</div></div>}
  {notice&&<div className="toast">{notice}<button onClick={()=>setNotice("")}><X size={15}/></button></div>}
 </main>;
}

function Metric({icon,label,value,sub,tone}:{icon:React.ReactNode;label:string;value:string;sub:string;tone:string}){return <div className="metric-card"><div className={`metric-icon ${tone}`}>{icon}</div><span>{label}</span><strong>{value}</strong><small>{sub}</small></div>}
function PageHeading({eyebrow,title,desc,action,onAction}:{eyebrow:string;title:string;desc:string;action?:string;onAction?:()=>void}){return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{desc}</p></div>{action&&<button className="primary-button" onClick={onAction}><Plus size={15}/>{action}</button>}</div>}
function TaskList({tasks,toggle,remove,edit,detailed=false}:{tasks:Task[];toggle:(id:string)=>void;remove:(id:string)=>void;edit:(task:Task)=>void;detailed?:boolean}){return <div className="task-list">{tasks.map(t=><div className={`task-row ${t.done?"task-complete":""}`} key={t.id}><button className="task-check" onClick={()=>toggle(t.id)} aria-label={t.done?"Mark task open":"Complete task"}>{t.done?<CheckCircle2 size={19}/>:<Circle size={19}/>}</button><div className="task-content"><b>{t.title}</b><small>{t.area}{detailed?" · "+dueLabel(t.due):""}</small></div><span className={`priority priority-${t.priority.toLowerCase()}`}>{t.priority}</span>{detailed&&isOverdue(t)&&<span className="overdue-label">Overdue</span>}<button className="task-edit-button" onClick={()=>edit(t)} aria-label="Edit task"><Pencil size={14}/></button><button className="delete-button" onClick={()=>remove(t.id)} aria-label="Delete task"><Trash2 size={14}/></button></div>)}{tasks.length===0&&<Empty text="Nothing here. Add a task to get started."/>}</div>}
function Empty({text}:{text:string}){return <div className="empty-state">{text}</div>}
function CalendarGrid({month,tasks}:{month:Date;tasks:Task[]}){const first=new Date(month.getFullYear(),month.getMonth(),1).getDay();const days=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();const cells=[...Array(first).fill(0),...Array.from({length:days},(_,i)=>i+1)];return <div className="calendar-grid">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d=><b className="weekday" key={d}>{d}</b>)}{cells.map((d,i)=>{const isToday=d===new Date().getDate()&&month.getMonth()===new Date().getMonth()&&month.getFullYear()===new Date().getFullYear();return <div className={`calendar-day ${!d?"blank":""} ${isToday?"is-today":""}`} key={i}>{d||""}{d===new Date().getDate()&&month.getMonth()===new Date().getMonth()&&tasks.some(t=>t.due==="Today")&&<i/>}</div>})}</div>}
