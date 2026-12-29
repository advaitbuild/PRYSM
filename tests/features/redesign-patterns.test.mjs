import test from "node:test"; import assert from "node:assert/strict";
import { parseCommand } from "../../lib/command-palette.ts";
test("NL Hinglish task with time",()=>{const c=parseCommand("kal 5 baje dealer ko call");assert.equal(c.kind,"task");assert.equal(c.title,"Dealer call");assert.equal(c.dueOffsetDays,1);assert.equal(c.dueTime,"17:00");assert.match(c.label,/Tomorrow/);});
test("NL English task",()=>{const c=parseCommand("tomorrow 5pm dealer call");assert.equal(c.title,"Dealer call");assert.equal(c.dueTime,"17:00");});
test("plain search not hijacked",()=>{assert.equal(parseCommand("dealer"),null);});
