"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, CircleAlert, Cloud, Mail, Smartphone, Wallet, LogOut } from "lucide-react";
type Status = { status: string; integrations: { supabase: boolean; googleOAuth: boolean } };
const items = [
 { key:"supabase", title:"Cloud workspace", detail:"Secure sign-in and private cloud sync for your workspace data.", icon:Cloud, setup:"Add the Supabase project URL and publishable key to Vercel, then run supabase/schema.sql in the SQL Editor." },
 { key:"googleOAuth", title:"Google services", detail:"Calendar and Gmail connections for a more connected workspace.", icon:Mail, setup:"Google services are not connected yet. OAuth credentials and secure provider routes are required." }
] as const;
export default function SettingsPage() {
 const [status,setStatus]=useState<Status|null>(null);
 useEffect(()=>{fetch("/api/health").then(r=>r.json()).then(setStatus).catch(()=>undefined)},[]);
 return <main className="settings-shell"><div className="settings-inner"><Link href="/" className="settings-back"><ArrowLeft size={16}/> Back to workspace</Link>
  <h1>Settings</h1><p className="settings-intro">Your workspace, connections and preferences.</p>
  <div className="settings-card" style={{display:"grid",gap:18}}>{items.map(item=>{const Icon=item.icon;const connected=status?.integrations[item.key]??false;return <section key={item.key} style={{display:"flex",alignItems:"flex-start",gap:13}}><div className="settings-icon"><Icon size={19}/></div><div style={{flex:1}}><div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><b>{item.title}</b><span className="settings-status" style={{color:connected?"#287d4d":"#86868b"}}>{connected?<CheckCircle2 size={15}/>:<CircleAlert size={15}/>} {connected?"Connected":"Not connected"}</span></div><p style={{margin:"5px 0 0"}}>{item.detail}</p>{!connected&&<p style={{margin:"8px 0 0",fontSize:11}}>{item.setup}</p>}</div></section>})}</div>
  <button className="settings-signout" onClick={async()=>{const {createClient}=await import("@supabase/supabase-js");const url=process.env.NEXT_PUBLIC_SUPABASE_URL;const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;if(url&&key){await createClient(url,key).auth.signOut();window.location.href="/login";}}}><LogOut size={16}/> Sign out</button>
  <section className="settings-card" style={{marginTop:14}}><div style={{display:"flex",gap:10,alignItems:"center"}}><Smartphone size={18}/><b>Installable app</b></div><p style={{marginBottom:0}}>PRYSM can be installed from your browser on supported desktop and mobile devices.</p></section>
  <section className="settings-card" style={{marginTop:14}}><div style={{display:"flex",gap:10,alignItems:"center"}}><Wallet size={18}/><b>Banking & payments</b></div><p style={{marginBottom:0}}>No bank credentials are collected. Indian bank aggregation requires a compliant Account Aggregator provider, user consent and a dedicated integration.</p></section>
  <p style={{color:"#86868b",fontSize:12,marginTop:20}}>Integration details: <Link className="settings-link" href="https://github.com/advaitbuild/PRYSM/blob/main/INTEGRATIONS.md">INTEGRATIONS.md</Link></p>
 </div></main>
}
