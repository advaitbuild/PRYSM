import { test } from "node:test";
import assert from "node:assert/strict";
import { addDaysToDateKey, advanceRecurringDate } from "../../lib/finance/recurring.ts";
import { validateWorkspaceBackup } from "../../lib/backup-validation.ts";

const baseWorkspace = () => ({
  tasks: [], projects: [], notes: [], expenses: [], focusSessions: [], monthlyBudget: 20000,
});

test("monthly recurrence preserves the intended month-end day", () => {
  assert.equal(advanceRecurringDate("2026-01-31", "monthly", "2026-02-28", 31), "2026-03-31");
});

test("yearly recurrence handles leap-day schedules", () => {
  assert.equal(advanceRecurringDate("2028-02-29", "yearly", "2029-02-28", 29), "2030-02-28");
});

test("weekly recurrence catches up past overdue cycles", () => {
  assert.equal(advanceRecurringDate("2026-01-01", "weekly", "2026-01-20"), "2026-01-22");
});

test("date arithmetic advances calendar days across month and year boundaries", () => {
  assert.equal(addDaysToDateKey("2026-12-31", 1), "2027-01-01");
  assert.equal(addDaysToDateKey("2026-02-31", 1), "2026-02-31");
});

test("older backups default new feature collections safely", () => {
  const result = validateWorkspaceBackup(baseWorkspace());
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.workspace.goals, []);
    assert.deepEqual(result.workspace.habits, []);
    assert.deepEqual(result.workspace.categoryBudgets, {});
    assert.deepEqual(result.workspace.recurringExpenses, []);
  }
});

test("valid new feature data passes backup validation", () => {
  const workspace = {
    ...baseWorkspace(),
    goals: [{ id: "goal-1", title: "Read", target: 10, current: 3, unit: "pages", createdAt: "2026-12-01", month: "2026-12" }],
    habits: [{ id: "habit-1", title: "Walk", completedDates: ["2026-12-17"] }],
    categoryBudgets: { Food: 5000 },
    recurringExpenses: [{ id: "rec-1", title: "Rent", category: "Bills", amount: 10000, frequency: "monthly", nextDate: "2026-12-31", dayOfMonth: 31, active: true }],
  };
  assert.equal(validateWorkspaceBackup(workspace).ok, true);
});

test("malformed goals, habits, budgets and recurring entries are rejected", () => {
  const invalid = [
    { ...baseWorkspace(), goals: [{ id: "g", title: "Goal", target: -1, current: 0, unit: "times", createdAt: "2026-12-01" }] },
    { ...baseWorkspace(), habits: [{ id: "h", title: "Habit", completedDates: ["not-a-date"] }] },
    { ...baseWorkspace(), categoryBudgets: { Food: Number.NaN } },
    { ...baseWorkspace(), recurringExpenses: [{ id: "r", title: "Rent", category: "Bills", amount: 100, frequency: "daily", nextDate: "2026-12-01", active: true }] },
  ];
  for (const workspace of invalid) assert.equal(validateWorkspaceBackup(workspace).ok, false);
});

import { buildExpensesCsv } from "../../lib/finance/csv.ts";

test("finance CSV quotes cells and neutralizes spreadsheet formulas", () => {
  const csv = buildExpensesCsv([{
    date: "2026-12-18",
    title: '=HYPERLINK("https://bad.example","click")',
    category: "Food, dining",
    amount: 125.5,
    paymentMethod: 'UPI "personal"',
  }]);
  assert.ok(csv.startsWith("\uFEFF\"Date\""));
  assert.ok(csv.includes("'=HYPERLINK(\"\"https://bad.example\"\",\"\"click\"\")"));
  assert.ok(csv.includes("\"Food, dining\""));
  assert.ok(csv.includes("\"UPI \"\"personal\"\"\""));
  assert.ok(csv.includes("\r\n"));
});

test("water intake data is preserved and validated in backups", () => {
  const workspace = { ...baseWorkspace(), waterTargetMl: 3000, waterEntries: [
    { id: "water-1", date: "2026-12-18", amountMl: 250, createdAt: "2026-12-18T08:00:00.000Z" },
  ] };
  const result = validateWorkspaceBackup(workspace);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.workspace.waterTargetMl, 3000);
    assert.equal(result.workspace.waterEntries.length, 1);
  }
});

test("older backups receive safe defaults for water tracking", () => {
  const result = validateWorkspaceBackup(baseWorkspace());
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.workspace.waterTargetMl, 3000);
    assert.deepEqual(result.workspace.waterEntries, []);
  }
});

test("invalid water targets and entries are rejected", () => {
  assert.equal(validateWorkspaceBackup({ ...baseWorkspace(), waterTargetMl: 0 }).ok, false);
  assert.equal(validateWorkspaceBackup({ ...baseWorkspace(), waterEntries: [{ id: "x", date: "bad", amountMl: -1, createdAt: "bad" }] }).ok, false);
});


test("task reminder offsets accept only five-to-thirty-minute choices", () => {
  const valid = [5, 10, 15, 20, 25, 30];
  for (const reminderMinutes of valid) {
    const result = validateWorkspaceBackup({
      ...baseWorkspace(),
      tasks: [{ id: "task-1", title: "Review", area: "Work", due: "2026-12-19", dueTime: "14:00", reminderMinutes, done: false }],
    });
    assert.equal(result.ok, true);
  }
  const invalid = validateWorkspaceBackup({
    ...baseWorkspace(),
    tasks: [{ id: "task-1", title: "Review", area: "Work", due: "2026-12-19", dueTime: "14:00", reminderMinutes: 45, done: false }],
  });
  assert.equal(invalid.ok, false);
});

test("task reminder backup fields remain optional for older workspaces", () => {
  const result = validateWorkspaceBackup({ ...baseWorkspace(), tasks: [{ id: "old-task", title: "Legacy task", due: "Today" }] });
  assert.equal(result.ok, true);
});

test("older backups receive safe defaults for Kanban and time blocking", () => {
  const result = validateWorkspaceBackup(baseWorkspace());
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.workspace.kanbanColumns, ["To Do", "In Progress", "On Hold", "Completed"]);
    assert.deepEqual(result.workspace.timeBlocks, []);
  }
});

test("Kanban custom columns and task status are validated and preserved", () => {
  const workspace = {
    ...baseWorkspace(),
    kanbanColumns: ["To Do", "In Progress", "Review", "Completed"],
    tasks: [{ id: "task-1", title: "Build board", status: "Review", done: false, createdAt: "2026-12-18T08:00:00.000Z" }],
  };
  const result = validateWorkspaceBackup(workspace);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.workspace.kanbanColumns, workspace.kanbanColumns);
    assert.equal(result.workspace.tasks[0].status, "Review");
  }
  assert.equal(validateWorkspaceBackup({ ...baseWorkspace(), kanbanColumns: ["To Do", "To Do", "Completed"] }).ok, false);
  assert.equal(validateWorkspaceBackup({ ...baseWorkspace(), kanbanColumns: ["To Do", "Completed"], tasks: [{ id: "t", title: "Invalid", status: "Unknown" }] }).ok, false);
});

test("time blocks validate dates, times and reject overlapping commitments", () => {
  const validBlock = { id: "block-1", title: "Deep work", date: "2026-12-18", startTime: "09:00", endTime: "10:30" };
  const valid = validateWorkspaceBackup({ ...baseWorkspace(), timeBlocks: [validBlock] });
  assert.equal(valid.ok, true);
  if (valid.ok) assert.equal(valid.workspace.timeBlocks.length, 1);

  const overlap = validateWorkspaceBackup({
    ...baseWorkspace(),
    timeBlocks: [
      validBlock,
      { id: "block-2", title: "Meeting", date: "2026-12-18", startTime: "10:00", endTime: "11:00" },
    ],
  });
  assert.equal(overlap.ok, false);
  assert.equal(validateWorkspaceBackup({ ...baseWorkspace(), timeBlocks: [{ ...validBlock, startTime: "13:00", endTime: "12:00" }] }).ok, false);
  assert.equal(validateWorkspaceBackup({ ...baseWorkspace(), timeBlocks: [{ ...validBlock, date: "not-a-date" }] }).ok, false);
});

test("older workspace backups default finance planning collections safely", () => {
  const result = validateWorkspaceBackup(baseWorkspace());
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.workspace.financeAssets, []);
    assert.deepEqual(result.workspace.savingsGoals, []);
    assert.deepEqual(result.workspace.financeSubscriptions, []);
    assert.deepEqual(result.workspace.netWorthSnapshots, []);
  }
});

test("valid net worth, savings goals, subscriptions and history pass backup validation", () => {
  const workspace = {
    ...baseWorkspace(),
    financeAssets: [
      { id: "asset-1", name: "Savings account", category: "Bank balance", kind: "asset", value: 50000, updatedAt: "2026-12-18" },
      { id: "liability-1", name: "Personal loan", category: "Loan", kind: "liability", value: 12000, updatedAt: "2026-12-18" },
    ],
    savingsGoals: [{ id: "save-1", title: "Emergency fund", target: 100000, current: 25000, targetDate: "2027-12-31", createdAt: "2026-12-18" }],
    financeSubscriptions: [{ id: "sub-1", name: "Music plan", category: "Entertainment", amount: 149, frequency: "monthly", nextDate: "2027-01-01", active: true }],
    netWorthSnapshots: [{ date: "2026-12-18", value: 38000 }],
  };
  assert.equal(validateWorkspaceBackup(workspace).ok, true);
});

test("invalid finance planning values are rejected in backups", () => {
  const invalid = [
    { ...baseWorkspace(), financeAssets: [{ id: "a", name: "Cash", category: "Cash", kind: "unknown", value: 100, updatedAt: "2026-12-18" }] },
    { ...baseWorkspace(), savingsGoals: [{ id: "s", title: "Fund", target: 1000, current: 1200, createdAt: "2026-12-18" }] },
    { ...baseWorkspace(), financeSubscriptions: [{ id: "x", name: "Plan", category: "Other", amount: -10, frequency: "monthly", nextDate: "2026-12-18", active: true }] },
    { ...baseWorkspace(), netWorthSnapshots: [{ date: "bad-date", value: 10 }] },
  ];
  for (const workspace of invalid) assert.equal(validateWorkspaceBackup(workspace).ok, false);
});

test("older backups receive safe defaults for private vault and travel planner", () => {
  const result = validateWorkspaceBackup(baseWorkspace());
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.workspace.vaultDocuments, []);
    assert.deepEqual(result.workspace.travelTrips, []);
  }
});

test("valid private document metadata and travel plans pass backup validation", () => {
  const workspace = {
    ...baseWorkspace(),
    vaultDocuments: [{
      id: "doc-1", title: "Vehicle insurance", category: "Insurance",
      issuer: "Insurer", referenceNumber: "POL-123", expiresOn: "2027-01-31",
      storagePath: "123e4567-e89b-42d3-a456-426614174000/doc-1-policy.pdf",
      fileName: "policy.pdf", mimeType: "application/pdf", size: 120000,
      uploadedAt: "2026-12-18T10:00:00.000Z",
    }],
    travelTrips: [{
      id: "trip-1", name: "Goa weekend", destination: "Goa",
      startDate: "2027-01-10", endDate: "2027-01-12", budget: 25000,
      itinerary: [{ id: "plan-1", title: "Beach visit", date: "2027-01-10", time: "10:30", location: "Candolim" }],
      packing: [{ id: "pack-1", title: "Sunglasses", done: false }],
      expenses: [{ id: "travel-exp-1", title: "Hotel", amount: 8000, date: "2027-01-10" }],
    }],
  };
  assert.equal(validateWorkspaceBackup(workspace).ok, true);
});

test("invalid private vault file metadata and travel date ranges are rejected", () => {
  const invalid = [
    { ...baseWorkspace(), vaultDocuments: [{ id: "d", title: "File", category: "Other", storagePath: "../private.pdf", fileName: "x.pdf", mimeType: "application/pdf", size: 100, uploadedAt: "2026-12-18T10:00:00Z" }] },
    { ...baseWorkspace(), vaultDocuments: [{ id: "d", title: "File", category: "Other", storagePath: "123e4567-e89b-42d3-a456-426614174000/file.pdf", fileName: "x.pdf", mimeType: "application/pdf", size: 7 * 1024 * 1024, uploadedAt: "2026-12-18T10:00:00Z" }] },
    { ...baseWorkspace(), travelTrips: [{ id: "t", name: "Trip", destination: "Goa", startDate: "2027-01-12", endDate: "2027-01-10", budget: 1000, itinerary: [], packing: [], expenses: [] }] },
    { ...baseWorkspace(), travelTrips: [{ id: "t", name: "Trip", destination: "Goa", startDate: "2027-01-10", endDate: "2027-01-12", budget: 1000, itinerary: [{ id: "i", title: "Plan", date: "2027-01-13" }], packing: [], expenses: [] }] },
  ];
  for (const workspace of invalid) assert.equal(validateWorkspaceBackup(workspace).ok, false);
});

test("older workspace backups default notification read and dismissal state", () => {
  const result = validateWorkspaceBackup(baseWorkspace());
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.workspace.dismissedNotificationKeys, []);
    assert.deepEqual(result.workspace.readNotificationKeys, []);
  }
});

test("notification centre state is bounded and validated in backups", () => {
  const valid = { ...baseWorkspace(), dismissedNotificationKeys: ["task-a:2026-12-18"], readNotificationKeys: ["goal-b:2026-12-18"] };
  assert.equal(validateWorkspaceBackup(valid).ok, true);
  assert.equal(validateWorkspaceBackup({ ...baseWorkspace(), dismissedNotificationKeys: [42] }).ok, false);
  assert.equal(validateWorkspaceBackup({ ...baseWorkspace(), readNotificationKeys: Array(501).fill("read") }).ok, false);
});

import { parseCommand } from "../../lib/command-palette.ts";
import { birthdaysOnDate, daysUntilBirthday, isDuplicateGoogleBirthday, nextBirthdayKey, sanitizePeople, turningAge } from "../../lib/people.ts";

test("command palette parses Hinglish expense, task, water, focus and theme commands", () => {
  assert.deepEqual(parseCommand("expense 500 chai"), { kind: "expense", amount: 500, note: "chai", label: "Add expense ₹500 · chai" });
  assert.equal(parseCommand("kharcha 200 petrol")?.kind, "expense");
  assert.equal(parseCommand("kharcha 1k shopping")?.amount, 1000);
  const task = parseCommand("task Vaibhav ko call kal");
  assert.equal(task?.kind, "task");
  assert.equal(task?.title, "Vaibhav ko call");
  assert.equal(task?.dueOffsetDays, 1);
  assert.equal(parseCommand("todo report aaj")?.dueOffsetDays, 0);
  assert.equal(parseCommand("paani 250")?.amountMl, 250);
  assert.equal(parseCommand("water 1 litre")?.amountMl, 1000);
  assert.equal(parseCommand("focus 50")?.minutes, 50);
  assert.equal(parseCommand("theme sage")?.variant, "sage");
  assert.equal(parseCommand("theme dark")?.mode, "dark");
  assert.equal(parseCommand("theme badlo")?.kind, "theme-toggle-variant");
  assert.equal(parseCommand("go finance")?.view, "Finance");
  assert.equal(parseCommand("random search text"), null);
  assert.equal(parseCommand("expense chai"), null);
});

test("command palette parses birthday commands in common date formats", () => {
  const a = parseCommand("birthday Mom 14 Mar");
  assert.equal(a?.name, "Mom");
  assert.equal(a?.monthDay, "03-14");
  assert.equal(parseCommand("birthday Vaibhav bhai 02/11/1998")?.birthYear, 1998);
  assert.equal(parseCommand("birthday Dad Dec 5")?.monthDay, "12-05");
  assert.equal(parseCommand("birthday Nobody 31 Feb"), null);
  // People is no longer a section: it routes into Calendar, where birthdays live.
  assert.equal(parseCommand("go people")?.view, "Calendar");
  assert.equal(parseCommand("go birthdays")?.view, "Calendar");
  assert.equal(parseCommand("open calendar")?.view, "Calendar");
});

test("birthdays render on calendar dates every year, with turning age", () => {
  const people = [
    { id: "1", name: "Mom", monthDay: "03-14", birthYear: 1970 },
    { id: "2", name: "Leap Dost", monthDay: "02-29" },
  ];
  assert.deepEqual(birthdaysOnDate(people, "2026-03-14").map((p) => p.name), ["Mom"]);
  assert.deepEqual(birthdaysOnDate(people, "2027-03-14").map((p) => p.name), ["Mom"]);
  assert.deepEqual(birthdaysOnDate(people, "2026-03-15"), []);
  assert.deepEqual(birthdaysOnDate(people, "2027-02-28").map((p) => p.name), ["Leap Dost"]);
  assert.deepEqual(birthdaysOnDate(people, "2028-02-29").map((p) => p.name), ["Leap Dost"]);
  assert.equal(turningAge(people[0], "2026-03-14"), 56);
  assert.equal(turningAge(people[1], "2028-02-29"), undefined);
});

test("google birthday events duplicating local people are detected", () => {
  const people = [{ id: "1", name: "Devanshi Sharma", monthDay: "12-24" }];
  assert.equal(isDuplicateGoogleBirthday("Devanshi's 25th Birthday", "2026-12-24", people), true);
  assert.equal(isDuplicateGoogleBirthday("Devanshi Sharma birthday", "2026-12-24", people), true);
  assert.equal(isDuplicateGoogleBirthday("Devanshi's birthday", "2026-12-25", people), false);
  assert.equal(isDuplicateGoogleBirthday("Christmas Eve", "2026-12-24", people), false);
  assert.equal(isDuplicateGoogleBirthday("Someone Else's Birthday", "2026-12-24", people), false);
});

test("birthday next occurrence wraps the year and handles leap day", () => {
  assert.equal(nextBirthdayKey("01-05", "2026-12-20"), "2027-01-05");
  assert.equal(nextBirthdayKey("12-20", "2026-12-20"), "2026-12-20");
  assert.equal(daysUntilBirthday("12-21", "2026-12-20"), 1);
  assert.equal(nextBirthdayKey("02-29", "2027-02-01"), "2027-02-28");
  assert.deepEqual(sanitizePeople([{ id: "1", name: " Mom ", monthDay: "03-14" }, { id: "2", name: "Bad", monthDay: "13-40" }, "junk"]).map((p) => p.name), ["Mom"]);
});

test("people are validated and preserved in workspace backups", () => {
  const ok = validateWorkspaceBackup({ ...baseWorkspace(), people: [{ id: "p1", name: "Mom", monthDay: "03-14", relation: "Family" }] });
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.workspace.people.length, 1);
  const legacy = validateWorkspaceBackup(baseWorkspace());
  assert.equal(legacy.ok, true);
  if (legacy.ok) assert.deepEqual(legacy.workspace.people, []);
  assert.equal(validateWorkspaceBackup({ ...baseWorkspace(), people: [{ id: "p1", name: "X", monthDay: "99-99" }] }).ok, false);
});

import {
  EMPTY_MUSIC_STATE, dedupeRecommendations, deriveRecommendationSeeds,
  isRecommendationCacheFresh, localSearchSuggestions, mergeSuggestions,
  ownedTrackIds, parseYouTubeLink, parseYouTubePlaylistLink,
  recommendationCacheKey, sanitizeMusicState,
} from "../../lib/music.ts";
import { normalizeHomeLayout, DEFAULT_HOME_ORDER } from "../../lib/home-layout.ts";

test("command palette parses music search, shortcuts and stop commands", () => {
  assert.deepEqual(parseCommand("music tum hi ho"), { kind: "music-search", query: "tum hi ho", label: "Play “tum hi ho” on Music" });
  assert.deepEqual(parseCommand("music lofi"), { kind: "music-search", query: "lofi hip hop radio", label: "Play lofi · YouTube search" });
  assert.equal(parseCommand("music bollywood")?.query, "bollywood songs");
  assert.equal(parseCommand("music punjabi")?.query, "punjabi songs");
  assert.equal(parseCommand("music band karo")?.kind, "music-stop");
  assert.equal(parseCommand("music stop")?.kind, "music-stop");
  assert.equal(parseCommand("music")?.view, "Music");
  assert.equal(parseCommand("go music")?.view, "Music");
  assert.equal(parseCommand("focus 25")?.kind, "focus");
});

test("youtube links parse to video ids and junk is rejected", () => {
  assert.equal(parseYouTubeLink("https://www.youtube.com/watch?v=Umqb9KENgmk"), "Umqb9KENgmk");
  assert.equal(parseYouTubeLink("https://youtu.be/Umqb9KENgmk?si=abc"), "Umqb9KENgmk");
  assert.equal(parseYouTubeLink("https://music.youtube.com/watch?v=BddP6PYo2gs"), "BddP6PYo2gs");
  assert.equal(parseYouTubeLink("youtube.com/shorts/vX2cDW8LUWk"), "vX2cDW8LUWk");
  assert.equal(parseYouTubeLink("https://example.com/watch?v=Umqb9KENgmk"), null);
  assert.equal(parseYouTubeLink("not a link"), null);
});

test("music state sanitizes old and malformed payloads", () => {
  assert.deepEqual(sanitizeMusicState(undefined), { queue: [], favourites: [], playlists: [], lastTrack: null, recentlyPlayed: [], recommendationCache: null, volume: 70, focusWithMusic: false });
  const state = sanitizeMusicState({
    queue: [{ videoId: "Umqb9KENgmk", title: "Tum Hi Ho", channel: "T-Series" }, { videoId: "bad", title: "x" }, { videoId: "Umqb9KENgmk", title: "dupe" }],
    favourites: "junk",
    lastTrack: { videoId: "jfKfPfyJRdk", title: "lofi", channel: "Lofi Girl" },
    volume: 250,
    focusWithMusic: true,
  });
  assert.equal(state.queue.length, 1);
  assert.deepEqual(state.favourites, []);
  assert.equal(state.lastTrack?.videoId, "jfKfPfyJRdk");
  assert.equal(state.volume, 100);
  assert.equal(state.focusWithMusic, true);
});

test("music is validated and defaulted in workspace backups", () => {
  const older = validateWorkspaceBackup(baseWorkspace());
  assert.equal(older.ok, true);
  if (older.ok) assert.deepEqual(older.workspace.music.queue, []);
  const valid = validateWorkspaceBackup({ ...baseWorkspace(), music: { queue: [{ videoId: "Umqb9KENgmk", title: "Tum Hi Ho", channel: "T-Series" }], favourites: [], lastTrack: null, volume: 70, focusWithMusic: false } });
  assert.equal(valid.ok, true);
  assert.equal(validateWorkspaceBackup({ ...baseWorkspace(), music: { queue: [{ videoId: "nope", title: "x", channel: "" }], favourites: [], lastTrack: null, volume: 70, focusWithMusic: false } }).ok, false);
});

test("home layout normalization keeps custom order and resets stale mode orders", () => {
  assert.deepEqual(normalizeHomeLayout(null), { order: DEFAULT_HOME_ORDER, hidden: [] });
  const custom = normalizeHomeLayout({ order: ["life", "google", "focus", "stats", "schedule"], hidden: ["stats", "bogus"] });
  assert.deepEqual(custom.order, ["life", "google", "focus", "stats", "schedule"]);
  assert.deepEqual(custom.hidden, ["stats"]);
  const stale = normalizeHomeLayout({ order: ["schedule", "life", "focus", "stats", "google"], hidden: ["life"] });
  assert.deepEqual(stale.order, DEFAULT_HOME_ORDER);
  assert.deepEqual(stale.hidden, ["life"]);
});

test("youtube playlist links parse to playlist ids and junk is rejected", () => {
  const id = "PL1234567890abcdefghij";
  assert.equal(parseYouTubePlaylistLink(`https://www.youtube.com/playlist?list=${id}`), id);
  assert.equal(parseYouTubePlaylistLink(`https://www.youtube.com/watch?v=Umqb9KENgmk&list=${id}`), id);
  assert.equal(parseYouTubePlaylistLink(`https://music.youtube.com/playlist?list=${id}`), id);
  assert.equal(parseYouTubePlaylistLink(`youtube.com/playlist?list=${id}`), id);
  assert.equal(parseYouTubePlaylistLink(id), id);
  assert.equal(parseYouTubePlaylistLink("https://www.youtube.com/watch?v=Umqb9KENgmk"), null);
  assert.equal(parseYouTubePlaylistLink("Umqb9KENgmk"), null);
  assert.equal(parseYouTubePlaylistLink("https://example.com/playlist?list=" + id), null);
  assert.equal(parseYouTubePlaylistLink("not a link"), null);
  assert.equal(parseYouTubePlaylistLink(""), null);
});

test("command palette parses music playlist import commands", () => {
  const link = "https://www.youtube.com/playlist?list=PL1234567890abcdefghij";
  assert.deepEqual(parseCommand("music import " + link), {
    kind: "music-import", input: link, label: "YouTube playlist import karo",
  });
  assert.equal(parseCommand("music " + link)?.kind, "music-import");
  assert.equal(parseCommand("music tum hi ho")?.kind, "music-search");
});

test("imported playlists sanitize, dedupe and validate in backups", () => {
  const playlist = {
    id: "yt-PL1234567890abcdefghij",
    name: "Road trip",
    sourcePlaylistId: "PL1234567890abcdefghij",
    tracks: [{ videoId: "Umqb9KENgmk", title: "Tum Hi Ho", channel: "T-Series" }],
    importedAt: "2026-12-20T00:00:00.000Z",
  };
  const state = sanitizeMusicState({
    queue: [], favourites: [], lastTrack: null, volume: 70, focusWithMusic: false,
    playlists: [playlist, playlist, { name: "junk" }, { ...playlist, sourcePlaylistId: "PL0987654321zyxwvutsrq", tracks: [] }],
  });
  assert.equal(state.playlists.length, 1);
  assert.equal(state.playlists[0].name, "Road trip");
  const music = { queue: [], favourites: [], playlists: [playlist], lastTrack: null, volume: 70, focusWithMusic: false };
  assert.equal(validateWorkspaceBackup({ ...baseWorkspace(), music }).ok, true);
  const bad = { ...music, playlists: [{ ...playlist, tracks: [{ videoId: "nope", title: "x", channel: "" }] }] };
  assert.equal(validateWorkspaceBackup({ ...baseWorkspace(), music: bad }).ok, false);
  const legacy = validateWorkspaceBackup({ ...baseWorkspace(), music: { queue: [], favourites: [], lastTrack: null, volume: 70, focusWithMusic: false } });
  assert.equal(legacy.ok, true);
});

test("recommendation seeds come from his artists, labels excluded", () => {
  const track = (videoId, title, channel) => ({ videoId, title, channel });
  const music = {
    ...EMPTY_MUSIC_STATE,
    favourites: [
      track("Umqb9KENgmk", "Tum Hi Ho", "T-Series"),
      track("jfKfPfyJRdk", "Kesariya", "Arijit Singh - Topic"),
    ],
    recentlyPlayed: [
      track("BddP6PYo2gs", "Apna Bana Le", "Arijit Singh"),
      track("vX2cDW8LUWk", "Excuses", "AP Dhillon"),
    ],
    playlists: [{
      id: "yt-PL1234567890abcdefghij", name: "Road trip",
      sourcePlaylistId: "PL1234567890abcdefghij",
      tracks: [track("dQw4w9WgXcQ", "Never Gonna Give You Up", "Rick Astley")],
    }],
  };
  const seeds = deriveRecommendationSeeds(music);
  assert.equal(seeds[0], "Arijit Singh songs");
  assert.ok(seeds.includes("AP Dhillon songs"));
  assert.ok(!seeds.some((seed) => /t-series/i.test(seed)));
  assert.deepEqual(deriveRecommendationSeeds(EMPTY_MUSIC_STATE), []);
  assert.equal(parseCommand("music recommend")?.kind, "music-recommend");
  assert.equal(parseCommand("music kuch sunao")?.kind, "music-recommend");
});

test("recommendations dedupe and drop tracks he already owns", () => {
  const track = (videoId) => ({ videoId, title: videoId, channel: "X" });
  const music = {
    ...EMPTY_MUSIC_STATE,
    favourites: [track("Umqb9KENgmk")],
    queue: [track("jfKfPfyJRdk")],
  };
  const owned = ownedTrackIds(music);
  const batch = [track("Umqb9KENgmk"), track("BddP6PYo2gs"), track("BddP6PYo2gs"), track("vX2cDW8LUWk")];
  assert.deepEqual(
    dedupeRecommendations(batch, owned).map((t) => t.videoId),
    ["BddP6PYo2gs", "vX2cDW8LUWk"],
  );
});

test("recommendation cache freshness respects key and 6h TTL", () => {
  const key = recommendationCacheKey("tumhare-liye", ["Arijit Singh songs"]);
  const cache = {
    key, label: "Tumhare liye",
    fetchedAt: new Date(1_000_000).toISOString(),
    tracks: [{ videoId: "Umqb9KENgmk", title: "Tum Hi Ho", channel: "T-Series" }],
  };
  assert.equal(isRecommendationCacheFresh(cache, key, 1_000_000 + 60_000), true);
  assert.equal(isRecommendationCacheFresh(cache, key, 1_000_000 + 7 * 60 * 60 * 1000), false);
  assert.equal(isRecommendationCacheFresh(cache, "other", 1_000_000), false);
  assert.equal(isRecommendationCacheFresh(null, key), false);
  const state = sanitizeMusicState({
    ...EMPTY_MUSIC_STATE,
    recentlyPlayed: [{ videoId: "Umqb9KENgmk", title: "Tum Hi Ho", channel: "T-Series" }],
    recommendationCache: cache,
  });
  assert.equal(state.recentlyPlayed.length, 1);
  assert.equal(state.recommendationCache?.tracks.length, 1);
  assert.equal(sanitizeMusicState({ ...EMPTY_MUSIC_STATE, recommendationCache: { junk: true } }).recommendationCache, null);
});

test("search suggestions use his tracks first, then popular terms", () => {
  const music = {
    ...EMPTY_MUSIC_STATE,
    favourites: [{ videoId: "Umqb9KENgmk", title: "Tum Hi Ho — Aashiqui 2", channel: "Arijit Singh" }],
    recentlyPlayed: [{ videoId: "jfKfPfyJRdk", title: "Kesariya", channel: "Arijit Singh - Topic" }],
  };
  const suggestions = localSearchSuggestions("ari", music);
  assert.ok(suggestions.includes("Arijit Singh songs"));
  assert.ok(localSearchSuggestions("tum", music).includes("Tum Hi Ho"));
  assert.deepEqual(localSearchSuggestions("t", music), []);
  assert.deepEqual(
    mergeSuggestions(["Arijit Singh songs"], ["arijit singh songs", "arijit singh new song"]),
    ["Arijit Singh songs", "arijit singh new song"],
  );
});

test("recently played and recommendation cache validate in backups", () => {
  const music = {
    queue: [], favourites: [], playlists: [], lastTrack: null, volume: 70, focusWithMusic: false,
    recentlyPlayed: [{ videoId: "Umqb9KENgmk", title: "Tum Hi Ho", channel: "T-Series" }],
    recommendationCache: {
      key: "tumhare-liye|arijit singh songs", label: "Tumhare liye",
      fetchedAt: "2026-12-20T00:00:00.000Z",
      tracks: [{ videoId: "jfKfPfyJRdk", title: "Kesariya", channel: "Sony Music India" }],
    },
  };
  assert.equal(validateWorkspaceBackup({ ...baseWorkspace(), music }).ok, true);
  const bad = { ...music, recentlyPlayed: [{ videoId: "nope", title: "x", channel: "" }] };
  assert.equal(validateWorkspaceBackup({ ...baseWorkspace(), music: bad }).ok, false);
  const legacy = validateWorkspaceBackup({
    ...baseWorkspace(),
    music: { queue: [], favourites: [], playlists: [], lastTrack: null, volume: 70, focusWithMusic: false },
  });
  assert.equal(legacy.ok, true);
});
