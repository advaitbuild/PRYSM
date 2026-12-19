"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, CircleAlert, Cloud, Mail, Smartphone, Wallet, Plus, X, Pencil, CreditCard, Landmark, Download, Upload, Keyboard, Trash2, AlertTriangle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { validateWorkspaceBackup } from "@/lib/backup-validation";
import GoogleIntegrations from "@/components/google-integrations";

type Status = { status: string; integrations: { supabase: boolean } };
type Kind = "bank"|"upi"|"credit"|"debit"|"cash"|"wallet"|"netbanking"|"other";
type PaymentMethod = { id:string; kind:Kind; name:string; bank_name:string|null; linked_account_id:string|null; last4:string|null; active:boolean };
type AutoBackup = { id:string; created_at:string; payload:Record<string,unknown>; payment_methods:unknown[] };
const labels:Record<Kind,string>={bank:"Bank account",upi:"UPI app",credit:"Credit card",debit:"Debit card",cash:"Cash",wallet:"Wallet",netbanking:"Net banking",other:"Other"};
const items = [
 { key:"supabase", title:"Cloud workspace", detail:"Secure sign-in and private cloud sync for your workspace data.", icon:Cloud, setup:"Add the Supabase project URL and publishable key to Vercel, then run the SQL files in supabase/." },

] as const;

export default function SettingsPage() {
 const [status,setStatus]=useState<Status|null>(null);
 const [googleConnected,setGoogleConnected]=useState(false);
 const [googleEmail,setGoogleEmail]=useState("");
 const [googleBusy,setGoogleBusy]=useState(false);
 const [methods,setMethods]=useState<PaymentMethod[]>([]);
 const [userId,setUserId]=useState<string|null>(null);
 const [accountName,setAccountName]=useState("");
 const [deleteOpen,setDeleteOpen]=useState(false);
 const [deleteName,setDeleteName]=useState("");
 const [deleteConfirmed,setDeleteConfirmed]=useState(false);
 const [deleteBusy,setDeleteBusy]=useState(false);
 const [deleteMessage,setDeleteMessage]=useState("");
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [message,setMessage]=useState("");
 const [kind,setKind]=useState<Kind>("bank");
 const [name,setName]=useState("");
 const [bankName,setBankName]=useState("");
 const [linkedAccountId,setLinkedAccountId]=useState("");
 const [last4,setLast4]=useState("");
 const [editingId,setEditingId]=useState<string|null>(null);
 const [backupBusy,setBackupBusy]=useState(false);
 const [restoreBusy,setRestoreBusy]=useState(false);
 const [autoBackups,setAutoBackups]=useState<AutoBackup[]>([]);
 const [autoBackupLoading,setAutoBackupLoading]=useState(false);
 const [restorePointBusy,setRestorePointBusy]=useState(false);
 const supabaseUrl=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const supabaseKey=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

 async function deleteAccount(){
  if(!userId||deleteName!==accountName||!deleteConfirmed||deleteBusy)return;
  setDeleteBusy(true);setDeleteMessage("");setMessage("");
  try{
   const client=createClient();
   const {error}=await client.functions.invoke("delete-account",{body:{confirmationName:deleteName}});
   if(error)throw error;
   await client.auth.signOut({scope:"local"}).catch(()=>undefined);
   window.location.replace("/login?account=deleted");
  }catch(error){
   setDeleteMessage("Account deletion could not be completed: "+(error instanceof Error?error.message:"Please try again."));
   setDeleteBusy(false);
  }
 }
 async function loadAutoBackups(uid:string) {
  setAutoBackupLoading(true);
  const {data,error}=await createClient().from("workspace_backups").select("id,created_at,payload,payment_methods").eq("user_id",uid).order("created_at",{ascending:false}).limit(30);
  if(error){setAutoBackups([]);setMessage("Automatic backup history could not load: "+error.message);}
  else setAutoBackups((data??[]) as AutoBackup[]);
  setAutoBackupLoading(false);
 }
 async function loadMethods(uid:string) {
  const client=createClient();
  const {data,error}=await client.from("payment_methods").select("id,kind,name,bank_name,linked_account_id,last4,active").eq("owner_id",uid).order("created_at",{ascending:true});
  if(error){setMessage("Payment methods table is not ready. Run supabase/migrations/20261217_payment_methods.sql in your Supabase SQL Editor, then refresh.");return;}
  setMethods((data??[]) as PaymentMethod[]);
 }
 useEffect(()=>{
  fetch("/api/health").then(r=>r.json()).then(setStatus).catch(()=>undefined);
  if(!supabaseUrl||!supabaseKey){setMessage("Supabase is not configured.");setLoading(false);return;}
  const client=createClient();
  client.auth.getSession().then(async({data})=>{
   const user=data.session?.user;
   if(!user){window.location.href="/login";return;}
   setUserId(user.id);
   const metadataName = user.user_metadata?.full_name ?? user.user_metadata?.name;
   setAccountName(typeof metadataName === "string" && metadataName.trim() ? metadataName.trim() : (user.email ?? "your account"));
   const { data: identityData } = await client.auth.getUserIdentities();
   const googleIdentity = identityData?.identities?.find(identity => identity.provider === "google");
   setGoogleConnected(Boolean(googleIdentity));
   const identityEmail = googleIdentity?.identity_data?.email;
   setGoogleEmail(typeof identityEmail === "string" ? identityEmail : "");
   await Promise.all([loadMethods(user.id),loadAutoBackups(user.id)]);
   setLoading(false);
  });
 },[supabaseKey,supabaseUrl]);

 async function connectGoogle(){
  if(googleBusy)return;
  setGoogleBusy(true);setMessage("");
  try{
   const client=createClient();
   const {error}=await client.auth.linkIdentity({
    provider:"google",
    options:{
     redirectTo:window.location.origin+"/auth/callback?next=/settings",
     scopes:"openid email profile",
     queryParams:{prompt:"select_account"}
    }
   });
   if(error)setMessage("Google account could not be connected: "+error.message);
  }catch(error){
   setMessage("Google account could not be connected: "+(error instanceof Error?error.message:"unknown error"));
  }finally{setGoogleBusy(false);}
 }
 async function disconnectGoogle(){
  if(!window.confirm("Disconnect this Google sign-in identity from PRYSM? Google service permissions, if any, are managed separately."))return;
  setGoogleBusy(true);setMessage("");
  try{
   const client=createClient();
   const {data,error}=await client.auth.getUserIdentities();
   if(error)throw error;
   const identity=data.identities.find(item=>item.provider==="google");
   if(!identity)throw new Error("No Google identity is linked.");
   if(data.identities.length<2)throw new Error("Add another sign-in method before disconnecting Google, so you do not lose access to your account.");
   const {error:unlinkError}=await client.auth.unlinkIdentity(identity);
   if(unlinkError)throw unlinkError;
   setGoogleConnected(false);setGoogleEmail("");setMessage("Google sign-in identity disconnected.");
  }catch(error){
   setMessage("Could not disconnect Google: "+(error instanceof Error?error.message:"unknown error"));
  }finally{setGoogleBusy(false);}
 }
 function resetEditor(){setEditingId(null);setKind("bank");setName("");setBankName("");setLinkedAccountId("");setLast4("");}
 async function saveMethod(e:React.FormEvent){
  e.preventDefault();if(!userId||!name.trim())return;
  setSaving(true);setMessage("");
  const client=createClient();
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
  const client=createClient();
  const {error}=await client.from("payment_methods").update({active:false,updated_at:new Date().toISOString()}).eq("id",id).eq("owner_id",userId);
  if(error)setMessage("Could not deactivate method: "+error.message);
  else{setMethods(p=>p.map(m=>m.id===id?{...m,active:false}:m));setMessage("Payment method deactivated.");}
 }
 function editMethod(m:PaymentMethod){setEditingId(m.id);setKind(m.kind);setName(m.name);setBankName(m.bank_name??"");setLinkedAccountId(m.linked_account_id??"");setLast4(m.last4??"");}

 async function exportBackup(){
  if(!userId)return;
  setBackupBusy(true);setMessage("");
  try{
   const client=createClient();
   const [{data:workspace,error:workspaceError},{data:paymentData,error:paymentError}]=await Promise.all([
    client.from("workspace_state").select("payload,updated_at").eq("user_id",userId).maybeSingle(),
    client.from("payment_methods").select("id,kind,name,bank_name,linked_account_id,last4,active,created_at,updated_at").eq("owner_id",userId).order("created_at",{ascending:true})
   ]);
   if(workspaceError)throw workspaceError;
   if(paymentError)throw paymentError;
   const backup={format:"PRYSM_BACKUP",version:1,exportedAt:new Date().toISOString(),userId,workspace:workspace?.payload??{tasks:[],projects:[],notes:[],expenses:[],focusSessions:[],monthlyBudget:20000,goals:[],habits:[],categoryBudgets:{},recurringExpenses:[],waterTargetMl:3000,waterEntries:[]},workspaceUpdatedAt:workspace?.updated_at??null,paymentMethods:paymentData??[]};
   const blob=new Blob([JSON.stringify(backup,null,2)],{type:"application/json"});
   const href=URL.createObjectURL(blob);
   const link=document.createElement("a");
   link.href=href;link.download="prysm-backup-"+new Date().toISOString().slice(0,10)+".json";
   document.body.appendChild(link);link.click();link.remove();URL.revokeObjectURL(href);
   setMessage("Backup downloaded. Workspace data and document metadata are included; private vault file binaries remain in Storage.");
  }catch(error){
   setMessage("Backup could not be created: "+(error instanceof Error?error.message:"unknown error"));
  }finally{setBackupBusy(false);}
 }

 async function restoreBackup(file:File|null){
  if(!file||!userId)return;
  if(file.size>5*1024*1024){setMessage("Backup file is too large. Maximum size is 5 MB.");return;}
  if(!window.confirm("Restore this PRYSM backup? Workspace data will be replaced by the backup. Existing payment methods will be merged; no current payment method will be deleted."))return;
  setRestoreBusy(true);setMessage("");
  try{
   const backup=JSON.parse(await file.text()) as Record<string,unknown>;
   if(backup.format!=="PRYSM_BACKUP"||backup.version!==1)throw new Error("This is not a supported PRYSM backup.");
   if(backup.userId!==userId)throw new Error("This backup belongs to a different PRYSM account.");
   const validation=validateWorkspaceBackup(backup.workspace);
   if(!validation.ok)throw new Error(validation.error);
   const workspace=validation.workspace;
   const rawMethods=backup.paymentMethods;
   if(!Array.isArray(rawMethods))throw new Error("The backup payment-method section is invalid.");
   const validKinds=["bank","upi","credit","debit","cash","wallet","netbanking","other"];
   const methodsToRestore=rawMethods.map((value)=>{
    if(!value||typeof value!=="object")throw new Error("A payment method entry is invalid.");
    const m=value as Record<string,unknown>;
    if(typeof m.id!=="string"||!(/^[0-9a-f-]{36}$/i.test(m.id))||typeof m.name!=="string"||!m.name.trim()||typeof m.kind!=="string"||!validKinds.includes(m.kind)||typeof m.active!=="boolean")throw new Error("A payment method entry is invalid.");
    return {id:m.id,owner_id:userId,kind:m.kind,name:m.name,bank_name:typeof m.bank_name==="string"?m.bank_name:null,linked_account_id:typeof m.linked_account_id==="string"?m.linked_account_id:null,last4:typeof m.last4==="string"&&/^[0-9]{4}$/.test(m.last4)?m.last4:null,active:m.active,created_at:typeof m.created_at==="string"?m.created_at:new Date().toISOString(),updated_at:new Date().toISOString()};
   });
   const client=createClient();
   if(methodsToRestore.length){
    const {error}=await client.from("payment_methods").upsert(methodsToRestore,{onConflict:"id"});
    if(error)throw error;
   }
   const {error:workspaceError}=await client.from("workspace_state").upsert({user_id:userId,payload:workspace,updated_at:new Date().toISOString()},{onConflict:"user_id"});
   if(workspaceError)throw workspaceError;
   await loadMethods(userId);
   setMessage("Backup restored. Refresh PRYSM to load the restored workspace. Payment methods were merged without deleting newer entries.");
  }catch(error){
   setMessage("Restore failed: "+(error instanceof Error?error.message:"unknown error")+". No existing payment methods were deleted; if the workspace save completed, refresh to verify it.");
  }finally{setRestoreBusy(false);}
 }
 async function createRestorePoint(){
  if(!userId)return;
  setRestorePointBusy(true);setMessage("");
  try{
   const client=createClient();
   const [{data:workspace,error:workspaceError},{data:paymentData,error:paymentError}]=await Promise.all([
    client.from("workspace_state").select("payload").eq("user_id",userId).maybeSingle(),
    client.from("payment_methods").select("id,kind,name,bank_name,linked_account_id,last4,active,created_at,updated_at").eq("owner_id",userId).order("created_at",{ascending:true})
   ]);
   if(workspaceError)throw workspaceError;if(paymentError)throw paymentError;
   const payload=workspace?.payload??{};
   if(new TextEncoder().encode(JSON.stringify(payload)).byteLength>2*1024*1024)throw new Error("Workspace is above the 2 MB cloud restore-point limit. Use Download backup for a larger export.");
   const {error}=await client.from("workspace_backups").insert({user_id:userId,payload,payment_methods:paymentData??[]});
   if(error)throw error;
   const {data:rows}=await client.from("workspace_backups").select("id").eq("user_id",userId).order("created_at",{ascending:false});
   const excess=(rows??[]).slice(30).map((row:{id:string})=>row.id);
   if(excess.length)await client.from("workspace_backups").delete().eq("user_id",userId).in("id",excess);
   await loadAutoBackups(userId);setMessage("A private cloud restore point has been created.");
  }catch(error){setMessage("Restore point could not be created: "+(error instanceof Error?error.message:"unknown error"));}
  finally{setRestorePointBusy(false);}
 }
 async function restoreCloudBackup(id:string){
  if(!userId)return;
  try{
   const {data,error}=await createClient().from("workspace_backups").select("payload,payment_methods").eq("id",id).eq("user_id",userId).maybeSingle();
   if(error)throw error;if(!data)throw new Error("Restore point not found for this account.");
   const backup={format:"PRYSM_BACKUP",version:1,userId,workspace:data.payload,paymentMethods:data.payment_methods};
   const file=new File([JSON.stringify(backup)],"prysm-cloud-restore.json",{type:"application/json"});
   await restoreBackup(file);
  }catch(error){setMessage("Cloud restore failed: "+(error instanceof Error?error.message:"unknown error"));}
 }
 async function deleteAutoBackup(id:string){
  if(!userId||!window.confirm("Delete this restore point permanently?"))return;
  const {error}=await createClient().from("workspace_backups").delete().eq("id",id).eq("user_id",userId);
  if(error)setMessage("Restore point could not be deleted: "+error.message);
  else{setAutoBackups(previous=>previous.filter(item=>item.id!==id));setMessage("Restore point deleted.");}
 }
 return <main className="settings-shell"><div className="settings-inner"><Link href="/" className="settings-back"><ArrowLeft size={16}/> Back to workspace</Link>
  <h1>Settings</h1><p className="settings-intro">Your workspace, connections and preferences.</p>
  <section className="settings-card settings-preferences"><div><div className="settings-preference-icon"><Keyboard size={18}/></div><div><b>Command palette</b><p>Press <kbd>Ctrl</kbd> + <kbd>K</kbd> on Windows/Linux or <kbd>⌘</kbd> + <kbd>K</kbd> on Mac to search, navigate and create items from anywhere.</p></div></div></section>
  <section className="settings-card google-connection-card">
   <div className="settings-google-top"><div className="settings-icon"><Mail size={19}/></div><div className="settings-google-copy"><b>Google account</b><p>Use Google to sign in and link it to your existing PRYSM account. Calendar, Gmail, Drive and other data permissions will be requested separately when those features are added.</p></div></div>
   <div className="settings-google-bottom"><span className="settings-status" style={{color:googleConnected?"#287d4d":"#86868b"}}>{googleConnected?<CheckCircle2 size={15}/>:<CircleAlert size={15}/>} {googleConnected?"Connected":"Not connected"}{googleConnected&&googleEmail?" · "+googleEmail:""}</span>
    {googleConnected?<button className="outline-button" type="button" disabled={googleBusy} onClick={disconnectGoogle}>{googleBusy?"Please wait…":"Disconnect Google"}</button>:<button className="primary-button" type="button" disabled={googleBusy} onClick={connectGoogle}>{googleBusy?"Opening Google…":"Connect Google account"}</button>}
   </div>
  </section>
  <GoogleIntegrations />
  <div className="settings-card" style={{display:"grid",gap:18}}>{items.map(item=>{const Icon=item.icon;const connected=item.key==="supabase"?(status?.integrations.supabase??false):false;return <section key={item.key} style={{display:"flex",alignItems:"flex-start",gap:13}}><div className="settings-icon"><Icon size={19}/></div><div style={{flex:1}}><div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><b>{item.title}</b><span className="settings-status" style={{color:connected?"#287d4d":"#86868b"}}>{connected?<CheckCircle2 size={15}/>:<CircleAlert size={15}/>} {connected?"Connected":"Not connected"}</span></div><p style={{margin:"5px 0 0"}}>{item.detail}</p>{!connected&&<p style={{margin:"8px 0 0",fontSize:11}}>{item.setup}</p>}</div></section>})}</div>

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

  <section className="settings-card" style={{marginTop:14}}>
   <div style={{display:"flex",gap:10,alignItems:"center"}}><Cloud size={18}/><b>Backup & recovery</b></div>
   <p>Save a copy of your workspace or restore a previous PRYSM backup.</p>
   <div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center"}}>
    <button className="primary-button" type="button" disabled={backupBusy||loading||!userId} onClick={exportBackup}><Download size={15}/>{backupBusy?"Preparing backup…":"Download backup"}</button>
    <label className="outline-button" style={{display:"inline-flex",alignItems:"center",gap:8,cursor:restoreBusy?"wait":"pointer",opacity:restoreBusy?0.6:1}}>
     <Upload size={15}/>{restoreBusy?"Restoring…":"Restore backup"}
     <input type="file" accept="application/json,.json" disabled={restoreBusy||loading||!userId} style={{display:"none"}} onChange={e=>{const file=e.target.files?.[0]??null;e.currentTarget.value="";void restoreBackup(file);}}/>
    </label>
   </div>
   <p className="settings-help-copy">Restore replaces workspace data and merges payment methods. It never removes existing payment methods.</p>
  </section>

  <section className="settings-card auto-backup-card" style={{marginTop:14}}>
   <div style={{display:"flex",gap:10,alignItems:"center"}}><Cloud size={18}/><b>Automatic cloud restore points</b></div>
   <p>PRYSM saves up to 30 private restore points, automatically before your first workspace change each day. Automatic saves skip workspaces larger than 2 MB.</p>
   <button className="primary-button" type="button" disabled={restorePointBusy||loading||!userId} onClick={createRestorePoint}>{restorePointBusy?"Creating…":"Create restore point now"}</button>
   <div className="auto-backup-list">{autoBackupLoading?<p>Loading restore history…</p>:autoBackups.length===0?<p>No cloud restore points yet. PRYSM will create one automatically after your next workspace update, or you can create one now.</p>:autoBackups.map(item=><div className="auto-backup-row" key={item.id}><div><b>{new Date(item.created_at).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"})}</b><small>Workspace data + payment methods · private to this account</small></div><button className="outline-button" type="button" disabled={restoreBusy} onClick={()=>void restoreCloudBackup(item.id)}>Restore</button><button className="icon-quiet" type="button" aria-label="Delete restore point" onClick={()=>void deleteAutoBackup(item.id)}><X size={15}/></button></div>)}</div>
   <p className="settings-help-copy">Private vault files are not included. Keep a downloaded backup as an extra copy.</p>
  </section>

  <section className="settings-card settings-danger-card">
   <div className="settings-danger-heading"><div className="settings-danger-icon"><AlertTriangle size={18}/></div><div><b>Delete account</b><p>Permanently remove your PRYSM account and its associated data.</p></div></div>
   <button className="settings-delete-trigger" type="button" onClick={()=>{setDeleteName("");setDeleteConfirmed(false);setDeleteMessage("");setDeleteOpen(true);}}><Trash2 size={15}/> Delete account</button>
  </section>
  <section className="settings-card" style={{marginTop:14}}><div style={{display:"flex",gap:10,alignItems:"center"}}><Smartphone size={18}/><b>Installable app</b></div><p style={{marginBottom:0}}>PRYSM can be installed from your browser on supported desktop and mobile devices.</p></section>
  <section className="settings-card" style={{marginTop:14}}><div style={{display:"flex",gap:10,alignItems:"center"}}><Wallet size={18}/><b>Banking & payments</b></div><p style={{marginBottom:0}}>No bank credentials are collected. Indian bank aggregation requires a compliant Account Aggregator provider, user consent and a dedicated integration.</p></section>
  <p style={{color:"#86868b",fontSize:12,marginTop:20}}>Guides: <Link className="settings-link" href="https://github.com/advaitbuild/PRYSM/blob/main/BACKUP_RECOVERY.md">Backup & recovery</Link> · <Link className="settings-link" href="https://github.com/advaitbuild/PRYSM/blob/main/INTEGRATIONS.md">Integrations</Link></p>
 </div>
 {deleteOpen&&<div className="overlay delete-account-overlay" onMouseDown={event=>{if(event.target===event.currentTarget&&!deleteBusy)setDeleteOpen(false);}}>
  <section className="dialog delete-account-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-account-title">
   <div className="dialog-head"><div><div className="eyebrow">PERMANENT ACTION</div><h3 id="delete-account-title">Delete your account?</h3></div><button type="button" className="icon-quiet" aria-label="Close" disabled={deleteBusy} onClick={()=>setDeleteOpen(false)}><X size={18}/></button></div>
   <p>This permanently deletes your PRYSM account, workspace data, payment methods, cloud backups and private documents. This cannot be undone.</p>
   <label className="delete-account-name">Type your account name exactly: <strong>{accountName}</strong><input autoComplete="off" value={deleteName} onChange={event=>setDeleteName(event.target.value)} placeholder="Enter your account name"/></label>
   {deleteMessage&&<p className="delete-account-message" role="alert">{deleteMessage}</p>}
   <label className="delete-account-check"><input type="checkbox" checked={deleteConfirmed} onChange={event=>setDeleteConfirmed(event.target.checked)}/> I understand that my account and associated data will be permanently deleted.</label>
   <div className="dialog-actions"><button type="button" className="outline-button" disabled={deleteBusy} onClick={()=>setDeleteOpen(false)}>Cancel</button><button type="button" className="settings-delete-confirm" disabled={deleteBusy||deleteName!==accountName||!deleteConfirmed} onClick={()=>void deleteAccount()}>{deleteBusy?"Deleting account…":"Delete permanently"}</button></div>
  </section>
 </div>}
 </main>
}
