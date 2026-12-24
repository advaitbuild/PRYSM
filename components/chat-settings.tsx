"use client";

import { useEffect, useMemo, useState } from "react";
import { MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { normalizePhone, type ChatProfile } from "@/lib/chat";
import { runOptimistic } from "@/lib/optimistic";

export function ChatSettings() {
  const supabase = useMemo(() => { try { return createClient(); } catch { return null; } }, []);
  const [profile, setProfile] = useState<ChatProfile | null>(null);
  const [phone, setPhone] = useState("");
  const [ready, setReady] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!supabase) return;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data, error } = await supabase.from("chat_profiles").select("*").eq("user_id", user.id).maybeSingle();
      if (error) return;
      if (data) {
        setProfile(data as ChatProfile);
      } else {
        const { data: created } = await supabase.from("chat_profiles").insert({
          user_id: user.id, display_name: "PRYSM user", findable: true,
        }).select("*").single();
        if (created) setProfile(created as ChatProfile);
      }
      // Email/phone live in the private own-only chat_contacts table;
      // the server forces the email from the auth account.
      const { data: contact } = await supabase.from("chat_contacts")
        .select("phone_e164").eq("user_id", user.id).maybeSingle();
      if (contact) setPhone(contact.phone_e164 || "");
      else await supabase.from("chat_contacts").insert({ user_id: user.id });
      setReady(true);
    })();
  }, [supabase]);

  async function save(patch: Partial<ChatProfile>) {
    if (!supabase || !profile) return;
    const previous = profile;
    const ok = await runOptimistic({
      apply: () => setProfile({ ...previous, ...patch }),
      request: () => supabase.from("chat_profiles").update(patch).eq("user_id", previous.user_id),
      rollback: () => setProfile(previous),
    });
    setNote(ok ? "Saved." : "Could not save. Please try again.");
  }

  if (!ready || !profile) {
    return (
      <section className="settings-card chat-settings-card">
        <div className="chat-settings-head">
          <div className="settings-icon"><MessageCircle size={19} /></div>
          <div><b>Chat privacy</b>
          <p>Chat privacy and quiet hours will appear here once Chat setup is complete.</p></div>
        </div>
      </section>
    );
  }

  const toggle = (label: string, detail: string, value: boolean, onChange: (v: boolean) => void) => (
    <label className="chat-setting-row">
      <span><b>{label}</b><small>{detail}</small></span>
      <input type="checkbox" role="switch" aria-label={label} checked={value}
        onChange={e => onChange(e.target.checked)} />
    </label>
  );

  return (
    <section className="settings-card chat-settings-card">
      <div className="chat-settings-head">
        <div className="settings-icon"><MessageCircle size={19} /></div>
        <div><b>Chat privacy</b>
        <p>Private by design. Change only what you want — everything saves instantly.</p></div>
      </div>
      {toggle("Let people find me", "On from the start, by exact email or phone only. Turn it off and nobody can find you this way.",
        profile.findable, v => void save({ findable: v, findable_chosen: true }))}
      {toggle("Read receipts", "When off, others see delivered — never seen.",
        profile.read_receipts, v => void save({ read_receipts: v }))}
      {toggle("Quiet hours", "Chat stays silent in your set hours. No buzzing at night.",
        profile.quiet_enabled, v => void save({ quiet_enabled: v }))}
      {profile.quiet_enabled && (
        <div className="chat-setting-times">
          <label>From <input type="time" value={profile.quiet_start.slice(0, 5)}
            onChange={e => void save({ quiet_start: e.target.value })} /></label>
          <label>To <input type="time" value={profile.quiet_end.slice(0, 5)}
            onChange={e => void save({ quiet_end: e.target.value })} /></label>
        </div>
      )}
      <label className="chat-setting-phone">Your phone number
        <span>
          <input value={phone} onChange={e => setPhone(e.target.value)} placeholder="+91 …"
            aria-label="Your phone number" inputMode="tel" />
          <button type="button" className="outline-button"
            onClick={async () => {
              if (!supabase || !profile) return;
              const { error } = await supabase.from("chat_contacts")
                .upsert({ user_id: profile.user_id, phone_e164: phone.trim() ? normalizePhone(phone) : null });
              setNote(error ? "Could not save. Please try again." : "Saved.");
            }}>Save</button>
        </span>
        <small>Only used so people who already know it can find you, and only while “Let people find me” is on. It is never shown.</small>
      </label>
      <p className="chat-privacy-note">Always private: no online, no last-seen, no exploring, no suggestions. Your email and number are never shown.</p>
      {note && <p className="chat-settings-note" role="status">{note}</p>}
    </section>
  );
}
