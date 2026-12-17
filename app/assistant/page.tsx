"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Send, Sparkles } from "lucide-react";

type Message = { role: "user" | "assistant"; content: string };

export default function AssistantPage() {
  const [messages, setMessages] = useState<Message[]>([{ role: "assistant", content: "I'm PRYSM. Ask me to plan your day, think through a decision, or organise an idea." }]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function send(e: FormEvent) {
    e.preventDefault();
    const value = input.trim();
    if (!value || busy) return;
    const next: Message[] = [...messages, { role: "user", content: value }];
    setMessages(next); setInput(""); setError(""); setBusy(true);
    try {
      const res = await fetch("/api/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: next.filter(m => m.role !== "assistant" || messages.length > 0).slice(-20) }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Assistant request failed.");
      setMessages(current => [...current, { role: "assistant", content: data.reply }]);
    } catch (err) { setError(err instanceof Error ? err.message : "Something went wrong."); }
    finally { setBusy(false); }
  }
  return <main style={{minHeight:"100vh",background:"#09090f",color:"#f4f2fa",fontFamily:"Arial,sans-serif",padding:"28px 18px"}}>
    <div style={{maxWidth:850,margin:"0 auto"}}>
      <Link href="/" style={{color:"#aaa4bc",textDecoration:"none",display:"inline-flex",gap:8,alignItems:"center"}}><ArrowLeft size={17}/> Back to workspace</Link>
      <header style={{margin:"38px 0 26px"}}><div style={{display:"flex",alignItems:"center",gap:10,color:"#b8a3ff"}}><Sparkles size={20}/> PRYSM AI</div><h1 style={{fontSize:36,margin:"12px 0 6px"}}>Your thinking partner.</h1><p style={{color:"#9993a9"}}>Planning, writing, analysis and ideas — in one place.</p></header>
      <section aria-live="polite" style={{minHeight:"52vh",border:"1px solid #292536",borderRadius:18,padding:20,background:"#111019"}}>
        {messages.map((m,i)=><div key={i} style={{display:"flex",justifyContent:m.role==="user"?"flex-end":"flex-start",margin:"12px 0"}}><div style={{maxWidth:"85%",whiteSpace:"pre-wrap",lineHeight:1.6,padding:"13px 16px",borderRadius:14,background:m.role==="user"?"#33265b":"#1b1924"}}>{m.content}</div></div>)}
        {busy&&<p style={{color:"#b8a3ff"}}>PRYSM is thinking…</p>}
        {error&&<p role="alert" style={{color:"#ff9d9d"}}>{error}</p>}
      </section>
      <form onSubmit={send} style={{display:"flex",gap:10,marginTop:14}}><input value={input} onChange={e=>setInput(e.target.value)} placeholder="Ask PRYSM anything…" style={{flex:1,minWidth:0,padding:16,borderRadius:12,border:"1px solid #343040",background:"#15131e",color:"white",fontSize:16}}/><button disabled={busy||!input.trim()} aria-label="Send message" style={{padding:"0 20px",border:0,borderRadius:12,background:"#8b6cff",color:"white",cursor:"pointer"}}><Send size={18}/></button></form>
      <p style={{color:"#777184",fontSize:12,marginTop:12}}>AI responses can be inaccurate. Do not enter passwords, payment credentials or sensitive personal data.</p>
    </div>
  </main>;
}
