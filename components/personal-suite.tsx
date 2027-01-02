"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { DatePicker } from "@/components/date-time-picker";
import { EmptyState } from "@/components/premium-interactions";
import { ArrowUpRight, Clock3, FileText, Plus, ShieldCheck, Trash2, UploadCloud, X } from "lucide-react";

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
const dayDiff=(date:string)=>Math.ceil((new Date(date+"T12:00:00").getTime()-new Date(todayKey()+"T12:00:00").getTime())/86400000);
const fileSize=(bytes:number)=>bytes<1024*1024?(bytes/1024).toFixed(0)+" KB":(bytes/1024/1024).toFixed(1)+" MB";
const safeFileName=(value:string)=>value.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g,"-").slice(-100)||"document";

export function DocumentVault({documents,setDocuments,userId,notify}:{documents:VaultDocument[];setDocuments:(update:(items:VaultDocument[])=>VaultDocument[])=>void;userId:string|null;notify:(message:string,undo?:()=>void)=>void}) {
  const [title,setTitle]=useState(""); const [category,setCategory]=useState("Personal records"); const [issuer,setIssuer]=useState(""); const [referenceNumber,setReferenceNumber]=useState(""); const [expiresOn,setExpiresOn]=useState(""); const [notes,setNotes]=useState(""); const [file,setFile]=useState<File|null>(null); const [search,setSearch]=useState(""); const [filter,setFilter]=useState("All"); const [busy,setBusy]=useState(false); const [message,setMessage]=useState(""); const [adding,setAdding]=useState(false);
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
    setDocuments(previous=>[record,...previous]);setAdding(false);setTitle("");setIssuer("");setReferenceNumber("");setExpiresOn("");setNotes("");setFile(null);setMessage("Document uploaded to your private vault.");setBusy(false);
  };
  const openFile=async(doc:VaultDocument)=>{
    const tab=window.open("about:blank","_blank");if(tab)tab.opener=null;
    if(!tab){setMessage("Allow pop-ups to open a private document link.");return;}
    const {data,error}=await createClient().storage.from("prysm-private-documents").createSignedUrl(doc.storagePath,60);
    if(error||!data?.signedUrl){tab.close();setMessage("This document could not be opened: "+(error?.message??"No signed link returned."));return;}
    tab.location.href=data.signedUrl;
  };
  const removeFile=(doc:VaultDocument)=>{
    const index=documents.findIndex(item=>item.id===doc.id);
    setDocuments(previous=>previous.filter(item=>item.id!==doc.id));
    let undone=false;
    const timer=window.setTimeout(()=>{if(undone)return;void createClient().storage.from("prysm-private-documents").remove([doc.storagePath]).then(({error})=>{if(error)setMessage("Stored file could not be removed: "+error.message);});},7000);
    notify("Document deleted.",()=>{undone=true;window.clearTimeout(timer);setDocuments(previous=>previous.some(item=>item.id===doc.id)?previous:[...previous.slice(0,index),doc,...previous.slice(index)]);});
  };
  return <section className="personal-suite">
    <div className="personal-suite-heading"><div><span className="eyebrow">PRIVATE RECORDS</span><h2>Your documents, kept in one secure place.</h2><p>Files are stored in a private per-user bucket. Access links expire after 60 seconds.</p></div><div className="vault-head-actions"><div className="vault-security"><ShieldCheck size={18}/><span>Private storage</span></div><button type="button" className="primary-button" aria-expanded={adding} onClick={()=>setAdding(v=>!v)}>{adding?<><X size={16}/> Close</>:<><Plus size={16}/> Add document</>}</button></div></div>
    <div className={`personal-suite-grid ${adding?"":"vault-grid-single"}`}>{adding&&<section className="surface vault-form"><div className="eyebrow">ADD A DOCUMENT</div><h3>Store an important record</h3>
      <label>Document title<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Vehicle insurance"/></label>
      <div className="personal-suite-fields"><label>Category<select value={category} onChange={e=>setCategory(e.target.value)}>{["Personal records","Identity","Insurance","Warranty","Finance","Property","Medical","Travel","Other"].map(x=><option key={x}>{x}</option>)}</select></label><label>Issuer / provider<input value={issuer} onChange={e=>setIssuer(e.target.value)} placeholder="Company or authority"/></label></div>
      <label>Policy / reference number<input value={referenceNumber} onChange={e=>setReferenceNumber(e.target.value)} placeholder="Optional reference"/></label>
      <label>Expiry / renewal date<DatePicker ariaLabel="Expiry or renewal date" value={expiresOn} onChange={setExpiresOn}/></label>
      <label>Notes<textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={3} placeholder="Useful details or renewal instructions"/></label>
      <label className="vault-file-picker"><UploadCloud size={16}/><span>{file?file.name:"Choose a file (max 6 MB)"}</span><input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.txt" onChange={e=>setFile(e.target.files?.[0]??null)}/></label>
      <button className="primary-button" disabled={busy||!userId||!file||!title.trim()} onClick={upload}>{busy?"Uploading…":"Upload to private vault"} <ArrowUpRight size={14}/></button>
      {message&&<p className="personal-suite-message" role="status">{message}</p>}
    </section>}<section className="surface vault-list"><div className="surface-head"><div><div className="eyebrow">YOUR LIBRARY</div><h3>Stored documents</h3></div><span>{documents.length} files</span></div>
      <div className="vault-tools"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search documents…" aria-label="Search documents"/><div className="vault-filter-chips">{categories.map(c=><button key={c} type="button" className={filter===c?"is-active":""} onClick={()=>setFilter(c)} aria-pressed={filter===c}>{c}</button>)}</div></div>
      {expiryDocs.length>0&&<div className="vault-expiry-alert"><Clock3 size={16}/><span>{expiryDocs.filter(x=>(x.days??0)<0).length} expired · {expiryDocs.filter(x=>(x.days??0)>=0).length} expiring within 30 days</span></div>}
      {visibleDocuments.map(doc=>{const days=doc.expiresOn?dayDiff(doc.expiresOn):null;return <article className="vault-document" key={doc.id}><div className="vault-file-icon"><FileText size={16}/></div><div className="vault-document-copy"><b>{doc.title}</b><small>{doc.category}{doc.issuer?" · "+doc.issuer:""} · {fileSize(doc.size)}</small>{doc.expiresOn&&<small className={days!==null&&days<0?"vault-expired":days!==null&&days<=30?"vault-expiring":""}>{days!==null&&days<0?"Expired "+Math.abs(days)+" days ago":days===0?"Expires today":"Expires "+doc.expiresOn}</small>}</div><button className="outline-button" onClick={()=>void openFile(doc)}>Open</button><button className="icon-quiet" aria-label={"Delete "+doc.title} onClick={()=>removeFile(doc)}><Trash2 size={14}/></button></article>;})}
      {documents.length===0?<EmptyState title="Your vault is empty" text="Upload an important record to begin."/>:visibleDocuments.length===0&&<p className="muted">No documents match your search.</p>}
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

