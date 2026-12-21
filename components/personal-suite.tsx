"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ArrowUpRight, CalendarDays, Check, Clock3, FileText, MapPin, Plus, ShieldCheck, Trash2, UploadCloud, X } from "lucide-react";

export type VaultDocument = {
  id: string; title: string; category: string; issuer?: string; referenceNumber?: string;
  expiresOn?: string; notes?: string; storagePath: string; fileName: string; mimeType: string;
  size: number; uploadedAt: string;
};
export type TravelExpense = { id: string; title: string; amount: number; date: string };
export type TravelItineraryItem = { id: string; date: string; time?: string; title: string; location?: string; notes?: string };
export type TravelTrip = {
  id: string; name: string; destination: string; startDate: string; endDate: string; budget: number;
  notes?: string; itinerary: TravelItineraryItem[]; packing: Array<{id:string;title:string;done:boolean}>; expenses: TravelExpense[];
};
const todayKey=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
const money=(n:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(n);
const dayDiff=(date:string)=>Math.ceil((new Date(date+"T12:00:00").getTime()-new Date(todayKey()+"T12:00:00").getTime())/86400000);
const fileSize=(bytes:number)=>bytes<1024*1024?(bytes/1024).toFixed(0)+" KB":(bytes/1024/1024).toFixed(1)+" MB";
const safeFileName=(value:string)=>value.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g,"-").slice(-100)||"document";

export function DocumentVault({documents,setDocuments,userId}:{documents:VaultDocument[];setDocuments:(update:(items:VaultDocument[])=>VaultDocument[])=>void;userId:string|null}) {
  const [title,setTitle]=useState(""); const [category,setCategory]=useState("Personal records"); const [issuer,setIssuer]=useState(""); const [referenceNumber,setReferenceNumber]=useState(""); const [expiresOn,setExpiresOn]=useState(""); const [notes,setNotes]=useState(""); const [file,setFile]=useState<File|null>(null); const [search,setSearch]=useState(""); const [filter,setFilter]=useState("All"); const [busy,setBusy]=useState(false); const [message,setMessage]=useState("");
  const allowed=["application/pdf","image/jpeg","image/png","image/webp","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.ms-excel","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","text/plain"];
  const categories=["All",...Array.from(new Set(documents.map(d=>d.category)))];
  const visibleDocuments=documents.filter(d=>(filter==="All"||d.category===filter)&&(d.title+" "+(d.issuer??"")+" "+d.category).toLowerCase().includes(search.toLowerCase()));
  const expiryDocs=documents.map(doc=>({...doc,days:doc.expiresOn?dayDiff(doc.expiresOn):null})).filter(doc=>doc.days!==null&&doc.days! <= 30).sort((a,b)=>(a.days??0)-(b.days??0));
  const upload=async()=>{
    if(!userId||!file||!title.trim()){setMessage("Add a title and choose a file first.");return;}
    const mime=file.type||"application/octet-stream";
    if(file.size>6*1024*1024){setMessage("Each document must be 6 MB or smaller.");return;}
    if(!allowed.includes(mime)){setMessage("Supported files: PDF, JPG, PNG, WebP, Word, Excel and TXT.");return;}
    setBusy(true);setMessage("");
    const supabase=createClient();const id=crypto.randomUUID();const path=userId+"/"+id+"-"+safeFileName(file.name);
    const {error}=await supabase.storage.from("prysm-private-documents").upload(path,file,{contentType:mime,upsert:false});
    if(error){setMessage("Upload failed: "+error.message);setBusy(false);return;}
    const record:VaultDocument={id,title:title.trim(),category,issuer:issuer.trim()||undefined,referenceNumber:referenceNumber.trim()||undefined,expiresOn:expiresOn||undefined,notes:notes.trim()||undefined,storagePath:path,fileName:file.name,mimeType:mime,size:file.size,uploadedAt:new Date().toISOString()};
    setDocuments(previous=>[record,...previous]);setTitle("");setIssuer("");setReferenceNumber("");setExpiresOn("");setNotes("");setFile(null);setMessage("Document uploaded to your private vault.");setBusy(false);
  };
  const openFile=async(doc:VaultDocument)=>{
    const tab=window.open("about:blank","_blank");if(tab)tab.opener=null;
    if(!tab){setMessage("Allow pop-ups to open a private document link.");return;}
    const {data,error}=await createClient().storage.from("prysm-private-documents").createSignedUrl(doc.storagePath,60);
    if(error||!data?.signedUrl){tab.close();setMessage("This document could not be opened: "+(error?.message??"No signed link returned."));return;}
    tab.location.href=data.signedUrl;
  };
  const removeFile=async(doc:VaultDocument)=>{
    if(!window.confirm("Permanently delete "+doc.title+" and its stored file?"))return;
    const {error}=await createClient().storage.from("prysm-private-documents").remove([doc.storagePath]);
    if(error){setMessage("Delete failed: "+error.message);return;}
    setDocuments(previous=>previous.filter(item=>item.id!==doc.id));setMessage("Document deleted.");
  };
  return <section className="personal-suite">
    <div className="personal-suite-heading"><div><span className="eyebrow">PRIVATE RECORDS</span><h2>Your documents, kept in one secure place.</h2><p>Files are stored in a private per-user bucket. Access links expire after 60 seconds.</p></div><div className="vault-security"><ShieldCheck size={18}/><span>Private storage</span></div></div>
    <div className="personal-suite-grid"><section className="surface vault-form"><div className="eyebrow">ADD A DOCUMENT</div><h3>Store an important record</h3>
      <label>Document title<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Vehicle insurance"/></label>
      <div className="personal-suite-fields"><label>Category<select value={category} onChange={e=>setCategory(e.target.value)}>{["Personal records","Identity","Insurance","Warranty","Finance","Property","Medical","Travel","Other"].map(x=><option key={x}>{x}</option>)}</select></label><label>Issuer / provider<input value={issuer} onChange={e=>setIssuer(e.target.value)} placeholder="Company or authority"/></label></div>
      <label>Policy / reference number<input value={referenceNumber} onChange={e=>setReferenceNumber(e.target.value)} placeholder="Optional reference"/></label>
      <label>Expiry / renewal date<input type="date" value={expiresOn} onChange={e=>setExpiresOn(e.target.value)}/></label>
      <label>Notes<textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={3} placeholder="Useful details or renewal instructions"/></label>
      <label className="vault-file-picker"><UploadCloud size={17}/><span>{file?file.name:"Choose a file (max 6 MB)"}</span><input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.txt" onChange={e=>setFile(e.target.files?.[0]??null)}/></label>
      <button className="primary-button" disabled={busy||!userId||!file||!title.trim()} onClick={upload}>{busy?"Uploading…":"Upload to private vault"} <ArrowUpRight size={14}/></button>
      {message&&<p className="personal-suite-message" role="status">{message}</p>}
    </section><section className="surface vault-list"><div className="surface-head"><div><div className="eyebrow">YOUR LIBRARY</div><h3>Stored documents</h3></div><span>{documents.length} files</span></div>
      <div className="vault-tools"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search documents…" aria-label="Search documents"/><div className="vault-filter-chips">{categories.map(c=><button key={c} type="button" className={filter===c?"is-active":""} onClick={()=>setFilter(c)} aria-pressed={filter===c}>{c}</button>)}</div></div>
      {expiryDocs.length>0&&<div className="vault-expiry-alert"><Clock3 size={15}/><span>{expiryDocs.filter(x=>(x.days??0)<0).length} expired · {expiryDocs.filter(x=>(x.days??0)>=0).length} expiring within 30 days</span></div>}
      {visibleDocuments.map(doc=>{const days=doc.expiresOn?dayDiff(doc.expiresOn):null;return <article className="vault-document" key={doc.id}><div className="vault-file-icon"><FileText size={17}/></div><div className="vault-document-copy"><b>{doc.title}</b><small>{doc.category}{doc.issuer?" · "+doc.issuer:""} · {fileSize(doc.size)}</small>{doc.expiresOn&&<small className={days!==null&&days<0?"vault-expired":days!==null&&days<=30?"vault-expiring":""}>{days!==null&&days<0?"Expired "+Math.abs(days)+" days ago":days===0?"Expires today":"Expires "+doc.expiresOn}</small>}</div><button className="outline-button" onClick={()=>void openFile(doc)}>Open</button><button className="icon-quiet" aria-label={"Delete "+doc.title} onClick={()=>void removeFile(doc)}><Trash2 size={14}/></button></article>;})}
      {documents.length===0?<p className="muted">Your private document library is empty. Upload an important record to begin.</p>:visibleDocuments.length===0&&<p className="muted">No documents match your search.</p>}
    </section></div>
  </section>;
}

export function AdvancedHabitInsights({habits}:{habits:Array<{id:string;title:string;completedDates:string[]}>}) {
  const days=useMemo(()=>Array.from({length:30},(_,i)=>{const d=new Date(todayKey()+"T12:00:00");d.setDate(d.getDate()-(29-i));return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");}),[]);
  const total=habits.reduce((s,h)=>s+h.completedDates.length,0);
  const activeToday=habits.filter(h=>h.completedDates.includes(todayKey())).length;
  const weeklyRate=habits.length?Math.round(habits.reduce((sum,h)=>sum+h.completedDates.filter(date=>days.slice(-7).includes(date)).length,0)/(habits.length*7)*100):0;
  const streak=(dates:string[])=>{let count=0;const offset=dates.includes(todayKey())?0:1;for(let i=offset;i<366;i++){const d=new Date(todayKey()+"T12:00:00");d.setDate(d.getDate()-i);const key=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");if(dates.includes(key))count++;else break;}return count;};
  return <section className="surface habit-insights"><div className="surface-head"><div><div className="eyebrow">CONSISTENCY, NOT PERFECTION</div><h3>Habit performance</h3></div><span>{total} lifetime check-ins</span></div><div className="habit-insight-metrics"><div><strong>{activeToday}/{habits.length}</strong><small>Completed today</small></div><div><strong>{habits.length?Math.round(habits.reduce((s,h)=>s+h.completedDates.filter(d=>days.includes(d)).length,0)/(habits.length*30)*100):0}%</strong><small>30-day consistency</small></div><div><strong>{weeklyRate}%</strong><small>7-day consistency</small></div><div><strong>{habits.length?Math.max(0,...habits.map(h=>streak(h.completedDates))):0}</strong><small>Best active streak</small></div></div>{habits.map(h=><div className="habit-heat-row" key={h.id}><b>{h.title}</b><div>{days.map(day=><span key={day} title={day} className={h.completedDates.includes(day)?"done":""}/>)}</div></div>)}{habits.length===0&&<p className="muted">Create habits above to see your consistency calendar.</p>}</section>;
}

export function TravelPlanner({trips,setTrips}:{trips:TravelTrip[];setTrips:(update:(items:TravelTrip[])=>TravelTrip[])=>void}) {
  const [selectedId,setSelectedId]=useState<string|null>(trips[0]?.id??null);
  const [name,setName]=useState("");const [destination,setDestination]=useState("");const [startDate,setStartDate]=useState(todayKey());const [endDate,setEndDate]=useState(todayKey());const [budget,setBudget]=useState("");const [notes,setNotes]=useState("");
  const [itemTitle,setItemTitle]=useState("");const [itemDate,setItemDate]=useState(todayKey());const [itemTime,setItemTime]=useState("");const [itemLocation,setItemLocation]=useState("");const [packing,setPacking]=useState("");const [expenseTitle,setExpenseTitle]=useState("");const [expenseAmount,setExpenseAmount]=useState("");const [expenseDate,setExpenseDate]=useState(todayKey());
  const selected=trips.find(t=>t.id===selectedId)??trips[0]??null;
  const createTrip=()=>{const value=Number(budget);if(!name.trim()||!destination.trim()||!startDate||!endDate||endDate<startDate||!Number.isFinite(value)||value<0)return;const trip:TravelTrip={id:crypto.randomUUID(),name:name.trim(),destination:destination.trim(),startDate,endDate,budget:value,notes:notes.trim()||undefined,itinerary:[],packing:[],expenses:[]};setTrips(prev=>[trip,...prev]);setSelectedId(trip.id);setName("");setDestination("");setBudget("");setNotes("");};
  const updateTrip=(fn:(trip:TravelTrip)=>TravelTrip)=>{if(!selected)return;setTrips(prev=>prev.map(t=>t.id===selected.id?fn(t):t));};
  const addItinerary=()=>{if(!selected||!itemTitle.trim()||itemDate<selected.startDate||itemDate>selected.endDate)return;updateTrip(t=>({...t,itinerary:[...t.itinerary,{id:crypto.randomUUID(),date:itemDate,time:itemTime||undefined,title:itemTitle.trim(),location:itemLocation.trim()||undefined},].sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))}));setItemTitle("");setItemTime("");setItemLocation("");};
  const addPacking=()=>{if(!selected||!packing.trim())return;updateTrip(t=>({...t,packing:[...t.packing,{id:crypto.randomUUID(),title:packing.trim(),done:false}]}));setPacking("");};
  const addExpense=()=>{const value=Number(expenseAmount);if(!selected||!expenseTitle.trim()||!Number.isFinite(value)||value<=0||expenseDate<selected.startDate||expenseDate>selected.endDate)return;updateTrip(t=>({...t,expenses:[...t.expenses,{id:crypto.randomUUID(),title:expenseTitle.trim(),amount:value,date:expenseDate}]}));setExpenseTitle("");setExpenseAmount("");};
  const spent=selected?.expenses.reduce((s,x)=>s+x.amount,0)??0;
  return <section className="personal-suite"><div className="personal-suite-heading"><div><span className="eyebrow">TRIPS & ITINERARIES</span><h2>Every journey, thoughtfully planned.</h2><p>Keep travel dates, plans, packing and trip expenses together.</p></div></div>
    <div className="surface travel-create"><div className="eyebrow">PLAN A NEW TRIP</div><div className="travel-create-grid"><label>Trip name<input value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Goa weekend"/></label><label>Destination<input value={destination} onChange={e=>setDestination(e.target.value)} placeholder="City or country"/></label><label>Start date<input type="date" value={startDate} onChange={e=>{setStartDate(e.target.value);if(endDate<e.target.value)setEndDate(e.target.value);}}/></label><label>End date<input type="date" min={startDate} value={endDate} onChange={e=>setEndDate(e.target.value)}/></label><label>Budget (₹)<input type="number" min="0" value={budget} onChange={e=>setBudget(e.target.value)} placeholder="25000"/></label><label>Notes<input value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Travel preferences, booking details…"/></label></div><button className="primary-button" disabled={!name.trim()||!destination.trim()||!budget||endDate<startDate} onClick={createTrip}><Plus size={14}/> Create trip</button></div>
    <div className="travel-layout"><aside className="surface travel-trip-list"><div className="surface-head"><div><div className="eyebrow">YOUR TRIPS</div><h3>Travel plans</h3></div><span>{trips.length}</span></div>{trips.map(trip=><button key={trip.id} className={selected?.id===trip.id?"travel-trip active":"travel-trip"} onClick={()=>setSelectedId(trip.id)}><MapPin size={15}/><span><b>{trip.name}</b><small>{trip.destination} · {trip.startDate}</small></span></button>)}{trips.length===0&&<p className="muted">Your next trip starts here.</p>}</aside>
    {selected?<section className="travel-detail"><div className="surface travel-trip-hero"><div><div className="eyebrow">{selected.destination.toUpperCase()}</div><h3>{selected.name}</h3><p>{selected.startDate} — {selected.endDate}</p></div><button className="icon-quiet" aria-label="Delete trip" onClick={()=>{setTrips(prev=>prev.filter(t=>t.id!==selected.id));setSelectedId(null);}}><Trash2 size={15}/></button><div className="travel-budget"><span>BUDGET</span><strong>{money(selected.budget)}</strong><small>{money(spent)} spent · {money(selected.budget-spent)} remaining</small><div><i style={{width:Math.min(100,selected.budget?spent/selected.budget*100:0)+"%"}}/></div></div></div>
      <div className="surface travel-panel"><div className="surface-head"><div><div className="eyebrow">DAY BY DAY</div><h3>Itinerary</h3></div><span>{selected.itinerary.length} plans</span></div><div className="travel-inline-form"><input aria-label="Plan title" value={itemTitle} onChange={e=>setItemTitle(e.target.value)} placeholder="Add an activity"/><input aria-label="Plan date" type="date" min={selected.startDate} max={selected.endDate} value={itemDate} onChange={e=>setItemDate(e.target.value)}/><input aria-label="Plan time" type="time" value={itemTime} onChange={e=>setItemTime(e.target.value)}/><input aria-label="Plan location" value={itemLocation} onChange={e=>setItemLocation(e.target.value)} placeholder="Location"/><button className="outline-button" onClick={addItinerary}><Plus size={13}/></button></div>{selected.itinerary.map(item=><div className="travel-row" key={item.id}><CalendarDays size={15}/><div><b>{item.title}</b><small>{item.date}{item.time?" · "+item.time:""}{item.location?" · "+item.location:""}</small></div><button className="icon-quiet" onClick={()=>updateTrip(t=>({...t,itinerary:t.itinerary.filter(x=>x.id!==item.id)}))}><X size={14}/></button></div>)}{selected.itinerary.length===0&&<p className="muted">Add the first activity to your itinerary.</p>}</div>
      <div className="travel-lower"><section className="surface travel-panel"><div className="surface-head"><div><div className="eyebrow">DON&apos;T FORGET</div><h3>Packing list</h3></div><span>{selected.packing.filter(x=>x.done).length}/{selected.packing.length}</span></div><div className="travel-inline-form"><input value={packing} onChange={e=>setPacking(e.target.value)} placeholder="Add an item"/><button className="outline-button" onClick={addPacking}><Plus size={13}/></button></div>{selected.packing.map(item=><div className="travel-row" key={item.id}><button className={item.done?"habit-check done":"habit-check"} onClick={()=>updateTrip(t=>({...t,packing:t.packing.map(x=>x.id===item.id?{...x,done:!x.done}:x)}))}>{item.done?<Check size={14}/>:null}</button><div><b className={item.done?"travel-done":""}>{item.title}</b></div><button className="icon-quiet" onClick={()=>updateTrip(t=>({...t,packing:t.packing.filter(x=>x.id!==item.id)}))}><X size={14}/></button></div>)}</section>
      <section className="surface travel-panel"><div className="surface-head"><div><div className="eyebrow">TRIP COSTS</div><h3>Expenses</h3></div><strong>{money(spent)}</strong></div><div className="travel-inline-form"><input value={expenseTitle} onChange={e=>setExpenseTitle(e.target.value)} placeholder="Expense"/><input type="number" min="0.01" value={expenseAmount} onChange={e=>setExpenseAmount(e.target.value)} placeholder="₹ amount"/><input type="date" min={selected.startDate} max={selected.endDate} value={expenseDate} onChange={e=>setExpenseDate(e.target.value)}/><button className="outline-button" onClick={addExpense}><Plus size={13}/></button></div>{selected.expenses.map(item=><div className="travel-row" key={item.id}><div><b>{item.title}</b><small>{item.date}</small></div><strong>{money(item.amount)}</strong><button className="icon-quiet" onClick={()=>updateTrip(t=>({...t,expenses:t.expenses.filter(x=>x.id!==item.id)}))}><X size={14}/></button></div>)}</section></div>
    </section>:<section className="surface travel-empty"><p>Select a trip or create your first one to start planning.</p></section>}</div>
  </section>;
}
