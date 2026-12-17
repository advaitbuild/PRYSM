"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, CircleAlert, Cloud, Mail, Smartphone, Wallet, LogOut } from "lucide-react";
type Status = { status: string; integrations: { supabase: boolean; googleOAuth: boolean } };
const items = [
 { key:"supabase", title:"Cloud workspace", detail:"Secure login and cloud sync for your workspace data", icon:Cloud, setup:"Add the Supabase project URL and anon key to Vercel, then run supabase/schema.sql in the SQL Editor." },
 { key:"googleOAuth", title:"Google services", detail:"Calendar and Gmail OAuth foundation", icon:Mail, setup:"Create Google OAuth credentials, configure consent screen and redirect URI, then implement secure provider routes." }
] as const;
export default function SettingsPage() {
 const [status,setStatus]=useState<Status|null>(null);
 useEffect(()=>{fetch("/api/health").then(r=>r.json()).then(setStatus).catch(()=>undefined)},[]);
 return <main style={{minHeight:"100vh",background:"#09090f",color:"#f4f2fa",fontFamily:"Arial,sans-serif",padding:"28px 18px"}}>
  <div style={{maxWidth:850,margin:"0 auto"}}><Link href="/" style={{color:"#aaa4bc",textDecoration:"none",display:"inline-flex",gap:8,alignItems:"center"}}><ArrowLeft size={17}/> Back to workspace</Link>
   <h1 style={{fontSize:34,margin:"36px 0 8px"}}>Settings & integrations</h1><p style={{color:"#9993a9",marginBottom:28}}>Connection status is checked from the server. Secret values are never displayed.</p>
   <div style={{display:"grid",gap:14}}>{items.map(item=>{const Icon=item.icon;const connected=status?.integrations[item.key]??false;return <section key={item.key} style={{border:"1px solid #292536",background:"#111019",borderRadius:16,padding:20}}>
    <div style={{display:"flex",alignItems:"center",gap:12}}><div style={{background:"#211b34",padding:10,borderRadius:12,color:"#b8a3ff"}}><Icon size={20}/></div><div style={{flex:1}}><b>{item.title}</b><p style={{color:"#9993a9",fontSize:13,margin:"5px 0 0"}}>{item.detail}</p></div><span style={{display:"inline-flex",gap:6,alignItems:"center",fontSize:12,color:connected?"#8be0ad":"#e9bd77"}}>{connected?<CheckCircle2 size={15}/>:<CircleAlert size={15}/>} {connected?"Configured":"Not configured"}</span></div>
    {!connected&&<p style={{color:"#b4adbf",fontSize:13,margin:"16px 0 0"}}>{item.setup}</p>}
   </section>})}</div>
   <button onClick={async()=>{const {createClient}=await import("@supabase/supabase-js");const url=process.env.NEXT_PUBLIC_SUPABASE_URL;const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;if(url&&key){await createClient(url,key).auth.signOut();window.location.href="/login";}}} style={{display:"flex",alignItems:"center",gap:9,background:"#211b34",color:"#d8ceef",border:"1px solid #39304b",padding:"11px 14px",borderRadius:10,marginTop:16,cursor:"pointer"}}><LogOut size={16}/> Sign out</button>
   <section style={{marginTop:14,border:"1px solid #292536",background:"#111019",borderRadius:16,padding:20}}><div style={{display:"flex",gap:10,alignItems:"center"}}><Smartphone size={19}/><b>Installable app</b></div><p style={{color:"#9993a9",fontSize:13}}>PWA manifest, icon and offline shell caching are included. Use your browser's Install app option when the site is deployed over HTTPS.</p></section>
   <section style={{marginTop:14,border:"1px solid #292536",background:"#111019",borderRadius:16,padding:20}}><div style={{display:"flex",gap:10,alignItems:"center"}}><Wallet size={19}/><b>Banking & payments</b></div><p style={{color:"#9993a9",fontSize:13}}>No bank credentials are collected. Indian bank aggregation needs a compliant Account Aggregator provider, user consent and a commercial integration.</p></section>
   <p style={{color:"#777184",fontSize:12,marginTop:20}}>Full activation notes: <Link href="https://github.com/advaitbuild/PRYSM/blob/main/INTEGRATIONS.md" style={{color:"#b8a3ff"}}>INTEGRATIONS.md</Link></p>
  </div>
 </main>
}
