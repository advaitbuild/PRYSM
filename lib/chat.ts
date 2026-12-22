export type ChatProfile = {
  user_id: string; display_name: string; findable: boolean; read_receipts: boolean;
  quiet_enabled: boolean; quiet_start: string; quiet_end: string;
  email_lower?: string | null; phone_e164?: string | null;
};
export type ChatConversation = { id: string; kind: "direct" | "group"; title: string | null; last_message_at: string; created_by: string };
export type ChatMember = {
  conversation_id: string; user_id: string; role: string; last_read_at: string | null;
  pinned: boolean; archived: boolean; muted: boolean; draft: string;
};
export type ChatMessage = {
  id: string; conversation_id: string; sender_id: string; body: string;
  reply_to: string | null; forwarded: boolean; attachment_path: string | null;
  attachment_name: string | null; attachment_type: string | null; attachment_size: number | null;
  edited_at: string | null; deleted_at: string | null; created_at: string;
};
export type ChatReaction = { message_id: string; user_id: string; emoji: string };

export function normalizePhone(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, "");
  if (digits.length === 10) return "+91" + digits;
  if (digits.length > 10) return "+" + digits;
  return digits ? "+" + digits : "";
}

export function isQuietNow(profile: Pick<ChatProfile, "quiet_enabled" | "quiet_start" | "quiet_end"> | null, now = new Date()): boolean {
  if (!profile?.quiet_enabled) return false;
  const mins = (t: string) => { const [h, m] = t.split(":").map(Number); return (h || 0) * 60 + (m || 0); };
  const cur = now.getHours() * 60 + now.getMinutes();
  const start = mins(profile.quiet_start); const end = mins(profile.quiet_end);
  return start <= end ? cur >= start && cur < end : cur >= start || cur < end;
}

export type MdToken = { kind: "text" | "bold" | "italic" | "code" | "link"; text: string; href?: string };

/** Tiny safe markdown: **bold**, *italic*, `code`, [label](https://…), bare https links. */
export function parseMarkdownLine(line: string): MdToken[] {
  const tokens: MdToken[] = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s]+)/g;
  let last = 0; let match: RegExpExecArray | null;
  while ((match = pattern.exec(line))) {
    if (match.index > last) tokens.push({ kind: "text", text: line.slice(last, match.index) });
    const raw = match[0];
    if (raw.startsWith("**")) tokens.push({ kind: "bold", text: raw.slice(2, -2) });
    else if (raw.startsWith("*")) tokens.push({ kind: "italic", text: raw.slice(1, -1) });
    else if (raw.startsWith("`")) tokens.push({ kind: "code", text: raw.slice(1, -1) });
    else if (raw.startsWith("[")) {
      const split = raw.indexOf("](");
      tokens.push({ kind: "link", text: raw.slice(1, split), href: raw.slice(split + 2, -1) });
    } else tokens.push({ kind: "link", text: raw, href: raw });
    last = match.index + raw.length;
  }
  if (last < line.length) tokens.push({ kind: "text", text: line.slice(last) });
  return tokens;
}

export function chatTime(iso: string): string {
  const d = new Date(iso); const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
