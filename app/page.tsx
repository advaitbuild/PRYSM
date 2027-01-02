"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { readCache, writeCache, clearAllCaches, setCacheUser } from "@/lib/swr-cache";
import { SkeletonView, SkeletonShell, AnimatedNumber } from "@/components/premium-motion";
import { createClient } from "@/lib/supabase/client";
import { mergeWorkspace, stableStringify } from "@/lib/workspace-merge";
import { changedAreas, deviceKind, formatSyncTime, type DeviceKind, type PresenceEntry } from "@/lib/sync-status";
import { WeatherHeader } from "@/components/weather-header";
import { ChatErrorBoundary } from "@/components/chat-error-boundary";
import { EmptyState, SwipeRow } from "@/components/premium-interactions";
import { FocusRing, FocusTicker, FocusTimeText, setFocusClockSeconds } from "@/components/focus-clock";
import { DatePicker, MonthPicker, TimePicker } from "@/components/date-time-picker";
import { WeeklyLetter } from "@/components/weekly-letter";
import { FinanceFlow } from "@/components/finance-flow";
import { CalmCheck, FirstRun, SheetHandle } from "@/components/redesign-patterns";
import type { GoogleHomeSummary } from "@/components/google-home-widgets";
const GoogleHomeWidgets=dynamic(()=>import("@/components/google-home-widgets").then(m=>m.GoogleHomeWidgets),{ssr:false,loading:()=><SkeletonView label="Loading Google workspace"/>});
import { ThemeChooser } from "@/components/theme-chooser";
import { OpeningPage } from "@/components/opening-page";
import { parseCommand, type ParsedCommand } from "@/lib/command-palette";
const ChatView=dynamic(()=>import("@/components/chat-view").then(m=>m.ChatView),{ssr:false,loading:()=><SkeletonView label="Loading chat"/>});
const CalendarView=dynamic(()=>import("@/components/calendar-view").then(m=>m.CalendarView),{ssr:false,loading:()=><SkeletonView label="Loading calendar"/>});
import type { MusicCommand } from "@/components/music-player";
const MusicPlayer=dynamic(()=>import("@/components/music-player").then(m=>m.MusicPlayer),{ssr:false});
import { EMPTY_MUSIC_STATE, sanitizeMusicState, type MusicState } from "@/lib/music";
import { DEFAULT_HOME_ORDER, readHomeLayout } from "@/lib/home-layout";
import { sanitizePeople, sortedByNextBirthday, daysUntilBirthday, nextBirthdayKey, birthdayLabel, type Person } from "@/lib/people";
import { readAccountTheme, readTheme, resolveThemeChoice, sanitizeThemeChoice, saveAccountTheme, saveTheme, THEME_EVENT, type ThemeChoice, type ThemeVariant } from "@/lib/theme";
import { addDaysToDateKey, advanceRecurringDate, type RecurringFrequency } from "@/lib/finance/recurring";
import { buildExpensesCsv } from "@/lib/finance/csv";
import type { FinanceAsset, SavingsGoal, FinanceSubscription, NetWorthSnapshot } from "@/components/finance-suite";
const FinanceSuite=dynamic(()=>import("@/components/finance-suite").then(m=>m.FinanceSuite),{ssr:false,loading:()=><SkeletonView label="Loading finance"/>});
import type { VaultDocument, TravelTrip } from "@/components/personal-suite";
const DocumentVault=dynamic(()=>import("@/components/personal-suite").then(m=>m.DocumentVault),{ssr:false,loading:()=><SkeletonView label="Loading document vault"/>});
const AdvancedHabitInsights=dynamic(()=>import("@/components/personal-suite").then(m=>m.AdvancedHabitInsights),{ssr:false});
import {
  ArrowUpRight, Bell, CalendarDays, CheckCircle2, Download,
  ChevronDown, ChevronRight, Circle, Clock3, CreditCard, FolderKanban,
  Home, ListTodo, Menu, MoreHorizontal, NotebookPen,
  Plus, Search, Settings2, Target, Timer, Wallet, X,
  Trash2, Play, Pause, RotateCcw, LogOut, Pencil, Droplets, TrendingUp, FileLock2, Sun, Flame, Moon, Cake, Sparkles, Music2, Pin, MessageCircle
} from "lucide-react";

type Task = { id: string; title: string; area: string; due: string; priority: "High"|"Medium"|"Low"; done: boolean; status?: string; createdAt?: string; completedAt?: string; projectId?: string; dueTime?: string; reminderMinutes?: 5|10|15|20|25|30; reminderFiredAt?: string };
type Milestone = { id: string; title: string; done: boolean; due?: string; dependsOn?: string; subtasks?: Array<{id:string;title:string;done:boolean}> };
type Project = { id: string; name: string; category: string; progress: number; color: string; description?: string; due?: string; milestones?: Milestone[] };
type Note = { id: string; title: string; body: string; updated: string; category?: string; pinned?: boolean };
type PaymentMethod = { id: string; kind: "bank"|"upi"|"credit"|"debit"|"cash"|"wallet"|"netbanking"|"other"; name: string; bankName?: string; linkedAccountId?: string; last4?: string; active: boolean };
type Expense = { id: string; title: string; category: string; amount: number; date: string; paymentMode?: string; paymentMethodId?: string; paymentMethodLabel?: string };
type RecurringExpense = { id: string; title: string; category: string; amount: number; frequency: RecurringFrequency; nextDate: string; paymentMode?: string; paymentMethodId?: string; paymentMethodLabel?: string; active: boolean; lastPaidDate?: string; dayOfMonth?: number };
type FocusSession = { id: string; date: string; minutes: number; taskTitle?: string };
type Goal = { id: string; title: string; target: number; current: number; unit: string; createdAt: string; month?: string };
type Habit = { id: string; title: string; completedDates: string[] };
type WaterEntry = { id: string; date: string; amountMl: number; createdAt: string };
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
const isOverdue = (task:Task) => {if(task.done)return false;const date=dateInputValue(task.due);if(!date)return false;if(date<today())return true;if(date>today())return false;return !!task.dueTime&&new Date(date+"T"+task.dueTime+":00").getTime()<Date.now();};
const expenseDateValue = (value:string) => {if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value;const d=new Date(today()+"T12:00:00");if(value==="Yesterday")d.setDate(d.getDate()-1);else if(value!=="Today")return "";return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
const monthKey = (value:string) => value.slice(0,7);


/* Back-button contract: every section is a real history entry, so Back
   walks back through sections inside PRYSM and lands on Home — it never
   leaves the app for wherever the tab started. Home itself is seeded as
   root + sentinel, so pressing Back on Home simply stays Home. */
const PRYSM_VIEWS = ["Overview","Tasks","Chat","Music","Projects","Calendar","Reminders","Goals & Habits","Notes","Finance","Financial Planning","Document Vault","Water","Focus"];
const normalizeView = (name: string | null | undefined) => {
  if (!name) return "Overview";
  if (name === "People") return "Calendar";
  return PRYSM_VIEWS.includes(name) ? name : "Overview";
};
const viewUrl = (name: string) => name === "Overview" ? "/" : "/?view=" + encodeURIComponent(name);

export default function Dashboard() {
 const [view,setView]=useState(()=>{if(typeof window==="undefined")return "Overview";return normalizeView(new URLSearchParams(window.location.search).get("view"));});
 const [tasks,setTasks]=useState<Task[]>(seedTasks);
 const [projects,setProjects]=useState<Project[]>(seedProjects);
 const [notes,setNotes]=useState<Note[]>(seedNotes);
 const [expenses,setExpenses]=useState<Expense[]>(seedExpenses);
 const [financeAssets,setFinanceAssets]=useState<FinanceAsset[]>([]);
 const [savingsGoals,setSavingsGoals]=useState<SavingsGoal[]>([]);
 const [financeSubscriptions,setFinanceSubscriptions]=useState<FinanceSubscription[]>([]);
 const [netWorthSnapshots,setNetWorthSnapshots]=useState<NetWorthSnapshot[]>([]);
 const [vaultDocuments,setVaultDocuments]=useState<VaultDocument[]>([]);
 const [travelTrips,setTravelTrips]=useState<TravelTrip[]>([]);
 const [query,setQuery]=useState("");
 const [modal,setModal]=useState<"task"|"project"|"expense"|"note"|"goal"|"habit"|"recurring"|null>(null);
 const [commandOpen,setCommandOpen]=useState(false);
 const [commandIndex,setCommandIndex]=useState(0);
 const [people,setPeople]=useState<Person[]>([]);
 const [music,setMusic]=useState<MusicState>(EMPTY_MUSIC_STATE);
 const [musicCommand,setMusicCommand]=useState<MusicCommand|null>(null);
 const [musicActive,setMusicActive]=useState(false);
 const [goals,setGoals]=useState<Goal[]>([]);
 const [habits,setHabits]=useState<Habit[]>([]);
 const [waterTargetMl,setWaterTargetMl]=useState(3000);
 const [waterEntries,setWaterEntries]=useState<WaterEntry[]>([]);
 const [categoryBudgets,setCategoryBudgets]=useState<Record<string,number>>({});
 const [recurringExpenses,setRecurringExpenses]=useState<RecurringExpense[]>([]);
 const recurringPaymentLock=useRef<Set<string>>(new Set());
 const [formFrequency,setFormFrequency]=useState<RecurringFrequency>("monthly");
 const [notificationPermission,setNotificationPermission]=useState<NotificationPermission>("default");
 useEffect(()=>{if("Notification" in window)setNotificationPermission(window.Notification.permission);},[]);
 const [mobileOpen,setMobileOpen]=useState(false);const [sidebarSuppressed,setSidebarSuppressed]=useState(false);
 // Phone: swipe in from the left edge opens the sidebar (Priyansh,
 // 2027-01-02); swipe left while open closes it. Touch only, phone only.
 useEffect(()=>{
  let startX=0,startY=0,tracking=false;
  const onStart=(e:TouchEvent)=>{const t=e.touches[0];startX=t.clientX;startY=t.clientY;tracking=window.innerWidth<=760&&(mobileOpen||startX<=28);};
  const onEnd=(e:TouchEvent)=>{if(!tracking)return;tracking=false;const t=e.changedTouches[0];const dx=t.clientX-startX,dy=Math.abs(t.clientY-startY);if(dy>70)return;if(!mobileOpen&&dx>56)setMobileOpen(true);else if(mobileOpen&&dx<-56)setMobileOpen(false);};
  window.addEventListener("touchstart",onStart,{passive:true});
  window.addEventListener("touchend",onEnd,{passive:true});
  return()=>{window.removeEventListener("touchstart",onStart);window.removeEventListener("touchend",onEnd);};
 },[mobileOpen]);
 const viewRef=useRef(view);viewRef.current=view;
 const historySeededRef=useRef(false);
 const navigateView=useCallback((name:string)=>{
  const next=normalizeView(name);
  if(next!==viewRef.current){
   window.history.pushState({prysmView:next},"",viewUrl(next));
   setView(next);
  }
 },[]);
 useEffect(()=>{
  if(!historySeededRef.current){
   historySeededRef.current=true;
   const initial=viewRef.current;
   window.history.replaceState({prysmView:"Overview",prysmRoot:true},"","/");
   window.history.pushState({prysmView:initial},"",viewUrl(initial));
  }
  const onPopState=(event:PopStateEvent)=>{
   const state=event.state as {prysmView?:string;prysmRoot?:boolean}|null;
   const name=normalizeView(state?.prysmView||new URLSearchParams(window.location.search).get("view"));
   setView(name);setMobileOpen(false);setQuery("");
   if(state?.prysmRoot){
    // Back on Home stays Home, however many times it is pressed.
    window.history.pushState({prysmView:"Overview"},"","/");
   }
  };
  window.addEventListener("popstate",onPopState);
  return()=>window.removeEventListener("popstate",onPopState);
 },[]);
 const [notice,setNotice]=useState("");const [noticeUndo,setNoticeUndo]=useState<null|(()=>void)>(null);const [syncState,setSyncState]=useState<"idle"|"saving"|"saved"|"error">("idle");
 const [lastSyncedAt,setLastSyncedAt]=useState<number|null>(null);
 const [isOnline,setIsOnline]=useState(true);
 const [pendingAreas,setPendingAreas]=useState<string[]>([]);
 const [,setPresence]=useState<PresenceEntry[]>([]);
 const [,setSelfDevice]=useState<DeviceKind>("Web");
 const deviceRef=useRef<DeviceKind>("Web");
 const syncChannelRef=useRef<ReturnType<ReturnType<typeof createClient>["channel"]>|null>(null);
 const suppressPingUntilRef=useRef(0);
 const nowPlayingRef=useRef<string|undefined>(undefined);
 const pendingAreasRef=useRef<string[]>([]);
 useEffect(()=>{pendingAreasRef.current=pendingAreas;},[pendingAreas]);
 useEffect(()=>{const d=deviceKind(navigator.userAgent,navigator.maxTouchPoints,window.innerWidth);deviceRef.current=d;setSelfDevice(d);setIsOnline(navigator.onLine);
  const on=()=>setIsOnline(true);const off=()=>setIsOnline(false);
  window.addEventListener("online",on);window.addEventListener("offline",off);
  const music=(e:Event)=>{const detail=(e as CustomEvent<{playing:boolean;title?:string}>).detail;nowPlayingRef.current=detail?.playing?detail.title:undefined;
   void syncChannelRef.current?.track({device:deviceRef.current,at:Date.now(),nowPlaying:nowPlayingRef.current});};
  window.addEventListener("prysm-music",music);
  return()=>{window.removeEventListener("online",on);window.removeEventListener("offline",off);window.removeEventListener("prysm-music",music);};},[]);const noticeTimer=useRef<number>(0);const showNotice=useCallback((msg:string,undo?:()=>void)=>{setNotice(msg);setNoticeUndo(undo?()=>undo:null);window.clearTimeout(noticeTimer.current);noticeTimer.current=window.setTimeout(()=>{showNotice("");setNoticeUndo(null);},undo?6500:4000);},[]);
 const removeWithUndo=useCallback(<T extends {id:string}>(label:string,setter:(update:(items:T[])=>T[])=>void,item:T,index:number)=>{setter(prev=>prev.filter(x=>x.id!==item.id));showNotice(label+" deleted.",()=>setter(prev=>prev.some(x=>x.id===item.id)?prev:[...prev.slice(0,Math.max(0,Math.min(index,prev.length))),item,...prev.slice(Math.max(0,Math.min(index,prev.length)))]));},[showNotice]);
 const addWaterOptimistic=useCallback((amountMl:number)=>{const entry={id:crypto.randomUUID(),date:today(),amountMl,createdAt:new Date().toISOString()};setWaterEntries(p=>[entry,...p]);showNotice(amountMl+" ml water logged.",()=>setWaterEntries(p=>p.filter(e=>e.id!==entry.id)));},[showNotice]);
 const toggleHabitOptimistic=useCallback((habitId:string,title:string)=>{let wasDone=false;setHabits(p=>p.map(h=>{if(h.id!==habitId)return h;wasDone=h.completedDates.includes(today());return {...h,completedDates:wasDone?h.completedDates.filter(d=>d!==today()):[...h.completedDates,today()]};}));showNotice(wasDone?title+" unmarked for today.":title+" done for today.",()=>setHabits(p=>p.map(h=>h.id===habitId?{...h,completedDates:wasDone?[...h.completedDates,today()]:h.completedDates.filter(d=>d!==today())}:h)));},[showNotice]);
 const completeTaskOptimistic=useCallback((taskId:string,title:string)=>{setTasks(p=>p.map(t=>t.id===taskId?{...t,done:true,status:"Completed",completedAt:new Date().toISOString()}:t));showNotice("Done · "+title,()=>setTasks(p=>p.map(t=>t.id===taskId?{...t,done:false,status:"To Do",completedAt:undefined}:t)));},[showNotice]);
 const toggleTaskWithUndo=useCallback((taskId:string)=>{const task=tasks.find(t=>t.id===taskId);if(task&&!task.done){completeTaskOptimistic(taskId,task.title);return;}setTasks(p=>p.map(t=>t.id===taskId?{...t,done:!t.done,status:!t.done?"Completed":"To Do",completedAt:!t.done?(t.completedAt??new Date().toISOString()):undefined}:t));},[tasks,completeTaskOptimistic]);
 const removeTask=useCallback((id:string)=>{const index=tasks.findIndex(t=>t.id===id);if(index>=0)removeWithUndo("Task",setTasks,tasks[index],index);},[tasks,removeWithUndo]);
 const [focusSeconds,setFocusSecondsState]=useState(25*60);const setFocusSeconds=useCallback((value:number)=>{setFocusSecondsState(value);setFocusClockSeconds(value);},[]);
 const [focusRunning,setFocusRunning]=useState(false);
 const [focusMode,setFocusMode]=useState("Focus");
 const [focusDurationMinutes,setFocusDurationMinutes]=useState(25);
 const [customFocusMinutes,setCustomFocusMinutes]=useState("40");
 const [selectedFocusTaskId,setSelectedFocusTaskId]=useState("");
 const [focusSessions,setFocusSessions]=useState<FocusSession[]>([]);
 const [distractionFree,setDistractionFree]=useState(false);
 const [selectedNote,setSelectedNote]=useState<string|null>(null);
 const [noteSearch,setNoteSearch]=useState("");
 const [reminderQuickTitle,setReminderQuickTitle]=useState("");
 const [reminderQuickWhen,setReminderQuickWhen]=useState("Today");
 const [reminderQuickPriority,setReminderQuickPriority]=useState<"High"|"Medium"|"Low">("Medium");
 const [noteCategoryFilter,setNoteCategoryFilter]=useState("All notes");
 const [formTitle,setFormTitle]=useState("");
 const [formExtra,setFormExtra]=useState("");
 const [formAmount,setFormAmount]=useState("");
 const [formExpenseDate,setFormExpenseDate]=useState(today());
 const [formPaymentMode,setFormPaymentMode]=useState("UPI");
 const [paymentMethods,setPaymentMethods]=useState<PaymentMethod[]>([]);
 const [formPaymentMethodId,setFormPaymentMethodId]=useState("");
 const [financeMonth,setFinanceMonth]=useState(today().slice(0,7));
 const [monthlyBudget,setMonthlyBudget]=useState(20000);
 const [budgetDraft,setBudgetDraft]=useState("20000");
 const [formCategory,setFormCategory]=useState("Personal");
 const [formPriority,setFormPriority]=useState<"High"|"Medium"|"Low">("Medium");
 const [hydrated,setHydrated]=useState(false);
 const [authError,setAuthError]=useState("");
 const [showOpening,setShowOpening]=useState(false);
 const [cloudUserId,setCloudUserId]=useState<string|null>(null);
 const [notificationsOpen,setNotificationsOpen]=useState(false);const [upcomingNotificationsOpen,setUpcomingNotificationsOpen]=useState(false);
 const [bellRinging,setBellRinging]=useState(false);
 const previousUnreadCount=useRef(0);
 const [dismissedNotificationKeys,setDismissedNotificationKeys]=useState<string[]>([]);
 const [readNotificationKeys,setReadNotificationKeys]=useState<string[]>([]);
 const [priorityFilter,setPriorityFilter]=useState("All priorities");
 const [statusFilter,setStatusFilter]=useState("All tasks");
 const [areaFilter,setAreaFilter]=useState("All categories");
 const [phoneFiltersOpen,setPhoneFiltersOpen]=useState(false);
 const [phoneFabOpen,setPhoneFabOpen]=useState(false);
 const [editingTaskId,setEditingTaskId]=useState<string|null>(null);
 const [formDueTime,setFormDueTime]=useState("");
 const [formReminderMinutes,setFormReminderMinutes]=useState("");
 const [activeTaskReminders,setActiveTaskReminders]=useState<Array<{taskId:string;title:string;minutes:number;dueAt:number}>>([]);
 const [editingProjectId,setEditingProjectId]=useState<string|null>(null);
 const [editingRecurringId,setEditingRecurringId]=useState<string|null>(null);
 const [selectedProjectId,setSelectedProjectId]=useState<string|null>(null);
 const [formProjectId,setFormProjectId]=useState("");
 const [formDescription,setFormDescription]=useState("");
 const [formProjectDue,setFormProjectDue]=useState("");
 const [milestoneTitle,setMilestoneTitle]=useState("");
 const [milestoneDue,setMilestoneDue]=useState("");
 const [milestoneDependsOn,setMilestoneDependsOn]=useState("");
 const [milestoneSubtaskDrafts,setMilestoneSubtaskDrafts]=useState<Record<string,string>>({});
 const [accountEmail,setAccountEmail]=useState("");
 const [accountName,setAccountName]=useState("Your space");
 const [accountMenuOpen,setAccountMenuOpen]=useState(false);
 const [googleSummary,setGoogleSummary]=useState<GoogleHomeSummary|null>(null);
 const [overviewKnowledgeTab,setOverviewKnowledgeTab]=useState<"notes"|"vault">("notes");
 const [themeVariant,setThemeVariant]=useState<ThemeVariant>("ivory");
 const [themeMode,setThemeMode]=useState<"light"|"dark">("light");
 const [themeChoice,setThemeChoice]=useState<ThemeChoice|null>(null);
 const [themeResolved,setThemeResolved]=useState(false);
 const cloudUserIdRef=useRef<string|null>(null);
 const defaultHomeOrder=DEFAULT_HOME_ORDER;
 const [homeOrder,setHomeOrder]=useState<string[]>(defaultHomeOrder);
 const [homeHidden,setHomeHidden]=useState<string[]>([]);
 useEffect(()=>{const layout=readHomeLayout();setHomeOrder(layout.order);setHomeHidden(layout.hidden);},[]);
 const homeWidgetStyle=(id:string):React.CSSProperties=>({order:homeOrder.indexOf(id)+2,display:homeHidden.includes(id)?"none":undefined});
 useEffect(()=>{const sync=(event?:Event)=>{const t=readTheme();setThemeVariant(t.variant);setThemeMode(t.mode);if(event?.type===THEME_EVENT){const choice:ThemeChoice={variant:t.variant,mode:t.mode,chosenAt:t.chosenAt||Date.now()};setThemeChoice(choice);setThemeResolved(true);if(cloudUserIdRef.current)saveAccountTheme(cloudUserIdRef.current,choice);}};sync();window.addEventListener(THEME_EVENT,sync);window.addEventListener("storage",sync);return()=>{window.removeEventListener(THEME_EVENT,sync);window.removeEventListener("storage",sync);};},[]);
 const accountMenuRef=useRef<HTMLDivElement|null>(null);const hydratedRef=useRef(false);
 // Sync bookkeeping: latest local payload, last synced copy and its row version.
 const latestRef=useRef<unknown>(null);
 const syncRef=useRef<{base:unknown;version:string|null}>({base:null,version:null});
 const saveQueueRef=useRef<Promise<void>>(Promise.resolve());
 const accountRef=useRef({name:"",email:""});

 const applyPayload=(payload:unknown,accountId?:string)=>{
  const resolveTheme=(raw:unknown,existingAccount:boolean)=>{
   const saved=sanitizeThemeChoice(raw);
   const cached=accountId?readAccountTheme(accountId):null;
   const choice=resolveThemeChoice(saved,cached,readTheme(),existingAccount);
   if(choice){setThemeChoice(choice);saveTheme(choice.variant,choice.mode,true,choice.chosenAt);if(accountId)saveAccountTheme(accountId,choice);}
   else setThemeChoice(null);
   setThemeResolved(true);
  };
  if(payload){
  const d=payload as {tasks?:Task[];projects?:Project[];notes?:Note[];expenses?:Expense[];focusSessions?:FocusSession[];monthlyBudget?:number;goals?:Goal[];habits?:Habit[];categoryBudgets?:Record<string,number>;recurringExpenses?:RecurringExpense[];waterTargetMl?:number;waterEntries?:WaterEntry[];financeAssets?:FinanceAsset[];savingsGoals?:SavingsGoal[];financeSubscriptions?:FinanceSubscription[];netWorthSnapshots?:NetWorthSnapshot[];vaultDocuments?:VaultDocument[];travelTrips?:TravelTrip[];dismissedNotificationKeys?:string[];readNotificationKeys?:string[];people?:Person[];music?:MusicState;theme?:unknown};
  setTasks(d.tasks??[]);setProjects(d.projects??[]);setNotes(d.notes??[]);setExpenses(d.expenses??[]);setFocusSessions(d.focusSessions??[]);setGoals(d.goals??[]);setHabits(d.habits??[]);setCategoryBudgets(d.categoryBudgets??{});setRecurringExpenses(d.recurringExpenses??[]);setWaterTargetMl(typeof d.waterTargetMl==="number"&&d.waterTargetMl>=250&&d.waterTargetMl<=8000?d.waterTargetMl:3000);setWaterEntries(Array.isArray(d.waterEntries)?d.waterEntries.filter(x=>x&&typeof x.id==="string"&&typeof x.date==="string"&&typeof x.amountMl==="number"&&x.amountMl>0):[]);setFinanceAssets(Array.isArray(d.financeAssets)?d.financeAssets:[]);setSavingsGoals(Array.isArray(d.savingsGoals)?d.savingsGoals:[]);setFinanceSubscriptions(Array.isArray(d.financeSubscriptions)?d.financeSubscriptions:[]);setNetWorthSnapshots(Array.isArray(d.netWorthSnapshots)?d.netWorthSnapshots:[]);setVaultDocuments(Array.isArray(d.vaultDocuments)?d.vaultDocuments:[]);setTravelTrips(Array.isArray(d.travelTrips)?d.travelTrips:[]);setDismissedNotificationKeys(Array.isArray(d.dismissedNotificationKeys)?d.dismissedNotificationKeys.filter(x=>typeof x==="string").slice(-500):[]);setReadNotificationKeys(Array.isArray(d.readNotificationKeys)?d.readNotificationKeys.filter(x=>typeof x==="string").slice(-500):[]);setPeople(sanitizePeople(d.people));setMusic(sanitizeMusicState(d.music));resolveTheme(d.theme,true);
  if(typeof d.monthlyBudget==="number"){setMonthlyBudget(d.monthlyBudget);setBudgetDraft(String(d.monthlyBudget));}
  else{setMonthlyBudget(20000);setBudgetDraft("20000");}
  }else{
  setTasks([]);
  setProjects([]);setNotes([]);setExpenses([]);setFocusSessions([]);setGoals([]);setHabits([]);
  setCategoryBudgets({});setRecurringExpenses([]);setFinanceAssets([]);setSavingsGoals([]);
  setFinanceSubscriptions([]);setNetWorthSnapshots([]);setVaultDocuments([]);setTravelTrips([]);setDismissedNotificationKeys([]);setReadNotificationKeys([]);setPeople([]);setMusic(EMPTY_MUSIC_STATE);
  setWaterTargetMl(3000);setWaterEntries([]);setMonthlyBudget(20000);setBudgetDraft("20000");resolveTheme(null,false);
  }
 };
 useEffect(()=>{
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!url||!anon){setAuthError("PRYSM cloud is not configured. Please contact the administrator.");return;}
  const supabase=createClient();
  let alive=true;
  const loadWorkspace=async()=>{
   const {data:sessionData,error:sessionError}=await supabase.auth.getSession();
   if(!alive)return;
   if(sessionError){clearAllCaches();setAuthError("Your session could not be verified. Please sign in again.");return;}
   const user=sessionData.session?.user;
   if(!user){setCacheUser(null);clearAllCaches();setShowOpening(true);return;}
   setCacheUser(user.id);
   // Instant paint from this user's verified cache while cloud loads.
   try{const hit=hydratedRef.current?null:readCache<{name:string;email:string;payload:unknown;base?:unknown}>("workspace",Number.MAX_SAFE_INTEGER);if(hit){latestRef.current=hit.value.payload;syncRef.current={base:hit.value.base??hit.value.payload,version:null};applyPayload(hit.value.payload,user.id);setAccountName(hit.value.name||"Your space");setAccountEmail(hit.value.email||"");setHydrated(true);hydratedRef.current=true;}}catch{}
   setAccountEmail(user.email??user.phone??"");
   const profileName=typeof user.user_metadata?.full_name==="string"?user.user_metadata.full_name.trim():"";
   if(!profileName){window.location.replace("/complete-profile");return;}
   setAccountName(profileName);
   const {data:cloud,error:cloudError}=await supabase.from("workspace_state").select("payload,updated_at").eq("user_id",user.id).maybeSingle();
   if(!alive)return;
   if(cloudError){if(!hydratedRef.current)setAuthError("Your cloud workspace could not be loaded. Your data has not been changed. Please refresh or sign in again.");else showNotice("Could not refresh from the cloud. Showing your last saved workspace.");return;}
   // Keep edits made offline, or while this load was in flight.
   const remote=cloud?.payload??null;
   const next=hydratedRef.current&&remote?mergeWorkspace(syncRef.current.base,latestRef.current,remote):remote;
   syncRef.current={base:remote,version:cloud?.updated_at??null};
   latestRef.current=next;
   accountRef.current={name:profileName,email:user.email??""};
   applyPayload(next,user.id);
   writeCache("workspace",{...accountRef.current,payload:next,base:remote});
   cloudUserIdRef.current=user.id;setCloudUserId(user.id);if(cloud)setLastSyncedAt(Date.parse(cloud.updated_at)||Date.now());
   setHydrated(true);hydratedRef.current=true;
   // Payment methods load lazily behind first paint; they only feed Finance forms.
   const loadMethods=async()=>{const {data:methods,error:methodsError}=await supabase.from("payment_methods").select("id,kind,name,bank_name,linked_account_id,last4,active").eq("owner_id",user.id).order("created_at",{ascending:true});if(!alive)return;if(methodsError){showNotice("Payment methods could not load. Run the PRYSM payment methods database migration in Supabase.");}else setPaymentMethods((methods??[]).map((m: {id:string;kind:PaymentMethod['kind'];name:string;bank_name:string|null;linked_account_id:string|null;last4:string|null;active:boolean})=>({id:m.id,kind:m.kind,name:m.name,bankName:m.bank_name??undefined,linkedAccountId:m.linked_account_id??undefined,last4:m.last4??undefined,active:m.active})));};
   const idle=(window as unknown as {requestIdleCallback?:(cb:()=>void,opts?:{timeout:number})=>void}).requestIdleCallback;if(idle)idle(()=>{void loadMethods();},{timeout:2500});else window.setTimeout(()=>{void loadMethods();},600);
  };
  void loadWorkspace().catch(()=>{if(alive)setAuthError("PRYSM could not verify your account. Please sign in again.");});
  const retry=()=>{if(!cloudUserIdRef.current)void loadWorkspace().catch(()=>undefined);};
  window.addEventListener("online",retry);
  const {data:listener}=supabase.auth.onAuthStateChange((event)=>{
   if(event==="SIGNED_OUT"){
    setHydrated(false);setCloudUserId(null);setAccountEmail("");setAccountName("Your space");setWaterTargetMl(3000);setWaterEntries([]);setPaymentMethods([]);
    setTasks([]);setProjects([]);setNotes([]);setExpenses([]);setFocusSessions([]);setGoals([]);setHabits([]);setCategoryBudgets({});setRecurringExpenses([]);setFinanceAssets([]);setSavingsGoals([]);setFinanceSubscriptions([]);setNetWorthSnapshots([]);setVaultDocuments([]);setTravelTrips([]);
    setMonthlyBudget(20000);setBudgetDraft("20000");
    window.location.replace("/login");
   }
  });
  return()=>{alive=false;window.removeEventListener("online",retry);listener.subscription.unsubscribe();};
 },[showNotice]);
 const pushWorkspace=async(userId:string)=>{
  const payload=latestRef.current;
  const {base,version}=syncRef.current;
  if(version&&stableStringify(payload)===stableStringify(base)){setSyncState("saved");return;}
  const supabase=createClient();
  const row={user_id:userId,payload,updated_at:new Date().toISOString()};
  // Only write over the version we last saw; otherwise merge first.
  const {data,error}=version
   ?await supabase.from("workspace_state").update(row).eq("user_id",userId).eq("updated_at",version).select("updated_at")
   :await supabase.from("workspace_state").insert(row).select("updated_at");
  const fail=()=>{setSyncState("error");showNotice("Cloud sync failed. Your latest changes may not be saved; please check your connection and retry.");};
  if(error&&error.code!=="23505"){fail();return;}
  if(data?.length){
   syncRef.current={base:payload,version:data[0].updated_at};
   writeCache("workspace",{...accountRef.current,payload:latestRef.current,base:payload});
   setSyncState("saved");setLastSyncedAt(Date.now());setPendingAreas([]);
   if(Date.now()>suppressPingUntilRef.current)void syncChannelRef.current?.send({type:"broadcast",event:"workspace-changed",payload:{device:deviceRef.current,version:data[0].updated_at}});
   return;
  }
  const {data:cloud,error:readError}=await supabase.from("workspace_state").select("payload,updated_at").eq("user_id",userId).maybeSingle();
  if(readError){fail();return;}
  if(!cloud){syncRef.current={base:null,version:null};fail();return;}
  const merged=mergeWorkspace(syncRef.current.base,latestRef.current,cloud.payload);
  syncRef.current={base:cloud.payload,version:cloud.updated_at};
  latestRef.current=merged;
  applyPayload(merged,userId);
  setLastSyncedAt(Date.now());showNotice("Updated with changes from another tab or device.");
 };
 useEffect(()=>{
  if(!hydrated)return;
  const payload={tasks,projects,notes,expenses,focusSessions,monthlyBudget,goals,habits,categoryBudgets,recurringExpenses,waterTargetMl,waterEntries,financeAssets,savingsGoals,financeSubscriptions,netWorthSnapshots,vaultDocuments,travelTrips,dismissedNotificationKeys,readNotificationKeys,people,music,theme:themeChoice};
  latestRef.current=payload;
  setPendingAreas(changedAreas(syncRef.current.base,payload,stableStringify));
  accountRef.current={name:accountName,email:accountEmail};
  writeCache("workspace",{...accountRef.current,payload,base:syncRef.current.base});
  if(!cloudUserId)return; // offline: kept locally, merged when the cloud is reachable
  setSyncState("saving");
  let queued=false;
  const save=()=>{
   if(queued)return;queued=true;
   saveQueueRef.current=saveQueueRef.current.then(()=>pushWorkspace(cloudUserId)).catch(()=>setSyncState("error"));
  };
  const timer=window.setTimeout(save,700);
  // Don't lose the last edit when the tab is hidden or closed inside the debounce window.
  const flush=()=>{if(document.visibilityState==="hidden")save();};
  document.addEventListener("visibilitychange",flush);
  return()=>{window.clearTimeout(timer);document.removeEventListener("visibilitychange",flush);};
 },[tasks,projects,notes,expenses,focusSessions,monthlyBudget,goals,habits,categoryBudgets,recurringExpenses,waterTargetMl,waterEntries,financeAssets,savingsGoals,financeSubscriptions,netWorthSnapshots,vaultDocuments,travelTrips,dismissedNotificationKeys,readNotificationKeys,people,music,themeChoice,hydrated,cloudUserId,accountName,accountEmail,showNotice]);
 // Web + phone sync: own-device presence + instant pull on the other
 // device's save ping, with a quiet poll/focus fallback. No mirrored
 // scrolling; data only. Presence is own devices only, never other people.
 useEffect(()=>{
  if(!cloudUserId)return;
  const supabase=createClient();
  let alive=true;
  const pull=async(fromDevice?:string)=>{
   if(!navigator.onLine)return;
   const {data:cloud,error}=await supabase.from("workspace_state").select("payload,updated_at").eq("user_id",cloudUserId).maybeSingle();
   if(!alive||error||!cloud||cloud.updated_at===syncRef.current.version)return;
   const merged=mergeWorkspace(syncRef.current.base,latestRef.current,cloud.payload);
   syncRef.current={base:cloud.payload,version:cloud.updated_at};
   latestRef.current=merged;
   suppressPingUntilRef.current=Date.now()+4000;
   applyPayload(merged,cloudUserId);
   writeCache("workspace",{...accountRef.current,payload:merged,base:cloud.payload});
   setSyncState("saved");setLastSyncedAt(Date.now());
   if(fromDevice&&fromDevice!==deviceRef.current)showNotice(`Synced from your ${fromDevice.toLowerCase()}.`);
  };
  const channel=supabase.channel(`prysm-sync-${cloudUserId}`,{config:{presence:{key:deviceRef.current},broadcast:{self:false}}});
  syncChannelRef.current=channel;
  channel.on("broadcast",{event:"workspace-changed"},(msg)=>{const d=(msg.payload??{}) as {device?:string;version?:string};if(d.version&&d.version!==syncRef.current.version)void pull(d.device);});
  channel.on("presence",{event:"sync"},()=>{
   const state=channel.presenceState() as Record<string,PresenceEntry[]>;
   setPresence(Object.values(state).flat().filter(e=>e&&typeof e.at==="number"));
  });
  channel.subscribe((status)=>{if(status==="SUBSCRIBED")void channel.track({device:deviceRef.current,at:Date.now(),nowPlaying:nowPlayingRef.current});});
  const heartbeat=window.setInterval(()=>{void channel.track({device:deviceRef.current,at:Date.now(),nowPlaying:nowPlayingRef.current});},30000);
  const poll=window.setInterval(()=>{if(document.visibilityState==="visible")void pull();},20000);
  const onFocus=()=>{void pull();};
  const onOnline=()=>{void pull().then(()=>{if(pendingAreasRef.current.length)showNotice("Back online. Your queued changes are syncing.");});};
  window.addEventListener("focus",onFocus);
  window.addEventListener("online",onOnline);
  document.addEventListener("visibilitychange",onFocus);
  return()=>{alive=false;window.clearInterval(heartbeat);window.clearInterval(poll);window.removeEventListener("focus",onFocus);window.removeEventListener("online",onOnline);document.removeEventListener("visibilitychange",onFocus);syncChannelRef.current=null;void supabase.removeChannel(channel);};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[cloudUserId]);
 useEffect(()=>{const handleOutside=(event:PointerEvent)=>{if(accountMenuRef.current&&!accountMenuRef.current.contains(event.target as Node))setAccountMenuOpen(false);};document.addEventListener("pointerdown",handleOutside);return()=>document.removeEventListener("pointerdown",handleOutside);},[]);
 useEffect(()=>{
  const handler=(e:KeyboardEvent)=>{
   if((e.metaKey||e.ctrlKey)&&!e.altKey&&e.key.toLowerCase()==="k"){e.preventDefault();setCommandOpen(v=>!v);return;}
   if(e.key==="Escape"){resetForm();setCommandOpen(false);setNotificationsOpen(false);setAccountMenuOpen(false);setMobileOpen(false);}
  };
  window.addEventListener("keydown",handler);
  return()=>window.removeEventListener("keydown",handler);
 },[]);
 const openTasks=tasks.filter(t=>!t.done).length;
 const doneTasks=tasks.filter(t=>t.done).length;
 const financeExpenses=useMemo(()=>expenses.filter(e=>monthKey(expenseDateValue(e.date))===financeMonth),[expenses,financeMonth]);
 const financeSpent=useMemo(()=>financeExpenses.reduce((sum,e)=>sum+e.amount,0),[financeExpenses]);
 const previousFinanceMonth=(()=>{const [y,m]=financeMonth.split("-").map(Number);const d=new Date(y,m-2,1);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");})();
 const previousFinanceSpent=useMemo(()=>expenses.filter(e=>monthKey(expenseDateValue(e.date))===previousFinanceMonth).reduce((sum,e)=>sum+e.amount,0),[expenses,previousFinanceMonth]);
 const financeCategoryTotals=useMemo(()=>Array.from(financeExpenses.reduce((map,e)=>map.set(e.category,(map.get(e.category)??0)+e.amount),new Map<string,number>()).entries()).sort((a,b)=>b[1]-a[1]),[financeExpenses]);
 const financePaymentTotals=useMemo(()=>Array.from(financeExpenses.reduce((map,e)=>{const method=e.paymentMethodLabel??e.paymentMode??"Unspecified";return map.set(method,(map.get(method)??0)+e.amount);},new Map<string,number>()).entries()).sort((a,b)=>b[1]-a[1]),[financeExpenses]);
 const financeTrend=useMemo(()=>Array.from({length:6},(_,i)=>{const [year,monthNum]=financeMonth.split("-").map(Number);const d=new Date(year,monthNum-1-(5-i),1);const key=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");const amount=expenses.filter(e=>monthKey(expenseDateValue(e.date))===key).reduce((sum,e)=>sum+e.amount,0);return {key,label:d.toLocaleDateString("en-IN",{month:"short"}),amount};}),[expenses,financeMonth]);
 const financeTrendMax=Math.max(1,...financeTrend.map(x=>x.amount));
 const financeBudgetCategories=["Food","Travel","Shopping","Bills","Health","Personal","Other"];
 const financeCategoryBudgetRows=financeBudgetCategories.map(category=>{const spent=financeCategoryTotals.find(([name])=>name===category)?.[1]??0;const limit=categoryBudgets[category]??0;return {category,spent,limit,pct:limit>0?Math.round(spent/limit*100):0};});
 const recurringScheduleRows=recurringExpenses.slice().sort((a,b)=>a.nextDate.localeCompare(b.nextDate));
 const recurringDueCount=recurringScheduleRows.filter(x=>x.active&&x.nextDate<=today()).length;
 const taskAreas=useMemo(()=>Array.from(new Set(tasks.map(t=>t.area).filter(Boolean))).sort(),[tasks]);
 const filteredTasks=useMemo(()=>tasks.filter(t=>(t.title+" "+t.area+" "+dueLabel(t.due)).toLowerCase().includes(query.toLowerCase())&&(priorityFilter==="All priorities"||t.priority===priorityFilter)&&(areaFilter==="All categories"||t.area===areaFilter)&&(statusFilter==="All tasks"||(statusFilter==="Open"&&!t.done)||(statusFilter==="Completed"&&t.done)||(statusFilter==="Overdue"&&isOverdue(t)))),[tasks,query,priorityFilter,areaFilter,statusFilter]);
 const projectProgress=(project:Project)=>{const linked=tasks.filter(t=>t.projectId===project.id);if(linked.length)return Math.round(linked.filter(t=>t.done).length/linked.length*100);const milestones=project.milestones??[];if(milestones.length)return Math.round(milestones.filter(m=>m.done).length/milestones.length*100);return project.progress;};
 const activeProject=projects.find(p=>p.id===selectedProjectId);
 const activeTaskReminder=activeTaskReminders[0]??null;
 const todayDate=today();
 const reminderItems=[
  ...tasks.filter(t=>!t.done&&dateInputValue(t.due)).map(t=>({id:"task-"+t.id,title:t.title,date:dateInputValue(t.due),kind:"Task",detail:t.area,overdue:isOverdue(t)})),
  ...projects.filter(p=>p.due&&projectProgress(p)<100).map(p=>({id:"project-"+p.id,title:p.name,date:p.due!,kind:"Project",detail:p.category,overdue:p.due!<todayDate})),
  ...recurringExpenses.filter(x=>x.active).map(x=>({id:"recurring-"+x.id,title:x.title,date:x.nextDate,kind:"Recurring",detail:x.category,overdue:x.nextDate<todayDate})),
  
  ...goals.filter(goal=>goal.month===todayDate.slice(0,7)&&goal.current>=goal.target).map(goal=>({id:"goal-"+goal.id,title:goal.title,date:goal.month+"-01",kind:"Goal",detail:"Monthly target completed",overdue:false})),
  ...people.map(person=>({id:"birthday-"+person.id,title:person.name+"'s birthday",date:nextBirthdayKey(person.monthDay,todayDate),kind:"Birthday",detail:birthdayLabel(person,todayDate),overdue:false}))
 ].filter(x=>x.date&&x.date<=addDaysToDateKey(todayDate,30)).sort((a,b)=>a.date.localeCompare(b.date));
 const notificationKey=(item:{id:string;date:string})=>item.id+":"+item.date;
 const visibleNotificationItems=reminderItems.filter(item=>!dismissedNotificationKeys.includes(notificationKey(item))&&!readNotificationKeys.includes(notificationKey(item)));
 const unreadNotificationCount=visibleNotificationItems.filter(item=>!readNotificationKeys.includes(notificationKey(item))).length;
 const todayNotificationItems=visibleNotificationItems.filter(item=>item.date<=todayDate);
 const upcomingNotificationItems=visibleNotificationItems.filter(item=>item.date>todayDate);
 const friendlyNotificationDate=(date:string)=>{const d=new Date(date+"T12:00:00");const diff=Math.round((d.getTime()-new Date(todayDate+"T12:00:00").getTime())/86400000);if(diff===1)return "Tomorrow";return d.toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"});};
 useEffect(()=>{
  if(unreadNotificationCount>previousUnreadCount.current){
   setBellRinging(true);
   const timer=window.setTimeout(()=>setBellRinging(false),1150);
   previousUnreadCount.current=unreadNotificationCount;
   return()=>window.clearTimeout(timer);
  }
  previousUnreadCount.current=unreadNotificationCount;
 },[unreadNotificationCount]);
 const dueReminderItems=visibleNotificationItems.filter(x=>x.date<=todayDate&&!readNotificationKeys.includes(notificationKey(x)));
 const dueReminderCount=dueReminderItems.length;
 const dueReminderKey=dueReminderItems.map(x=>x.id+":"+x.date).sort().join("|");
 const reminderNotificationKey=useRef("");
 const firedTaskReminderIds=useRef<Set<string>>(new Set());
 useEffect(()=>{
  if(!hydrated||notificationPermission!=="granted"||dueReminderCount===0)return;
  const key=todayDate+":"+dueReminderKey;
  if(reminderNotificationKey.current===key)return;
  reminderNotificationKey.current=key;
  try{new window.Notification("PRYSM reminders",{body:dueReminderCount+" item(s) need attention today."});}
  catch{showNotice("A browser notification could not be displayed. Check this site's notification permission.");}
 },[hydrated,notificationPermission,dueReminderCount,dueReminderKey,todayDate,showNotice]);
 useEffect(()=>{
  if(!hydrated)return;
  const checkTaskReminders=()=>{
   const now=Date.now();
   const dueNow=tasks.flatMap(task=>{
    if(task.done||!task.dueTime||!task.reminderMinutes||task.reminderFiredAt||firedTaskReminderIds.current.has(task.id))return [];
    const date=dateInputValue(task.due);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(task.dueTime))return [];
    const dueAt=new Date(date+"T"+task.dueTime+":00").getTime();
    const remindAt=dueAt-task.reminderMinutes*60000;
    return Number.isFinite(dueAt)&&now>=remindAt&&now<dueAt?[{task,dueAt}]:[];
   });
   if(!dueNow.length)return;
   const ids=new Set(dueNow.map(x=>x.task.id));
   ids.forEach(id=>firedTaskReminderIds.current.add(id));
   const firedAt=new Date(now).toISOString();
   setTasks(previous=>previous.map(task=>ids.has(task.id)?{...task,reminderFiredAt:firedAt}:task));
   setActiveTaskReminders(previous=>[...previous,...dueNow.map(item=>({taskId:item.task.id,title:item.task.title,minutes:item.task.reminderMinutes!,dueAt:item.dueAt}))]);
   if("Notification" in window&&window.Notification.permission==="granted"){
    for(const item of dueNow){try{const notification=new window.Notification("Task due in "+item.task.reminderMinutes+" minutes",{body:item.task.title,tag:"prysm-task-"+item.task.id});notification.onclick=()=>{window.focus();navigateView("Tasks");setActiveTaskReminders(previous=>previous.filter(reminder=>reminder.taskId!==item.task.id));setEditingTaskId(item.task.id);setFormTitle(item.task.title);setFormExtra(dateInputValue(item.task.due));setFormDueTime(item.task.dueTime??"");setFormReminderMinutes(item.task.reminderMinutes?String(item.task.reminderMinutes):"");setFormCategory(item.task.area);setFormPriority(item.task.priority);setFormProjectId(item.task.projectId??"");setModal("task");};}catch{showNotice("A task reminder could not be displayed by your browser.");}}
   }
  };
  checkTaskReminders();
  const timer=window.setInterval(checkTaskReminders,10000);
  return()=>window.clearInterval(timer);
 },[hydrated,tasks,notificationPermission,showNotice]);
 const normalizedQuery=query.trim().toLowerCase();
 const globalSearchResults=normalizedQuery?[
  ...tasks.filter(x=>(x.title+" "+x.area+" "+x.due).toLowerCase().includes(normalizedQuery)).map(x=>({id:x.id,title:x.title,detail:"Task · "+x.area,view:"Tasks"})),
  ...projects.filter(x=>(x.name+" "+x.category+" "+(x.description??"")).toLowerCase().includes(normalizedQuery)).map(x=>({id:x.id,title:x.name,detail:"Project · "+x.category,view:"Projects"})),
  ...notes.filter(x=>(x.title+" "+x.body+" "+(x.category??"")).toLowerCase().includes(normalizedQuery)).map(x=>({id:x.id,title:x.title,detail:"Note · "+(x.category??"Personal"),view:"Notes"})),
  ...expenses.filter(x=>(x.title+" "+x.category+" "+(x.paymentMethodLabel??"")+" "+x.amount).toLowerCase().includes(normalizedQuery)).map(x=>({id:x.id,title:x.title,detail:"Finance · "+x.category+" · "+money(x.amount),view:"Finance"})),
  ...recurringExpenses.filter(x=>(x.title+" "+x.category+" "+(x.paymentMethodLabel??"")+" "+x.amount).toLowerCase().includes(normalizedQuery)).map(x=>({id:x.id,title:x.title,detail:"Recurring · "+x.category+" · "+money(x.amount),view:"Finance"})),
  ...goals.filter(x=>(x.title+" "+x.unit).toLowerCase().includes(normalizedQuery)).map(x=>({id:x.id,title:x.title,detail:"Goal · "+x.target+" "+x.unit,view:"Goals & Habits"})),
  ...habits.filter(x=>x.title.toLowerCase().includes(normalizedQuery)).map(x=>({id:x.id,title:x.title,detail:"Habit · "+x.completedDates.length+" check-ins",view:"Goals & Habits"})),
  ...people.filter(x=>(x.name+" "+(x.relation??"")+" birthday").toLowerCase().includes(normalizedQuery)).map(x=>({id:x.id,title:x.name,detail:"Birthday · "+birthdayLabel(x,todayDate),view:"Calendar"}))
 ].slice(0,30):[];
 const todayTasks=tasks.filter(t=>!t.done&&(dateInputValue(t.due)===todayDate||isOverdue(t)));
 const upcomingItems=[...tasks.filter(t=>!t.done&&dateInputValue(t.due)>todayDate).map(t=>({id:t.id,title:t.title,date:dateInputValue(t.due),kind:"Task",area:t.area})),...projects.filter(p=>p.due&&p.due>=todayDate).map(p=>({id:p.id,title:p.name,date:p.due!,kind:"Project",area:p.category}))].filter(x=>x.date).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,5);
 const activeProjects=projects.filter(p=>{const linked=tasks.filter(t=>t.projectId===p.id);return linked.some(t=>!t.done)||(p.due&&p.due>=todayDate)||(!linked.length&&projectProgress(p)<100);}).slice(0,4);
 const greeting=new Date().getHours()<12?"Morning":new Date().getHours()<17?"Afternoon":"Evening";
 const dateHeading=new Date().toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
 function exportFinanceCsv(){
  const csv=buildExpensesCsv(financeExpenses.map(expense=>({
   date:expenseDateValue(expense.date)||expense.date,
   title:expense.title,
   category:expense.category,
   amount:expense.amount,
   paymentMethod:expense.paymentMethodLabel??expense.paymentMode??""
  })));
  const blob=new Blob([csv],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a");
  link.href=url;
  link.download="prysm-expenses-"+financeMonth+".csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  showNotice("Finance CSV exported for "+financeMonth+".");
 }
 function resetForm(){setFormTitle("");setFormExtra("");setFormDueTime("");setFormReminderMinutes("");setFormAmount("");setFormExpenseDate(today());setFormPaymentMode("UPI");setFormPaymentMethodId("");setFormCategory("Personal");setFormPriority("Medium");setFormFrequency("monthly");setEditingTaskId(null);setEditingProjectId(null);setEditingRecurringId(null);setFormProjectId("");setFormDescription("");setFormProjectDue("");setModal(null)}
 function openTaskEditor(task:Task){setEditingTaskId(task.id);setFormTitle(task.title);setFormExtra(dateInputValue(task.due));setFormDueTime(task.dueTime??"");setFormReminderMinutes(task.reminderMinutes?String(task.reminderMinutes):"");setFormCategory(task.area);setFormPriority(task.priority);setFormProjectId(task.projectId??"");setModal("task");}
 function openProjectEditor(project:Project){setEditingProjectId(project.id);setFormTitle(project.name);setFormCategory(project.category);setFormDescription(project.description??"");setFormProjectDue(project.due??"");setModal("project");}
 function openRecurringEditor(item:RecurringExpense){
  const savedMethod=paymentMethods.find(method=>method.id===item.paymentMethodId&&method.active);
  const paymentLabels:Record<string,string>={upi:"UPI",credit:"Credit card",debit:"Debit card",cash:"Cash",wallet:"Wallet",netbanking:"Net banking",bank:"Net banking",other:"Other"};
  const legacyLabel=paymentLabels[item.paymentMode??""]??(item.paymentMode??"UPI");
  setEditingRecurringId(item.id);
  setFormTitle(item.title);
  setFormAmount(String(item.amount));
  setFormExpenseDate(item.nextDate);
  setFormCategory(item.category);
  setFormFrequency(item.frequency);
  setFormPaymentMode(savedMethod?.kind??legacyLabel);
  setFormPaymentMethodId(savedMethod?.id??(paymentMethods.some(method=>method.active)?"":"legacy:"+legacyLabel));
  setModal("recurring");
 }
 function submitForm(e:React.FormEvent){e.preventDefault();if(!formTitle.trim())return;
  if(modal==="task"){const dueTime=formExtra&&formDueTime?formDueTime:undefined;const reminderMinutes=dueTime&&formReminderMinutes?Number(formReminderMinutes) as 5|10|15|20|25|30:undefined;if(editingTaskId){const previousTask=tasks.find(t=>t.id===editingTaskId);if(previousTask&&(previousTask.due!==formExtra||previousTask.dueTime!==dueTime||previousTask.reminderMinutes!==reminderMinutes))firedTaskReminderIds.current.delete(editingTaskId);setTasks(p=>p.map(t=>{if(t.id!==editingTaskId)return t;const scheduleChanged=t.due!==formExtra||t.dueTime!==dueTime||t.reminderMinutes!==reminderMinutes;return {...t,title:formTitle.trim(),area:formCategory,due:formExtra,priority:formPriority,projectId:formProjectId||undefined,dueTime,reminderMinutes,reminderFiredAt:scheduleChanged?undefined:t.reminderFiredAt};}));}else{setTasks(p=>[{id:crypto.randomUUID(),title:formTitle.trim(),area:formCategory,due:formExtra,priority:formPriority,done:false,status:"To Do",createdAt:new Date().toISOString(),projectId:formProjectId||undefined,dueTime,reminderMinutes},...p]);}}
  if(modal==="project"){if(editingProjectId){setProjects(p=>p.map(x=>x.id===editingProjectId?{...x,name:formTitle.trim(),category:formCategory,description:formDescription.trim(),due:formProjectDue}:x));}else{const id=crypto.randomUUID();setProjects(p=>[{id,name:formTitle.trim(),category:formCategory,progress:0,color:"violet",description:formDescription.trim(),due:formProjectDue,milestones:[]},...p]);setSelectedProjectId(id);}}
  if(modal==="note"){const n={id:crypto.randomUUID(),title:formTitle.trim(),body:formExtra,updated:"Just now",category:formCategory};setNotes(p=>[n,...p]);setSelectedNote(n.id);}
  if(modal==="expense"){const selectedMethod=paymentMethods.find(m=>m.id===formPaymentMethodId&&m.active);const entry={id:crypto.randomUUID(),title:formTitle.trim(),category:formCategory,amount:Number(formAmount)||0,date:formExpenseDate,paymentMode:selectedMethod?.kind??formPaymentMode,paymentMethodId:selectedMethod?.id,paymentMethodLabel:selectedMethod?.name??formPaymentMode};setExpenses(p=>[entry,...p]);showNotice("Expense added · "+money(entry.amount)+" · "+entry.title,()=>setExpenses(p=>p.filter(e=>e.id!==entry.id)));}
  if(modal==="recurring"){const selectedMethod=paymentMethods.find(m=>m.id===formPaymentMethodId&&m.active);const schedule={title:formTitle.trim(),category:formCategory,amount:Number(formAmount)||0,frequency:formFrequency,nextDate:formExpenseDate,dayOfMonth:Number(formExpenseDate.slice(8,10)),paymentMode:selectedMethod?.kind??formPaymentMode,paymentMethodId:selectedMethod?.id,paymentMethodLabel:selectedMethod?.name??formPaymentMode};if(editingRecurringId){setRecurringExpenses(p=>p.map(item=>item.id===editingRecurringId?{...item,...schedule}:item));showNotice("Recurring expense updated.");}else{setRecurringExpenses(p=>[{id:crypto.randomUUID(),...schedule,active:true},...p]);}}
  if(modal==="goal"){const target=Number(formAmount);if(target>0)setGoals(p=>[{id:crypto.randomUUID(),title:formTitle.trim(),target,current:0,unit:formCategory,createdAt:today(),month:todayDate.slice(0,7)},...p]);}
  if(modal==="habit"){setHabits(p=>[{id:crypto.randomUUID(),title:formTitle.trim(),completedDates:[]},...p]);}
  resetForm();
 }
 const nav=[{name:"Overview",icon:Home},{name:"Tasks",icon:ListTodo,badge:String(openTasks)},{name:"Chat",icon:MessageCircle},{name:"Music",icon:Music2},{name:"Projects",icon:FolderKanban},{name:"Calendar",icon:CalendarDays,badge:people.filter(person=>daysUntilBirthday(person.monthDay,todayDate)<=7).length?String(people.filter(person=>daysUntilBirthday(person.monthDay,todayDate)<=7).length):undefined},{name:"Google Connect",icon:CalendarDays,external:true},{name:"Reminders",icon:Bell},{name:"Goals & Habits",icon:Target},{name:"Notes",icon:NotebookPen},{name:"Finance",icon:Wallet},{name:"Financial Planning",icon:TrendingUp},{name:"Document Vault",icon:FileLock2},{name:"Water",icon:Droplets},{name:"Focus",icon:Timer}];
 const go=(name:string)=>{navigateView(name);setMobileOpen(false);setQuery("");};
 const toggleTheme=(event: {clientX:number;clientY:number})=>{const root=document.documentElement;const next=root.dataset.theme==="dark"?"light":"dark";root.style.setProperty("--theme-x",event.clientX+"px");root.style.setProperty("--theme-y",event.clientY+"px");const apply=()=>saveTheme(readTheme().variant,next);const viewDocument=document as Document & {startViewTransition?:(callback:()=>void)=>{finished:Promise<void>}};if(viewDocument.startViewTransition)viewDocument.startViewTransition(apply);else apply();};
 const daySummary=(()=>{const parts:string[]=[];const overdue=tasks.filter(isOverdue).length;if(overdue)parts.push(overdue+" overdue");if(googleSummary?.connected){parts.push(googleSummary.eventsToday?googleSummary.eventsToday+" event"+(googleSummary.eventsToday===1?"":"s")+" today":"No events today");if(googleSummary.unread)parts.push(googleSummary.unread+" unread email"+(googleSummary.unread===1?"":"s"));}const birthdaySoon=sortedByNextBirthday(people,todayDate).find(person=>daysUntilBirthday(person.monthDay,todayDate)<=1);if(birthdaySoon)parts.push(birthdaySoon.name+"'s birthday "+(daysUntilBirthday(birthdaySoon.monthDay,todayDate)===0?"today":"tomorrow"));if(todayTasks.length)parts.push(todayTasks.length+" in today\u2019s focus");return parts.length?parts.join(" \u00b7 "):"All clear. A quiet day ahead.";})();
 const habitStreak=(habit:Habit)=>{const dates=new Set(habit.completedDates);let streak=0;const cursor=new Date(todayDate+"T12:00:00");if(!dates.has(todayDate))cursor.setDate(cursor.getDate()-1);while(true){const key=[cursor.getFullYear(),String(cursor.getMonth()+1).padStart(2,"0"),String(cursor.getDate()).padStart(2,"0")].join("-");if(!dates.has(key))break;streak++;cursor.setDate(cursor.getDate()-1);}return streak;};
 const todaySpent=expenses.filter(e=>expenseDateValue(e.date)===todayDate).reduce((sum,e)=>sum+e.amount,0);
 const activeNote=notes.find(n=>n.id===selectedNote);
 const visibleNotes=notes.filter(n=>(n.title+" "+n.body).toLowerCase().includes(noteSearch.toLowerCase())&&(noteCategoryFilter==="All notes"||(n.category??"Personal")===noteCategoryFilter)).sort((a,b)=>Number(b.pinned??false)-Number(a.pinned??false));


 const parsedCommand=useMemo(()=>parseCommand(query),[query]);
 const closePalette=()=>{setCommandOpen(false);setQuery("");setCommandIndex(0);};
 const runCommand=(command:ParsedCommand)=>{
  const expenseCategory=(note:string)=>{const n=note.toLowerCase();if(/chai|coffee|khana|food|lunch|dinner|breakfast|snack|pizza|burger|restaurant|zomato|swiggy/.test(n))return "Food";if(/petrol|diesel|cab|auto|metro|train|flight|travel|uber|ola/.test(n))return "Travel";if(/bill|recharge|electricity|wifi|rent|subscription/.test(n))return "Bills";if(/dawai|medicine|doctor|health|gym/.test(n))return "Health";if(/kapde|shopping|shoes|amazon|flipkart/.test(n))return "Shopping";return "Personal";};
  switch(command.kind){
   case "expense":
    const entry={id:crypto.randomUUID(),title:command.note,category:expenseCategory(command.note),amount:command.amount,date:todayDate,paymentMode:"UPI",paymentMethodLabel:"UPI"};setExpenses(previous=>[entry,...previous]);
    showNotice("Expense added · "+money(command.amount)+" · "+command.note,()=>setExpenses(p=>p.filter(e=>e.id!==entry.id)));break;
   case "task":{
    const due=command.dueOffsetDays===null?"":addDaysToDateKey(todayDate,command.dueOffsetDays);
    const newTask={id:crypto.randomUUID(),title:command.title,area:"Personal",due,priority:"Medium" as const,done:false,status:"To Do" as const,createdAt:new Date().toISOString(),dueTime:command.dueTime};setTasks(previous=>[newTask,...previous]);
    showNotice("Task added · "+command.title+(due?" · due "+dueLabel(due):""),()=>setTasks(prev=>prev.filter(t=>t.id!==newTask.id)));break;}
   case "note":{
    const note={id:crypto.randomUUID(),title:command.title,body:"",updated:"Just now",category:"Personal"};
    setNotes(previous=>[note,...previous]);setSelectedNote(note.id);
    showNotice("Note added · "+command.title);break;}
   case "water":
    setWaterEntries(previous=>[{id:crypto.randomUUID(),date:todayDate,amountMl:command.amountMl,createdAt:new Date().toISOString()},...previous]);
    setNotice(command.amountMl+" ml water logged. 💧");break;
   case "focus":
    setFocusMode("Focus");setFocusDurationMinutes(command.minutes);setFocusSeconds(command.minutes*60);setFocusRunning(true);navigateView("Focus");
    showNotice(command.minutes+" minute focus started. All the best, "+accountName.split(" ")[0]+"!");break;
   case "theme-variant":
    window.location.href="/settings";break;
   case "theme-mode":
    saveTheme(readTheme().variant,command.mode);
    setNotice(command.mode==="dark"?"Dark mode on. 🌙":"Light mode on. ☀️");break;
   case "theme-toggle-variant":
   case "theme-chooser":
    window.location.href="/settings";break;
   case "navigate":
    if(command.view==="Google Connect"){window.location.href="/workspace";break;}
    go(command.view);break;
   case "music-search":
    navigateView("Music");setMobileOpen(false);
    setMusicCommand({nonce:Date.now(),kind:"search",query:command.query});break;
   case "music-stop":
    setMusicCommand({nonce:Date.now(),kind:"stop"});break;
   case "music-import":
    navigateView("Music");setMobileOpen(false);
    setMusicCommand({nonce:Date.now(),kind:"import",input:command.input});break;
   case "birthday":{
    const person:Person={id:crypto.randomUUID(),name:command.name,monthDay:command.monthDay,birthYear:command.birthYear};
    setPeople(previous=>[person,...previous]);
    showNotice("Birthday added · "+command.name+" · "+birthdayLabel(person,todayDate));break;}
  }
  closePalette();
 };
 type PaletteItem={id:string;label:string;detail?:string;section:string;icon:React.ReactNode;run:()=>void};
 const paletteItems:PaletteItem[]=[];
 if(parsedCommand)paletteItems.push({id:"command",label:parsedCommand.label,detail:"Command · press Enter",section:"ACTIONS",icon:<Sparkles size={16}/>,run:()=>runCommand(parsedCommand)});
 if(query.trim()){
  for(const item of globalSearchResults)paletteItems.push({id:"search-"+item.view+"-"+item.id,label:item.title,detail:item.detail,section:"SEARCH RESULTS",icon:<Search size={16}/>,run:()=>{navigateView(item.view);setMobileOpen(false);closePalette();if(item.view==="Tasks")setQuery(item.title);if(item.view==="Notes")setNoteSearch(query);if(item.view==="Projects")setSelectedProjectId(item.id);}});
 }else{
  for(const n of nav)paletteItems.push({id:"nav-"+n.name,label:n.name,section:"GO TO",icon:<n.icon size={16}/>,run:()=>{if(n.external){window.location.href="/workspace";return;}go(n.name);closePalette();}});
  const createActions=[{label:"New task",icon:ListTodo,type:"task" as const},{label:"New project",icon:FolderKanban,type:"project" as const},{label:"New note",icon:NotebookPen,type:"note" as const},{label:"Add expense",icon:Wallet,type:"expense" as const},{label:"New goal",icon:Target,type:"goal" as const},{label:"New habit",icon:CheckCircle2,type:"habit" as const}];
  for(const a of createActions)paletteItems.push({id:"create-"+a.type,label:a.label,section:"CREATE",icon:<a.icon size={16}/>,run:()=>{closePalette();resetForm();if(a.type==="goal")setFormCategory("times");setModal(a.type);}});
 }
 const activePaletteIndex=Math.min(commandIndex,Math.max(0,paletteItems.length-1));
 useEffect(()=>{if(!commandOpen)return;document.getElementById("command-option-"+activePaletteIndex)?.scrollIntoView({block:"nearest"});},[commandOpen,activePaletteIndex]);
 const upcomingBirthdays=sortedByNextBirthday(people,todayDate).filter(person=>daysUntilBirthday(person.monthDay,todayDate)<=7);

 if(authError)return <main className="auth-shell"><section className="auth-card"><div className="auth-brand">PRYSM</div><h1>Workspace unavailable.</h1><p className="auth-subtitle">{authError}</p><button className="auth-submit" onClick={()=>window.location.replace("/login")}>Return to sign in</button></section></main>;
 if(showOpening)return <OpeningPage/>;
 if(!hydrated)return <SkeletonShell/>;
 return <main className={`app-shell ${view==="Focus"&&distractionFree?"focus-distraction":""}`}><ThemeChooser firstName={accountName.split(" ")[0]} accountChoice={themeChoice} resolved={themeResolved}/><FocusTicker running={focusRunning} onComplete={()=>{setFocusRunning(false);setFocusSecondsState(0);if(focusMode==="Focus"){const linkedTask=tasks.find(t=>t.id===selectedFocusTaskId);setFocusSessions(prev=>[{id:crypto.randomUUID(),date:today(),minutes:focusDurationMinutes,taskTitle:linkedTask?.title},...prev]);showNotice("Focus session completed and saved.");}else showNotice("Break complete. Ready for another focus session?");}}/>
  {mobileOpen&&<button className="sidebar-scrim" aria-label="Close navigation" onClick={()=>setMobileOpen(false)}/>}
  <aside className={`sidebar sidebar-dock ${mobileOpen?"sidebar-open":""} ${sidebarSuppressed?"sidebar-suppressed":""}`} aria-label="Main navigation" onMouseLeave={()=>setSidebarSuppressed(false)}>
   <div className="brand" aria-label="PRYSM"><span className="brand-short" aria-hidden="true">P</span><span className="brand-wordmark">PRYSM</span></div>
   <nav>{nav.map(item=><button key={item.name} aria-label={item.name} title={item.name} className={`nav-link ${view===item.name?"selected":""}`} onClick={e=>{setSidebarSuppressed(true);e.currentTarget.blur();if(item.external){window.location.href="/workspace";return;}go(item.name);setMobileOpen(false)}}><item.icon size={16}/><span>{item.name}</span>{item.badge&&<em>{item.badge}</em>}</button>)}</nav>
  </aside>
  <section className="main-area">
   <header className="topbar"><div className="crumbs"><button className="mobile-trigger" onClick={()=>setMobileOpen(true)}><Menu size={18}/></button><span>Workspace</span><b>/</b><strong>{view}</strong>{cloudUserId&&<span className={`sync-pill ${!isOnline?"is-offline":syncState==="error"?"is-error":syncState==="saving"||pendingAreas.length?"is-saving":"is-saved"}`} role="status" title={!isOnline?"Offline":syncState==="error"?"Sync issue":syncState==="saving"||pendingAreas.length?"Syncing":"Synced"}><i/>{!isOnline?`Offline${pendingAreas.length?` · ${pendingAreas.join(", ")} queued`:""}`:syncState==="error"?"Sync issue":syncState==="saving"||pendingAreas.length?"Syncing":lastSyncedAt?formatSyncTime(lastSyncedAt):""}</span>}</div><div className="mobile-wordmark" aria-label="PRYSM">PRYSM</div><WeatherHeader/><div className="top-tools"><label className="global-search"><Search size={16}/><input value={query} onFocus={()=>setCommandOpen(true)} onChange={e=>{setQuery(e.target.value);setCommandOpen(true)}} placeholder="Search everything..."/><kbd>⌘ K</kbd></label><button className={`top-icon notification-trigger ${bellRinging?"is-ringing":""}`} onClick={()=>{setUpcomingNotificationsOpen(false);setNotificationsOpen(true);}} aria-label={`Open notifications${unreadNotificationCount?`, ${unreadNotificationCount} unread`:""}`} aria-haspopup="dialog"><Bell size={18}/>{unreadNotificationCount>0&&<span className="bell-count">{unreadNotificationCount>99?"99+":unreadNotificationCount}</span>}</button><button className="top-add" onClick={()=>{resetForm();setModal("task")}} aria-label="Add a task"><Plus size={16}/> Add</button><div className="account-wrap" ref={accountMenuRef}><button className="top-avatar" aria-label="Account menu" aria-haspopup="true" aria-expanded={accountMenuOpen} onClick={()=>setAccountMenuOpen(v=>!v)}>{accountName.slice(0,1).toUpperCase()}</button><div className={`account-menu ${accountMenuOpen?"account-menu-open":""}`}><div className="account-menu-user"><b>{accountName}</b><small>{accountEmail||"PRYSM account"}</small></div><div className="account-appearance"><div className="account-appearance-head"><span><Sun size={14}/> Appearance</span></div><div className="account-mode-options" role="radiogroup" aria-label="Light or dark"><button type="button" role="radio" aria-checked={themeMode==="light"} className={themeMode==="light"?"selected":""} onClick={event=>{if(themeMode!=="light")toggleTheme(event);}}><Sun size={14}/> Light</button><button type="button" role="radio" aria-checked={themeMode==="dark"} className={themeMode==="dark"?"selected":""} onClick={event=>{if(themeMode!=="dark")toggleTheme(event);}}><Moon size={14}/> Dark</button></div></div><button title="Settings" onClick={()=>{setAccountMenuOpen(false);window.location.href="/settings"}}><Settings2 size={16}/> Settings</button><button className="signout-action" onClick={async()=>{setAccountMenuOpen(false);const url=process.env.NEXT_PUBLIC_SUPABASE_URL;const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;if(url&&key){const supabase=createClient();const {error}=await supabase.auth.signOut();if(error){showNotice("Sign out failed: "+error.message);return;}}setCacheUser(null);clearAllCaches();setHydrated(false);setCloudUserId(null);setAccountEmail("");setAccountName("Your space");setWaterTargetMl(3000);setWaterEntries([]);setPaymentMethods([]);setTasks([]);setProjects([]);setNotes([]);setExpenses([]);setFocusSessions([]);setGoals([]);setHabits([]);setCategoryBudgets({});setRecurringExpenses([]);setFinanceAssets([]);setSavingsGoals([]);setFinanceSubscriptions([]);setNetWorthSnapshots([]);setVaultDocuments([]);setTravelTrips([]);setDismissedNotificationKeys([]);setReadNotificationKeys([]);setPeople([]);setMusic(EMPTY_MUSIC_STATE);setMonthlyBudget(20000);setBudgetDraft("20000");window.location.href="/login";}}><LogOut size={16}/> Sign out</button></div></div></div></header>
   <div key={view} data-view={view} className={`page-content page-view-enter ${view==="Calendar"?"calendar-page-content":""}`} >
    {view==="Overview"&&<>
     <section className="phone-d-home phone-b3-home" aria-label="Today">
      <div className="phone-b3-head">
       <p className="phone-b3-date">{new Date().toLocaleDateString("en-IN",{weekday:"long"}).toUpperCase()} · {new Date().getDate()} {new Date().toLocaleDateString("en-IN",{month:"long"}).toUpperCase()}</p>
       <h1 className="phone-b3-greet">{greeting}, <span>{accountName.split(" ")[0]}</span></h1>
       <p className="phone-b3-summary">{daySummary}</p>
      </div>
      <button type="button" className="phone-b3-card" onClick={()=>go("Focus")}>
       <label>THE ONE THING</label>
       <h2>{todayTasks[0]?.title??upcomingItems[0]?.title??"A clear day"}</h2>
       <p>{todayTasks[0]?[todayTasks[0].dueTime,todayTasks[0].area].filter(Boolean).join(" · "):upcomingItems[0]?(upcomingItems[0].kind+" · "+dueLabel(upcomingItems[0].date)):"Nothing urgent is waiting."}{(()=>{const doneToday=tasks.filter(t=>t.done&&dateInputValue(t.due)===todayDate).length;const total=doneToday+todayTasks.length;return total?" · "+Math.round(doneToday/total*100)+"% of today done":"";})()}</p>
       {(tasks.some(t=>t.done&&dateInputValue(t.due)===todayDate)||todayTasks.length>0)&&<span className="phone-b3-prog"><i style={{width:(()=>{const doneToday=tasks.filter(t=>t.done&&dateInputValue(t.due)===todayDate).length;const total=doneToday+todayTasks.length;return (total?Math.round(doneToday/total*100):0)+"%";})()}}/></span>}
      </button>
      <div className="phone-b3-mini">
       <button type="button" onClick={()=>{window.location.href="/workspace?module=gmail"}}><b>{googleSummary?.unread??0}</b><span>Unread mail</span></button>
       <button type="button" onClick={()=>go("Tasks")}><b>{openTasks}</b><span>Open tasks</span></button>
       <button type="button" onClick={()=>go("Finance")}><b>{money(todaySpent)}</b><span>Spent today</span></button>
      </div>
      <div className="phone-b3-list">
       <h3>{todayTasks.length>1||upcomingItems.length?"Rest of today":"A quiet day"}</h3>
       {todayTasks.slice(1,5).map((task,index)=><button type="button" className="phone-b3-row" key={task.id} onClick={()=>go("Tasks")}><i className={`phone-b3-dot dot-${index%3}`}/><span><b>{task.title}</b><small>{task.area||"Today"}</small></span><time>{task.dueTime||""}</time></button>)}
       {todayTasks.length<=1&&upcomingItems.slice(0,3).map((item,index)=><button type="button" className="phone-b3-row" key={item.kind+item.id} onClick={()=>go(item.kind==="Project"?"Projects":"Tasks")}><i className={`phone-b3-dot dot-${index%3}`}/><span><b>{item.title}</b><small>{item.area||item.kind}</small></span><time>{dueLabel(item.date)}</time></button>)}
       <button type="button" className="phone-b3-row" onClick={()=>document.querySelector(".weekly-letter")?.scrollIntoView({behavior:"smooth",block:"start"})}><i className="phone-b3-dot dot-0"/><span><b>Weekly note</b><small>Your week, in one quiet note</small></span><time>Sun</time></button>
      </div>
     </section>
     <div className="welcome-line overview-hero"><div><div className="eyebrow"><span className="pulse"/> {dateHeading.toUpperCase()}</div><h1>{greeting}, <span className="greeting-name">{accountName.split(" ")[0]}</span> <span className="greeting-mark">✳</span></h1><p className="muted day-summary">{daySummary}</p></div><button className="outline-button" onClick={()=>go("Calendar")}><CalendarDays size={16}/> Open calendar</button></div>
     <FirstRun accountKey={cloudUserId??accountEmail} eligible={tasks.length+notes.length+expenses.length<3} onAllDone={()=>showNotice("You are all set. PRYSM is yours now.")} steps={[{id:"theme",label:"Pick your theme",detail:"Six calm themes, light and dark.",done:!!themeChoice,actionLabel:"Choose",onAction:()=>{window.location.href="/settings";}},{id:"task",label:"Add your first task",detail:"One thing, out of your head.",done:tasks.length>0,actionLabel:"Add",onAction:()=>{resetForm();setModal("task");}},{id:"google",label:"Connect Google",detail:"Gmail, Calendar and Drive in one place.",done:!!googleSummary?.connected,actionLabel:"Connect",onAction:()=>{window.location.href="/workspace";}},{id:"notifications",label:"Turn on notifications",detail:"Gentle reminders, only when due.",done:notificationPermission==="granted",actionLabel:"Enable",onAction:async()=>{if("Notification" in window)setNotificationPermission(await window.Notification.requestPermission());}}]}/><WeeklyLetter name={accountName.split(" ")[0]} doneTasks={doneTasks} openTasks={openTasks} focusMinutes={focusSessions.filter(s=>{const d=new Date(s.date+"T12:00:00");const now=new Date();return d>=new Date(now.getFullYear(),now.getMonth(),now.getDate()-6);}).reduce((a,s)=>a+s.minutes,0)} spentWeek={expenses.filter(e=>{const d=new Date((expenseDateValue(e.date)||e.date)+"T12:00:00");const now=new Date();return d>=new Date(now.getFullYear(),now.getMonth(),now.getDate()-6);}).reduce((a,e)=>a+e.amount,0)} waterMl={waterEntries.filter(e=>e.date===todayDate).reduce((a,e)=>a+e.amountMl,0)} habits={habits.length}/>
     {upcomingBirthdays.length>0&&<div className="birthday-strip" role="status"><Cake size={16}/><span>{upcomingBirthdays.slice(0,3).map(person=>daysUntilBirthday(person.monthDay,todayDate)===0?person.name+"'s birthday is today 🎂":daysUntilBirthday(person.monthDay,todayDate)===1?person.name+"'s birthday is tomorrow — time to message?":person.name+"'s birthday is in "+daysUntilBirthday(person.monthDay,todayDate)+" days").join(" · ")}</span><button className="text-action" onClick={()=>go("Calendar")}>Calendar <ArrowUpRight size={14}/></button></div>}
     <div className="home-widget" style={homeWidgetStyle("google")}><GoogleHomeWidgets overdueTasks={tasks.filter(isOverdue).map(t=>({id:t.id,title:t.title,area:t.area}))} onCompleteTask={id=>{const task=tasks.find(t=>t.id===id);if(task)completeTaskOptimistic(id,task.title);}} onSummary={summary=>setGoogleSummary(previous=>previous&&previous.unread===summary.unread&&previous.failures===summary.failures&&previous.eventsToday===summary.eventsToday&&previous.connected===summary.connected?previous:summary)} onOpenWorkspace={(module,itemId)=>{window.location.href=module?"/workspace?module="+module+(itemId?"&item="+encodeURIComponent(itemId):""):"/workspace"}}/></div>
     <div className="overview-top-grid home-widget" style={homeWidgetStyle("stats")}><div className="metrics-grid"><Metric icon={<Target/>} label="Today&apos;s focus" value={String(todayTasks.length).padStart(2,"0")} sub={`${openTasks} open tasks overall`} tone="purple"/><Metric icon={<CheckCircle2/>} label="Completed tasks" value={String(doneTasks).padStart(2,"0")} sub={tasks.length?`${Math.round(doneTasks/tasks.length*100)}% of all tasks`:"No tasks yet"} tone="blue"/><Metric icon={<FolderKanban/>} label="Active projects" value={String(activeProjects.length).padStart(2,"0")} sub={`${projects.length} total projects`} tone="green"/><Metric icon={<Clock3/>} label="Overdue tasks" value={String(tasks.filter(isOverdue).length).padStart(2,"0")} sub="Need your attention" tone="amber"/></div>
     <WaterQuickWidget targetMl={waterTargetMl} entries={waterEntries} addEntry={addWaterOptimistic} onOpen={()=>go("Water")}/></div>
     <div className="overview-grid home-widget" style={homeWidgetStyle("focus")}><section className="surface tasks-surface"><div className="surface-head"><div><div className="eyebrow">PRIORITISE YOUR DAY</div><h3>Today&apos;s focus</h3></div><button className="text-action" onClick={()=>{resetForm();setFormExtra(todayDate);setModal("task")}}><Plus size={16}/> Add task</button></div><TaskList tasks={todayTasks.slice(0,5)} toggle={toggleTaskWithUndo} remove={removeTask} edit={openTaskEditor} detailed/><button className="view-all" onClick={()=>go("Tasks")}>All tasks <ArrowUpRight size={14}/></button></section>
      <section className="surface projects-surface"><div className="surface-head"><div><div className="eyebrow">KEEP MOMENTUM</div><h3>Project health</h3></div><button className="icon-quiet" onClick={()=>go("Projects")}><ArrowUpRight size={16}/></button></div>{activeProjects.map(p=>{const progress=projectProgress(p);return <button className="project-mini project-mini-button" key={p.id} onClick={()=>{setSelectedProjectId(p.id);go("Projects")}}><div className={`project-symbol ${p.color}`}><FolderKanban size={16}/></div><div className="project-info"><b>{p.name}</b><small>{p.due?"Due "+dueLabel(p.due):p.category}</small><div className="thin-progress"><i style={{width:progress+"%"}}/></div></div><span>{progress}%</span></button>})}{activeProjects.length===0&&<Empty title="No active projects" text="Create one to get started." actionLabel="New project" onAction={()=>{resetForm();setModal("project");}}/>}<button className="view-all" onClick={()=>go("Projects")}>View all projects <ArrowUpRight size={14}/></button></section></div>
     <div className="bottom-grid home-widget" style={homeWidgetStyle("schedule")}><section className="surface"><div className="surface-head"><div><div className="eyebrow">COMING UP</div><h3>Upcoming schedule</h3></div><button className="icon-quiet" onClick={()=>go("Calendar")}><ArrowUpRight size={16}/></button></div>{upcomingItems.map(item=><div className="schedule-row" key={item.kind+item.id}><div className="schedule-date"><b>{new Date(item.date+"T12:00:00").getDate()}</b><small>{new Date(item.date+"T12:00:00").toLocaleDateString("en-IN",{month:"short"})}</small></div><div className="schedule-info"><b>{item.title}</b><small>{item.kind} · {item.area}</small></div><span className="schedule-when">{dueLabel(item.date)}</span></div>)}{dueReminderItems.slice(0,2).map(item=><button className="schedule-row reminder-home-row" key={"rem-"+item.id} onClick={()=>go("Reminders")}><div className="schedule-date"><Bell size={14}/></div><div className="schedule-info"><b>{item.title}</b><small>Reminder · {item.kind} · {item.detail}</small></div><span className="schedule-when">{item.overdue?"Overdue":"Today"}</span></button>)}{upcomingItems.length===0&&dueReminderItems.length===0&&<Empty text="No upcoming dated tasks or project deadlines."/>}</section>
      <section className="surface"><div className="surface-head"><div><div className="eyebrow">RECENT KNOWLEDGE</div><div className="knowledge-tabs" role="tablist" aria-label="Notes or Document Vault"><button type="button" role="tab" aria-selected={overviewKnowledgeTab==="notes"} className={overviewKnowledgeTab==="notes"?"selected":""} onClick={()=>setOverviewKnowledgeTab("notes")}>Notes</button><button type="button" role="tab" aria-selected={overviewKnowledgeTab==="vault"} className={overviewKnowledgeTab==="vault"?"selected":""} onClick={()=>setOverviewKnowledgeTab("vault")}>Document Vault</button></div></div>{overviewKnowledgeTab==="notes"?<button className="text-action" onClick={()=>{resetForm();setModal("note")}}><Plus size={16}/> New note</button>:<button className="text-action" onClick={()=>go("Document Vault")}><FileLock2 size={16}/> Open vault</button>}</div>{overviewKnowledgeTab==="vault"?<>{vaultDocuments.slice(0,3).map(doc=><button className="note-row" key={doc.id} onClick={()=>go("Document Vault")}><FileLock2 size={16}/><span><b>{doc.title}</b><small>{doc.category??"Vault"}</small></span><ChevronRight size={16}/></button>)}{vaultDocuments.length===0&&<Empty text="No vault documents yet. Add one from Document Vault."/>}<button className="view-all" onClick={()=>go("Document Vault")}>Open Document Vault <ArrowUpRight size={14}/></button></>:<>{notes.slice(0,3).map(n=><button className="note-row" key={n.id} onClick={()=>{setSelectedNote(n.id);go("Notes")}}><NotebookPen size={16}/><span><b>{n.pinned?"📌 ":""}{n.title}</b><small>{n.category??"Personal"} · {n.updated}</small></span><ChevronRight size={16}/></button>)}{notes.length===0&&<Empty text="Capture an idea or reference to see it here."/>}<button className="view-all" onClick={()=>go("Notes")}>Open notes <ArrowUpRight size={14}/></button></>}</section></div>
     <div className="overview-life-grid home-widget" style={homeWidgetStyle("life")}>
      <section className="surface money-glance"><div className="surface-head"><div><div className="eyebrow">MONEY AT A GLANCE</div><h3>{money(todaySpent)} <span>today</span></h3></div><button className="icon-quiet" onClick={()=>go("Finance")} aria-label="Open Finance"><ArrowUpRight size={16}/></button></div><div className="thin-progress"><i style={{width:Math.min(100,monthlyBudget?financeSpent/monthlyBudget*100:0)+"%"}}/></div><p className="life-note">{money(financeSpent)} of {money(monthlyBudget)} monthly budget</p><div className="life-actions"><button className="text-action" onClick={()=>go("Finance")}>Finance</button><button className="text-action" onClick={()=>go("Financial Planning")}>Financial Planning</button><button className="text-action" onClick={()=>{resetForm();setModal("expense")}}>Add expense</button></div></section>
      <section className="surface habits-glance"><div className="surface-head"><div><div className="eyebrow">HABITS &amp; GOALS</div><h3>Keep the streak</h3></div><button className="icon-quiet" onClick={()=>go("Goals & Habits")} aria-label="Open Goals and Habits"><ArrowUpRight size={16}/></button></div>{habits.slice(0,3).map(habit=>{const doneToday=habit.completedDates.includes(todayDate);return <div className="habit-home-row" key={habit.id}><button className={`habit-home-check ${doneToday?"done":""}`} aria-label={(doneToday?"Undo ":"Complete ")+habit.title} onClick={()=>toggleHabitOptimistic(habit.id,habit.title)}>{doneToday?<CheckCircle2 size={16}/>:<Circle size={16}/>}</button><span><b>{habit.title}</b><small><Flame size={14}/> {habitStreak(habit)} day streak</small></span></div>})}{habits.length===0&&<Empty text="Add a habit to start a streak."/>}{goals.slice(0,2).map(goal=><div className="goal-home-row" key={goal.id}><span><b>{goal.title}</b><small>{goal.current} / {goal.target} {goal.unit}</small></span><div className="thin-progress"><i style={{width:Math.min(100,goal.target?goal.current/goal.target*100:0)+"%"}}/></div></div>)}</section>
      <section className="surface focus-glance"><div className="surface-head"><div><div className="eyebrow">FOCUS</div><h3><FocusTimeText/></h3></div><button className="icon-quiet" onClick={()=>go("Focus")} aria-label="Open Focus"><ArrowUpRight size={16}/></button></div><p className="life-note">{focusMode} · {focusSessions.filter(x=>x.date===todayDate).reduce((sum,x)=>sum+x.minutes,0)} focused minutes today</p><div className="life-actions"><button className="outline-button" onClick={()=>setFocusRunning(v=>!v)}>{focusRunning?<><Pause size={14}/> Pause</>:<><Play size={14}/> Start focus</>}</button><button className="text-action" onClick={()=>go("Focus")}>Focus mode</button></div></section>
     </div>
     <div className={`overview-quick-actions ${musicActive?"is-replaced-by-music":""}`} aria-hidden={musicActive} inert={musicActive}><div><div className="eyebrow">CAPTURE IT QUICKLY</div><h3>What do you want to add?</h3></div><button className="outline-button" onClick={()=>{resetForm();setModal("task")}}><Plus size={14}/> Task</button><button className="outline-button" onClick={()=>{resetForm();setModal("project")}}><Plus size={14}/> Project</button><button className="outline-button" onClick={()=>{resetForm();setModal("note")}}><Plus size={14}/> Note</button><button className="outline-button" onClick={()=>{resetForm();setModal("expense")}}><Plus size={14}/> Expense</button></div>
    </>}
    {view==="Document Vault"&&<DocumentVault documents={vaultDocuments} setDocuments={setVaultDocuments} userId={cloudUserId} notify={showNotice}/>}
    {view==="Financial Planning"&&<FinanceSuite assets={financeAssets} setAssets={setFinanceAssets} savingsGoals={savingsGoals} setSavingsGoals={setSavingsGoals} subscriptions={financeSubscriptions} setSubscriptions={setFinanceSubscriptions} expenses={expenses.map(x=>({id:x.id,title:x.title,category:x.category,amount:x.amount,date:expenseDateValue(x.date)||x.date}))} snapshots={netWorthSnapshots} setSnapshots={setNetWorthSnapshots} notify={showNotice}/>}
    {view==="Water"&&<WaterIntake targetMl={waterTargetMl} setTargetMl={setWaterTargetMl} entries={waterEntries} addEntry={addWaterOptimistic} removeEntry={(id)=>{const index=waterEntries.findIndex(x=>x.id===id);if(index>=0)removeWithUndo("Water entry",setWaterEntries,waterEntries[index],index);}}/>}
    {view==="Tasks"&&<><PageHeading eyebrow="GET IT OUT OF YOUR HEAD" title="Tasks" desc="Capture, organise and finish what matters." action="Add task" onAction={()=>setModal("task")}/><div className="surface full-surface"><div className="phone-task-tools"><button type="button" className="phone-filter-button" aria-expanded={phoneFiltersOpen} onClick={()=>setPhoneFiltersOpen(v=>!v)}>Filter{[priorityFilter!=="All priorities",statusFilter!=="All tasks",areaFilter!=="All categories"].filter(Boolean).length>0&&<em>{[priorityFilter!=="All priorities",statusFilter!=="All tasks",areaFilter!=="All categories"].filter(Boolean).length}</em>}</button><span>{filteredTasks.length} shown</span></div><div className={`task-filters ${phoneFiltersOpen?"phone-filters-open":""}`}><label><span>Priority</span><select className="priority-filter" value={priorityFilter} onChange={e=>setPriorityFilter(e.target.value)}><option>All priorities</option><option>High</option><option>Medium</option><option>Low</option></select></label><label><span>Status</span><select className="priority-filter" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option>All tasks</option><option>Open</option><option>Completed</option><option>Overdue</option></select></label><label><span>Category</span><select className="priority-filter" value={areaFilter} onChange={e=>setAreaFilter(e.target.value)}><option>All categories</option>{taskAreas.map(area=><option key={area}>{area}</option>)}</select></label><span className="task-count">{filteredTasks.length} shown · {openTasks} open · {doneTasks} completed</span></div><TaskList tasks={filteredTasks} toggle={toggleTaskWithUndo} remove={removeTask} edit={openTaskEditor} detailed phoneSelect onExample={()=>{const t={id:crypto.randomUUID(),title:"Plan tomorrow",area:"Personal",due:addDaysToDateKey(todayDate,1),priority:"Medium" as const,done:false,status:"To Do" as const,createdAt:new Date().toISOString()};setTasks(p=>[t,...p]);showNotice("Example task added.",()=>setTasks(p=>p.filter(x=>x.id!==t.id)));}}/></div></>}
    {view==="Projects"&&<><PageHeading eyebrow="THINK BIGGER, BUILD BETTER" title="Projects" desc="Plan initiatives, track milestones and connect the work." action="New project" onAction={()=>setModal("project")}/><div className="project-grid">{projects.map(p=>{const linked=tasks.filter(t=>t.projectId===p.id);const progress=projectProgress(p);return <div className="surface project-card" key={p.id}><button className="project-open" onClick={()=>setSelectedProjectId(p.id)}><div className="project-symbol large"><FolderKanban size={20}/></div><div className="project-card-top"><span>{p.category}</span><span>{p.due?dueLabel(p.due):"No deadline"}</span></div><h3>{p.name}</h3><p>{p.description||"Add a short description to keep the outcome clear."}</p><div className="project-progress-label"><span>{linked.length?linked.filter(t=>t.done).length+"/"+linked.length+" tasks complete":(p.milestones??[]).filter(m=>m.done).length+"/"+(p.milestones??[]).length+" milestones"}</span><b>{progress}%</b></div><div className="project-progress-track"><i style={{width:progress+"%"}}/></div></button><div className="project-card-actions"><button className="text-action" onClick={()=>openProjectEditor(p)}><Pencil size={14}/> Edit</button><button className="text-action" onClick={()=>{const index=projects.findIndex(x=>x.id===p.id);const linked=tasks.filter(t=>t.projectId===p.id).map(t=>t.id);setProjects(v=>v.filter(x=>x.id!==p.id));if(selectedProjectId===p.id)setSelectedProjectId(null);setTasks(v=>v.map(t=>t.projectId===p.id?{...t,projectId:undefined}:t));showNotice("Project deleted.",()=>{setProjects(v=>v.some(x=>x.id===p.id)?v:[...v.slice(0,index),p,...v.slice(index)]);setTasks(v=>v.map(t=>linked.includes(t.id)?{...t,projectId:p.id}:t));});}}><Trash2 size={14}/> Delete</button></div></div>})}</div>{projects.length===0&&<div className="surface"><Empty text="No projects yet. Create your first project."/></div>}{activeProject&&<section className="surface project-detail"><div className="project-detail-head"><div><div className="eyebrow">PROJECT WORKSPACE</div><h2>{activeProject.name}</h2><p>{activeProject.description||"No description added yet."}{activeProject.due?" · Due "+dueLabel(activeProject.due):""}</p></div><button className="icon-quiet" onClick={()=>setSelectedProjectId(null)} aria-label="Close project details"><X size={16}/></button></div><div className="project-detail-grid"><div><div className="surface-head"><h3>Milestones</h3><span>{(activeProject.milestones??[]).filter(m=>m.done).length}/{(activeProject.milestones??[]).length}</span></div><form className="milestone-add milestone-add-advanced" onSubmit={e=>{e.preventDefault();if(!milestoneTitle.trim())return;setProjects(v=>v.map(p=>p.id===activeProject.id?{...p,milestones:[...(p.milestones??[]),{id:crypto.randomUUID(),title:milestoneTitle.trim(),done:false,due:milestoneDue||undefined,dependsOn:milestoneDependsOn||undefined,subtasks:[]}]}:p));setMilestoneTitle("");setMilestoneDue("");setMilestoneDependsOn("");}}><input value={milestoneTitle} onChange={e=>setMilestoneTitle(e.target.value)} placeholder="Milestone name..." maxLength={120}/><DatePicker ariaLabel="Milestone due date" value={milestoneDue} onChange={setMilestoneDue}/><select aria-label="Milestone dependency" value={milestoneDependsOn} onChange={e=>setMilestoneDependsOn(e.target.value)}><option value="">No dependency</option>{(activeProject.milestones??[]).map(m=><option key={m.id} value={m.id}>After: {m.title}</option>)}</select><button className="outline-button" type="submit"><Plus size={14}/> Add</button></form>{(activeProject.milestones??[]).map(m=>{const dependency=(activeProject.milestones??[]).find(item=>item.id===m.dependsOn);const blocked=!!dependency&&!dependency.done;const openSubtasks=(m.subtasks??[]).some(sub=>!sub.done);return <div className="milestone-row milestone-row-advanced" key={m.id}><div className="milestone-row-main"><label><input type="checkbox" checked={m.done} disabled={blocked||openSubtasks} onChange={e=>setProjects(v=>v.map(p=>p.id===activeProject.id?{...p,milestones:(p.milestones??[]).map(x=>x.id===m.id?{...x,done:e.target.checked}:x)}:p))}/><span className={m.done?"milestone-done":""}>{m.title}</span></label><small>{m.due?"Due "+dueLabel(m.due):"No target date"}{dependency?" · After "+dependency.title:""}{blocked?" · Waiting for dependency":openSubtasks?" · Complete subtasks first":""}</small></div><div className="milestone-subtasks">{(m.subtasks??[]).map(sub=><label key={sub.id}><input type="checkbox" checked={sub.done} onChange={e=>setProjects(v=>v.map(p=>p.id===activeProject.id?{...p,milestones:(p.milestones??[]).map(x=>x.id===m.id?{...x,subtasks:(x.subtasks??[]).map(y=>y.id===sub.id?{...y,done:e.target.checked}:y)}:x)}:p))}/><span className={sub.done?"milestone-done":""}>{sub.title}</span></label>)}<form onSubmit={e=>{e.preventDefault();const title=(milestoneSubtaskDrafts[m.id]??"").trim();if(!title)return;setProjects(v=>v.map(p=>p.id===activeProject.id?{...p,milestones:(p.milestones??[]).map(x=>x.id===m.id?{...x,subtasks:[...(x.subtasks??[]),{id:crypto.randomUUID(),title,done:false}]}:x)}:p));setMilestoneSubtaskDrafts(v=>({...v,[m.id]:""}));}}><input value={milestoneSubtaskDrafts[m.id]??""} onChange={e=>setMilestoneSubtaskDrafts(v=>({...v,[m.id]:e.target.value}))} placeholder="Add a subtask..." maxLength={120}/><button type="submit" aria-label="Add subtask"><Plus size={14}/></button></form></div><button className="icon-quiet" aria-label="Delete milestone" onClick={()=>{const snapshot=activeProject.milestones??[];setProjects(v=>v.map(p=>p.id===activeProject.id?{...p,milestones:snapshot.filter(x=>x.id!==m.id).map(x=>x.dependsOn===m.id?{...x,dependsOn:undefined}:x)}:p));showNotice("Milestone deleted.",()=>setProjects(v=>v.map(p=>p.id===activeProject.id?{...p,milestones:snapshot}:p)));}}><Trash2 size={14}/></button></div>;})}{(activeProject.milestones??[]).length===0&&<Empty text="Add milestones to break this project into steps."/>}</div><div><div className="surface-head"><h3>Linked tasks</h3><button className="text-action" onClick={()=>{resetForm();setFormProjectId(activeProject.id);setModal("task");}}><Plus size={14}/> Add task</button></div><TaskList tasks={tasks.filter(t=>t.projectId===activeProject.id)} toggle={toggleTaskWithUndo} remove={removeTask} edit={openTaskEditor} detailed/>{tasks.filter(t=>t.projectId===activeProject.id).length===0&&<Empty text="Link a task to this project when creating it."/>}</div></div></section>}</>}
    {view==="Chat"&&<ChatErrorBoundary><ChatView accountName={accountName} notify={showNotice}/></ChatErrorBoundary>}
    {view==="Calendar"&&<CalendarView tasks={tasks.map(t=>({id:t.id,title:t.title,area:t.area,dueKey:dateInputValue(t.due),priority:t.priority,done:t.done,projectName:t.projectId?projects.find(p=>p.id===t.projectId)?.name:undefined}))} projects={projects.filter(p=>p.due).map(p=>({id:p.id,name:p.name,category:p.category,dueKey:p.due!}))} people={people} todayKey={todayDate} notify={showNotice} onAddTask={dateKey=>{resetForm();setFormExtra(dateKey);setModal("task");}} onToggleTask={toggleTaskWithUndo} onEditTask={id=>{const task=tasks.find(t=>t.id===id);if(task)openTaskEditor(task);}} onOpenProject={id=>{setSelectedProjectId(id);navigateView("Projects");}}/>}
    {view==="Notes"&&<><PageHeading eyebrow="THINK IT. SAVE IT." title="Notes" desc="A home for ideas, references and things worth remembering." action="New note" onAction={()=>{resetForm();setModal("note");}}/><div className="notes-layout"><div className="surface notes-list"><div className="notes-tools"><input value={noteSearch} onChange={e=>setNoteSearch(e.target.value)} placeholder="Search notes..."/><select value={noteCategoryFilter} onChange={e=>setNoteCategoryFilter(e.target.value)}><option>All notes</option>{["Personal","Work","Ideas","Reference","Finance","Learning","Other"].map(x=><option key={x}>{x}</option>)}</select></div>{visibleNotes.map(n=><SwipeRow key={n.id} onSwipeLeft={()=>removeWithUndo("Note",setNotes,n,notes.findIndex(x=>x.id===n.id))}><button className={`note-select ${selectedNote===n.id?"note-active":""}`} onClick={()=>setSelectedNote(n.id)}><NotebookPen size={16}/><span><b>{n.title}</b><small>{n.category??"Personal"} · {n.updated}</small></span></button></SwipeRow>)}{visibleNotes.length===0&&<Empty text={notes.length?"No notes match your search.":"Your notes will appear here."} exampleLabel="Ideas for the week" onExample={()=>{if(notes.length)return;const n={id:crypto.randomUUID(),title:"Ideas for the week",body:"",updated:"Just now",category:"Personal"};setNotes(p=>[n,...p]);showNotice("Example note added.",()=>setNotes(p=>p.filter(x=>x.id!==n.id)));}}/>}</div><div className="surface note-editor">{activeNote?<><div className="note-editor-top"><span>{activeNote.pinned?"PINNED NOTE":"PERSONAL NOTE"}</span><button className="icon-quiet" onClick={()=>setNotes(p=>p.map(n=>n.id===activeNote.id?{...n,pinned:!n.pinned}:n))} aria-label={activeNote.pinned?"Unpin note":"Pin note"} aria-pressed={!!activeNote.pinned}><Pin size={16}/></button><button className="icon-quiet" onClick={()=>{const index=notes.findIndex(n=>n.id===activeNote.id);removeWithUndo("Note",setNotes,activeNote,index);setSelectedNote(notes.find(n=>n.id!==activeNote.id)?.id??null);}} aria-label="Delete note"><Trash2 size={16}/></button></div><input className="note-title-input" aria-label="Note title" value={activeNote.title} onChange={e=>setNotes(p=>p.map(n=>n.id===activeNote.id?{...n,title:e.target.value,updated:"Edited just now"}:n))}/><div className="note-category-row"><label>Category</label><select value={activeNote.category??"Personal"} onChange={e=>setNotes(p=>p.map(n=>n.id===activeNote.id?{...n,category:e.target.value,updated:"Edited just now"}:n))}>{["Personal","Work","Ideas","Reference","Finance","Learning","Other"].map(x=><option key={x}>{x}</option>)}</select></div><textarea value={activeNote.body} onChange={e=>setNotes(p=>p.map(n=>n.id===activeNote.id?{...n,body:e.target.value,updated:"Edited just now"}:n))} placeholder="Start writing..."/><small className="muted">{cloudUserId?"Changes sync automatically to your cloud workspace.":"Changes save on this device."}</small></>:<Empty text="Select a note or create a new one."/>}</div></div></>}

    {view==="Reminders"&&<><PageHeading eyebrow="STAY A STEP AHEAD" title="Reminders" desc="Deadlines and upcoming events from your tasks and projects."/><div className="reminder-summary"><div className="surface"><span className="eyebrow">NEEDS ATTENTION</span><strong>{dueReminderCount}</strong><small>Due today or overdue</small></div><div className="surface"><span className="eyebrow">NEXT 7 DAYS</span><strong>{reminderItems.filter(x=>x.date>todayDate&&x.date<=addDaysToDateKey(todayDate,7)).length}</strong><small>Upcoming deadlines</small></div><div className="surface"><span className="eyebrow">NEXT 30 DAYS</span><strong>{reminderItems.length}</strong><small>Scheduled reminders</small></div></div><form className="surface reminder-quick-add" onSubmit={e=>{e.preventDefault();const title=reminderQuickTitle.trim();if(!title)return;const due=reminderQuickWhen==="Tomorrow"?addDaysToDateKey(todayDate,1):reminderQuickWhen==="Next week"?addDaysToDateKey(todayDate,7):todayDate;setTasks(p=>[{id:crypto.randomUUID(),title,area:"Personal",due,priority:reminderQuickPriority,done:false},...p]);setReminderQuickTitle("");showNotice("Reminder added for "+dueLabel(due)+".");}}><input value={reminderQuickTitle} onChange={e=>setReminderQuickTitle(e.target.value)} placeholder="Add a reminder…" aria-label="Reminder title"/><select value={reminderQuickWhen} onChange={e=>setReminderQuickWhen(e.target.value)} aria-label="When"><option>Today</option><option>Tomorrow</option><option>Next week</option></select><select value={reminderQuickPriority} onChange={e=>setReminderQuickPriority(e.target.value as "High"|"Medium"|"Low")} aria-label="Priority"><option>High</option><option>Medium</option><option>Low</option></select><button className="primary-button" type="submit" disabled={!reminderQuickTitle.trim()}><Plus size={14}/> Add</button></form><section className="surface reminder-list"><div className="surface-head"><div><div className="eyebrow">YOUR SCHEDULE</div><h3>Upcoming reminders</h3></div><button className="text-action" onClick={()=>go("Calendar")}><CalendarDays size={14}/> Open calendar</button></div>{reminderItems.map(item=><SwipeRow key={item.id} onSwipeRight={item.kind==="Task"?()=>toggleTaskWithUndo(item.id.slice(5)):undefined} onSwipeLeft={item.kind==="Task"?()=>removeTask(item.id.slice(5)):undefined} rightLabel="Done"><div className="reminder-row"><div className={item.overdue?"reminder-mark overdue":"reminder-mark"}>{item.kind==="Task"?<ListTodo size={16}/>:item.kind==="Recurring"?<Clock3 size={16}/>:item.kind==="Birthday"?<Cake size={16}/>:<FolderKanban size={16}/>}</div><div className="reminder-copy"><b>{item.title}</b><small>{item.kind} · {item.detail}</small></div><span className={item.overdue?"reminder-date overdue":"reminder-date"}>{item.overdue?"Overdue · ":dueLabel(item.date)}</span>{item.kind==="Task"?<button className="icon-quiet" onClick={()=>{const task=tasks.find(t=>t.id===item.id.slice(5));if(task)openTaskEditor(task)}} aria-label="Edit reminder"><Pencil size={14}/></button>:item.kind==="Recurring"?<button className="icon-quiet" onClick={()=>go("Finance")} aria-label="Open recurring payment"><ArrowUpRight size={14}/></button>:item.kind==="Birthday"?<button className="icon-quiet" onClick={()=>go("Calendar")} aria-label="Open Calendar birthdays"><ArrowUpRight size={14}/></button>:null}</div></SwipeRow>)}{reminderItems.length===0&&<Empty title="All clear" text="Nothing due in the next 30 days."/>}</section><section className="surface notification-settings"><div><div className="eyebrow">DESKTOP ALERTS</div><h3>Browser notifications</h3><p>Allow PRYSM to show alerts while this workspace is open. Background push notifications are not enabled yet.</p></div><button className="outline-button" onClick={async()=>{if(!("Notification" in window)){showNotice("This browser does not support desktop notifications.");return;}const permission=await window.Notification.requestPermission();setNotificationPermission(permission);if(permission==="granted"){const due=reminderItems.filter(x=>x.date<=todayDate).length;setNotice(due?"Desktop notifications enabled. You have "+due+" item(s) needing attention today.":"Desktop notifications enabled for this browser.");}else showNotice("Notification permission was not granted.");}}>{notificationPermission==="granted"?"Notifications enabled":"Enable desktop alerts"}</button></section></>}
    {view==="Goals & Habits"&&<><PageHeading eyebrow="SMALL STEPS, REAL MOMENTUM" title="Goals & Habits" desc="Monthly targets, daily consistency." action="Add goal" onAction={()=>{resetForm();setFormCategory("times");setModal("goal");}}/><div className="goal-habit-grid"><section className="surface goal-panel"><div className="surface-head"><div><div className="eyebrow">MONTHLY OUTCOMES</div><h3>Your goals</h3></div><button className="text-action" onClick={()=>{resetForm();setFormCategory("times");setModal("goal");}}><Plus size={14}/> Add goal</button></div>{goals.map(g=>{const current=g.month===todayDate.slice(0,7)?g.current:0;const pct=Math.min(100,Math.round(current/g.target*100));return <div className="goal-row" key={g.id}><div className="goal-row-head"><div className="goal-ring" style={{background:`conic-gradient(var(--accent) ${pct*3.6}deg, var(--accent-soft) 0deg)`}} aria-hidden="true"><span>{pct}%</span></div><div><b>{g.title}</b><small>{current} / {g.target} {g.unit} · This month</small></div><strong>{pct}%</strong></div><div className="goal-progress"><i style={{width:pct+"%"}}/></div><div className="goal-actions"><button className="outline-button" onClick={()=>setGoals(v=>v.map(x=>x.id===g.id?{...x,month:todayDate.slice(0,7),current:Math.max(0,(x.month===todayDate.slice(0,7)?x.current:0)-1)}:x))}>−</button><button className="outline-button" onClick={()=>setGoals(v=>v.map(x=>x.id===g.id?{...x,month:todayDate.slice(0,7),current:Math.min(x.target,(x.month===todayDate.slice(0,7)?x.current:0)+1)}:x))}>+1 {g.unit}</button><button className="icon-quiet" onClick={()=>removeWithUndo("Goal",setGoals,g,goals.findIndex(x=>x.id===g.id))} aria-label="Delete goal"><Trash2 size={14}/></button></div></div>})}{goals.length===0&&<Empty title="No goals yet" text="One clear target is enough to begin." actionLabel="New goal" onAction={()=>{resetForm();setFormCategory("times");setModal("goal");}}/>}</section><section className="surface habit-panel"><div className="surface-head"><div><div className="eyebrow">DAILY CONSISTENCY</div><h3>Habits</h3></div><button className="text-action" onClick={()=>{resetForm();setModal("habit");}}><Plus size={14}/> Add habit</button></div>{habits.map(h=>{const done=h.completedDates.includes(todayDate);let streak=0;for(let i=0;i<366;i++){const d=new Date(todayDate+"T12:00:00");d.setDate(d.getDate()-i);const key=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");if(h.completedDates.includes(key))streak++;else if(i>0)break;}return <SwipeRow key={h.id} onSwipeRight={()=>toggleHabitOptimistic(h.id,h.title)} onSwipeLeft={()=>removeWithUndo("Habit",setHabits,h,habits.findIndex(x=>x.id===h.id))} rightLabel={done?"Undo":"Done"}><div className="habit-row"><button className={done?"habit-check done":"habit-check"} onClick={()=>toggleHabitOptimistic(h.id,h.title)} aria-pressed={done} aria-label={done?"Mark "+h.title+" incomplete":"Mark "+h.title+" complete"}>{done?<CheckCircle2 size={18}/>:<Circle size={18}/>}</button><div className="habit-copy"><b>{h.title}</b><small>{streak} day streak · {h.completedDates.length} total check-ins</small><span className="habit-week-dots" aria-label="Last 7 days">{Array.from({length:7},(_,i)=>{const key=addDaysToDateKey(todayDate,i-6);return <i key={key} title={key} className={h.completedDates.includes(key)?"done":key===todayDate?"today":""}/>;})}</span></div><button className="icon-quiet" onClick={()=>removeWithUndo("Habit",setHabits,h,habits.findIndex(x=>x.id===h.id))} aria-label="Delete habit"><Trash2 size={14}/></button></div></SwipeRow>})}{habits.length===0&&<Empty title="No habits yet" text="One habit, every day." exampleLabel="Read 20 minutes" onExample={()=>{const h={id:crypto.randomUUID(),title:"Read 20 minutes",completedDates:[]};setHabits(p=>[h,...p]);showNotice("Example habit added.",()=>setHabits(p=>p.filter(x=>x.id!==h.id)));}} actionLabel="New habit" onAction={()=>{resetForm();setModal("habit");}}/>}</section></div><AdvancedHabitInsights habits={habits}/></>}
    {view==="Finance"&&<><PageHeading eyebrow="YOUR MONEY, MADE CLEAR" title="Finance" desc="Spending, budgets and transactions." action="Add expense" onAction={()=>{resetForm();setModal("expense");}}/><div className="finance-month-toolbar"><div><span className="eyebrow">MONTHLY OVERVIEW</span><h2>{new Date(financeMonth+"-01T12:00:00").toLocaleDateString("en-IN",{month:"long",year:"numeric"})}</h2></div><div className="finance-toolbar-actions"><MonthPicker ariaLabel="Select finance month" value={financeMonth} onChange={setFinanceMonth}/><button className="outline-button" disabled={financeExpenses.length===0} onClick={exportFinanceCsv}><Download size={14}/> Export CSV</button><button className="outline-button" onClick={()=>{resetForm();setFormCategory("Bills");setModal("recurring");}}><Plus size={14}/> Add recurring</button></div></div><div className="finance-summary"><div className="surface finance-total"><span className="eyebrow">SPENT THIS MONTH</span><strong>{money(financeSpent)}</strong><small>{financeExpenses.length} transactions recorded</small></div><div className="surface finance-total"><span className="eyebrow">MONTHLY BUDGET</span><strong>{money(monthlyBudget)}</strong><small>{money(Math.max(0,monthlyBudget-financeSpent))} remaining</small></div><div className="surface finance-total"><span className="eyebrow">DAILY AVERAGE</span><strong>{money(financeExpenses.length?financeSpent/Math.max(1,new Date().getMonth()+1===Number(financeMonth.slice(5))&&new Date().getFullYear()===Number(financeMonth.slice(0,4))?new Date().getDate():new Date(Number(financeMonth.slice(0,4)),Number(financeMonth.slice(5)),0).getDate()):0)}</strong><small>Based on days in selected month elapsed</small></div><div className="surface finance-total"><span className="eyebrow">VS PREVIOUS MONTH</span><strong>{previousFinanceSpent===0?(financeSpent?"—":money(0)):((financeSpent-previousFinanceSpent)>=0?"+":"−")+Math.abs(Math.round((financeSpent-previousFinanceSpent)/previousFinanceSpent*100))+"%"}</strong><small>{money(previousFinanceSpent)} previous month</small></div></div><FinanceFlow monthLabel={new Date(financeMonth+"-01T12:00:00").toLocaleDateString("en-IN",{month:"long",year:"numeric"})} daily={Array.from({length:new Date(Number(financeMonth.slice(0,4)),Number(financeMonth.slice(5)),0).getDate()},(_,i)=>financeExpenses.filter(e=>Number((expenseDateValue(e.date)||"").slice(8,10))===i+1).reduce((a,e)=>a+e.amount,0))}/><div className="finance-insights-grid"><section className="surface finance-panel"><div className="surface-head"><div><div className="eyebrow">SPENDING LIMIT</div><h3>Monthly budget</h3></div><span>{monthlyBudget>0?Math.round(financeSpent/monthlyBudget*100):0}% used</span></div><div className="budget-progress"><i style={{width:Math.min(100,monthlyBudget?financeSpent/monthlyBudget*100:0)+"%"}}/></div><div className="budget-edit"><label>Set monthly limit <div><span>₹</span><input type="number" min="0" value={budgetDraft} onChange={e=>setBudgetDraft(e.target.value)}/></div></label><button className="outline-button" onClick={()=>{const v=Number(budgetDraft);if(Number.isFinite(v)&&v>=0){setMonthlyBudget(v);showNotice("Monthly budget updated.");}}}>Save budget</button></div>{financeSpent>monthlyBudget&&<p className="budget-warning">You are over your monthly budget by {money(financeSpent-monthlyBudget)}.</p>}</section><section className="surface finance-panel"><div className="surface-head"><div><div className="eyebrow">WHERE IT GOES</div><h3>Category breakdown</h3></div></div>{financeCategoryTotals.length?financeCategoryTotals.map(([category,amount])=><div className="finance-breakdown-row" key={category}><div><b>{category}</b><small>{financeSpent?Math.round(amount/financeSpent*100):0}% of spending</small></div><strong>{money(amount)}</strong><div className="finance-breakdown-track"><i style={{width:(financeSpent?amount/financeSpent*100:0)+"%"}}/></div></div>):<Empty text="Category insights will appear when you add expenses."/>}</section><section className="surface finance-panel"><div className="surface-head"><div><div className="eyebrow">HOW YOU PAY</div><h3>Payment methods</h3></div></div>{financePaymentTotals.length?financePaymentTotals.map(([mode,amount])=><div className="finance-payment-row" key={mode}><span>{mode}</span><strong>{money(amount)}</strong></div>):<Empty text="Payment method totals will appear here."/>}</section></div><div className="finance-advanced-grid"><section className="surface finance-panel finance-trend-panel"><div className="surface-head"><div><div className="eyebrow">SPENDING PATTERN</div><h3>Six-month trend</h3></div><span>INR</span></div><div className="finance-trend-chart">{financeTrend.map(item=><div className="finance-trend-column" key={item.key}><div className="finance-trend-value">{item.amount?money(item.amount):"—"}</div><div className="finance-trend-track"><i style={{height:Math.max(3,item.amount/financeTrendMax*100)+"%"}}/></div><small>{item.label}</small></div>)}</div></section><section className="surface finance-panel finance-category-budgets"><div className="surface-head"><div><div className="eyebrow">CATEGORY CONTROLS</div><h3>Monthly category limits</h3></div><span>Auto-saved</span></div><p className="finance-panel-note">Set a monthly cap for each spending category. Leave a limit at ₹0 to keep it unbudgeted.</p>{financeCategoryBudgetRows.map(row=><div className="category-budget-row" key={row.category}><div className="category-budget-head"><b>{row.category}</b><span>{row.limit>0?money(row.spent)+" / "+money(row.limit):money(row.spent)+" spent"}</span></div>{row.limit>0&&<div className="category-budget-track"><i className={row.pct>100?"over":""} style={{width:Math.min(100,row.pct)+"%"}}/></div>}<label className="category-budget-input"><span>₹</span><input type="number" min="0" step="100" aria-label={row.category+" monthly budget"} value={categoryBudgets[row.category]??0} onChange={e=>setCategoryBudgets(p=>({...p,[row.category]:Math.max(0,Number(e.target.value)||0)}))}/></label>{row.limit>0&&row.pct>100&&<small className="category-budget-warning">Over by {money(row.spent-row.limit)}</small>}</div>)}</section></div><section className="surface finance-panel recurring-panel"><div className="surface-head"><div><div className="eyebrow">PLANNED PAYMENTS</div><h3>Recurring expenses {recurringDueCount>0&&<small className="recurring-due-count">{recurringDueCount} due</small>}</h3><p className="finance-panel-note">Scheduled payments are reminders, not transactions. Record each payment when it actually happens.</p></div><button className="outline-button" onClick={()=>{resetForm();setFormCategory("Bills");setModal("recurring");}}><Plus size={14}/> Add schedule</button></div>{recurringScheduleRows.length?recurringScheduleRows.map(item=><div className="recurring-row" key={item.id}><div className="recurring-symbol"><Clock3 size={16}/></div><div className="recurring-info"><b>{item.title}</b><small>{item.category} · {item.frequency.charAt(0).toUpperCase()+item.frequency.slice(1)} · {item.paymentMethodLabel??item.paymentMode??"Payment method not set"}</small></div><div className="recurring-next"><strong>{money(item.amount)}</strong><small className={item.nextDate<=todayDate?"recurring-overdue":""}>{item.nextDate<=todayDate?"Due · ":"Next · "}{dueLabel(item.nextDate)}</small></div><button className="icon-quiet" aria-label="Edit recurring expense" onClick={()=>openRecurringEditor(item)}><Pencil size={14}/></button><button className="outline-button recurring-paid" disabled={!item.active||item.lastPaidDate===todayDate} onClick={()=>{const paymentKey=item.id+":"+todayDate;if(!item.active||item.lastPaidDate===todayDate||recurringPaymentLock.current.has(paymentKey))return;recurringPaymentLock.current.add(paymentKey);setExpenses(p=>[{id:crypto.randomUUID(),title:item.title,category:item.category,amount:item.amount,date:todayDate,paymentMode:item.paymentMode,paymentMethodId:item.paymentMethodId,paymentMethodLabel:item.paymentMethodLabel},...p]);setRecurringExpenses(p=>p.map(x=>x.id===item.id?{...x,nextDate:advanceRecurringDate(x.nextDate,x.frequency,todayDate,x.dayOfMonth),lastPaidDate:todayDate}:x));showNotice("Payment recorded in Finance.");}}>{!item.active?"Paused":item.lastPaidDate===todayDate?"Recorded today":"Record paid"}</button><button className="icon-quiet" aria-label={item.active?"Pause recurring expense":"Resume recurring expense"} onClick={()=>setRecurringExpenses(p=>p.map(x=>x.id===item.id?{...x,active:!x.active}:x))}>{item.active?<Pause size={14}/>:<Play size={14}/>}</button><button className="icon-quiet" aria-label="Delete recurring expense" onClick={()=>removeWithUndo("Recurring payment",setRecurringExpenses,item,recurringExpenses.findIndex(x=>x.id===item.id))}><Trash2 size={14}/></button></div>):<Empty text="No recurring payments yet. Add rent, subscriptions or regular bills to keep their due dates visible."/>}</section><section className="surface full-surface finance-transactions"><div className="surface-head"><div><div className="eyebrow">YOUR TRANSACTIONS</div><h3>Expenses for this month</h3></div><span>{financeExpenses.length} entries</span></div>{financeExpenses.length?financeExpenses.slice().sort((a,b)=>expenseDateValue(b.date).localeCompare(expenseDateValue(a.date))).map(e=><SwipeRow key={e.id} onSwipeLeft={()=>removeWithUndo("Expense",setExpenses,e,expenses.findIndex(x=>x.id===e.id))}><div className="expense-row"><div className="expense-icon"><CreditCard size={16}/></div><div className="expense-info"><b>{e.title}</b><small>{e.category} · {expenseDateValue(e.date)||e.date} · {e.paymentMethodLabel??e.paymentMode??"Payment mode not set"}</small></div><strong>{money(e.amount)}</strong><button className="icon-quiet" aria-label="Delete expense" onClick={()=>removeWithUndo("Expense",setExpenses,e,expenses.findIndex(x=>x.id===e.id))}><Trash2 size={16}/></button></div></SwipeRow>):<Empty title="No expenses yet" text="Record one and this month starts to take shape." exampleLabel="Coffee ₹200" onExample={()=>{const e={id:crypto.randomUUID(),title:"Coffee",category:"Food",amount:200,date:todayDate,paymentMode:"UPI",paymentMethodLabel:"UPI"};setExpenses(p=>[e,...p]);showNotice("Example expense added.",()=>setExpenses(p=>p.filter(x=>x.id!==e.id)));}} actionLabel="Add expense" onAction={()=>{resetForm();setModal("expense");}}/>}</section></>}
    {view==="Focus"&&<><PageHeading eyebrow="PROTECT YOUR ATTENTION" title="Focus mode" desc="Deliberate blocks, one task at a time." action={distractionFree?"Exit distraction-free":"Distraction-free"} onAction={()=>setDistractionFree(v=>!v)}/>{distractionFree&&<div className="focus-sanctuary" role="dialog" aria-label="Focus sanctuary"><div><div className="eyebrow">FOCUS SANCTUARY</div><div className="breathing"><FocusRing totalSeconds={(focusMode==="Focus"?focusDurationMinutes:focusMode==="Short break"?5:15)*60} running={focusRunning} label={focusMode.toUpperCase()}/></div><p className="muted">{tasks.find(t=>t.id===selectedFocusTaskId)?.title||"One thing at a time."}</p><div className="timer-controls" style={{justifyContent:"center"}}><button className="primary-button" onClick={()=>setFocusRunning(v=>!v)}>{focusRunning?"Pause":"Start session"}</button><button className="outline-button" onClick={()=>setDistractionFree(false)}>Leave sanctuary</button></div></div></div>}<div className="focus-dashboard"><div className="surface focus-surface"><div className="focus-tabs">{["Focus","Short break","Long break"].map((m,i)=><button className={focusMode===m?"focus-tab-active":""} onClick={()=>{setFocusMode(m);setFocusRunning(false);const mins=[25,5,15][i];setFocusSeconds(mins*60);if(i===0)setFocusDurationMinutes(25)}} key={m}>{m}</button>)}</div>{focusMode==="Focus"&&<div className="focus-duration-row"><span>Session length</span><button className={focusDurationMinutes===25?"duration-active":""} disabled={focusRunning} onClick={()=>{setFocusDurationMinutes(25);setFocusSeconds(25*60)}}>25 min</button><button className={focusDurationMinutes===50?"duration-active":""} disabled={focusRunning} onClick={()=>{setFocusDurationMinutes(50);setFocusSeconds(50*60)}}>50 min</button><div className="custom-duration"><input aria-label="Custom focus minutes" type="number" min="1" max="180" value={customFocusMinutes} disabled={focusRunning} onChange={e=>setCustomFocusMinutes(e.target.value)}/><button disabled={focusRunning||!Number.isInteger(Number(customFocusMinutes))||Number(customFocusMinutes)<1||Number(customFocusMinutes)>180} onClick={()=>{const mins=Number(customFocusMinutes);setFocusDurationMinutes(mins);setFocusSeconds(mins*60)}}>Set</button></div></div>}<label className="focus-task-picker">Working on<select value={selectedFocusTaskId} disabled={focusRunning} onChange={e=>setSelectedFocusTaskId(e.target.value)}><option value="">No task linked</option>{tasks.filter(t=>!t.done).map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label><div className="timer-face"><FocusRing totalSeconds={(focusMode==="Focus"?focusDurationMinutes:focusMode==="Short break"?5:15)*60} running={focusRunning} label={focusMode.toUpperCase()}/></div><div className="timer-controls"><button className="primary-button" disabled={focusSeconds===0&&!focusRunning} onClick={()=>setFocusRunning(v=>!v)}>{focusRunning?<Pause size={16}/>:<Play size={16}/>} {focusRunning?"Pause":"Start session"}</button><button className="outline-button" onClick={()=>{setFocusRunning(false);setFocusSeconds((focusMode==="Focus"?focusDurationMinutes:focusMode==="Short break"?5:15)*60)}}><RotateCcw size={16}/> Reset</button></div><p className="muted">Completed focus sessions are saved automatically. Breaks are not counted as work time.</p></div><div className="focus-side"><section className="surface focus-stats"><div className="eyebrow">YOUR CONSISTENCY</div><div className="focus-stat-grid"><div><strong>{focusSessions.filter(s=>s.date===today()).length}</strong><small>Sessions today</small></div><div><strong>{focusSessions.filter(s=>{const d=new Date(s.date+"T12:00:00");const now=new Date();const weekAgo=new Date(now.getFullYear(),now.getMonth(),now.getDate()-6);return d>=weekAgo;}).length}</strong><small>Last 7 days</small></div><div><strong>{Math.round(focusSessions.reduce((sum,s)=>sum+s.minutes,0)/60*10)/10}h</strong><small>Total focus time</small></div></div></section><section className="surface focus-history"><div className="surface-head"><div><div className="eyebrow">RECENT WORK</div><h3>Session history</h3></div><span>{focusSessions.length} total</span></div>{focusSessions.slice(0,8).map(s=><div className="focus-history-row" key={s.id}><div><b>{s.taskTitle||"Unlinked focus session"}</b><small>{new Date(s.date+"T12:00:00").toLocaleDateString("en-IN",{day:"numeric",month:"short"})}</small></div><strong>{s.minutes} min</strong></div>)}{focusSessions.length===0&&<Empty text="Your completed focus sessions will appear here."/>}</section></div></div></>}
   </div>
   {view==="Overview"&&<div className="phone-fab-wrap">{phoneFabOpen&&<div className="phone-fab-menu" role="menu">{[["Task","task"],["Project","project"],["Note","note"],["Expense","expense"]].map(([label,kind])=><button key={kind} type="button" role="menuitem" onClick={()=>{setPhoneFabOpen(false);resetForm();setModal(kind as typeof modal);}}>{label}</button>)}</div>}<button type="button" className={`phone-fab ${phoneFabOpen?"is-open":""}`} aria-label="Add" aria-expanded={phoneFabOpen} onClick={()=>setPhoneFabOpen(v=>!v)}><Plus size={24}/></button></div>}
   <nav className="mobile-bottom-bar" aria-label="Primary">
    {[{name:"Overview",label:"Home",icon:Home},{name:"Tasks",label:"Tasks",icon:ListTodo},{name:"Chat",label:"Chat",icon:MessageCircle},{name:"Calendar",label:"Calendar",icon:CalendarDays}].map(item=><button key={item.name} type="button" className={view===item.name?"is-active":""} aria-current={view===item.name?"page":undefined} onClick={()=>go(item.name)}><item.icon size={20}/><span>{item.label}</span>{item.name==="Tasks"&&openTasks>0&&<em>{openTasks>99?"99+":openTasks}</em>}</button>)}
    <button type="button" className={!["Overview","Tasks","Chat","Calendar"].includes(view)?"is-active":""} aria-haspopup="true" aria-expanded={mobileOpen} onClick={()=>setMobileOpen(true)}><MoreHorizontal size={20}/><span>More</span></button>
   </nav>
   <MusicPlayer music={music} setMusic={updater=>setMusic(previous=>updater(previous))} view={view} go={go} notify={showNotice} command={musicCommand} focusRunning={focusRunning} onCurrentChange={setMusicActive}/>
   <footer className="footer"><span>PRYSM <i>·</i> Your space</span></footer>
  </section>
  {modal&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)resetForm()}}><form className="dialog" onSubmit={submitForm}><SheetHandle onDismiss={resetForm}/><div className="dialog-head"><div><div className="eyebrow">QUICK CAPTURE</div><h3>{modal==="task"?(editingTaskId?"Edit task":"Create a task"):modal==="project"?(editingProjectId?"Edit project":"Create a project"):modal==="note"?"Create a note":modal==="goal"?"Create a monthly goal":modal==="habit"?"Create a daily habit":modal==="recurring"?(editingRecurringId?"Edit recurring expense":"Add recurring expense"):"Add an expense"}</h3></div><button type="button" className="icon-quiet" onClick={resetForm}><X/></button></div><label>{modal==="habit"?"Habit name":"Title"}<input autoFocus required value={formTitle} onChange={e=>setFormTitle(e.target.value)} placeholder={modal==="task"?"What needs doing?":modal==="project"?"Project name":modal==="note"?"Note title":modal==="goal"?"What do you want to achieve?":modal==="habit"?"e.g. Read 20 minutes":modal==="recurring"?"e.g. Monthly rent or subscription":"What did you spend on?"}/></label>{modal==="project"&&<><label>Description<textarea value={formDescription} onChange={e=>setFormDescription(e.target.value)} placeholder="What does success look like for this project?"/></label><label>Target date<DatePicker ariaLabel="Target date" value={formProjectDue} onChange={setFormProjectDue}/></label></>}{(modal==="task"||modal==="note")&&<label>{modal==="task"?"Due date":"Content"}{modal==="task"?<DatePicker ariaLabel="Due date" value={formExtra} onChange={v=>{setFormExtra(v);if(!v){setFormDueTime("");setFormReminderMinutes("");}}}/>:<textarea value={formExtra} onChange={e=>setFormExtra(e.target.value)} placeholder="Write your thoughts..."/>}</label>}{modal==="task"&&<><label>Due time<TimePicker ariaLabel="Due time" value={formDueTime} disabled={!formExtra} onChange={v=>{setFormDueTime(v);if(!v)setFormReminderMinutes("");}}/><small className="task-reminder-hint">Set a time to enable task reminders.</small></label><label>Reminder<select value={formReminderMinutes} disabled={!formExtra||!formDueTime} onChange={e=>setFormReminderMinutes(e.target.value)}><option value="">No reminder</option>{[5,10,15,20,25,30].map(minutes=><option key={minutes} value={minutes}>{minutes} minutes before</option>)}</select></label></>}{modal==="task"&&<label>Project<select value={formProjectId} onChange={e=>setFormProjectId(e.target.value)}><option value="">No project</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}{modal==="goal"&&<><label>Target amount<input type="number" min="1" step="1" required value={formAmount} onChange={e=>setFormAmount(e.target.value)} placeholder="e.g. 12"/></label><label>Unit<select value={formCategory} onChange={e=>setFormCategory(e.target.value)}>{["times","hours","pages","workouts","tasks","₹","km","books"].map(x=><option key={x}>{x}</option>)}</select></label></>}{(modal==="expense"||modal==="recurring")&&<><label>Amount (₹)<input type="number" min="0.01" step="0.01" required value={formAmount} onChange={e=>setFormAmount(e.target.value)} placeholder="0"/></label><label>{modal==="recurring"?(editingRecurringId?"Next due date":"First due date"):"Date"}<DatePicker ariaLabel="Date" required value={formExpenseDate} onChange={setFormExpenseDate}/></label>{modal==="recurring"&&<label>Repeat<select value={formFrequency} onChange={e=>setFormFrequency(e.target.value as RecurringFrequency)}><option value="weekly">Every week</option><option value="monthly">Every month</option><option value="yearly">Every year</option></select></label>}<label>Paid using<select value={formPaymentMethodId} onChange={e=>{setFormPaymentMethodId(e.target.value);const m=paymentMethods.find(x=>x.id===e.target.value);if(m)setFormPaymentMode(m.kind);else if(e.target.value.startsWith("legacy:"))setFormPaymentMode(e.target.value.slice(7));}} required><option value="">Choose saved method</option>{paymentMethods.filter(m=>m.active).map(m=><option key={m.id} value={m.id}>{m.name}{m.bankName?" · "+m.bankName:""}{m.last4?" · •••• "+m.last4:""}</option>)}{paymentMethods.filter(m=>m.active).length===0&&["UPI","Credit card","Debit card","Cash","Net banking","Wallet","Other"].map(x=><option key={x} value={"legacy:"+x}>{x} (not saved)</option>)}</select>{paymentMethods.filter(m=>m.active).length===0&&<small className="payment-inline-hint">No saved methods yet. Add them in Settings → Payment Methods.</small>}</label></>}{modal!=="goal"&&modal!=="habit"&&<label>Category<select value={formCategory} onChange={e=>setFormCategory(e.target.value)}>{(modal==="expense"||modal==="recurring"?["Food","Travel","Shopping","Bills","Health","Personal","Other"]:modal==="note"?["Personal","Work","Ideas","Reference","Finance","Learning","Other"]:["Work","Personal","Finance","Learning","Other"]).map(c=><option key={c}>{c}</option>)}</select></label>}{modal==="task"&&<label>Priority<select value={formPriority} onChange={e=>setFormPriority(e.target.value as "High"|"Medium"|"Low")}><option>High</option><option>Medium</option><option>Low</option></select></label>}<div className="dialog-actions"><button type="button" className="outline-button" onClick={resetForm}>Cancel</button><button className="primary-button" type="submit">{(editingTaskId||editingProjectId||editingRecurringId)?"Save changes":"Save to PRYSM"} <ArrowUpRight size={16}/></button></div></form></div>}
  {notificationsOpen&&<div className="overlay notification-overlay" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setNotificationsOpen(false)}}><section className="notification-dialog" role="dialog" aria-modal="true" aria-labelledby="notifications-title"><SheetHandle onDismiss={()=>setNotificationsOpen(false)}/><div className="dialog-head"><div><div className="eyebrow">YOUR UPDATES</div><h3 id="notifications-title">Notifications <small>{unreadNotificationCount} unread</small></h3></div><button className="icon-quiet" onClick={()=>setNotificationsOpen(false)} aria-label="Close notifications"><X size={18}/></button></div>{visibleNotificationItems.length===0?<div className="notification-empty"><div className="notification-empty-icon"><CheckCircle2 size={20}/></div><b>You’re all caught up.</b><p>Nothing needs your attention right now. New reminders will appear here.</p></div>:(()=>{const renderItem=(item:typeof visibleNotificationItems[number])=>{const key=notificationKey(item);const meta=item.kind==="Birthday"?(item.detail.includes("turns")?"Birthday · turns "+item.detail.split("turns ")[1]:"Birthday"):item.kind+(item.detail?" · "+item.detail:"");return <div className="notification-item" key={key}><div className="notification-item-icon"><Bell size={16}/></div><div className="notification-item-copy"><b>{item.title}</b><small>{meta}</small></div>{item.kind==="Goal"?<span>Done</span>:item.overdue?<span className="notification-overdue">Overdue</span>:item.date>todayDate?<span>{friendlyNotificationDate(item.date)}</span>:null}<div className="notification-item-actions"><button className="icon-quiet notification-action-read" title="Mark as read" aria-label="Mark notification as read" onClick={()=>setReadNotificationKeys(previous=>[...previous,key].slice(-500))}><CheckCircle2 size={14}/></button><button className="icon-quiet notification-action-open" title="Go to section" aria-label="Open related section" onClick={()=>{const destination=item.kind==="Task"?"Tasks":item.kind==="Project"?"Projects":item.kind==="Recurring"?"Finance":item.kind==="Goal"?"Goals & Habits":"Calendar";go(destination);setNotificationsOpen(false);}}><ArrowUpRight size={14}/></button></div></div>;};return <div className="notification-items"><div className="notification-quiet-line">Today first. Upcoming stays folded until you open it.</div><div className="notification-section-head">Today{todayNotificationItems.length>0&&<span>{todayNotificationItems.length} item{todayNotificationItems.length===1?"":"s"}</span>}</div>{todayNotificationItems.length===0?<div className="notification-today-empty"><b>Nothing for today.</b>A quiet day — upcoming items are below.</div>:(()=>{const kinds=[...new Set(todayNotificationItems.map(i=>i.kind))];return kinds.map(kind=><div key={kind}><div className="notification-group-head">{kind}</div>{todayNotificationItems.filter(i=>i.kind===kind).map(renderItem)}</div>);})()}{upcomingNotificationItems.length>0&&<><button type="button" className="notification-upcoming-toggle" aria-expanded={upcomingNotificationsOpen} onClick={()=>setUpcomingNotificationsOpen(v=>!v)}>Upcoming <span className="notification-upcoming-count">{upcomingNotificationItems.length} item{upcomingNotificationItems.length===1?"":"s"}</span><ChevronDown size={16}/></button>{upcomingNotificationsOpen&&(()=>{const kinds=[...new Set(upcomingNotificationItems.map(i=>i.kind))];return kinds.map(kind=><div key={kind}><div className="notification-group-head">{kind}</div>{upcomingNotificationItems.filter(i=>i.kind===kind).map(renderItem)}</div>);})()}</>}</div>;})()}<div className="notification-dialog-footer"><button className="outline-button" onClick={()=>{setReadNotificationKeys(previous=>[...previous,...visibleNotificationItems.map(notificationKey)].slice(-500));}}>Mark all read</button><button className="outline-button" onClick={()=>{setNotificationsOpen(false);go("Reminders")}}>Open reminders <ArrowUpRight size={14}/></button></div></section></div>}
  {commandOpen&&<div className="overlay command-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)closePalette()}}><div className="command-box" role="dialog" aria-modal="true" aria-label="Command palette"><div className="command-search"><Search size={18}/><input autoFocus value={query} placeholder="Search, or type a command — expense 500 coffee…" aria-label="Search or type a command" aria-controls="command-list" aria-activedescendant={paletteItems[activePaletteIndex]?"command-option-"+activePaletteIndex:undefined} onChange={e=>{setQuery(e.target.value);setCommandIndex(0);}} onKeyDown={e=>{if(e.key==="ArrowDown"){e.preventDefault();setCommandIndex(i=>Math.min(i+1,paletteItems.length-1));}else if(e.key==="ArrowUp"){e.preventDefault();setCommandIndex(i=>Math.max(i-1,0));}else if(e.key==="Enter"){e.preventDefault();paletteItems[activePaletteIndex]?.run();}else if(e.key==="Escape"){e.preventDefault();closePalette();}}}/></div>{parsedCommand?.kind==="task"&&<div className="command-preview"><CalmCheck/><span><b>{parsedCommand.title}</b><small>{parsedCommand.label}</small></span><span className="command-preview-add">Press Enter to add</span></div>}<div id="command-list" role="listbox" aria-label="Commands and results">{paletteItems.map((item,index)=><div key={item.id}>{(index===0||paletteItems[index-1].section!==item.section)&&<div className="command-label">{item.section}{item.section==="SEARCH RESULTS"?" · "+globalSearchResults.length:""}</div>}<button id={"command-option-"+index} role="option" aria-selected={index===activePaletteIndex} className={`command-item ${index===activePaletteIndex?"command-active":""} ${item.id==="command"?"command-action":""}`} onMouseEnter={()=>setCommandIndex(index)} onClick={item.run}>{item.icon}<span><b>{item.label}</b>{item.detail&&<small>{item.detail}</small>}</span>{item.id==="command"?<ArrowUpRight size={14}/>:<ArrowUpRight size={14}/>}</button></div>)}{query.trim()&&!parsedCommand&&globalSearchResults.length===0&&<Empty text="Nothing found. Try a command — like “task call tomorrow” or “water 250”."/>}</div></div></div>}
  {activeTaskReminder&&<div className="task-reminder-overlay" role="presentation"><section className="task-reminder-popup" role="alertdialog" aria-modal="true" aria-labelledby="task-reminder-title"><div className="task-reminder-symbol"><Bell size={20}/></div><div className="eyebrow">TASK REMINDER</div><h3 id="task-reminder-title">{activeTaskReminder.title}</h3><p>Due in {activeTaskReminder.minutes} minutes · {new Date(activeTaskReminder.dueAt).toLocaleTimeString("en-IN",{hour:"numeric",minute:"2-digit"})}</p><div className="task-reminder-actions"><button className="outline-button" onClick={()=>setActiveTaskReminders(previous=>previous.slice(1))}>Dismiss</button><button className="primary-button" onClick={()=>{const task=tasks.find(item=>item.id===activeTaskReminder.taskId);setActiveTaskReminders(previous=>previous.slice(1));if(task){navigateView("Tasks");openTaskEditor(task);}}}>Open task <ArrowUpRight size={14}/></button></div></section></div>}{notice&&<div className="toast toast-enter" role="status" aria-live="polite"><CalmCheck/><span>{notice}</span>{noticeUndo&&<button className="toast-undo" onClick={()=>{noticeUndo();showNotice("");setNoticeUndo(null);}}>Undo</button>}<button onClick={()=>{showNotice("");setNoticeUndo(null);}} aria-label="Dismiss notification"><X size={16}/></button></div>}
 </main>;
}

function WaterIntake({targetMl,setTargetMl,entries,addEntry,removeEntry}:{targetMl:number;setTargetMl:(n:number)=>void;entries:WaterEntry[];addEntry:(ml:number)=>void;removeEntry:(id:string)=>void}){
 const [custom,setCustom]=useState("250");
 const [targetDraft,setTargetDraft]=useState((targetMl/1000).toFixed(2));
 useEffect(()=>setTargetDraft((targetMl/1000).toFixed(2)),[targetMl]);
 const todayEntries=entries.filter(x=>x.date===today());
 const consumed=todayEntries.reduce((sum,x)=>sum+x.amountMl,0);
 const pct=Math.min(100,Math.round(consumed/targetMl*100));
 const recent=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-i);const key=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");return {key,label:i===0?"Today":d.toLocaleDateString("en-IN",{weekday:"short"}),amount:entries.filter(x=>x.date===key).reduce((s,x)=>s+x.amountMl,0)};});
 const add=(amount:number)=>{if(Number.isFinite(amount)&&amount>0&&amount<=2000)addEntry(amount);};
 return <><PageHeading eyebrow="A LITTLE BETTER, EVERY DAY" title="Water intake" desc="A calm hydration rhythm."/>
 <div className="water-dashboard">
  <section className="surface water-main"><div className="water-heading"><div><div className="eyebrow">TODAY&apos;S HYDRATION</div><h3>{(consumed/1000).toFixed(2)} <span>/ {(targetMl/1000).toFixed(2)} L</span></h3><p>{targetMl>consumed?( (targetMl-consumed)/1000).toFixed(2)+" L left to reach your goal":"Daily target reached. Nicely done."}</p></div><div className="water-percent">{pct}%</div></div>
   <div className="water-glass-stage"><div className="water-glass" role="img" aria-label={"Water glass "+pct+"% full"}><div className="water-fill" style={{height:pct+"%"}}><i/></div><div className="water-glass-shine"/></div><div className="water-glass-caption"><b>{pct>=100?"Goal reached":pct>=50?"Halfway there":"One glass at a time"}</b><small>Animated progress updates with every sip</small></div></div>
   <div className="water-add-row"><span>Quick add</span>{[150,250,500,750].map(n=><button key={n} className="outline-button" onClick={()=>add(n)}>+ {n} ml</button>)}</div>
   <div className="water-custom-row"><label>Add custom amount<input type="number" min="1" max="2000" value={custom} onChange={e=>setCustom(e.target.value)}/></label><button className="primary-button" onClick={()=>add(Number(custom))}>Add water <Droplets size={16}/></button></div>
  </section>
  <div className="water-side"><section className="surface water-goal"><div className="eyebrow">YOUR DAILY TARGET</div><h3>Make it yours.</h3><p>Set a daily goal in litres. The glass remains the same for everyone.</p><label>Daily target (litres)<input type="number" min="0.25" max="8" step="0.25" value={targetDraft} onChange={e=>setTargetDraft(e.target.value)} onBlur={()=>{const n=Number(targetDraft);if(Number.isFinite(n)&&n>=.25&&n<=8)setTargetMl(Math.round(n*1000));else setTargetDraft((targetMl/1000).toFixed(2));}}/></label><div className="water-goal-presets">{[2000,2500,3000,3500,4000].map(n=><button key={n} className={targetMl===n?"selected":""} onClick={()=>setTargetMl(n)}>{(n/1000).toFixed(1)}L</button>)}</div></section>
  <section className="surface water-history"><div className="surface-head"><div><div className="eyebrow">YOUR RHYTHM</div><h3>Last 7 days</h3></div></div>{recent.map(day=><div className="water-day" key={day.key}><span>{day.label}</span><div className="water-day-track"><i style={{width:Math.min(100,day.amount/targetMl*100)+"%"}}/></div><b>{(day.amount/1000).toFixed(1)}L</b></div>)}</section></div>
 </div>
 <section className="surface water-log"><div className="surface-head"><div><div className="eyebrow">TODAY&apos;S LOG</div><h3>Every glass counts</h3></div><span>{todayEntries.length} entries</span></div>{todayEntries.length?todayEntries.map(entry=><SwipeRow key={entry.id} onSwipeLeft={()=>removeEntry(entry.id)} leftLabel="Remove"><div className="water-log-row"><div className="water-log-icon"><Droplets size={16}/></div><div><b>{entry.amountMl} ml</b><small>{new Date(entry.createdAt).toLocaleTimeString("en-IN",{hour:"numeric",minute:"2-digit"})}</small></div><button className="icon-quiet" aria-label="Remove water entry" onClick={()=>removeEntry(entry.id)}><X size={16}/></button></div></SwipeRow>):<Empty title="No water yet" text="Add your first glass to begin."/>}</section></>;
}

const WaterQuickWidget=memo(function WaterQuickWidget({targetMl,entries,addEntry,onOpen}:{targetMl:number;entries:WaterEntry[];addEntry:(ml:number)=>void;onOpen:()=>void}){
 const consumed=entries.filter(x=>x.date===today()).reduce((sum,x)=>sum+x.amountMl,0);
 const pct=Math.min(100,Math.round(consumed/targetMl*100));
 return <section className="surface water-quick-widget" aria-label="Water intake quick log">
  <button className="water-quick-summary" onClick={onOpen} aria-label="Open full water intake tracker">
   <span className="water-quick-glass" aria-hidden="true"><i style={{height:pct+"%"}}/></span>
   <span className="water-quick-copy"><span className="eyebrow">DAILY HYDRATION</span><strong>{(consumed/1000).toFixed(2)} <small>/ {(targetMl/1000).toFixed(2)} L</small></strong><span className="water-quick-track"><i style={{width:pct+"%"}}/></span><small>{pct}% of daily goal · View tracker</small></span>
  </button>
  <div className="water-quick-actions"><span>Log water</span>{[150,250,500].map(amount=><button key={amount} className="outline-button" onClick={()=>addEntry(amount)} aria-label={"Log "+amount+" millilitres"}>+{amount} ml</button>)}</div>
 </section>;
});

const Metric=memo(function Metric({icon,label,value,sub,tone}:{icon:React.ReactNode;label:string;value:string;sub:string;tone:string}){const numeric=Number(value);return <div className="metric-card"><div className={`metric-icon ${tone}`}>{icon}</div><span>{label}</span><strong>{Number.isFinite(numeric)?<AnimatedNumber value={numeric}/>:value}</strong><small>{sub}</small></div>});
const PageHeading=memo(function PageHeading({eyebrow,title,desc,action,onAction}:{eyebrow:string;title:string;desc:string;action?:string;onAction?:()=>void}){return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{desc}</p></div>{action&&<button className="primary-button" onClick={onAction}><Plus size={16}/>{action}</button>}</div>});
const TaskList=memo(function TaskList({tasks,toggle,remove,edit,detailed=false,onExample,phoneSelect=false}:{tasks:Task[];toggle:(id:string)=>void;remove:(id:string)=>void;edit:(task:Task)=>void;detailed?:boolean;onExample?:()=>void;phoneSelect?:boolean}){const [expandedId,setExpandedId]=useState<string|null>(null);const [selectMode,setSelectMode]=useState(false);const [selectedIds,setSelectedIds]=useState<string[]>([]);const exitSelect=()=>{setSelectMode(false);setSelectedIds([]);};return <div className={`task-list ${phoneSelect?"task-list-phone-select":""} ${selectMode?"is-selecting":""}`}>{phoneSelect&&<div className="phone-select-tools">{selectMode?<><span>{selectedIds.length} selected</span><button type="button" disabled={!selectedIds.length} onClick={()=>{selectedIds.forEach(id=>{const t=tasks.find(x=>x.id===id);if(t&&!t.done)toggle(id);});exitSelect();}}>Complete</button><button type="button" disabled={!selectedIds.length} onClick={()=>{selectedIds.forEach(id=>remove(id));exitSelect();}}>Delete</button><button type="button" onClick={exitSelect}>Done</button></>:<button type="button" onClick={()=>setSelectMode(true)}>Select</button>}</div>}{tasks.map(t=><SwipeRow key={t.id} onSwipeRight={()=>toggle(t.id)} onSwipeLeft={()=>remove(t.id)} rightLabel={t.done?"Reopen":"Done"}><div className={`task-row ${t.done?"task-complete":""} ${selectedIds.includes(t.id)?"task-selected":""}`}><button className="task-check" onClick={()=>{if(phoneSelect&&selectMode){setSelectedIds(prev=>prev.includes(t.id)?prev.filter(x=>x!==t.id):[...prev,t.id]);}else toggle(t.id);}} aria-label={phoneSelect&&selectMode?(selectedIds.includes(t.id)?"Deselect task":"Select task"):(t.done?"Mark task open":"Complete task")} aria-pressed={phoneSelect&&selectMode?selectedIds.includes(t.id):undefined}>{(phoneSelect&&selectMode)?(selectedIds.includes(t.id)?<CheckCircle2 size={18}/>:<Circle size={18}/>):(t.done?<CheckCircle2 size={18}/>:<Circle size={18}/>)}</button><div className="task-content"><button type="button" className="task-title-button" aria-expanded={expandedId===t.id} onClick={()=>setExpandedId(expandedId===t.id?null:t.id)}><b>{t.title}</b></button>{expandedId===t.id&&<div className="task-detail-shared"><small>{t.area} · {t.priority} priority · {dueLabel(t.due)}{t.done?" · Completed":""}</small><div className="task-detail-actions"><button type="button" className="text-action" onClick={()=>edit(t)}>Edit task</button><button type="button" className="text-action phone-only-action" onClick={()=>remove(t.id)}>Delete task</button></div></div>}<small className="task-meta">{t.area}{detailed?" · "+dueLabel(t.due)+(t.dueTime?" · "+new Date("2000-01-01T"+t.dueTime+":00").toLocaleTimeString("en-IN",{hour:"numeric",minute:"2-digit"}):"")+(t.reminderMinutes?" · Reminder "+t.reminderMinutes+"m before":""):""}</small></div><span className={`priority priority-${t.priority.toLowerCase()}`}>{t.priority}</span>{detailed&&isOverdue(t)&&<span className="overdue-label">Overdue</span>}<div className="task-actions"><button className="task-edit-button" onClick={()=>edit(t)} aria-label="Edit task" title="Edit task"><Pencil size={14}/></button><button className="delete-button" onClick={()=>remove(t.id)} aria-label="Delete task" title="Delete task"><Trash2 size={14}/></button></div></div></SwipeRow>)}{tasks.length===0&&<Empty title="Nothing here" text="Add a task to get started." exampleLabel={onExample?"Plan tomorrow":undefined} onExample={onExample}/>}</div>});
const Empty=memo(function Empty({text,title,actionLabel,onAction,exampleLabel,onExample}:{text:string;title?:string;actionLabel?:string;onAction?:()=>void;exampleLabel?:string;onExample?:()=>void}){return <EmptyState text={text} title={title} actionLabel={actionLabel} onAction={onAction} exampleLabel={exampleLabel} onExample={onExample}/>});
