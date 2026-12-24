import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runOptimistic } from "../../lib/optimistic.ts";
import { trackThumbnail } from "../../lib/music.ts";

const read = (path) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");

test("music thumbnails use next/image sized, lazy, AVIF/WebP host", () => {
  const music = read("components/music-player.tsx");
  assert.match(music, /import Image from "next\/image"/);
  assert.doesNotMatch(music, /<img/);
  for (const dims of [/width=\{52\} height=\{32\} sizes="52px" loading="lazy"/,
    /width=\{64\} height=\{40\} sizes="64px" loading="lazy"/,
    /width=\{72\} height=\{44\} sizes="72px" loading="lazy"/]) assert.match(music, dims);
  const config = read("next.config.ts");
  assert.match(config, /formats: \["image\/avif", "image\/webp"\]/);
  assert.match(config, /hostname: "i\.ytimg\.com"/);
  assert.equal(
    trackThumbnail({ videoId: "abcdefghijk", title: "t", channel: "", thumbnail: "https://example.com/big.jpg" }),
    "https://i.ytimg.com/vi/abcdefghijk/mqdefault.jpg");
});

test("chat photo lazy with reserved box; Drive main image priority", () => {
  const chat = read("components/chat-view.tsx");
  assert.match(chat, /className="chat-photo"[^>]*width=\{280\} height=\{210\} loading="lazy"/);
  assert.match(read("app/styles/chat.css"), /\.chat-photo\{[^}]*aspect-ratio:4\/3/);
  const gcc = read("components/google-command-centre.tsx");
  assert.match(gcc, /width=\{640\} height=\{360\} sizes="[^"]+" priority/);
});

test("runOptimistic applies first, keeps on success", async () => {
  const order = [];
  const ok = await runOptimistic({
    apply: () => order.push("apply"),
    request: async () => { order.push("request"); return { error: null }; },
    rollback: () => order.push("rollback"),
  });
  assert.equal(ok, true);
  assert.deepEqual(order, ["apply", "request"]);
});

test("runOptimistic rolls back and reports on error result or throw", async () => {
  for (const request of [async () => ({ error: new Error("no") }), async () => { throw new Error("no"); }]) {
    const order = [];
    const ok = await runOptimistic({
      apply: () => order.push("apply"), request,
      rollback: () => order.push("rollback"), onError: () => order.push("error"),
    });
    assert.equal(ok, false);
    assert.deepEqual(order, ["apply", "rollback", "error"]);
  }
});

test("low-risk chat/settings actions are optimistic; deletions are not", () => {
  const chat = read("components/chat-view.tsx");
  for (const fn of ["toggleReaction", "toggleStar", "updateMyMember", "markRead", "blockOther"]) {
    const body = chat.slice(chat.indexOf(fn), chat.indexOf(fn) + 1600);
    assert.match(body, /runOptimistic/, fn);
  }
  const del = chat.slice(chat.indexOf("async function deleteChat"), chat.indexOf("async function deleteChat") + 700);
  assert.doesNotMatch(del, /runOptimistic/);
  assert.match(read("components/chat-settings.tsx"), /runOptimistic/);
});
