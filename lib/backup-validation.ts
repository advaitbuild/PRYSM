type JsonRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is JsonRecord =>
  !!value && typeof value === "object" && !Array.isArray(value);

const isDateKey = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

const isMonthKey = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

const isOptionalString = (value: unknown, maxLength = 200) =>
  value === undefined || (typeof value === "string" && value.length <= maxLength);

const hasIdAndTitle = (value: unknown): value is JsonRecord =>
  isRecord(value) &&
  typeof value.id === "string" && value.id.length > 0 && value.id.length <= 100 &&
  typeof value.title === "string" && value.title.trim().length > 0 && value.title.length <= 200;

export type BackupWorkspaceValidation =
  | { ok: true; workspace: JsonRecord }
  | { ok: false; error: string };

export function validateWorkspaceBackup(value: unknown): BackupWorkspaceValidation {
  if (!isRecord(value)) return { ok: false, error: "The backup workspace data is invalid." };

  const requiredArrays = ["tasks", "projects", "notes", "expenses", "focusSessions"];
  for (const key of requiredArrays) {
    const entries = value[key];
    if (!Array.isArray(entries) || entries.length > 10000 ||
      !entries.every((entry) => isRecord(entry))) {
      return { ok: false, error: "The backup workspace data is incomplete or invalid." };
    }
  }

  const kanbanColumns = value.kanbanColumns ?? ["To Do", "In Progress", "On Hold", "Completed"];
  if (!Array.isArray(kanbanColumns) || kanbanColumns.length < 2 || kanbanColumns.length > 12 ||
      !kanbanColumns.every((column) => typeof column === "string" && column.trim().length > 0 && column.length <= 32) ||
      new Set(kanbanColumns.map((column) => String(column).toLowerCase())).size !== kanbanColumns.length ||
      !kanbanColumns.includes("Completed")) {
    return { ok: false, error: "The backup Kanban columns are invalid." };
  }
  const taskEntries = value.tasks as JsonRecord[];
  const reminderOffsets = [5, 10, 15, 20, 25, 30];
  if (!taskEntries.every((task) =>
    (task.status === undefined || (typeof task.status === "string" && kanbanColumns.includes(task.status))) &&
    (task.createdAt === undefined || (typeof task.createdAt === "string" && !Number.isNaN(Date.parse(task.createdAt)))) &&
    (task.completedAt === undefined || (typeof task.completedAt === "string" && !Number.isNaN(Date.parse(task.completedAt)))) &&
    (task.dueTime === undefined || (typeof task.dueTime === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(task.dueTime))) &&
    (task.reminderMinutes === undefined || (reminderOffsets.includes(task.reminderMinutes as number) && typeof task.dueTime === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(task.dueTime) && isDateKey(task.due))) &&
    (task.reminderFiredAt === undefined || (typeof task.reminderFiredAt === "string" && !Number.isNaN(Date.parse(task.reminderFiredAt))))
  )) return { ok: false, error: "The backup task reminders are invalid." };

  if (typeof value.monthlyBudget !== "number" ||
      !Number.isFinite(value.monthlyBudget) ||
      value.monthlyBudget < 0 || value.monthlyBudget > 1_000_000_000) {
    return { ok: false, error: "The backup monthly budget is invalid." };
  }

  const goals = value.goals ?? [];
  if (!Array.isArray(goals) || goals.length > 500 || !goals.every((goal) =>
    hasIdAndTitle(goal) &&
    typeof goal.target === "number" && Number.isFinite(goal.target) && goal.target > 0 && goal.target <= 1_000_000_000 &&
    typeof goal.current === "number" && Number.isFinite(goal.current) && goal.current >= 0 && goal.current <= goal.target &&
    typeof goal.unit === "string" && goal.unit.length <= 30 &&
    isDateKey(goal.createdAt) &&
    (goal.month === undefined || isMonthKey(goal.month))
  )) {
    return { ok: false, error: "The backup goals are invalid." };
  }

  const habits = value.habits ?? [];
  if (!Array.isArray(habits) || habits.length > 500 || !habits.every((habit) =>
    hasIdAndTitle(habit) &&
    Array.isArray(habit.completedDates) && habit.completedDates.length <= 3660 &&
    habit.completedDates.every(isDateKey) &&
    new Set(habit.completedDates).size === habit.completedDates.length
  )) {
    return { ok: false, error: "The backup habits are invalid." };
  }

  const categoryBudgets = value.categoryBudgets ?? {};
  if (!isRecord(categoryBudgets) || Object.keys(categoryBudgets).length > 50 ||
      !Object.entries(categoryBudgets).every(([category, amount]) =>
        category.length > 0 && category.length <= 80 &&
        typeof amount === "number" && Number.isFinite(amount) &&
        amount >= 0 && amount <= 1_000_000_000
      )) {
    return { ok: false, error: "The backup category budgets are invalid." };
  }

  const waterTargetMl = value.waterTargetMl ?? 3000;
  if (typeof waterTargetMl !== "number" || !Number.isInteger(waterTargetMl) || waterTargetMl < 250 || waterTargetMl > 8000) return { ok: false, error: "The backup water target is invalid." };
  const waterEntries = value.waterEntries ?? [];
  if (!Array.isArray(waterEntries) || waterEntries.length > 20000 || !waterEntries.every((entry) => isRecord(entry) && typeof entry.id === "string" && entry.id.length > 0 && entry.id.length <= 100 && isDateKey(entry.date) && typeof entry.amountMl === "number" && Number.isInteger(entry.amountMl) && entry.amountMl > 0 && entry.amountMl <= 5000 && typeof entry.createdAt === "string" && !Number.isNaN(Date.parse(entry.createdAt)))) return { ok: false, error: "The backup water entries are invalid." };

  const recurringExpenses = value.recurringExpenses ?? [];
  const frequencies = ["weekly", "monthly", "yearly"];
  if (!Array.isArray(recurringExpenses) || recurringExpenses.length > 500 ||
      !recurringExpenses.every((item) =>
        isRecord(item) &&
        typeof item.id === "string" && item.id.length > 0 && item.id.length <= 100 &&
        typeof item.title === "string" && item.title.trim().length > 0 && item.title.length <= 200 &&
        typeof item.category === "string" && item.category.length > 0 && item.category.length <= 80 &&
        typeof item.amount === "number" && Number.isFinite(item.amount) && item.amount > 0 && item.amount <= 1_000_000_000 &&
        typeof item.frequency === "string" && frequencies.includes(item.frequency) &&
        isDateKey(item.nextDate) &&
        typeof item.active === "boolean" &&
        (item.dayOfMonth === undefined || (typeof item.dayOfMonth === "number" && Number.isInteger(item.dayOfMonth) && item.dayOfMonth >= 1 && item.dayOfMonth <= 31)) &&
        (item.lastPaidDate === undefined || isDateKey(item.lastPaidDate)) &&
        isOptionalString(item.paymentMode) &&
        isOptionalString(item.paymentMethodId, 100) &&
        isOptionalString(item.paymentMethodLabel)
      )) {
    return { ok: false, error: "The backup recurring expenses are invalid." };
  }

  const timeBlocks = value.timeBlocks ?? [];
  const validTime = (time: unknown) => typeof time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  if (!Array.isArray(timeBlocks) || timeBlocks.length > 10000 || !timeBlocks.every((block) =>
    isRecord(block) && typeof block.id === "string" && block.id.length > 0 && block.id.length <= 100 &&
    typeof block.title === "string" && block.title.trim().length > 0 && block.title.length <= 200 &&
    isDateKey(block.date) && validTime(block.startTime) && validTime(block.endTime) &&
    (block.startTime as string) < (block.endTime as string) && isOptionalString(block.taskId, 100)
  )) return { ok: false, error: "The backup time blocks are invalid." };
  const sortedTimeBlocks = (timeBlocks as JsonRecord[]).slice().sort((a, b) =>
    String(a.date).localeCompare(String(b.date)) || String(a.startTime).localeCompare(String(b.startTime))
  );
  let activeDate = "";
  let furthestEnd = "";
  for (const block of sortedTimeBlocks) {
    const date = String(block.date);
    const startTime = String(block.startTime);
    const endTime = String(block.endTime);
    if (date === activeDate && startTime < furthestEnd) {
      return { ok: false, error: "The backup contains overlapping time blocks." };
    }
    if (date !== activeDate || endTime > furthestEnd) furthestEnd = endTime;
    activeDate = date;
  }

  const financeAssets = value.financeAssets ?? [];
  if (!Array.isArray(financeAssets) || financeAssets.length > 2000 || !financeAssets.every((item) =>
    isRecord(item) && typeof item.id === "string" && item.id.length > 0 && item.id.length <= 100 &&
    typeof item.name === "string" && item.name.trim().length > 0 && item.name.length <= 120 &&
    typeof item.category === "string" && item.category.length > 0 && item.category.length <= 80 &&
    (item.kind === "asset" || item.kind === "liability") &&
    typeof item.value === "number" && Number.isFinite(item.value) && item.value > 0 && item.value <= 1_000_000_000_000 &&
    isDateKey(item.updatedAt)
  )) return { ok: false, error: "The backup net worth entries are invalid." };

  const savingsGoals = value.savingsGoals ?? [];
  if (!Array.isArray(savingsGoals) || savingsGoals.length > 500 || !savingsGoals.every((goal) =>
    hasIdAndTitle(goal) &&
    typeof goal.target === "number" && Number.isFinite(goal.target) && goal.target > 0 && goal.target <= 1_000_000_000_000 &&
    typeof goal.current === "number" && Number.isFinite(goal.current) && goal.current >= 0 && goal.current <= goal.target &&
    isDateKey(goal.createdAt) && (goal.targetDate === undefined || isDateKey(goal.targetDate))
  )) return { ok: false, error: "The backup savings goals are invalid." };

  const financeSubscriptions = value.financeSubscriptions ?? [];
  const subscriptionFrequencies = ["monthly", "yearly", "weekly"];
  if (!Array.isArray(financeSubscriptions) || financeSubscriptions.length > 1000 || !financeSubscriptions.every((item) =>
    isRecord(item) && typeof item.id === "string" && item.id.length > 0 && item.id.length <= 100 &&
    typeof item.name === "string" && item.name.trim().length > 0 && item.name.length <= 120 &&
    typeof item.category === "string" && item.category.length > 0 && item.category.length <= 80 &&
    typeof item.amount === "number" && Number.isFinite(item.amount) && item.amount > 0 && item.amount <= 1_000_000_000 &&
    typeof item.frequency === "string" && subscriptionFrequencies.includes(item.frequency) &&
    isDateKey(item.nextDate) && typeof item.active === "boolean"
  )) return { ok: false, error: "The backup subscription entries are invalid." };

  const netWorthSnapshots = value.netWorthSnapshots ?? [];
  if (!Array.isArray(netWorthSnapshots) || netWorthSnapshots.length > 365 || !netWorthSnapshots.every((item) =>
    isRecord(item) && isDateKey(item.date) && typeof item.value === "number" && Number.isFinite(item.value) && Math.abs(item.value) <= 1_000_000_000_000
  )) return { ok: false, error: "The backup net worth history is invalid." };

  const allowedDocumentTypes = [
    "application/pdf", "image/jpeg", "image/png", "image/webp", "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/plain",
  ];
  const vaultDocuments = value.vaultDocuments ?? [];
  if (!Array.isArray(vaultDocuments) || vaultDocuments.length > 1000 || !vaultDocuments.every((doc) =>
    isRecord(doc) &&
    typeof doc.id === "string" && doc.id.length > 0 && doc.id.length <= 100 &&
    typeof doc.title === "string" && doc.title.trim().length > 0 && doc.title.length <= 160 &&
    typeof doc.category === "string" && doc.category.length > 0 && doc.category.length <= 80 &&
    isOptionalString(doc.issuer, 120) && isOptionalString(doc.referenceNumber, 120) &&
    (doc.expiresOn === undefined || isDateKey(doc.expiresOn)) && isOptionalString(doc.notes, 1000) &&
    typeof doc.storagePath === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[^/]{1,160}$/i.test(doc.storagePath) &&
    typeof doc.fileName === "string" && doc.fileName.length > 0 && doc.fileName.length <= 255 &&
    typeof doc.mimeType === "string" && allowedDocumentTypes.includes(doc.mimeType) &&
    typeof doc.size === "number" && Number.isInteger(doc.size) && doc.size > 0 && doc.size <= 6 * 1024 * 1024 &&
    typeof doc.uploadedAt === "string" && !Number.isNaN(Date.parse(doc.uploadedAt))
  )) return { ok: false, error: "The backup document vault entries are invalid." };

  const travelTrips = value.travelTrips ?? [];
  if (!Array.isArray(travelTrips) || travelTrips.length > 200 || !travelTrips.every((trip) =>
    isRecord(trip) &&
    typeof trip.id === "string" && trip.id.length > 0 && trip.id.length <= 100 &&
    typeof trip.name === "string" && trip.name.trim().length > 0 && trip.name.length <= 120 &&
    typeof trip.destination === "string" && trip.destination.trim().length > 0 && trip.destination.length <= 160 &&
    isDateKey(trip.startDate) && isDateKey(trip.endDate) && String(trip.endDate) >= String(trip.startDate) &&
    typeof trip.budget === "number" && Number.isFinite(trip.budget) && trip.budget >= 0 && trip.budget <= 1_000_000_000 &&
    isOptionalString(trip.notes, 1000) &&
    Array.isArray(trip.itinerary) && trip.itinerary.length <= 1000 && trip.itinerary.every((item) =>
      hasIdAndTitle(item) && isDateKey(item.date) && String(item.date) >= String(trip.startDate) && String(item.date) <= String(trip.endDate) &&
      (item.time === undefined || (typeof item.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time))) &&
      isOptionalString(item.location, 160) && isOptionalString(item.notes, 1000)
    ) &&
    Array.isArray(trip.packing) && trip.packing.length <= 500 && trip.packing.every((item) =>
      hasIdAndTitle(item) && typeof item.done === "boolean"
    ) &&
    Array.isArray(trip.expenses) && trip.expenses.length <= 2000 && trip.expenses.every((item) =>
      hasIdAndTitle(item) && typeof item.amount === "number" && Number.isFinite(item.amount) &&
      item.amount > 0 && item.amount <= 1_000_000_000 && isDateKey(item.date) &&
      String(item.date) >= String(trip.startDate) && String(item.date) <= String(trip.endDate)
    )
  )) return { ok: false, error: "The backup travel plans are invalid." };

  const people = value.people ?? [];
  const isMonthDay = (v: unknown) => {
    if (typeof v !== "string" || !/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v)) return false;
    const [month, day] = v.split("-").map(Number);
    const probe = new Date(Date.UTC(2024, month - 1, day));
    return probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
  };
  if (!Array.isArray(people) || people.length > 1000 || !people.every((person) =>
    isRecord(person) &&
    typeof person.id === "string" && person.id.length > 0 && person.id.length <= 100 &&
    typeof person.name === "string" && person.name.trim().length > 0 && person.name.length <= 120 &&
    isMonthDay(person.monthDay) &&
    (person.birthYear === undefined || (typeof person.birthYear === "number" && Number.isInteger(person.birthYear) && person.birthYear >= 1900 && person.birthYear <= 2100)) &&
    isOptionalString(person.relation, 80) && isOptionalString(person.note, 500) &&
    (person.lastContacted === undefined || isDateKey(person.lastContacted))
  )) return { ok: false, error: "The backup people/birthdays list is invalid." };

  const music = value.music ?? { queue: [], favourites: [], playlists: [], lastTrack: null, recentlyPlayed: [], recommendationCache: null, volume: 70, focusWithMusic: false };
  const isMusicTrack = (track: unknown) =>
    isRecord(track) &&
    typeof track.videoId === "string" && /^[A-Za-z0-9_-]{11}$/.test(track.videoId) &&
    typeof track.title === "string" && track.title.trim().length > 0 && track.title.length <= 200 &&
    typeof track.channel === "string" && track.channel.length <= 120 &&
    (track.thumbnail === undefined || (typeof track.thumbnail === "string" && track.thumbnail.startsWith("https://") && track.thumbnail.length <= 500)) &&
    (track.durationSeconds === undefined || (typeof track.durationSeconds === "number" && Number.isFinite(track.durationSeconds) && track.durationSeconds > 0 && track.durationSeconds <= 86400));
  const isImportedPlaylist = (playlist: unknown) =>
    isRecord(playlist) &&
    typeof playlist.id === "string" && playlist.id.length > 0 && playlist.id.length <= 100 &&
    typeof playlist.name === "string" && playlist.name.trim().length > 0 && playlist.name.length <= 160 &&
    typeof playlist.sourcePlaylistId === "string" && /^[A-Za-z0-9_-]{13,80}$/.test(playlist.sourcePlaylistId) &&
    Array.isArray(playlist.tracks) && playlist.tracks.length > 0 && playlist.tracks.length <= 200 &&
    playlist.tracks.every(isMusicTrack) &&
    (playlist.importedAt === undefined || (typeof playlist.importedAt === "string" && playlist.importedAt.length <= 40));
  if (!isRecord(music) ||
    !Array.isArray(music.queue) || music.queue.length > 200 || !music.queue.every(isMusicTrack) ||
    !Array.isArray(music.favourites) || music.favourites.length > 500 || !music.favourites.every(isMusicTrack) ||
    !(music.playlists === undefined ||
      (Array.isArray(music.playlists) && music.playlists.length <= 50 && music.playlists.every(isImportedPlaylist))) ||
    !(music.lastTrack === null || music.lastTrack === undefined || isMusicTrack(music.lastTrack)) ||
    !(music.recentlyPlayed === undefined ||
      (Array.isArray(music.recentlyPlayed) && music.recentlyPlayed.length <= 50 &&
        music.recentlyPlayed.every(isMusicTrack))) ||
    !(music.recommendationCache === undefined || music.recommendationCache === null ||
      (isRecord(music.recommendationCache) &&
        typeof music.recommendationCache.key === "string" && music.recommendationCache.key.length > 0 &&
        music.recommendationCache.key.length <= 300 &&
        typeof music.recommendationCache.label === "string" && music.recommendationCache.label.length <= 80 &&
        typeof music.recommendationCache.fetchedAt === "string" &&
        !Number.isNaN(Date.parse(music.recommendationCache.fetchedAt)) &&
        Array.isArray(music.recommendationCache.tracks) &&
        music.recommendationCache.tracks.length <= 30 &&
        music.recommendationCache.tracks.every(isMusicTrack))) ||
    typeof music.volume !== "number" || !Number.isFinite(music.volume) || music.volume < 0 || music.volume > 100 ||
    typeof music.focusWithMusic !== "boolean"
  ) return { ok: false, error: "The backup music queue/favourites are invalid." };

  const dismissedNotificationKeys = value.dismissedNotificationKeys ?? [];
  if (!Array.isArray(dismissedNotificationKeys) || dismissedNotificationKeys.length > 500 ||
    !dismissedNotificationKeys.every((key) => typeof key === "string" && key.length > 0 && key.length <= 300)
  ) return { ok: false, error: "The backup dismissed notification list is invalid." };

  const readNotificationKeys = value.readNotificationKeys ?? [];
  if (!Array.isArray(readNotificationKeys) || readNotificationKeys.length > 500 ||
    !readNotificationKeys.every((key) => typeof key === "string" && key.length > 0 && key.length <= 300)
  ) return { ok: false, error: "The backup read notification list is invalid." };

  const theme = value.theme ?? null;
  if (!(theme === null || (isRecord(theme) &&
    (theme.variant === "ivory" || theme.variant === "sage") &&
    (theme.mode === "light" || theme.mode === "dark") &&
    (theme.chosenAt === undefined || (typeof theme.chosenAt === "number" && Number.isFinite(theme.chosenAt)))
  ))) return { ok: false, error: "The backup theme choice is invalid." };

  return {
    ok: true,
    workspace: { ...value, goals, habits, categoryBudgets, recurringExpenses, waterTargetMl, waterEntries, kanbanColumns, timeBlocks, financeAssets, savingsGoals, financeSubscriptions, netWorthSnapshots, vaultDocuments, travelTrips, people, music, dismissedNotificationKeys, readNotificationKeys, theme },
  };
}
