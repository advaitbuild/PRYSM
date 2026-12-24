"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Archive, ArrowLeft, Ban, Check, CheckCheck, CornerUpLeft, FileText, Forward,
  MessageCircle, MoreHorizontal, MoreVertical, Pencil, Pin, Plus, Search, Send,
  Star, Trash2, Users, VolumeX, X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { runOptimistic } from "@/lib/optimistic";
import {
  chatTime, isQuietNow, parseMarkdownLine,
  type ChatConversation, type ChatMember, type ChatMessage, type ChatProfile, type ChatReaction,
} from "@/lib/chat";

const EMOJIS = ["❤️", "😂", "👍", "🙏", "😮", "😢"];
const EMOJI_GROUPS: Array<{ label: string; emojis: string }> = [
  { label: "Smileys", emojis: "😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😙 😚 😋 😛 😝 😜 🤪 🤨 🧐 🤓 😎 🥸 🤩 🥳 😏 😒 😞 😔 😟 😕 🙁 ☹️ 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤬 🤯 😳 🥵 🥶 😱 😨 😰 😥 😓 🤗 🤔 🤭 🤫 🤥 😶 😐 😑 😬 🙄 😯 😦 😧 😮 😲 🥱 😴 🤤 😪 😵 🤐 🥴 🤢 🤮 🤧 😷 🤒 🤕 🤑 🤠 😈 👿 👹 👺 🤡 💩 👻 💀 ☠️ 👽 👾 🤖 🎃 😺 😸 😹 😻 😼 😽 🙀 😿 😾" },
  { label: "People", emojis: "👋 🤚 🖐️ ✋ 🖖 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 🖕 👇 ☝️ 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 👐 🤲 🤝 🙏 ✍️ 💅 🤳 💪 🦵 🦶 👂 🦻 👃 🧠 🫀 🫁 🦷 🦴 👀 👁️ 👅 👄 💋 🩸 👶 👧 🧒 👦 👩 🧑 👨 👵 🧓 👴 👮 🕵️ 💂 🥷 👷 🤴 👸 👳 👲 🧕 🤵 👰 🤰 🤱 👼 🎅 🤶 🦸 🦹 🧙 🧚 🧛 🧜 🧝 🧞 🧟" },
  { label: "Hearts & symbols", emojis: "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 ☮️ ✝️ ☪️ 🕉️ ☸️ ✡️ 🔯 🕎 ☯️ ☦️ 🛐 ⛎ ♈ ♉ ♊ ♋ ♌ ♍ ♎ ♏ ♐ ♑ ♒ ♓ 🆔 ⚛️ 🉑 ☢️ ☣️ 📴 📳 🈶 🈚 🈸 🈺 🈷️ ✴️ 🆚 💮 🉐 ㊙️ ㊗️ 🈴 🈵 🈹 🈲 🅰️ 🅱️ 🆎 🆑 🅾️ 🆘 ❌ ⭕ 🛑 ⛔ 📛 🚫 💯 💢 ♨️ 🚷 🚯 🚳 🚱 🔞 📵 🚭 ❗ ❕ ❓ ❔ ‼️ ⁉️ 🔅 🔆 〽️ ⚠️ 🚸 🔱 ⚜️ 🔰 ♻️ ✅ 🈯 💹 ❇️ ✳️ ❎ 🌐 💠 Ⓜ️ 🌀 💤 🏧 🚾 ♿ 🅿️ 🛗 🈳 🈂️ 🛂 🛃 🛄 🛅 🚹 🚺 🚼 ⚧️ 🚻 🚮 🎦 📶 🈁 🔣 ℹ️ 🔤 🔡 🔠 🆖 🆗 🆙 🆒 🆕 🆓 0️⃣ 1️⃣ 2️⃣ 3️⃣ 4️⃣ 5️⃣ 6️⃣ 7️⃣ 8️⃣ 9️⃣ 🔟 🔢 #️⃣ *️⃣ ⏏️ ▶️ ⏸️ ⏯️ ⏹️ ⏺️ ⏭️ ⏮️ ⏩ ⏪ ⏫ ⏬ ◀️ 🔼 🔽 ➡️ ⬅️ ⬆️ ⬇️ ↗️ ↘️ ↙️ ↖️ ↕️ ↔️ ↪️ ↩️ ⤴️ ⤵️ 🔀 🔁 🔂 🔄 🔃 🎵 🎶 ➕ ➖ ➗ ✖️ ♾️ 💲 💱 ™️ ©️ ®️ 〰️ ➰ ➿ 🔚 🔙 🔛 🔝 🔜 ✔️ ☑️ 🔘 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ 🟤 🔺 🔻 🔸 🔹 🔶 🔷 🔳 🔲 ▪️ ▫️ ◾ ◽ ◼️ ◻️ 🟥 🟧 🟨 🟩 🟦 🟪 ⬛ ⬜ 🟫 🔈 🔇 🔉 🔊 🔔 🔕 📣 📢 💬 💭 🗯️ ♠️ ♣️ ♥️ ♦️ 🃏 🀄 🕐 🕑 🕒 🕓 🕔 🕕 🕖 🕗 🕘 🕙 🕚 🕛" },
  { label: "Animals & nature", emojis: "🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐻‍❄️ 🐨 🐯 🦁 🐮 🐷 🐽 🐸 🐵 🙈 🙉 🙊 🐒 🐔 🐧 🐦 🐤 🐣 🐥 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🪱 🐛 🦋 🐌 🐞 🐜 🪰 🪲 🪳 🦟 🦗 🕷️ 🕸️ 🦂 🐢 🐍 🦎 🦖 🦕 🐙 🦑 🦐 🦞 🦀 🐡 🐠 🐟 🐬 🐳 🐋 🦈 🐊 🐅 🐆 🦓 🦍 🦧 🦣 🐘 🦛 🦏 🐪 🐫 🦒 🦘 🦬 🐃 🐂 🐄 🐎 🐖 🐏 🐑 🦙 🐐 🦌 🐕 🐩 🦮 🐕‍🦺 🐈 🐈‍⬛ 🪶 🐓 🦃 🦤 🦚 🦜 🦢 🦩 🕊️ 🐇 🦝 🦨 🦡 🦫 🦦 🦥 🐁 🐀 🐿️ 🦔 🌵 🎄 🌲 🌳 🌴 🪵 🌱 🌿 ☘️ 🍀 🎍 🪴 🎋 🍃 🍂 🍁 🍄 🐚 🪨 🌾 💐 🌷 🌹 🥀 🌺 🌸 🌼 🌻 🌞 🌝 🌛 🌜 🌚 🌕 🌖 🌗 🌘 🌑 🌒 🌓 🌔 🌙 🌎 🌍 🌏 🪐 💫 ⭐ 🌟 ✨ ⚡ ☄️ 💥 🔥 🌪️ 🌈 ☀️ 🌤️ ⛅ 🌥️ ☁️ 🌦️ 🌧️ ⛈️ 🌩️ 🌨️ ❄️ ☃️ ⛄ 🌬️ 💨 💧 💦 ☔ ☂️ 🌊 🌫️" },
  { label: "Food & drink", emojis: "🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🫐 🍈 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🍆 🥑 🥦 🥬 🥒 🌶️ 🫑 🌽 🥕 🫒 🧄 🧅 🥔 🍠 🥐 🥯 🍞 🥖 🥨 🧀 🥚 🍳 🧈 🥞 🧇 🥓 🥩 🍗 🍖 🦴 🌭 🍔 🍟 🍕 🫓 🥪 🥙 🧆 🌮 🌯 🫔 🥗 🥘 🫕 🥫 🍝 🍜 🍲 🍛 🍣 🍱 🥟 🦪 🍤 🍙 🍚 🍘 🍥 🥠 🥮 🍢 🍡 🍧 🍨 🍦 🥧 🧁 🍰 🎂 🍮 🍭 🍬 🍫 🍿 🍩 🍪 🌰 🥜 🍯 🥛 🍼 🫖 ☕ 🍵 🧃 🥤 🧋 🍶 🍺 🍻 🥂 🍷 🥃 🍸 🍹 🧉 🍾 🧊 🥄 🍴 🍽️ 🥣 🥡 🥢 🧂" },
  { label: "Activities", emojis: "⚽ 🏀 🏈 ⚾ 🥎 🎾 🏐 🏉 🥏 🎱 🪀 🏓 🏸 🏒 🏑 🥍 🏏 🪃 🥅 ⛳ 🪁 🏹 🎣 🤿 🥊 🥋 🎽 🛹 🛼 🛷 ⛸️ 🥌 🎿 ⛷️ 🏂 🪂 🏋️ 🤼 🤸 ⛹️ 🤺 🤾 🏌️ 🏇 🧘 🏄 🏊 🤽 🚣 🧗 🚵 🚴 🏆 🥇 🥈 🥉 🏅 🎖️ 🏵️ 🎗️ 🎫 🎟️ 🎪 🤹 🎭 🩰 🎨 🎬 🎤 🎧 🎼 🎹 🥁 🪘 🎷 🎺 🪗 🎸 🪕 🎻 🎲 ♟️ 🎯 🎳 🎮 🎰 🧩" },
  { label: "Travel & places", emojis: "🚗 🚕 🚙 🚌 🚎 🏎️ 🚓 🚑 🚒 🚐 🛻 🚚 🚛 🚜 🦽 🦼 🛴 🚲 🛵 🏍️ 🛺 🚨 🚔 🚍 🚘 🚖 🚡 🚠 🚟 🚃 🚋 🚞 🚝 🚄 🚅 🚈 🚂 🚆 🚇 🚊 🚉 ✈️ 🛫 🛬 🛩️ 💺 🛰️ 🚀 🛸 🚁 🛶 ⛵ 🚤 🛥️ 🛳️ ⛴️ 🚢 ⚓ 🪝 ⛽ 🚧 🚦 🚥 🗺️ 🗿 🗽 🗼 🏰 🏯 🏟️ 🎡 🎢 🎠 ⛲ ⛱️ 🏖️ 🏝️ 🏜️ 🌋 ⛰️ 🏔️ 🗻 🏕️ ⛺ 🏠 🏡 🏘️ 🏚️ 🏗️ 🏭 🏢 🏬 🏣 🏤 🏥 🏦 🏨 🏪 🏫 🏩 💒 🏛️ ⛪ 🕌 🕍 🛕 🕋 ⛩️ 🛤️ 🛣️ 🗾 🎑 🏞️ 🌅 🌄 🌠 🎇 🎆 🌇 🌆 🏙️ 🌃 🌌 🌉 🌁" },
  { label: "Objects", emojis: "⌚ 📱 📲 💻 ⌨️ 🖥️ 🖨️ 🖱️ 🖲️ 🕹️ 🗜️ 💽 💾 💿 📀 📼 📷 📸 📹 🎥 📽️ 🎞️ 📞 ☎️ 📟 📠 📺 📻 🎙️ 🎚️ 🎛️ 🧭 ⏱️ ⏲️ ⏰ 🕰️ ⌛ ⏳ 📡 🔋 🔌 💡 🔦 🕯️ 🪔 🧯 🛢️ 💸 💵 💴 💶 💷 🪙 💰 💳 💎 ⚖️ 🪜 🧰 🔧 🔨 ⚒️ 🛠️ ⛏️ 🪛 🔩 ⚙️ 🪤 🧱 ⛓️ 🧲 🔫 💣 🧨 🪓 🔪 🗡️ ⚔️ 🛡️ 🚬 ⚰️ 🪦 ⚱️ 🏺 🔮 📿 🧿 💈 ⚗️ 🔭 🔬 🕳️ 🩹 🩺 💊 💉 🩸 🧬 🦠 🧫 🧪 🌡️ 🧹 🪠 🧺 🧻 🚽 🚰 🚿 🛁 🛀 🧼 🪥 🪒 🧽 🪣 🧴 🛎️ 🔑 🗝️ 🚪 🪑 🛋️ 🛏️ 🛌 🧸 🪆 🖼️ 🪞 🪟 🛍️ 🛒 🎁 🎈 🎏 🎀 🪄 🪅 🎊 🎉 🎎 🏮 🎐 🧧 ✉️ 📩 📨 📧 💌 📥 📤 📦 🏷️ 📪 📫 📬 📭 📮 📯 📜 📃 📄 📑 🧾 📊 📈 📉 🗒️ 🗓️ 📆 📅 🗑️ 📇 🗃️ 🗳️ 🗄️ 📋 📁 📂 🗂️ 🗞️ 📰 📓 📔 📒 📕 📗 📘 📙 📚 📖 🔖 🧷 🔗 📎 🖇️ 📐 📏 🧮 📌 📍 ✂️ 🖊️ 🖋️ ✒️ 🖌️ 🖍️ 📝 ✏️ 🔍 🔎 🔏 🔐 🔒 🔓" },
];
type Filter = "all" | "archived" | "starred";

function Markdown({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <span className="chat-md">
      {lines.map((line, i) => {
        const list = line.startsWith("- ");
        const content = list ? line.slice(2) : line;
        return (
          <span key={i} className={list ? "chat-md-list" : undefined}>
            {list ? "• " : null}
            {parseMarkdownLine(content).map((t, j) =>
              t.kind === "bold" ? <b key={j}>{t.text}</b>
              : t.kind === "italic" ? <i key={j}>{t.text}</i>
              : t.kind === "code" ? <code key={j}>{t.text}</code>
              : t.kind === "link" ? <a key={j} href={t.href} target="_blank" rel="noreferrer">{t.text}</a>
              : <span key={j}>{t.text}</span>)}
            {i < lines.length - 1 ? <br /> : null}
          </span>
        );
      })}
    </span>
  );
}


type MenuAnchor = { top: number; bottom: number; left: number; right: number };
function anchorOf(el: HTMLElement): MenuAnchor {
  const r = el.getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
}
/* Menus render in a portal at body level: a transformed ancestor (page-enter
   animation) would otherwise become the containing block for position:fixed,
   which is why menus landed mid-screen or off-screen. Position is measured
   from the real menu size, anchored to the button, clamped to the viewport,
   flipped above when there is no room below. */
function AnchoredMenu({ anchor, align = "right", above = false, onClose, className = "", children }: {
  anchor: MenuAnchor; align?: "left" | "right"; above?: boolean;
  onClose: () => void; className?: string; children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight, pad = 10;
    let left = align === "right" ? anchor.right - w : anchor.left;
    left = Math.max(pad, Math.min(left, window.innerWidth - w - pad));
    let top = above ? anchor.top - h - 6 : anchor.bottom + 6;
    if (!above && top + h > window.innerHeight - pad) top = anchor.top - h - 6;
    if (above && top < pad) top = anchor.bottom + 6;
    top = Math.max(pad, Math.min(top, window.innerHeight - h - pad));
    setPos({ top, left });
  }, [anchor, align, above]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const onScroll = (e: Event) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onClose);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [onClose]);
  return createPortal(
    <>
      <button className="chat-menu-backdrop" aria-label="Close menu" onClick={onClose} />
      <div ref={ref} className={`chat-menu ${className}`} role="menu"
        style={{ top: pos?.top ?? anchor.bottom + 6, left: pos?.left ?? anchor.left, visibility: pos ? "visible" : "hidden" }}>
        {children}
      </div>
    </>,
    document.body,
  );
}

export function ChatView({ accountName, notify }: { accountName: string; notify: (msg: string) => void }) {
  const supabase = useMemo(() => { try { return createClient(); } catch { return null; } }, []);
  const [me, setMe] = useState<string | null>(null);
  const [myProfile, setMyProfile] = useState<ChatProfile | null>(null);
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [members, setMembers] = useState<ChatMember[]>([]);
  useEffect(() => { membersRef.current = members; }, [members]);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [lastMessages, setLastMessages] = useState<Record<string, ChatMessage>>({});
  const [reactions, setReactions] = useState<ChatReaction[]>([]);
  const [starred, setStarred] = useState<Set<string>>(new Set());
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [history, setHistory] = useState<{ message: ChatMessage; edits: { body: string; edited_at: string }[] } | null>(null);
  const [forwarding, setForwarding] = useState<ChatMessage | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [rowMenuFor, setRowMenuFor] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [emojiQuery, setEmojiQuery] = useState("");
  const [headerMenu, setHeaderMenu] = useState(false);
  const [msgMenuAnchor, setMsgMenuAnchor] = useState<MenuAnchor | null>(null);
  const [rowMenuAnchor, setRowMenuAnchor] = useState<MenuAnchor | null>(null);
  const [headerMenuAnchor, setHeaderMenuAnchor] = useState<MenuAnchor | null>(null);
  const [listWidth, setListWidth] = useState(340);

  useEffect(() => {
    const saved = Number(window.localStorage.getItem("prysm-chat-list-width"));
    if (saved >= 260 && saved <= 520) setListWidth(saved);
  }, []);

  const closeMsgMenu = useCallback(() => { setMenuFor(null); setMsgMenuAnchor(null); }, []);
  const closeRowMenu = useCallback(() => { setRowMenuFor(null); setRowMenuAnchor(null); }, []);
  const closeHeaderMenu = useCallback(() => { setHeaderMenu(false); setHeaderMenuAnchor(null); }, []);
  function toggleMsgMenu(event: React.MouseEvent<HTMLButtonElement>, key: string) {
    if (menuFor === key) { closeMsgMenu(); return; }
    setMsgMenuAnchor(anchorOf(event.currentTarget));
    setMenuFor(key);
  }
  function toggleRowMenu(event: React.MouseEvent<HTMLButtonElement>, id: string) {
    if (rowMenuFor === id) { closeRowMenu(); return; }
    setRowMenuAnchor(anchorOf(event.currentTarget));
    setRowMenuFor(id);
  }
  function toggleHeaderMenu(event: React.MouseEvent<HTMLButtonElement>) {
    if (headerMenu) { closeHeaderMenu(); return; }
    setHeaderMenuAnchor(anchorOf(event.currentTarget));
    setHeaderMenu(true);
  }

  function startResize(event: React.PointerEvent) {
    event.preventDefault();
    const startX = event.clientX, startW = listWidth;
    const move = (e: PointerEvent) => {
      const next = Math.max(260, Math.min(520, startW + e.clientX - startX));
      setListWidth(next);
    };
    const up = (e: PointerEvent) => {
      const next = Math.max(260, Math.min(520, startW + e.clientX - startX));
      window.localStorage.setItem("prysm-chat-list-width", String(next));
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }
  const [newOpen, setNewOpen] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [found, setFound] = useState<{ user_id: string; display_name: string } | null>(null);
  const [findMsg, setFindMsg] = useState("");
  const [groupTitle, setGroupTitle] = useState("");
  const [groupPick, setGroupPick] = useState<Set<string>>(new Set());
  const [typingName, setTypingName] = useState("");
  const [attachmentUrls, setAttachmentUrls] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const typingChannel = useRef<ReturnType<NonNullable<typeof supabase>["channel"]> | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeIdRef = useRef<string | null>(null);
  activeIdRef.current = activeId;
  const profileRef = useRef<ChatProfile | null>(null);
  const membersRef = useRef<ChatMember[]>([]);
  profileRef.current = myProfile;

  const nameOf = useCallback((id: string) => (id === me ? "You" : profiles[id] || "PRYSM user"), [me, profiles]);
  const membersOf = useCallback((conv: string) => members.filter(m => m.conversation_id === conv), [members]);
  const myMember = useCallback((conv: string) => members.find(m => m.conversation_id === conv && m.user_id === me), [members, me]);
  const titleOf = useCallback((conv: ChatConversation) => {
    if (conv.kind === "group") return conv.title || "Group";
    const other = membersOf(conv.id).find(m => m.user_id !== me);
    return other ? nameOf(other.user_id) : "Chat";
  }, [membersOf, me, nameOf]);

  const loadAll = useCallback(async (uid: string) => {
    if (!supabase) return;
    const [convRes, memRes, starRes, blockRes] = await Promise.all([
      supabase.from("chat_conversations").select("*").order("last_message_at", { ascending: false }),
      supabase.from("chat_members").select("*"),
      supabase.from("chat_starred").select("message_id").eq("user_id", uid),
      supabase.from("chat_blocks").select("blocked_id").eq("blocker_id", uid),
    ]);
    if (convRes.error || memRes.error) { setSetupNeeded(true); setLoading(false); return; }
    const convs = (convRes.data || []) as ChatConversation[];
    const mems = (memRes.data || []) as ChatMember[];
    setConversations(convs); setMembers(mems);
    const ids = [...new Set(mems.map(m => m.user_id))];
    const [profileRes, lastRes] = await Promise.all([
      ids.length
        ? supabase.from("chat_profiles").select("user_id,display_name").in("user_id", ids)
        : Promise.resolve({ data: [] as { user_id: string; display_name: string }[] }),
      convs.length
        ? supabase.from("chat_messages").select("*")
            .in("conversation_id", convs.map(c => c.id)).is("deleted_at", null).order("created_at", { ascending: false }).limit(300)
        : Promise.resolve({ data: [] as ChatMessage[] }),
    ]);
    if (ids.length) {
      const map: Record<string, string> = {};
      (profileRes.data || []).forEach((p: { user_id: string; display_name: string }) => { map[p.user_id] = p.display_name; });
      setProfiles(map);
    }
    if (convs.length) {
      const last: Record<string, ChatMessage> = {};
      ((lastRes.data || []) as ChatMessage[]).forEach(m => { if (!last[m.conversation_id]) last[m.conversation_id] = m; });
      setLastMessages(last);
    }
    setStarred(new Set((starRes.data || []).map((r: { message_id: string }) => r.message_id)));
    setBlocked(new Set((blockRes.data || []).map((r: { blocked_id: string }) => r.blocked_id)));
    setLoading(false);
  }, [supabase]);

  const loadMessages = useCallback(async (conv: string) => {
    if (!supabase) return;
    const { data } = await supabase.from("chat_messages").select("*")
      .eq("conversation_id", conv).is("deleted_at", null).order("created_at", { ascending: false }).limit(200);
    const msgs = ((data || []) as ChatMessage[]).reverse();
    setMessages(msgs);
    if (msgs.length) {
      const withFiles = msgs.filter(m => m.attachment_path && !m.deleted_at);
      // One batched signed-URL call for every attachment (was one sequential
      // createSignedUrl per file), in parallel with the reactions query.
      const [rxRes, signedRes] = await Promise.all([
        supabase.from("chat_reactions").select("*").in("message_id", msgs.map(m => m.id)),
        withFiles.length
          ? supabase.storage.from("chat-files").createSignedUrls(withFiles.map(m => m.attachment_path!), 600)
          : Promise.resolve({ data: [] as { path: string | null; signedUrl: string }[] }),
      ]);
      setReactions((rxRes.data || []) as ChatReaction[]);
      if (signedRes.data?.length) {
        const byPath = new Map(signedRes.data.filter(r => r.path && r.signedUrl).map(r => [r.path as string, r.signedUrl]));
        setAttachmentUrls(prev => {
          const next = { ...prev };
          for (const m of withFiles) {
            const url = byPath.get(m.attachment_path!);
            if (url) next[m.id] = url;
          }
          return next;
        });
      }
    } else setReactions([]);
  }, [supabase]);

  const markRead = useCallback(async (conv: string) => {
    if (!supabase || !me || profileRef.current?.read_receipts === false) return;
    const now = new Date().toISOString();
    const previous = membersRef.current.find(m => m.conversation_id === conv && m.user_id === me)?.last_read_at;
    await runOptimistic({
      apply: () => setMembers(prev => prev.map(m => m.conversation_id === conv && m.user_id === me ? { ...m, last_read_at: now } : m)),
      request: () => supabase.from("chat_members").update({ last_read_at: now })
        .eq("conversation_id", conv).eq("user_id", me),
      rollback: () => setMembers(prev => prev.map(m => m.conversation_id === conv && m.user_id === me ? { ...m, last_read_at: previous ?? null } : m)),
    });
  }, [supabase, me]);

  useEffect(() => {
    if (!supabase) { setSetupNeeded(true); setLoading(false); return; }
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setLoading(false); return; }
      setMe(user.id);
      const { data: profile, error } = await supabase.from("chat_profiles").select("*").eq("user_id", user.id).maybeSingle();
      if (error) { setSetupNeeded(true); setLoading(false); return; }
      if (!profile) {
        const insert = {
          user_id: user.id,
          display_name: accountName && accountName !== "Your space" ? accountName : "PRYSM user",
          // Findable by exact email from the start, until they turn it off
          // in Settings. Email itself is never shown to anyone.
          findable: true,
        };
        const { data: created } = await supabase.from("chat_profiles").insert(insert).select("*").single();
        setMyProfile((created as ChatProfile) || null);
      } else {
        setMyProfile(profile as ChatProfile);
      }
      // Private contact row (email is forced server-side from auth).
      await supabase.from("chat_contacts").upsert(
        { user_id: user.id }, { onConflict: "user_id", ignoreDuplicates: true });
      await loadAll(user.id);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase]);

  useEffect(() => {
    if (!supabase || !me) return;
    const channel = supabase.channel("prysm-chat")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, payload => {
        const msg = payload.new as ChatMessage;
        setLastMessages(prev => ({ ...prev, [msg.conversation_id]: msg }));
        setConversations(prev => prev.map(c => c.id === msg.conversation_id ? { ...c, last_message_at: msg.created_at } : c)
          .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at)));
        if (msg.conversation_id === activeIdRef.current) {
          setMessages(prev => prev.some(m => m.id === msg.id) ? prev : [...prev, msg]);
          if (msg.sender_id !== me) void markRead(msg.conversation_id);
        } else if (msg.sender_id !== me && !isQuietNow(profileRef.current)) {
          notify("New message in Chat");
        }
        if (!conversations.some(c => c.id === msg.conversation_id)) void loadAll(me);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "chat_messages" }, payload => {
        const msg = payload.new as ChatMessage;
        if (msg.deleted_at) {
          setMessages(prev => prev.filter(m => m.id !== msg.id));
          setLastMessages(prev => { const n = { ...prev }; if (n[msg.conversation_id]?.id === msg.id) delete n[msg.conversation_id]; return n; });
          void loadAll(me);
        } else setMessages(prev => prev.map(m => m.id === msg.id ? msg : m));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_reactions" }, () => {
        if (activeIdRef.current) void loadMessages(activeIdRef.current);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "chat_members" }, payload => {
        const row = payload.new as ChatMember;
        setMembers(prev => prev.map(m => m.conversation_id === row.conversation_id && m.user_id === row.user_id ? row : m));
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_members" }, () => { void loadAll(me); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, me]);

  useEffect(() => {
    if (!supabase || !activeId || !me) return;
    void loadMessages(activeId);
    void markRead(activeId);
    const member = members.find(m => m.conversation_id === activeId && m.user_id === me);
    setDraft(member?.draft || "");
    setReplyTo(null); setEditing(null); closeHeaderMenu();
    const channel = supabase.channel(`chat-typing-${activeId}`, { config: { broadcast: { self: false } } })
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        if (payload?.user_id && payload.user_id !== me) {
          setTypingName(payload.name || "Someone");
          if (typingTimer.current) clearTimeout(typingTimer.current);
          typingTimer.current = setTimeout(() => setTypingName(""), 3000);
        }
      }).subscribe();
    typingChannel.current = channel;
    return () => { void supabase.removeChannel(channel); setTypingName(""); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, activeId, me]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, typingName, activeId]);

  const friends = useMemo(() => {
    const ids = new Set<string>();
    conversations.filter(c => c.kind === "direct").forEach(c =>
      membersOf(c.id).forEach(m => { if (m.user_id !== me) ids.add(m.user_id); }));
    return [...ids].map(id => ({ id, name: nameOf(id) })).sort((a, b) => a.name.localeCompare(b.name));
  }, [conversations, membersOf, me, nameOf]);

  const visibleConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter(c => {
      const mine = myMember(c.id);
      if (filter === "archived" ? !mine?.archived : mine?.archived) return false;
      if (!q) return true;
      return titleOf(c).toLowerCase().includes(q)
        || (lastMessages[c.id]?.body || "").toLowerCase().includes(q);
    }).sort((a, b) => {
      const pa = myMember(a.id)?.pinned ? 1 : 0; const pb = myMember(b.id)?.pinned ? 1 : 0;
      return pb - pa || b.last_message_at.localeCompare(a.last_message_at);
    });
  }, [conversations, filter, search, myMember, titleOf, lastMessages]);

  const active = conversations.find(c => c.id === activeId) || null;
  const unreadOf = (conv: ChatConversation) => {
    const last = lastMessages[conv.id]; const mine = myMember(conv.id);
    if (!last || last.sender_id === me) return false;
    return !mine?.last_read_at || last.created_at > mine.last_read_at;
  };
  const seenState = (msg: ChatMessage): "sent" | "delivered" | "seen" => {
    const others = membersOf(msg.conversation_id).filter(m => m.user_id !== me);
    if (others.length && others.every(m => m.last_read_at && m.last_read_at >= msg.created_at)) return "seen";
    return "delivered";
  };

  async function send(bodyOverride?: string, attachment?: { path: string; name: string; type: string; size: number }) {
    if (!supabase || !activeId || sending) return;
    const body = (bodyOverride ?? draft).trim();
    if (!body && !attachment) return;
    setSending(true);
    try {
      if (editing && !attachment) {
        const { data, error } = await supabase.rpc("edit_chat_message", { msg: editing.id, new_body: body });
        if (error) throw error;
        setMessages(prev => prev.map(m => m.id === editing.id ? (data as ChatMessage) : m));
        setEditing(null); setDraft(""); setEmojiOpen(false);
      } else {
        const { data, error } = await supabase.rpc("send_chat_message", {
          conv: activeId, msg_body: body, reply: replyTo?.id || null, is_forwarded: false,
          att_path: attachment?.path || null, att_name: attachment?.name || null,
          att_type: attachment?.type || null, att_size: attachment?.size || null,
        });
        if (error) throw error;
        const msg = data as ChatMessage;
        setMessages(prev => prev.some(m => m.id === msg.id) ? prev : [...prev, msg]);
        setLastMessages(prev => ({ ...prev, [activeId]: msg }));
        setDraft(""); setReplyTo(null); setEmojiOpen(false);
      }
    } catch (e) {
      notify(e instanceof Error && e.message.includes("rate") ? "Slow down a little — too many messages." : "Message could not be sent.");
    } finally { setSending(false); }
  }

  async function sendFile(file: File) {
    if (!supabase || !activeId) return;
    if (file.size > 10 * 1024 * 1024) { notify("Files up to 10 MB, please."); return; }
    const path = `${activeId}/${me}/${crypto.randomUUID()}-${file.name.replace(/[^\w.\- ]/g, "")}`;
    const { error } = await supabase.storage.from("chat-files").upload(path, file);
    if (error) { notify("File could not be sent."); return; }
    await send(draft.trim(), { path, name: file.name, type: file.type, size: file.size });
    void loadMessages(activeId);
  }

  async function toggleReaction(msg: ChatMessage, emoji: string) {
    if (!supabase || !me) return;
    const mine = reactions.some(r => r.message_id === msg.id && r.user_id === me && r.emoji === emoji);
    setMenuFor(null);
    await runOptimistic({
      apply: () => setReactions(prev => mine
        ? prev.filter(r => !(r.message_id === msg.id && r.user_id === me && r.emoji === emoji))
        : [...prev, { message_id: msg.id, user_id: me, emoji }]),
      request: () => mine
        ? supabase.from("chat_reactions").delete().eq("message_id", msg.id).eq("user_id", me).eq("emoji", emoji)
        : supabase.from("chat_reactions").insert({ message_id: msg.id, user_id: me, emoji }),
      rollback: () => setReactions(prev => mine
        ? [...prev, { message_id: msg.id, user_id: me, emoji }]
        : prev.filter(r => !(r.message_id === msg.id && r.user_id === me && r.emoji === emoji))),
      onError: () => notify("Reaction could not be saved."),
    });
  }

  async function toggleStar(msg: ChatMessage) {
    if (!supabase || !me) return;
    const wasStarred = starred.has(msg.id);
    setMenuFor(null);
    await runOptimistic({
      apply: () => setStarred(prev => { const n = new Set(prev); if (wasStarred) n.delete(msg.id); else n.add(msg.id); return n; }),
      request: () => wasStarred
        ? supabase.from("chat_starred").delete().eq("message_id", msg.id).eq("user_id", me)
        : supabase.from("chat_starred").insert({ message_id: msg.id, user_id: me }),
      rollback: () => setStarred(prev => { const n = new Set(prev); if (wasStarred) n.add(msg.id); else n.delete(msg.id); return n; }),
      onError: () => notify("Star could not be saved."),
    });
  }

  async function updateMyMember(conv: string, patch: Partial<ChatMember>) {
    if (!supabase || !me) return;
    const before = membersRef.current.find(m => m.conversation_id === conv && m.user_id === me);
    const previous: Partial<ChatMember> = {};
    for (const key of Object.keys(patch) as Array<keyof ChatMember>) {
      (previous as Record<string, unknown>)[key] = before?.[key];
    }
    await runOptimistic({
      apply: () => setMembers(prev => prev.map(m => m.conversation_id === conv && m.user_id === me ? { ...m, ...patch } : m)),
      request: () => supabase.from("chat_members").update(patch).eq("conversation_id", conv).eq("user_id", me),
      rollback: () => setMembers(prev => prev.map(m => m.conversation_id === conv && m.user_id === me ? { ...m, ...previous } : m)),
      // Draft saves stay silent; visible toggles report failure.
      onError: "draft" in patch ? undefined : () => notify("That change could not be saved."),
    });
  }

  async function deleteChat(conv: string) {
    if (!supabase || !me) return;
    if (!window.confirm("Delete this chat for you? The other person keeps their copy.")) return;
    const { data, error } = await supabase.from("chat_members").delete()
      .eq("conversation_id", conv).eq("user_id", me).select("conversation_id");
    if (error || !data?.length) { notify("Could not delete this chat yet."); return; }
    setMembers(prev => prev.filter(m => !(m.conversation_id === conv && m.user_id === me)));
    setConversations(prev => prev.filter(c => c.id !== conv));
    if (activeId === conv) setActiveId(null);
    notify("Chat deleted");
  }

  async function findPerson() {
    if (!supabase || !findQuery.trim()) return;
    setFound(null); setFindMsg("");
    const { data, error } = await supabase.rpc("find_chat_user", { query: findQuery.trim() });
    if (error || !data?.length) { setFindMsg("No one found. They may not be on PRYSM, or may have turned off being findable."); return; }
    setFound(data[0]);
  }

  async function startDirect(target: string) {
    if (!supabase || !me) return;
    const { data, error } = await supabase.rpc("start_direct_chat", { target });
    if (error) { notify("Chat could not be started."); return; }
    await loadAll(me);
    setNewOpen(false); setFound(null); setFindQuery("");
    setActiveId(data as string);
  }

  async function createGroup() {
    if (!supabase || !me || !groupTitle.trim()) return;
    const { data, error } = await supabase.rpc("create_group_chat", {
      title: groupTitle.trim(), member_ids: [...groupPick],
    });
    if (error) { notify("Group could not be created."); return; }
    await loadAll(me);
    setNewOpen(false); setGroupTitle(""); setGroupPick(new Set());
    setActiveId(data as string);
  }

  async function forwardTo(conv: string) {
    if (!supabase || !forwarding) return;
    // Attachments must live in the target chat's folder, so copy the file first.
    let attachmentPath = forwarding.attachment_path;
    if (attachmentPath && !attachmentPath.startsWith(`${conv}/`)) {
      const target = `${conv}/${crypto.randomUUID()}-${attachmentPath.split("/").pop()}`.slice(0, 512);
      const { error: copyError } = await supabase.storage.from("chat-files").copy(attachmentPath, target);
      if (copyError) { notify("Could not forward."); return; }
      attachmentPath = target;
    }
    const { error } = await supabase.rpc("send_chat_message", {
      conv, msg_body: forwarding.body, reply: null, is_forwarded: true,
      att_path: attachmentPath, att_name: forwarding.attachment_name,
      att_type: forwarding.attachment_type, att_size: forwarding.attachment_size,
    });
    if (error) { notify("Could not forward."); return; }
    setForwarding(null); notify("Forwarded.");
    if (me) void loadAll(me);
  }

  async function showHistory(msg: ChatMessage) {
    if (!supabase) return;
    const { data } = await supabase.from("chat_message_edits").select("body,edited_at")
      .eq("message_id", msg.id).order("edited_at", { ascending: true });
    setHistory({ message: msg, edits: (data || []) as { body: string; edited_at: string }[] });
    setMenuFor(null);
  }

  async function blockOther() {
    if (!supabase || !me || !active) return;
    const other = membersOf(active.id).find(m => m.user_id !== me);
    if (!other) return;
    const wasBlocked = blocked.has(other.user_id);
    closeHeaderMenu();
    const ok = await runOptimistic({
      apply: () => setBlocked(prev => { const n = new Set(prev); if (wasBlocked) n.delete(other.user_id); else n.add(other.user_id); return n; }),
      request: () => wasBlocked
        ? supabase.from("chat_blocks").delete().eq("blocker_id", me).eq("blocked_id", other.user_id)
        : supabase.from("chat_blocks").insert({ blocker_id: me, blocked_id: other.user_id }),
      rollback: () => setBlocked(prev => { const n = new Set(prev); if (wasBlocked) n.add(other.user_id); else n.delete(other.user_id); return n; }),
      onError: () => notify("That change could not be saved."),
    });
    if (ok) notify(wasBlocked ? "Unblocked." : "Blocked. They can no longer message you.");
  }

  function onDraftChange(value: string) {
    setDraft(value);
    if (typingChannel.current && me) {
      void typingChannel.current.send({
        type: "broadcast", event: "typing",
        payload: { user_id: me, name: myProfile?.display_name || accountName },
      });
    }
    if (draftTimer.current) clearTimeout(draftTimer.current);
    const conv = activeId;
    draftTimer.current = setTimeout(() => { if (conv) void updateMyMember(conv, { draft: value }); }, 600);
  }

  if (setupNeeded) {
    return (
      <section className="surface chat-setup">
        <MessageCircle size={28} />
        <h3>Chat is almost ready</h3>
        <p>One small setup step is left on the server. Once it is done, your conversations will appear here.</p>
      </section>
    );
  }
  if (loading) return <section className="surface chat-setup"><p>Loading your conversations…</p></section>;

  const starredMessages = messages.filter(m => starred.has(m.id));

  return (
    <div className={`chat-shell ${active ? "chat-open" : ""}`}
      style={{ "--chat-list-w": `${listWidth}px` } as React.CSSProperties}>
      <aside className="chat-list surface">
        <div className="chat-list-head">
          <h3>Chat</h3>
          <button className="icon-quiet" aria-label="New chat" onClick={() => setNewOpen(true)}><Plus size={18} /></button>
        </div>
        <label className="chat-search"><Search size={15} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search chats" aria-label="Search chats" />
        </label>
        <div className="chat-filters" role="tablist" aria-label="Chat filter">
          {(["all", "archived", "starred"] as Filter[]).map(f => (
            <button key={f} role="tab" aria-selected={filter === f}
              className={filter === f ? "is-active" : ""} onClick={() => setFilter(f)}>
              {f === "all" ? "All" : f === "archived" ? "Archived" : "Starred"}
            </button>
          ))}
        </div>
        <div className="chat-rows">
          {filter === "all" && conversations.some(c => myMember(c.id)?.archived) && (
            <button className="chat-archived-row" onClick={() => setFilter("archived")}>
              <span className="chat-archived-icon"><Archive size={17} /></span>
              <span className="chat-archived-label">Archived</span>
              <span className="chat-archived-count">{conversations.filter(c => myMember(c.id)?.archived).length}</span>
            </button>
          )}
          {filter === "starred" ? (
            starredMessages.length ? starredMessages.map(m => (
              <button key={m.id} className="chat-row" onClick={() => setActiveId(m.conversation_id)}>
                <span className="chat-avatar"><Star size={15} /></span>
                <span className="chat-row-main"><b>{nameOf(m.sender_id)}</b><small>{m.body || m.attachment_name || "Attachment"}</small></span>
                <time>{chatTime(m.created_at)}</time>
              </button>
            )) : <p className="chat-empty">Star a message and it will wait for you here.</p>
          ) : visibleConversations.length ? visibleConversations.map(conv => {
            const last = lastMessages[conv.id]; const mine = myMember(conv.id);
            return (
              <div key={conv.id} className={`chat-row-wrap ${activeId === conv.id ? "is-active" : ""} ${rowMenuFor === conv.id ? "is-menu-open" : ""}`}>
                <button className="chat-row" onClick={() => setActiveId(conv.id)}>
                  <span className="chat-avatar">{conv.kind === "group" ? <Users size={16} /> : titleOf(conv).slice(0, 1).toUpperCase()}</span>
                  <span className="chat-row-main">
                    <b><span className="chat-row-name">{titleOf(conv)}</span>
                      {mine?.pinned ? <span className="chat-state-chip" title="Pinned"><Pin size={11} /> Pinned</span> : null}
                      {mine?.muted ? <span className="chat-state-chip" title="Muted"><VolumeX size={11} /> Muted</span> : null}
                    </b>
                    <small>{mine?.draft ? <em>Draft: {mine.draft}</em>
                      : last ? (last.body || last.attachment_name || "Attachment")
                      : "Say hello"}</small>
                  </span>
                </button>
                <span className="chat-row-side">
                  <span className="chat-row-timewrap">
                    <time>{chatTime(conv.last_message_at)}</time>
                    <button className="chat-row-dots" aria-label="Chat options" aria-haspopup="menu"
                      aria-expanded={rowMenuFor === conv.id}
                      onClick={e => toggleRowMenu(e, conv.id)}>
                      <MoreVertical size={16} />
                    </button>
                  </span>
                  {unreadOf(conv) ? <i className="chat-unread" aria-label="Unread">1</i> : null}
                </span>
                  {rowMenuFor === conv.id && rowMenuAnchor && (
                      <AnchoredMenu anchor={rowMenuAnchor} onClose={closeRowMenu} className="chat-row-menu">
                        <button role="menuitem" onClick={() => { void updateMyMember(conv.id, { pinned: !mine?.pinned }); closeRowMenu(); }}>
                          <Pin size={14} /> {mine?.pinned ? "Unpin chat" : "Pin chat"}
                        </button>
                        <button role="menuitem" onClick={() => { void updateMyMember(conv.id, { muted: !mine?.muted }); closeRowMenu(); }}>
                          <VolumeX size={14} /> {mine?.muted ? "Unmute" : "Mute"}
                        </button>
                        <button role="menuitem" onClick={() => { void updateMyMember(conv.id, { archived: !mine?.archived }); closeRowMenu(); }}>
                          <Archive size={14} /> {mine?.archived ? "Unarchive" : "Archive"}
                        </button>
                        <button role="menuitem" onClick={() => { void updateMyMember(conv.id, { last_read_at: null }); closeRowMenu(); }}>
                          <MessageCircle size={14} /> Mark as unread
                        </button>
                        {last && (
                          <button role="menuitem" onClick={() => { void toggleStar(last); closeRowMenu(); }}>
                            <Star size={14} /> {starred.has(last.id) ? "Unstar last message" : "Star last message"}
                          </button>
                        )}
                        <button role="menuitem" className="is-danger" onClick={() => { closeRowMenu(); void deleteChat(conv.id); }}>
                          <Trash2 size={14} /> Delete chat
                        </button>
                      </AnchoredMenu>
                  )}
              </div>
            );
          }) : filter === "all" && conversations.some(c => myMember(c.id)?.archived) ? (
            <p className="chat-empty">Everything else is archived. Tap Archived above to see it.</p>
          ) : (
            <p className="chat-empty">{filter === "archived" ? "Nothing archived." : "No conversations yet. Start one with the + above."}</p>
          )}
        </div>
      </aside>

      <div className="chat-divider" role="separator" aria-orientation="vertical"
        aria-label="Drag to resize chat list" title="Drag to resize"
        onPointerDown={startResize}
        onDoubleClick={() => { setListWidth(340); window.localStorage.setItem("prysm-chat-list-width", "340"); }} />
      <section className="chat-thread surface">
        {!active ? (
          <div className="chat-thread-empty">
            <MessageCircle size={30} />
            <h3>Your people, quietly</h3>
            <p>Pick a conversation, or start a new one. No exploring, no suggestions — just the people you choose.</p>
          </div>
        ) : (
          <>
            <header className="chat-thread-head">
              <button className="icon-quiet chat-back" aria-label="Back to chats" onClick={() => setActiveId(null)}><ArrowLeft size={18} /></button>
              <span className="chat-avatar">{active.kind === "group" ? <Users size={16} /> : titleOf(active).slice(0, 1).toUpperCase()}</span>
              <div className="chat-thread-title">
                <b>{titleOf(active)}</b>
                <small>{typingName ? `${typingName} is typing…`
                  : active.kind === "group" ? `${membersOf(active.id).length} people` : "Private conversation"}</small>
              </div>
              <div className="chat-menu-wrap">
                <button className="icon-quiet" aria-label="Conversation options" aria-haspopup="menu" aria-expanded={headerMenu} onClick={toggleHeaderMenu}><MoreVertical size={18} /></button>
                {headerMenu && headerMenuAnchor && (
                  <AnchoredMenu anchor={headerMenuAnchor} onClose={closeHeaderMenu}>
                    <button onClick={() => { void updateMyMember(active.id, { muted: !myMember(active.id)?.muted }); closeHeaderMenu(); }}>
                      <VolumeX size={14} /> {myMember(active.id)?.muted ? "Unmute" : "Mute"}
                    </button>
                    <button onClick={() => { void updateMyMember(active.id, { archived: true }); closeHeaderMenu(); setActiveId(null); }}>
                      <Archive size={14} /> Archive
                    </button>
                    {active.kind === "direct" && (
                      <button onClick={() => { closeHeaderMenu(); void blockOther(); }}>
                        <Ban size={14} /> {blocked.has(membersOf(active.id).find(m => m.user_id !== me)?.user_id || "") ? "Unblock" : "Block"}
                      </button>
                    )}
                  </AnchoredMenu>
                )}
              </div>
            </header>

            <div className="chat-messages" ref={scrollRef}>
              {messages.filter(m => !m.deleted_at).map((msg, idx, visible) => {
                const day = msg.created_at.slice(0, 10);
                const showDay = idx === 0 || visible[idx - 1].created_at.slice(0, 10) !== day;
                const today = new Date().toISOString().slice(0, 10);
                const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
                const dayLabel = day === today ? "Today" : day === yesterday ? "Yesterday"
                  : new Date(msg.created_at).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
                const mine = msg.sender_id === me;
                const quoted = msg.reply_to ? messages.find(m => m.id === msg.reply_to) : null;
                const msgReactions = reactions.filter(r => r.message_id === msg.id);
                const grouped = EMOJIS.map(e => ({ e, n: msgReactions.filter(r => r.emoji === e).length })).filter(x => x.n > 0);
                return (
                  <div key={msg.id} style={{ display: "contents" }}>
                  {showDay && <div className="chat-date-pill"><span>{dayLabel}</span></div>}
                  <div className={`chat-msg ${mine ? "is-mine" : ""} ${menuFor === msg.id || menuFor === msg.id + "-more" ? "is-menu-open" : ""}`}>
                    {!mine && active.kind === "group" && <small className="chat-sender">{nameOf(msg.sender_id)}</small>}
                    <div className="chat-bubble">
                      {msg.forwarded && !msg.deleted_at && <small className="chat-forwarded">Forwarded</small>}
                      {quoted && !quoted.deleted_at && <blockquote>{quoted.body || quoted.attachment_name}</blockquote>}
                      {(
                        <>
                          {msg.attachment_path && attachmentUrls[msg.id] && (
                            msg.attachment_type?.startsWith("image/")
                              ? <a href={attachmentUrls[msg.id]} target="_blank" rel="noreferrer">{/* Private signed URL: plain img keeps it out of the shared optimizer cache. */}
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img className="chat-photo" src={attachmentUrls[msg.id]} alt={msg.attachment_name || "Photo"} width={280} height={210} loading="lazy" decoding="async" /></a>
                              : <a className="chat-file" href={attachmentUrls[msg.id]} target="_blank" rel="noreferrer"><FileText size={16} /> {msg.attachment_name || "File"}</a>
                          )}
                          {msg.body ? <Markdown text={msg.body} /> : null}
                        </>
                      )}
                      <span className="chat-meta">
                        {chatTime(msg.created_at)}
                        {msg.edited_at && !msg.deleted_at ? <button className="chat-edited" onClick={() => void showHistory(msg)}>edited</button> : null}
                        {mine && !msg.deleted_at ? (seenState(msg) === "seen"
                          ? <span className="chat-seen"><CheckCheck size={13} /> Seen</span>
                          : <span><Check size={13} /> Delivered</span>) : null}
                        {starred.has(msg.id) ? <Star size={11} /> : null}
                      </span>
                      {grouped.length > 0 && (
                        <span className="chat-reactions">
                          {grouped.map(({ e, n }) => (
                            <button key={e} onClick={() => void toggleReaction(msg, e)}>{e}{n > 1 ? ` ${n}` : ""}</button>
                          ))}
                        </span>
                      )}
                    </div>
                    {!msg.deleted_at && (
                      <div className="chat-msg-actions">
                        <button aria-label="React" aria-haspopup="menu" aria-expanded={menuFor === msg.id} onClick={e => toggleMsgMenu(e, msg.id)}>☺</button>
                        <button aria-label="Reply" onClick={() => { setReplyTo(msg); setEditing(null); }}><CornerUpLeft size={13} /></button>
                        <button aria-label="More message options" aria-haspopup="menu" aria-expanded={menuFor === msg.id + "-more"}
                          onClick={e => toggleMsgMenu(e, msg.id + "-more")}><MoreHorizontal size={13} /></button>
                        {menuFor === msg.id && msgMenuAnchor && (
                          <AnchoredMenu anchor={msgMenuAnchor} align={mine ? "right" : "left"} above
                            onClose={closeMsgMenu} className="chat-emoji-menu">
                            <span className="chat-emoji-row">
                              {EMOJIS.map(e => <button key={e} onClick={() => void toggleReaction(msg, e)}>{e}</button>)}
                            </span>
                          </AnchoredMenu>
                        )}
                        {menuFor === msg.id + "-more" && msgMenuAnchor && (
                          <AnchoredMenu anchor={msgMenuAnchor} align={mine ? "right" : "left"}
                            onClose={closeMsgMenu} className="chat-msg-menu">
                            <button onClick={() => { closeMsgMenu(); void toggleStar(msg); }}><Star size={13} /> {starred.has(msg.id) ? "Unstar" : "Star"}</button>
                            <button onClick={() => { setForwarding(msg); closeMsgMenu(); }}><Forward size={13} /> Forward</button>
                            {mine && <button onClick={() => { setEditing(msg); setDraft(msg.body); setReplyTo(null); closeMsgMenu(); }}><Pencil size={13} /> Edit</button>}
                            {msg.edited_at && <button onClick={() => { closeMsgMenu(); void showHistory(msg); }}>Edit history</button>}
                            {mine && <button onClick={async () => {
                              // Delete the message first so a failure never leaves a broken attachment.
                              const result = await supabase?.rpc("delete_chat_message", { msg: msg.id });
                              if (result?.error) { notify("Message could not be deleted."); closeMsgMenu(); return; }
                              if (msg.attachment_path) await supabase?.storage.from("chat-files").remove([msg.attachment_path]);
                              setMessages(prev => prev.filter(m => m.id !== msg.id));
                              closeMsgMenu();
                              if (me) void loadAll(me);
                            }}><Trash2 size={13} /> Delete</button>}
                          </AnchoredMenu>
                        )}
                      </div>
                    )}
                  </div>
                  </div>
                );
              })}
              {messages.length === 0 && <p className="chat-empty">No messages yet. Say hello.</p>}
              {typingName && <p className="chat-typing">{typingName} is typing…</p>}
            </div>

            {(replyTo || editing) && (
              <div className="chat-composer-note">
                <span>{editing ? "Editing message" : `Replying to ${nameOf(replyTo!.sender_id)}: ${replyTo!.body.slice(0, 60)}`}</span>
                <button aria-label="Cancel" onClick={() => { setReplyTo(null); setEditing(null); if (editing) setDraft(""); }}><X size={14} /></button>
              </div>
            )}
            {emojiOpen && (
              <div className="chat-emoji-picker" role="dialog" aria-label="Emoji picker">
                <div className="chat-emoji-search">
                  <Search size={14} />
                  <input value={emojiQuery} onChange={e => setEmojiQuery(e.target.value)}
                    placeholder="Search emoji groups — smileys, food, travel…"
                    aria-label="Search emoji groups"
                    onKeyDown={e => { if (e.key === "Escape") setEmojiOpen(false); }} />
                  <button type="button" aria-label="Close emoji picker" onClick={() => setEmojiOpen(false)}><X size={15} /></button>
                </div>
                <div className="chat-emoji-scroll">
                  {EMOJI_GROUPS.filter(g => !emojiQuery.trim() || g.label.toLowerCase().includes(emojiQuery.trim().toLowerCase())).map(g => (
                    <div key={g.label} className="chat-emoji-group">
                      <small>{g.label}</small>
                      <div className="chat-emoji-grid">
                        {g.emojis.split(" ").filter(Boolean).map((e, i) => (
                          <button key={g.label + i} type="button" aria-label={`Add ${e}`}
                            onClick={() => onDraftChange(draft + e)}>{e}</button>
                        ))}
                      </div>
                    </div>
                  ))}
                  {EMOJI_GROUPS.every(g => emojiQuery.trim() && !g.label.toLowerCase().includes(emojiQuery.trim().toLowerCase())) && (
                    <p className="chat-empty">No emoji group matches. Try smileys, food or travel.</p>
                  )}
                </div>
              </div>
            )}
            <form className="chat-composer" onSubmit={e => { e.preventDefault(); void send(); }}>
              <button type="button" className="icon-quiet" aria-label="Emoji" aria-expanded={emojiOpen}
                onClick={() => setEmojiOpen(v => !v)}><span className="chat-emoji-btn">☺</span></button>
              <button type="button" className="icon-quiet" aria-label="Attach photo or file" onClick={() => fileRef.current?.click()}>
                <Plus size={19} />
              </button>
              <input ref={fileRef} type="file" hidden aria-label="Choose a photo or file"
                onChange={e => { const f = e.target.files?.[0]; if (f) void sendFile(f); e.target.value = ""; }} />
              <textarea value={draft} rows={1} placeholder="Message" aria-label="Message"
                onChange={e => onDraftChange(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }} />
              <button type="submit" className="chat-send" aria-label="Send message" disabled={sending || !draft.trim()}>
                <Send size={17} />
              </button>
            </form>
          </>
        )}
      </section>

      {newOpen && (
        <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget) setNewOpen(false); }}>
          <div className="dialog chat-dialog" role="dialog" aria-modal="true" aria-label="New chat">
            <div className="dialog-head"><h3>New chat</h3>
              <button className="icon-quiet" aria-label="Close" onClick={() => setNewOpen(false)}><X size={17} /></button></div>
            {friends.length > 0 && (
              <>
                <label>Your friends
                  <input placeholder="Search your friends" aria-label="Search your friends"
                    onChange={e => setSearch(e.target.value)} value={search} />
                </label>
                <div className="chat-pick-list">
                  {friends.filter(f => f.name.toLowerCase().includes(search.toLowerCase())).map(f => (
                    <button key={f.id} onClick={() => void startDirect(f.id)}>
                      <span className="chat-avatar">{f.name.slice(0, 1).toUpperCase()}</span>{f.name}
                    </button>
                  ))}
                </div>
              </>
            )}
            <label>Add by email or phone
              <span className="chat-find-row">
                <input value={findQuery} onChange={e => setFindQuery(e.target.value)}
                  placeholder="Email ID or phone number" aria-label="Email ID or phone number"
                  onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void findPerson(); } }} />
                <button type="button" className="primary-button" onClick={() => void findPerson()}>Find</button>
              </span>
            </label>
            <small className="chat-privacy-note">Exact match only. People are findable this way unless they turned it off in Settings. Their email and number are never shown.</small>
            {findMsg && <p className="chat-find-msg">{findMsg}</p>}
            {found && (
              <div className="chat-found">
                <span className="chat-avatar">{found.display_name.slice(0, 1).toUpperCase()}</span>
                <b>{found.display_name}</b>
                <button className="primary-button" onClick={() => void startDirect(found.user_id)}>Add friend</button>
              </div>
            )}
            <hr />
            <label>New group
              <input value={groupTitle} onChange={e => setGroupTitle(e.target.value)} placeholder="Group name" aria-label="Group name" />
            </label>
            <div className="chat-pick-list">
              {friends.map(f => (
                <label key={f.id} className={`chat-pick-check ${groupPick.has(f.id) ? "is-picked" : ""}`}>
                  <span className="chat-avatar">{f.name.slice(0, 1).toUpperCase()}</span>
                  <span className="chat-pick-name">{f.name}</span>
                  <input type="checkbox" className="chat-check" aria-label={`Add ${f.name} to group`}
                    checked={groupPick.has(f.id)} onChange={e => {
                    setGroupPick(prev => { const n = new Set(prev); if (e.target.checked) n.add(f.id); else n.delete(f.id); return n; });
                  }} />
                </label>
              ))}
              {friends.length === 0 && <small>Add a friend first, then you can make a group together.</small>}
            </div>
            <div className="dialog-actions">
              <button className="outline-button" onClick={() => setNewOpen(false)}>Cancel</button>
              <button className="primary-button" disabled={!groupTitle.trim()} onClick={() => void createGroup()}>Create group</button>
            </div>
          </div>
        </div>
      )}

      {forwarding && (
        <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget) setForwarding(null); }}>
          <div className="dialog chat-dialog" role="dialog" aria-modal="true" aria-label="Forward message">
            <div className="dialog-head"><h3>Forward to</h3>
              <button className="icon-quiet" aria-label="Close" onClick={() => setForwarding(null)}><X size={17} /></button></div>
            <div className="chat-pick-list">
              {conversations.filter(c => !myMember(c.id)?.archived).map(c => (
                <button key={c.id} onClick={() => void forwardTo(c.id)}>
                  <span className="chat-avatar">{c.kind === "group" ? <Users size={15} /> : titleOf(c).slice(0, 1).toUpperCase()}</span>
                  {titleOf(c)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {history && (
        <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget) setHistory(null); }}>
          <div className="dialog chat-dialog" role="dialog" aria-modal="true" aria-label="Edit history">
            <div className="dialog-head"><h3>Edit history</h3>
              <button className="icon-quiet" aria-label="Close" onClick={() => setHistory(null)}><X size={17} /></button></div>
            {history.edits.map((e, i) => (
              <p key={i} className="chat-history-row"><small>{chatTime(e.edited_at)}</small>{e.body}</p>
            ))}
            <p className="chat-history-row"><small>Now</small>{history.message.body}</p>
          </div>
        </div>
      )}
    </div>
  );
}
