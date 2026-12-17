"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, CircleAlert, Cloud, Mail, Smartphone, Wallet, LogOut, Plus, X, Pencil, CreditCard, Landmark } from "lucide-react";
import { createClient } from "@supabase/supabase-js";

type Status = { status: string; integrations: { supabase: boolean; googleOAuth: boolean } };
type Kind = "bank"|"upi"|"credit"|"debit"|"cash"|"wallet"|"netbanking"|"other";
type PaymentMethod = { id:string; kind:Kind; name:string; bank_name:string|null; linked_account_id:string|null; last4:string|null; active:boolean };
const labels:Record<Kind,string>={bank:"Bank account",upi:"UPI app",credit:"Credit card",debit:"Debit card",cash:"Cash",wallet:"Wallet",netbanking:"Net banking",other:"Other"};
const items = [
 { key:"supabase", title:"Cloud workspace", detail:"Secure sign-in and private cloud sync for your workspace data.", icon:Cloud, setup:"Add the Supabase project URL and publishable key to Vercel, then run the SQL files in supabase/." },
 { key:"googleOAuth", title:"Google services", detail:"Calendar and Gmail connections for a more connected workspace.", icon:Mail, setup:"Google services are not connected yet. OAuth credentials and secure provider routes are required." }
] as const;

export default function SettingsPage() {
 const [status,setStatus]=useState<Status|null>(null);
 const [methods,setMethods]=useState<PaymentMethod[]>([]);
 const [userId,setUserId]=useState<string|null>(null);
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [message,setMessage]=useState("");
 const [kind,setKind]=useState<Kind>("bank");
 const [name,setName]=useState("");
 const [bankName,setBankName]=useState("");
 const [linkedAccountId,setLinkedAccountId]=useState("");
 const [last4,setLast4]=useState("");
 const [editingId,setEditingId]=useState<string|null>(null);
 const supabaseUrl=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const supabaseKey=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

 async function loadMethods(uid:string) {
  const client=createClient(supabaseUrl!,supabaseKey!);
  const {data,error}=await client.from("payment_methods").select("id,kind,name,bank_name,linked_account_id,last4,active").eq("owner_id",uid).order("created_at",{ascending:true});
  if(error){setMessage("Payment methods table is not ready. Run supabase/migrations/20261217_payment_methods.sql in your Supabase SQL Editor, then refresh.");return;}
  setMethods((data??[]) as PaymentMethod[]);
 }
 useEffect(()=>{
  fetch("/api/health").then(r=>r.json()).then(setStatus).catch(()=>undefined);
  if(!supabaseUrl||!supabaseKey){setMessage("Supabase is not configured.");setLoading(false);return;}
  const client=createClient(supabaseUrl,supabaseKey);
  client.auth.getSession().then(async({data})=>{
   const user=data.session?.user;
   if(!user){window.location.href="/login";return;}
   setUserId(user.id);
   await loadMethods(user.id);
   setLoading(false);
  });
 },[]);

 function resetEditor(){setEditingId(null);setKind("bank");setName("");setBankName("");setLinkedAccountId("");setLast4("");}
 async function saveMethod(e:React.FormEvent){
  e.preventDefault();if(!userId||!name.trim())return;
  setSaving(true);setMessage("");
  const client=createClient(supabaseUrl!,supabaseKey!);
  const payload={kind,name:name.trim(),bank_name:bankName.trim()||null,linked_account_id:linkedAccountId||null,last4:/^[0-9]{4}$/.test(last4)?last4:null,active:true,updated_at:new Date().toISOString()};
  const result=editingId
   ? await client.from("payment_methods").update(payload).eq("id",editingId).eq("owner_id",userId)
   : await client.from("payment_methods").insert({...payload,owner_id:userId});
  if(result.error)setMessage("Could not save this payment method: "+result.error.message);
  else{await loadMethods(userId);resetEditor();setMessage(editingId?"Payment method updated.":"Payment method saved.");}
  setSaving(false);
 }
 async function deactivate(id:string){
  if(!userId)return;
  const client=createClient(supabaseUrl!,supabaseKey!);
  const {error}=await client.from("payment_methods").update({active:false,updated_at:new Date().toISOString()}).eq("id",id).eq("owner_id",userId);
  if(error)setMessage("Could not deactivate method: "+error.message);
  else{setMethods(p=>p.map(m=>m.id===id?{...m,active:false}:m));setMessage("Payment method deactivated.");}
 }
 function editMethod(m:PaymentMethod){setEditingId(m.id);setKind(m.kind);setName(m.name);setBankName(m.bank_name??"");setLinkedAccountId(m.linked_account_id??"");setLast4(m.last4??"");}
 return <main className="settings-shell"><div className="settings-inner"><Link href="/" className="settings-back"><ArrowLeft size={16}/> Back to workspace</Link>
  <h1>Settings</h1><p className="settings-intro">Your workspace, connections and preferences.</p>
  <div className="settings-card" style={{display:"grid",gap:18}}>{items.map(item=>{const Icon=item.icon;const connected=status?.integrations[item.key]??false;return <section key={item.key} style={{display:"flex",alignItems:"flex-start",gap:13}}><div className="settings-icon"><Icon size={19}/></div><div style={{flex:1}}><div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><b>{item.title}</b><span className="settings-status" style={{color:connected?"#287d4d":"#86868b"}}>{connected?<CheckCircle2 size={15}/>:<CircleAlert size={15}/>} {connected?"Connected":"Not connected"}</span></div><p style={{margin:"5px 0 0"}}>{item.detail}</p>{!connected&&<p style={{margin:"8px 0 0",fontSize:11}}>{item.setup}</p>}</div></section>})}</div>

  <section className="settings-card payment-settings-card">
   <div className="settings-payment-title"><div className="settings-icon"><CreditCard size={19}/></div><div><b>Payment Methods</b><p>Manage bank accounts, UPI apps, cards and other payment options. These details are private to your account.</p></div></div>
   {message&&<p className="settings-message" role="status">{message}</p>}
   {loading?<p>Loading your saved methods…</p>:<div className="settings-method-list">{methods.filter(m=>m.active).map(m=><div className="settings-method-row" key={m.id}><div className="settings-method-icon">{m.kind==="bank"?<Landmark size={17}/>:<CreditCard size={17}/>}</div><div className="settings-method-copy"><b>{m.name}</b><small>{labels[m.kind]}{m.bank_name?" · "+m.bank_name:""}{m.last4?" · •••• "+m.last4:""}</small></div><button className="settings-method-action" onClick={()=>editMethod(m)} aria-label={"Edit "+m.name}><Pencil size={15}/></button><button className="settings-method-action" onClick={()=>deactivate(m.id)} aria-label={"Deactivate "+m.name}><X size={16}/></button></div>)}{methods.filter(m=>m.active).length===0&&<p className="settings-empty">No active payment methods saved yet.</p>}</div>}
   <form className="settings-payment-form" onSubmit={saveMethod}>
    <div className="settings-form-heading">{editingId?"Edit payment method":"Add a payment method"}</div>
    <label>Method type<select value={kind} onChange={e=>{setKind(e.target.value as Kind);setBankName("");setLinkedAccountId("");}}><option value="bank">Bank account</option><option value="upi">UPI app</option><option value="credit">Credit card</option><option value="debit">Debit card</option><option value="cash">Cash</option><option value="wallet">Wallet</option><option value="netbanking">Net banking</option><option value="other">Other</option></select></label>
    <label>{kind==="bank"?"Account nickname":kind==="upi"?"UPI app name":kind==="credit"||kind==="debit"?"Card name":"Method name"}<input required value={name} onChange={e=>setName(e.target.value)} placeholder={kind==="bank"?"HDFC Savings":kind==="upi"?"Google Pay":kind==="credit"?"HDFC Millennia":"Cash"}/></label>
    {kind!=="cash"&&kind!=="wallet"&&kind!=="other"&&<label>Bank name<input value={bankName} onChange={e=>setBankName(e.target.value)} placeholder="e.g. HDFC Bank"/></label>}
    {(kind==="upi"||kind==="credit"||kind==="debit"||kind==="netbanking")&&<label>Link bank account (optional)<select value={linkedAccountId} onChange={e=>setLinkedAccountId(e.target.value)}><option value="">Select later / not listed</option>{methods.filter(m=>m.kind==="bank"&&m.active&&m.id!==editingId).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
    {(kind==="credit"||kind==="debit")&&<label>Last 4 digits (optional)<input inputMode="numeric" maxLength={4} value={last4} onChange={e=>setLast4(e.target.value.replace(/\D/g,"").slice(0,4))} placeholder="1234"/></label>}
    <div className="settings-payment-actions"><button className="primary-button" type="submit" disabled={saving}><Plus size={14}/>{saving?"Saving…":editingId?"Save changes":"Save method"}</button>{editingId&&<button className="outline-button" type="button" onClick={resetEditor}>Cancel edit</button>}</div>
   </form>
  </section>

  <button className="settings-signout" onClick={async()=>{if(supabaseUrl&&supabaseKey){await createClient(supabaseUrl,supabaseKey).auth.signOut();window.location.href="/login";}}}><LogOut size={16}/> Sign out</button>
  <section className="settings-card" style={{marginTop:14}}><div style={{display:"flex",gap:10,alignItems:"center"}}><Smartphone size={18}/><b>Installable app</b></div><p style={{marginBottom:0}}>PRYSM can be installed from your browser on supported desktop and mobile devices.</p></section>
  <section className="settings-card" style={{marginTop:14}}><div style={{display:"flex",gap:10,alignItems:"center"}}><Wallet size={18}/><b>Banking & payments</b></div><p style={{marginBottom:0}}>No bank credentials are collected. Indian bank aggregation requires a compliant Account Aggregator provider, user consent and a dedicated integration.</p></section>
  <p style={{color:"#86868b",fontSize:12,marginTop:20}}>Integration details: <Link className="settings-link" href="https://github.com/advaitbuild/PRYSM/blob/main/INTEGRATIONS.md">INTEGRATIONS.md</Link></p>
 </div></main>
}
