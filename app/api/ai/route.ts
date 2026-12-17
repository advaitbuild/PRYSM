import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

type Message = { role: "user" | "assistant"; content: string };

export async function POST(request: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "AI is not configured. Add OPENAI_API_KEY to the deployment environment." }, { status: 503 });
  let body: { messages?: Message[] };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  const messages = Array.isArray(body.messages) ? body.messages.slice(-20) : [];
  if (!messages.length || messages.some(m => !["user", "assistant"].includes(m.role) || typeof m.content !== "string" || m.content.length > 8000)) {
    return NextResponse.json({ error: "Send up to 20 valid chat messages (maximum 8,000 characters each)." }, { status: 400 });
  }
  try {
    const response = await fetch(process.env.OPENAI_BASE_URL || "https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: process.env.OPENAI_MODEL || "gpt-4o-mini", messages: [{ role: "system", content: "You are PRYSM, a concise and practical personal command-centre assistant. Be factual, do not claim access to user data unless it is included in the conversation, and never claim to have performed external actions." }, ...messages], temperature: 0.4 })
    });
    const data = await response.json();
    if (!response.ok) return NextResponse.json({ error: data?.error?.message || "The AI provider returned an error." }, { status: response.status });
    return NextResponse.json({ reply: data?.choices?.[0]?.message?.content || "No response returned." });
  } catch { return NextResponse.json({ error: "Could not reach the AI provider." }, { status: 502 }); }
}
