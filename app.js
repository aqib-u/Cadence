const KEYS = {
  settings: "ws_settings_v1",
  oldSettingsV2: "gdl_settings_v2",
  oldSettingsV1: "gdl_settings_v1",
  digests: "gdl_digests_v2",
  activeInbox: "gdl_active_inbox_v2",
  tasks: "ws_tasks_v1",
  scratchpad: "ws_scratchpad_v1",
  splitRatio: "ws_split_ratio_v1",
  theme: "gdl_theme_v1",
  accent: "cadence_accent_v1",
  seenGuide: "cadence_seen_guide_v1",
};

const MAIL_CATEGORIES = [
  { key: "action", label: "Action Needed" },
  { key: "fyi", label: "Waiting / FYI" },
  { key: "noise", label: "Low Priority / Noise" },
];

const TASK_TAGS = ["All", "School", "Work", "Personal", "Errand"];

const SLASH_COMMANDS = [
  { cmd: "/priority", short: "/p", desc: "high, medium, low (or /p1–p3)", insert: "/priority " },
  { cmd: "/tag", short: "/t", desc: "School, Work, Personal, Errand", insert: "/tag " },
  { cmd: "/date", short: "/d", desc: "today, tomorrow, YYYY-MM-DD", insert: "/date " },
  { cmd: "/remind", short: "/r", desc: "10m, 2h, 18:30", insert: "/remind " },
  { cmd: "/subtask", short: "/s", desc: "Add a subtask inline", insert: "/subtask " },
];

// Runtime state
let dragState = { type: null, id: null };
let collapsedMailGroups = new Set(["noise"]);
let expandedMailIds = new Set();
let editingMailIds = new Set();
let expandedTaskIds = new Set();
let editingTaskIds = new Set();
let activeTaskFilter = "All";
let draftInboxes = [];
let cmdItems = [];
let cmdSelectedIdx = 0;
let slashMatches = [];
let slashSelectedIdx = 0;

// DOM refs
const el = {
  accentDotBtn: document.getElementById("accentDotBtn"),
  accentPopover: document.getElementById("accentPopover"),
  cmdTriggerBtn: document.getElementById("cmdTriggerBtn"),
  cmdShortcutLabel: document.getElementById("cmdShortcutLabel"),
  activeInboxLabel: document.getElementById("activeInboxLabel"),
  inboxHoverOptions: document.getElementById("inboxHoverOptions"),
  decideNowBtn: document.getElementById("decideNowBtn"),
  scratchpadToggleBtn: document.getElementById("scratchpadToggleBtn"),
  syncMailBtn: document.getElementById("syncMailBtn"),
  settingsBtn: document.getElementById("settingsBtn"),
  guideBtn: document.getElementById("guideBtn"),
  themeBtn: document.getElementById("themeBtn"),
  errorBox: document.getElementById("errorBox"),

  splitWorkspace: document.getElementById("splitWorkspace"),
  inboxPane: document.getElementById("inboxPane"),
  splitResizer: document.getElementById("splitResizer"),
  tasksPane: document.getElementById("tasksPane"),

  lastUpdated: document.getElementById("lastUpdated"),
  paneFetchBtn: document.getElementById("paneFetchBtn"),
  inboxMenuBtn: document.getElementById("inboxMenuBtn"),
  inboxMenu: document.getElementById("inboxMenu"),
  deleteCheckedMailBtn: document.getElementById("deleteCheckedMailBtn"),
  deleteOldMailBtn: document.getElementById("deleteOldMailBtn"),
  pruneDaysMenuLabel: document.getElementById("pruneDaysMenuLabel"),
  clearCacheBtn: document.getElementById("clearCacheBtn"),
  overviewText: document.getElementById("overviewText"),
  groupsContainer: document.getElementById("groupsContainer"),

  taskCountChip: document.getElementById("taskCountChip"),
  activeTaskFilterLabel: document.getElementById("activeTaskFilterLabel"),
  taskFilterOptions: document.getElementById("taskFilterOptions"),
  toggleQuickAddBtn: document.getElementById("toggleQuickAddBtn"),
  taskMenuBtn: document.getElementById("taskMenuBtn"),
  taskMenu: document.getElementById("taskMenu"),
  clearDoneTasksBtn: document.getElementById("clearDoneTasksBtn"),
  quickAddCollapsible: document.getElementById("quickAddCollapsible"),
  quickAddForm: document.getElementById("quickAddForm"),
  newTaskTitle: document.getElementById("newTaskTitle"),
  slashMenu: document.getElementById("slashMenu"),
  newTaskPriority: document.getElementById("newTaskPriority"),
  newTaskTag: document.getElementById("newTaskTag"),
  newTaskDue: document.getElementById("newTaskDue"),
  newTaskRemind: document.getElementById("newTaskRemind"),
  cancelQuickAddBtn: document.getElementById("cancelQuickAddBtn"),
  tasksList: document.getElementById("tasksList"),

  scratchpadBackdrop: document.getElementById("scratchpadBackdrop"),
  scratchpadDrawer: document.getElementById("scratchpadDrawer"),
  scratchpadText: document.getElementById("scratchpadText"),
  scratchpadStatus: document.getElementById("scratchpadStatus"),
  extractTasksBtn: document.getElementById("extractTasksBtn"),
  closeScratchpadBtn: document.getElementById("closeScratchpadBtn"),
  clearScratchpadBtn: document.getElementById("clearScratchpadBtn"),

  decideModal: document.getElementById("decideModal"),
  decideContextInput: document.getElementById("decideContextInput"),
  decideOutput: document.getElementById("decideOutput"),
  runDecideBtn: document.getElementById("runDecideBtn"),

  cmdModal: document.getElementById("cmdModal"),
  cmdInput: document.getElementById("cmdInput"),
  cmdResults: document.getElementById("cmdResults"),

  settingsModal: document.getElementById("settingsModal"),
  guideModal: document.getElementById("guideModal"),
  geminiKeyInput: document.getElementById("geminiKeyInput"),
  modelSelect: document.getElementById("modelSelect"),
  timeframeSelect: document.getElementById("timeframeSelect"),
  maxEmailsInput: document.getElementById("maxEmailsInput"),
  pruneDaysInput: document.getElementById("pruneDaysInput"),
  focusNoteInput: document.getElementById("focusNoteInput"),
  inboxList: document.getElementById("inboxList"),
  addInboxBtn: document.getElementById("addInboxBtn"),
  saveSettingsBtn: document.getElementById("saveSettingsBtn"),
  guideStartBtn: document.getElementById("guideStartBtn"),
};

// --- Utilities ---
function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}
function saveJSON(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
function makeId(prefix = "id") { return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`; }
function escapeHTML(str = "") {
  return String(str).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}
function formatShortDate(iso) {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
function toLocalISODate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function setLoading(isLoading) {
  el.accentDotBtn.classList.toggle("is-loading", isLoading);
}
function showError(msg) {
  if (!msg) { el.errorBox.classList.add("hidden"); el.errorBox.textContent = ""; return; }
  el.errorBox.textContent = msg;
  el.errorBox.classList.remove("hidden");
}
function flashField(node) {
  node.classList.add("field-flash");
  setTimeout(() => node.classList.remove("field-flash"), 500);
}
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(KEYS.theme, theme);
}
function applyAccent(hex) {
  if (!hex) return;
  document.documentElement.style.setProperty("--accent", hex);
  localStorage.setItem(KEYS.accent, hex);
  el.accentPopover.querySelectorAll(".accent-swatch").forEach((sw) => {
    sw.classList.toggle("active", sw.dataset.accent.toLowerCase() === hex.toLowerCase());
  });
}
function openModal(modal) { modal.classList.add("open"); }
function closeModal(modal) { modal.classList.remove("open"); }
function closeAllMenus() {
  el.inboxMenu.classList.add("hidden");
  el.taskMenu.classList.add("hidden");
  el.accentPopover.classList.add("hidden");
}

// Accent color picker
el.accentDotBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  el.inboxMenu.classList.add("hidden");
  el.taskMenu.classList.add("hidden");
  el.accentPopover.classList.toggle("hidden");
});
el.accentPopover.querySelectorAll(".accent-swatch").forEach((sw) => {
  sw.addEventListener("click", (e) => {
    e.stopPropagation();
    applyAccent(sw.dataset.accent);
    el.accentPopover.classList.add("hidden");
  });
});

// --- Draggable Split Pane Resizer ---
function applySplitPercent(pct) {
  if (pct <= 7) {
    el.inboxPane.classList.add("is-collapsed");
    el.tasksPane.classList.remove("is-collapsed");
    el.inboxPane.style.flex = "0 0 0%";
  } else if (pct >= 93) {
    el.tasksPane.classList.add("is-collapsed");
    el.inboxPane.classList.remove("is-collapsed");
    el.inboxPane.style.flex = "1 1 100%";
  } else {
    el.inboxPane.classList.remove("is-collapsed");
    el.tasksPane.classList.remove("is-collapsed");
    el.inboxPane.style.flex = `0 0 ${pct}%`;
  }
}

(function initResizer() {
  const savedPct = Number(localStorage.getItem(KEYS.splitRatio));
  applySplitPercent(Number.isFinite(savedPct) && savedPct >= 0 && savedPct <= 100 ? savedPct : 42);
  let isDragging = false;
  el.splitResizer.addEventListener("pointerdown", (e) => {
    isDragging = true;
    el.splitResizer.classList.add("is-dragging");
    document.body.classList.add("is-resizing");
    el.splitResizer.setPointerCapture(e.pointerId);
  });
  el.splitResizer.addEventListener("pointermove", (e) => {
    if (!isDragging) return;
    const rect = el.splitWorkspace.getBoundingClientRect();
    const clamped = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    applySplitPercent(clamped);
    localStorage.setItem(KEYS.splitRatio, String(Math.round(clamped)));
  });
  function stopDrag() {
    if (!isDragging) return;
    isDragging = false;
    el.splitResizer.classList.remove("is-dragging");
    document.body.classList.remove("is-resizing");
  }
  el.splitResizer.addEventListener("pointerup", stopDrag);
  el.splitResizer.addEventListener("pointercancel", stopDrag);
})();

// --- Settings & Storage ---
function getSettings() {
  const existing = loadJSON(KEYS.settings, null);
  if (existing && Array.isArray(existing.inboxes)) return existing;
  const v2 = loadJSON(KEYS.oldSettingsV2, null);
  const v1 = loadJSON(KEYS.oldSettingsV1, null);
  const inboxes = v2?.inboxes?.length
    ? v2.inboxes
    : v1?.scriptUrl
      ? [{ id: makeId("inbox"), name: "Primary Gmail", scriptUrl: v1.scriptUrl, bridgeToken: v1.bridgeToken || "" }]
      : [{ id: makeId("inbox"), name: "Personal", scriptUrl: "", bridgeToken: "" }];
  const migrated = {
    geminiKey: v2?.geminiKey || v1?.geminiKey || "",
    model: v2?.model || v1?.model || "gemini-3.8-flash",
    timeframe: "1d",
    maxEmails: 12,
    pruneDays: 3,
    focusNote: "",
    inboxes,
  };
  saveJSON(KEYS.settings, migrated);
  return migrated;
}
function getActiveInboxId() {
  const s = getSettings();
  const saved = localStorage.getItem(KEYS.activeInbox);
  if (saved && s.inboxes.some((i) => i.id === saved)) return saved;
  return s.inboxes[0]?.id || "";
}
function getActiveInbox() {
  return getSettings().inboxes.find((i) => i.id === getActiveInboxId()) || null;
}
function getDigestMap() { return loadJSON(KEYS.digests, {}); }
function getCurrentDigest() {
  const id = getActiveInboxId();
  return id ? getDigestMap()[id] || null : null;
}
function saveCurrentDigest(digestObj) {
  const id = getActiveInboxId();
  if (!id) return;
  const map = getDigestMap();
  if (digestObj) map[id] = digestObj; else delete map[id];
  saveJSON(KEYS.digests, map);
}
function getTasks() { return loadJSON(KEYS.tasks, []); }
function saveTasks(tasks) { saveJSON(KEYS.tasks, tasks); }

// --- Hover-Expanding Inbox Switcher ---
function renderInboxHoverPill() {
  const s = getSettings();
  const active = s.inboxes.find((i) => i.id === getActiveInboxId()) || s.inboxes[0];
  el.pruneDaysMenuLabel.textContent = String(s.pruneDays || 3);
  el.activeInboxLabel.textContent = active ? active.name : "No Inbox";
  const others = s.inboxes.filter((i) => i.id !== active?.id);
  el.inboxHoverOptions.innerHTML = others.length
    ? others.map((i) => `<button type="button" class="hover-pill-option" data-inbox-id="${escapeHTML(i.id)}">${escapeHTML(i.name)}</button>`).join("")
    : `<button type="button" class="hover-pill-option" data-add-inbox="1">+ Add</button>`;
  el.inboxHoverOptions.querySelectorAll("[data-inbox-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      localStorage.setItem(KEYS.activeInbox, btn.dataset.inboxId);
      expandedMailIds.clear();
      editingMailIds.clear();
      renderInboxHoverPill();
      renderCurrentDigest();
    });
  });
  el.inboxHoverOptions.querySelector("[data-add-inbox]")?.addEventListener("click", openSettingsModal);
}

// --- Hover-Expanding Task Filter Pill ---
function renderTaskFilterHoverPill() {
  el.activeTaskFilterLabel.textContent = activeTaskFilter;
  el.taskFilterOptions.innerHTML = TASK_TAGS.filter((t) => t !== activeTaskFilter)
    .map((t) => `<button type="button" class="hover-pill-option" data-tag="${t}">${t}</button>`)
    .join("");
  el.taskFilterOptions.querySelectorAll("[data-tag]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeTaskFilter = btn.dataset.tag;
      renderTaskFilterHoverPill();
      renderTasks();
    });
  });
}

// --- PC Reminders ---
function parseReminderTime(input) {
  const raw = String(input || "").trim().toLowerCase();
  if (!raw) return null;
  const rel = raw.match(/^(\d+)\s*(m|min|mins|h|hr|hrs)$/);
  if (rel) return Date.now() + Number(rel[1]) * (rel[2].startsWith("h") ? 3600000 : 60000);
  const hm = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (hm) {
    const t = new Date();
    t.setHours(Number(hm[1]), Number(hm[2]), 0, 0);
    if (t.getTime() <= Date.now()) t.setDate(t.getDate() + 1);
    return t.getTime();
  }
  const ts = new Date(raw).getTime();
  return Number.isNaN(ts) ? null : ts;
}
async function ensureNotificationPermission() {
  if (!("Notification" in window)) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  return (await Notification.requestPermission()) === "granted";
}
function checkDueReminders() {
  const tasks = getTasks();
  let changed = false;
  const now = Date.now();
  for (const t of tasks) {
    if (t.done || !t.remindAt || t.reminded) continue;
    if (now >= t.remindAt) {
      t.reminded = true;
      changed = true;
      if ("Notification" in window && Notification.permission === "granted") {
        new Notification("Cadence Reminder", { body: t.title });
      }
    }
  }
  if (changed) { saveTasks(tasks); renderTasks(); }
}
setInterval(checkDueReminders, 15000);

// --- Live Slash Commands Inside New Task Input ---
function getSlashQuery() {
  const val = el.newTaskTitle.value;
  const cursor = el.newTaskTitle.selectionStart ?? val.length;
  const match = val.slice(0, cursor).match(/(?:^|\s)(\/[a-zA-Z0-9]*)$/);
  return match ? { token: match[1], start: cursor - match[1].length, end: cursor } : null;
}

function renderSlashMenu() {
  const q = getSlashQuery();
  if (!q) { el.slashMenu.classList.add("hidden"); slashMatches = []; return; }
  const needle = q.token.toLowerCase();
  slashMatches = SLASH_COMMANDS.filter((c) => c.cmd.startsWith(needle) || c.short.startsWith(needle));
  if (!slashMatches.length) { el.slashMenu.classList.add("hidden"); return; }
  if (slashSelectedIdx >= slashMatches.length) slashSelectedIdx = 0;

  el.slashMenu.innerHTML = slashMatches.map((c, idx) => `
    <button type="button" class="slash-option ${idx === slashSelectedIdx ? "selected" : ""}" data-idx="${idx}">
      <span class="slash-cmd mono">${c.cmd}</span>
      <span class="slash-desc">${escapeHTML(c.desc)}</span>
    </button>
  `).join("");
  el.slashMenu.classList.remove("hidden");

  el.slashMenu.querySelectorAll(".slash-option").forEach((btn) => {
    btn.addEventListener("mousedown", (e) => {
      e.preventDefault();
      applySlashAutocomplete(slashMatches[Number(btn.dataset.idx)]);
    });
  });
}

function applySlashAutocomplete(command) {
  const q = getSlashQuery();
  if (!q || !command) return;
  const val = el.newTaskTitle.value;
  el.newTaskTitle.value = val.slice(0, q.start) + command.insert + val.slice(q.end);
  const pos = q.start + command.insert.length;
  el.newTaskTitle.setSelectionRange(pos, pos);
  el.slashMenu.classList.add("hidden");
  el.newTaskTitle.focus();
}

// Live-apply completed slash tokens straight into the form fields as you type!
function syncLiveSlashCommands() {
  let val = el.newTaskTitle.value;
  let updated = false;

  // Priority: /priority high|medium|low, /p high|med|low, or /p1 /p2 /p3
  val = val.replace(/(?:^|\s)\/(?:priority|p)\s+(high|medium|med|low)(?=\s|$)/gi, (_, p) => {
    const mapped = p.toLowerCase().startsWith("h") ? "high" : p.toLowerCase().startsWith("l") ? "low" : "medium";
    el.newTaskPriority.value = mapped;
    flashField(el.newTaskPriority);
    updated = true;
    return " ";
  });
  val = val.replace(/(?:^|\s)\/p([123])(?=\s|$)/gi, (_, num) => {
    el.newTaskPriority.value = num === "1" ? "high" : num === "2" ? "medium" : "low";
    flashField(el.newTaskPriority);
    updated = true;
    return " ";
  });

  // Tag: /tag school|work|personal|errand or /t ...
  val = val.replace(/(?:^|\s)\/(?:tag|t)\s+(school|work|personal|errand)(?=\s|$)/gi, (_, t) => {
    el.newTaskTag.value = t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
    flashField(el.newTaskTag);
    updated = true;
    return " ";
  });

  // Date: /date today|tomorrow|YYYY-MM-DD or /d ...
  val = val.replace(/(?:^|\s)\/(?:date|d)\s+(today|tomorrow|\d{4}-\d{2}-\d{2})(?=\s|$)/gi, (_, d) => {
    const now = new Date();
    if (d.toLowerCase() === "today") el.newTaskDue.value = toLocalISODate(now);
    else if (d.toLowerCase() === "tomorrow") { now.setDate(now.getDate() + 1); el.newTaskDue.value = toLocalISODate(now); }
    else el.newTaskDue.value = d;
    flashField(el.newTaskDue);
    updated = true;
    return " ";
  });

  // Remind: /remind 10m|2h|18:30 or /r ...
  val = val.replace(/(?:^|\s)\/(?:remind|r)\s+(\d+\s*(?:m|min|mins|h|hr|hrs)|\d{1,2}:\d{2})(?=\s|$)/gi, (_, r) => {
    el.newTaskRemind.value = r.trim();
    flashField(el.newTaskRemind);
    updated = true;
    return " ";
  });

  if (updated) {
    el.newTaskTitle.value = val.replace(/\s{2,}/g, " ").trimStart();
    el.slashMenu.classList.add("hidden");
  }
}

el.newTaskTitle.addEventListener("input", () => {
  syncLiveSlashCommands();
  slashSelectedIdx = 0;
  renderSlashMenu();
});

el.newTaskTitle.addEventListener("keydown", (e) => {
  if (el.slashMenu.classList.contains("hidden") || !slashMatches.length) return;
  if (e.key === "ArrowDown") {
    e.preventDefault(); slashSelectedIdx = (slashSelectedIdx + 1) % slashMatches.length; renderSlashMenu();
  } else if (e.key === "ArrowUp") {
    e.preventDefault(); slashSelectedIdx = (slashSelectedIdx - 1 + slashMatches.length) % slashMatches.length; renderSlashMenu();
  } else if (e.key === "Tab") {
    e.preventDefault();
    applySlashAutocomplete(slashMatches.length === 1 ? slashMatches[0] : slashMatches[slashSelectedIdx]);
  } else if (e.key === "Escape") {
    el.slashMenu.classList.add("hidden");
  }
});

// Fallback parser on submit (handles /subtask and any trailing command)
function extractInlineSubtasks(rawTitle) {
  const subtasks = [];
  const cleanTitle = rawTitle.replace(/\/(?:subtask|s)\s+([^/]+)/gi, (_, s) => {
    const t = s.trim();
    if (t) subtasks.push({ id: makeId("sub"), title: t, done: false });
    return "";
  }).replace(/\s{2,}/g, " ").trim();
  return { title: cleanTitle || "Untitled task", subtasks };
}

// --- API Calls ---
async function callGeminiJSON(settings, prompt) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(settings.model)}:generateContent`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": settings.geminiKey },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json" } }),
  });
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!raw) throw new Error("Gemini returned an empty response.");
  return JSON.parse(raw.replace(/^```json\s*/i, "").replace(/```$/, "").trim());
}

async function fetchEmailsFromBridge(inbox, settings) {
  const url = new URL(inbox.scriptUrl);
  url.searchParams.set("token", inbox.bridgeToken);
  url.searchParams.set("timeframe", settings.timeframe || "1d");
  url.searchParams.set("max", String(settings.maxEmails || 12));
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Apps Script returned HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(`Bridge error: ${data.error}`);
  return data;
}

async function runSummarizer() {
  showError("");
  const settings = getSettings();
  const inbox = getActiveInbox();
  if (!settings.geminiKey || !inbox || !inbox.scriptUrl || !inbox.bridgeToken) {
    openSettingsModal();
    showError("Add your Gemini API key and active inbox URL/token in Settings.");
    return;
  }
  el.paneFetchBtn.disabled = true;
  setLoading(true);
  try {
    const mailData = await fetchEmailsFromBridge(inbox, settings);
    if (!mailData.emails?.length) {
      saveCurrentDigest({ overview: "No matching emails found for this timeframe.", items: [], fetchedAt: mailData.fetchedAt || new Date().toISOString() });
      renderCurrentDigest();
      return;
    }
    const prompt = `
You are an executive email assistant. Summarize the emails below and sort each one into exactly one category:
- "action": Requires a reply, payment, decision, or task.
- "fyi": Useful updates, receipts, or information with no immediate action.
- "noise": Newsletters, promos, automated alerts, or bulk mail.
${settings.focusNote ? `Extra user focus: ${settings.focusNote}` : ""}
Return ONLY valid JSON:
{
  "overview": "2-sentence summary of the inbox.",
  "items": [
    { "emailIndex": 0, "subject": "Clean subject", "sender": "Short sender name", "category": "action", "tldr": "One concise sentence.", "bullets": ["Detail 1"], "deadline": "" }
  ]
}
Emails JSON:
${JSON.stringify(mailData.emails.map((e, i) => ({ emailIndex: i, ...e })))}
`.trim();
    const parsed = await callGeminiJSON(settings, prompt);
    const items = (Array.isArray(parsed.items) ? parsed.items : []).map((item, idx) => {
      const src = mailData.emails[item.emailIndex] || mailData.emails[idx] || {};
      return {
        id: makeId("mail"),
        subject: item.subject || src.subject || "(No Subject)",
        sender: item.sender || src.from || "Unknown",
        category: MAIL_CATEGORIES.some((c) => c.key === item.category) ? item.category : "fyi",
        tldr: item.tldr || "",
        bullets: Array.isArray(item.bullets) ? item.bullets : [],
        deadline: item.deadline || "",
        date: src.date || new Date().toISOString(),
        done: false,
      };
    });
    saveCurrentDigest({ overview: parsed.overview || "Summary ready.", items, fetchedAt: mailData.fetchedAt || new Date().toISOString() });
    expandedMailIds.clear();
    editingMailIds.clear();
    renderCurrentDigest();
  } catch (err) {
    showError(err.message || "Something went wrong.");
  } finally {
    el.paneFetchBtn.disabled = false;
    setLoading(false);
  }
}

async function runWhatShouldIDoNow() {
  const settings = getSettings();
  if (!settings.geminiKey) { closeModal(el.decideModal); openSettingsModal(); showError("Add your Gemini API key in Settings first."); return; }
  const openTasks = getTasks().filter((t) => !t.done).slice(0, 15);
  const actionMail = (getCurrentDigest()?.items || []).filter((m) => !m.done && m.category === "action").slice(0, 10);
  if (!openTasks.length && !actionMail.length) { el.decideOutput.textContent = "You're all clear—no open tasks or Action Needed emails right now."; return; }
  el.runDecideBtn.disabled = true;
  setLoading(true);
  el.decideOutput.textContent = "Thinking...";
  try {
    const prompt = `
Pick the best 1 to 2 things the user should do RIGHT NOW based on their context.
User context: ${el.decideContextInput.value.trim() || "moderate time and energy"}
Open tasks: ${JSON.stringify(openTasks.map((t) => ({ title: t.title, priority: t.priority, tag: t.tag, due: t.due })))}
Action Needed emails: ${JSON.stringify(actionMail.map((m) => ({ subject: m.subject, sender: m.sender, deadline: m.deadline, tldr: m.tldr })))}
Return ONLY valid JSON: { "recommendation": "Direct, practical 3-4 line recommendation explaining what to do first and why." }
`.trim();
    const parsed = await callGeminiJSON(settings, prompt);
    el.decideOutput.textContent = parsed.recommendation || "Start with your highest-priority item due soonest.";
  } catch (err) {
    el.decideOutput.textContent = `Error: ${err.message}`;
  } finally {
    el.runDecideBtn.disabled = false;
    setLoading(false);
  }
}

async function extractTasksFromScratchpad() {
  const text = el.scratchpadText.value.trim();
  if (!text) { el.scratchpadStatus.textContent = "Write notes first"; return; }
  const settings = getSettings();
  if (!settings.geminiKey) { openSettingsModal(); showError("Add your Gemini API key in Settings."); return; }
  el.extractTasksBtn.disabled = true;
  setLoading(true);
  el.scratchpadStatus.textContent = "Extracting...";
  try {
    const parsed = await callGeminiJSON(settings, `Extract actionable tasks from the notes below.\nReturn ONLY valid JSON:\n{ "tasks": [ { "title": "Short title", "priority": "medium", "tag": "Personal", "due": "", "note": "", "subtasks": [] } ] }\nNotes:\n${text}`);
    const extracted = Array.isArray(parsed.tasks) ? parsed.tasks : [];
    const tasks = getTasks();
    extracted.forEach((t) => {
      tasks.unshift({
        id: makeId("task"),
        title: String(t.title || "Untitled task").trim(),
        priority: ["high", "medium", "low"].includes(t.priority) ? t.priority : "medium",
        tag: TASK_TAGS.includes(t.tag) && t.tag !== "All" ? t.tag : "Personal",
        due: t.due || "",
        note: t.note || "",
        done: false,
        subtasks: Array.isArray(t.subtasks) ? t.subtasks.map((s) => ({ id: makeId("sub"), title: String(s), done: false })) : [],
      });
    });
    saveTasks(tasks);
    renderTasks();
    el.scratchpadStatus.textContent = `Added ${extracted.length}`;
  } catch (err) {
    showError(err.message);
    el.scratchpadStatus.textContent = "Error";
  } finally {
    el.extractTasksBtn.disabled = false;
    setLoading(false);
  }
}

// --- Settings Modal ---
function renderInboxEditorList() {
  el.inboxList.innerHTML = draftInboxes.length
    ? draftInboxes.map((inbox, idx) => `
      <div class="inbox-editor-card" data-idx="${idx}">
        <div class="inbox-editor-top">
          <input type="text" class="inbox-name-input" value="${escapeHTML(inbox.name)}" placeholder="Inbox name" />
          <button type="button" class="btn btn-danger btn-sm remove-inbox-btn">Remove</button>
        </div>
        <div class="field"><label>Apps Script Web App URL</label><input type="url" class="mono inbox-url-input" value="${escapeHTML(inbox.scriptUrl)}" placeholder="https://script.google.com/macros/s/.../exec" /></div>
        <div class="field"><label>Apps Script API_TOKEN</label><input type="password" class="mono inbox-token-input" value="${escapeHTML(inbox.bridgeToken)}" placeholder="Secret token" /></div>
      </div>`).join("")
    : `<p class="muted">Click <strong>+ Add Inbox</strong> to connect a Gmail account.</p>`;
  el.inboxList.querySelectorAll(".inbox-editor-card").forEach((card) => {
    const idx = Number(card.dataset.idx);
    card.querySelector(".inbox-name-input").addEventListener("input", (e) => { draftInboxes[idx].name = e.target.value; });
    card.querySelector(".inbox-url-input").addEventListener("input", (e) => { draftInboxes[idx].scriptUrl = e.target.value; });
    card.querySelector(".inbox-token-input").addEventListener("input", (e) => { draftInboxes[idx].bridgeToken = e.target.value; });
    card.querySelector(".remove-inbox-btn").addEventListener("click", () => { draftInboxes.splice(idx, 1); renderInboxEditorList(); });
  });
}

function openSettingsModal() {
  const s = getSettings();
  el.geminiKeyInput.value = s.geminiKey || "";
  el.modelSelect.value = s.model || "gemini-3.8-flash";
  el.timeframeSelect.value = s.timeframe || "1d";
  el.maxEmailsInput.value = s.maxEmails || 12;
  el.pruneDaysInput.value = s.pruneDays || 3;
  el.focusNoteInput.value = s.focusNote || "";
  draftInboxes = s.inboxes.map((i) => ({ ...i }));
  renderInboxEditorList();
  openModal(el.settingsModal);
}

function handleSaveSettings() {
  const cleanedInboxes = draftInboxes.map((i, idx) => ({
    id: i.id || makeId("inbox"),
    name: i.name.trim() || `Inbox ${idx + 1}`,
    scriptUrl: i.scriptUrl.trim(),
    bridgeToken: i.bridgeToken.trim(),
  }));
  saveJSON(KEYS.settings, {
    geminiKey: el.geminiKeyInput.value.trim(),
    model: el.modelSelect.value,
    timeframe: el.timeframeSelect.value,
    maxEmails: Math.min(Math.max(Number(el.maxEmailsInput.value) || 12, 1), 30),
    pruneDays: Math.max(Number(el.pruneDaysInput.value) || 3, 1),
    focusNote: el.focusNoteInput.value.trim(),
    inboxes: cleanedInboxes,
  });
  if (!cleanedInboxes.some((i) => i.id === localStorage.getItem(KEYS.activeInbox))) {
    localStorage.setItem(KEYS.activeInbox, cleanedInboxes[0]?.id || "");
  }
  renderInboxHoverPill();
  renderCurrentDigest();
  closeModal(el.settingsModal);
}

// --- Render Inbox Digest ---
function renderCurrentDigest() {
  const current = getCurrentDigest();
  const activeInbox = getActiveInbox();
  if (!current || !Array.isArray(current.items)) {
    el.overviewText.innerHTML = activeInbox
      ? `No cached digest for <strong>${escapeHTML(activeInbox.name)}</strong> yet.`
      : `Add an inbox in Settings to get started.`;
    el.lastUpdated.textContent = "No cache";
    renderMailGroups([]);
    return;
  }
  el.overviewText.textContent = current.overview || "";
  el.lastUpdated.textContent = current.fetchedAt
    ? new Date(current.fetchedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : "Cached";
  renderMailGroups(current.items);
}

function renderMailGroups(items) {
  el.groupsContainer.innerHTML = MAIL_CATEGORIES.map((cat) => {
    const groupItems = items.filter((item) => item.category === cat.key);
    const isCollapsed = collapsedMailGroups.has(cat.key);
    const bodyHtml = isCollapsed ? "" : `<div class="group-list" data-category="${cat.key}">${
      groupItems.length ? groupItems.map((i) => renderEmailCard(i)).join("") : `<div class="empty-drop">Drag emails here</div>`
    }</div>`;
    return `<div class="group-block" data-category="${cat.key}">
      <button type="button" class="group-header ${cat.key}" data-toggle-group="${cat.key}">
        <span class="group-header-left"><span>${isCollapsed ? "▸" : "▾"}</span><span>${cat.label}</span></span>
        <span class="mono">${groupItems.length}</span>
      </button>${bodyHtml}</div>`;
  }).join("");
  wireMailGroupEvents();
  wireMailCardEvents();
}

function renderEmailCard(item) {
  const isExpanded = expandedMailIds.has(item.id);
  const isEditing = editingMailIds.has(item.id);
  const shortDate = formatShortDate(item.date);
  const detailsHtml = isEditing
    ? `<form class="edit-form mail-edit-form" data-id="${item.id}">
        <input type="text" name="subject" value="${escapeHTML(item.subject)}" />
        <div class="edit-grid-2">
          <select name="category">${MAIL_CATEGORIES.map((c) => `<option value="${c.key}" ${c.key === item.category ? "selected" : ""}>${c.label}</option>`).join("")}</select>
          <input type="text" name="deadline" value="${escapeHTML(item.deadline || "")}" placeholder="Deadline" />
        </div>
        <textarea name="tldr">${escapeHTML(item.tldr)}</textarea>
        <div class="detail-toolbar"><button type="submit" class="btn btn-primary btn-sm">Save</button><button type="button" class="btn btn-ghost btn-sm cancel-mail-edit">Cancel</button></div>
      </form>`
    : `${item.bullets?.length ? `<ul>${item.bullets.map((b) => `<li>${escapeHTML(b)}</li>`).join("")}</ul>` : ""}
       <div class="detail-toolbar">
         ${item.deadline ? `<span class="deadline-pill mono">Due: ${escapeHTML(item.deadline)}</span>` : ""}
         <button type="button" class="btn-tiny edit-mail-btn">Edit</button>
         <button type="button" class="btn-tiny send-to-task-btn">→ Task</button>
       </div>`;
  return `<article class="email-card ${item.done ? "is-done" : ""}" draggable="true" data-id="${item.id}" data-category="${item.category}">
    <div class="email-row-head">
      <span class="drag-handle" title="Drag to reorder or drop onto Tasks">⋮⋮</span>
      <input type="checkbox" class="done-checkbox mail-done-cb" ${item.done ? "checked" : ""} aria-label="Mark done" />
      <div class="email-main-trigger">
        <span class="email-subject">${escapeHTML(item.subject)}</span>
        <div class="email-submeta mono"><span>${escapeHTML(item.sender)}</span>${shortDate ? `<span>· ${shortDate}</span>` : ""}${item.deadline ? `<span class="deadline-pill">${escapeHTML(item.deadline)}</span>` : ""}</div>
        <div class="email-tldr">${escapeHTML(item.tldr)}</div>
      </div>
      <button type="button" class="icon-btn-sm danger delete-mail-btn" title="Delete">×</button>
    </div>
    ${isExpanded ? `<div class="email-details">${detailsHtml}</div>` : ""}
  </article>`;
}

function mutateCurrentMail(fn) {
  const current = getCurrentDigest();
  if (!current) return;
  fn(current);
  saveCurrentDigest(current);
  renderCurrentDigest();
}

function promoteEmailToTask(emailId) {
  const mail = getCurrentDigest()?.items.find((m) => m.id === emailId);
  if (!mail) return;
  const tasks = getTasks();
  tasks.unshift({
    id: makeId("task"),
    title: mail.subject,
    priority: mail.category === "action" ? "high" : mail.category === "fyi" ? "medium" : "low",
    tag: "Personal",
    due: "",
    note: `From ${mail.sender}${mail.deadline ? ` · Due: ${mail.deadline}` : ""}\n${mail.tldr}`,
    done: false,
    subtasks: (mail.bullets || []).slice(0, 4).map((b) => ({ id: makeId("sub"), title: b, done: false })),
  });
  saveTasks(tasks);
  renderTasks();
}

function wireMailGroupEvents() {
  el.groupsContainer.querySelectorAll("[data-toggle-group]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cat = btn.dataset.toggleGroup;
      if (collapsedMailGroups.has(cat)) collapsedMailGroups.delete(cat); else collapsedMailGroups.add(cat);
      renderCurrentDigest();
    });
  });
  el.groupsContainer.querySelectorAll(".group-block").forEach((block) => {
    const targetCategory = block.dataset.category;
    block.addEventListener("dragover", (e) => { if (dragState.type !== "email") return; e.preventDefault(); block.classList.add("drag-over"); });
    block.addEventListener("dragleave", (e) => { if (!block.contains(e.relatedTarget)) block.classList.remove("drag-over"); });
    block.addEventListener("drop", (e) => { if (dragState.type !== "email") return; e.preventDefault(); block.classList.remove("drag-over"); collapsedMailGroups.delete(targetCategory); moveMailItem(dragState.id, targetCategory, null); });
  });
}

function wireMailCardEvents() {
  el.groupsContainer.querySelectorAll(".email-card").forEach((card) => {
    const id = card.dataset.id;
    card.querySelector(".mail-done-cb").addEventListener("change", (e) => {
      mutateCurrentMail((d) => { const m = d.items.find((x) => x.id === id); if (m) m.done = e.target.checked; });
    });
    card.querySelector(".email-main-trigger").addEventListener("click", () => {
      if (expandedMailIds.has(id)) { expandedMailIds.delete(id); editingMailIds.delete(id); } else expandedMailIds.add(id);
      renderCurrentDigest();
    });
    card.querySelector(".delete-mail-btn").addEventListener("click", () => {
      expandedMailIds.delete(id); editingMailIds.delete(id);
      mutateCurrentMail((d) => { d.items = d.items.filter((x) => x.id !== id); });
    });
    card.querySelector(".edit-mail-btn")?.addEventListener("click", () => { editingMailIds.add(id); renderCurrentDigest(); });
    card.querySelector(".send-to-task-btn")?.addEventListener("click", () => promoteEmailToTask(id));
    card.querySelector(".cancel-mail-edit")?.addEventListener("click", () => { editingMailIds.delete(id); renderCurrentDigest(); });
    card.querySelector(".mail-edit-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      editingMailIds.delete(id);
      mutateCurrentMail((d) => {
        const m = d.items.find((x) => x.id === id);
        if (!m) return;
        m.subject = String(fd.get("subject") || "").trim() || m.subject;
        m.category = String(fd.get("category") || m.category);
        m.deadline = String(fd.get("deadline") || "").trim();
        m.tldr = String(fd.get("tldr") || "").trim();
      });
    });
    card.addEventListener("dragstart", (e) => { dragState = { type: "email", id }; card.classList.add("dragging"); e.dataTransfer.effectAllowed = "copyMove"; e.dataTransfer.setData("text/plain", `email:${id}`); });
    card.addEventListener("dragend", () => {
      dragState = { type: null, id: null }; card.classList.remove("dragging");
      document.querySelectorAll(".drag-over, .drag-target-top, .email-drag-over").forEach((n) => n.classList.remove("drag-over", "drag-target-top", "email-drag-over"));
    });
    card.addEventListener("dragover", (e) => { if (dragState.type !== "email" || dragState.id === id) return; e.preventDefault(); e.stopPropagation(); document.querySelectorAll(".drag-target-top").forEach((n) => n.classList.remove("drag-target-top")); card.classList.add("drag-target-top"); });
    card.addEventListener("drop", (e) => { if (dragState.type !== "email" || dragState.id === id) return; e.preventDefault(); e.stopPropagation(); moveMailItem(dragState.id, card.dataset.category, id); });
  });
}

function moveMailItem(sourceId, targetCategory, beforeId) {
  mutateCurrentMail((d) => {
    const idx = d.items.findIndex((x) => x.id === sourceId);
    if (idx === -1) return;
    const [moved] = d.items.splice(idx, 1);
    moved.category = targetCategory;
    if (beforeId) { const ti = d.items.findIndex((x) => x.id === beforeId); if (ti !== -1) { d.items.splice(ti, 0, moved); return; } }
    d.items.push(moved);
  });
}

// --- Render Tasks & Subtasks ---
function renderTasks() {
  const allTasks = getTasks();
  el.taskCountChip.textContent = `${allTasks.filter((t) => !t.done).length} open`;
  const visible = activeTaskFilter === "All" ? allTasks : allTasks.filter((t) => t.tag === activeTaskFilter);
  if (!visible.length) {
    el.tasksList.innerHTML = `<p class="muted" style="padding:8px 2px;">No tasks here yet.</p>`;
    return;
  }
  el.tasksList.innerHTML = visible.map((t) => renderTaskCard(t)).join("");
  wireTaskCardEvents();
}

function renderTaskCard(task) {
  const isExpanded = expandedTaskIds.has(task.id);
  const isEditing = editingTaskIds.has(task.id);
  const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
  const subDone = subtasks.filter((s) => s.done).length;
  const dueText = task.due ? formatShortDate(task.due) : "";
  const remindLabel = task.remindAt && !task.reminded ? new Date(task.remindAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";

  const expandedBody = isEditing
    ? `<form class="edit-form task-edit-form" data-id="${task.id}">
        <input type="text" name="title" value="${escapeHTML(task.title)}" required />
        <div class="edit-grid-3">
          <select name="priority"><option value="high" ${task.priority === "high" ? "selected" : ""}>High</option><option value="medium" ${task.priority === "medium" ? "selected" : ""}>Medium</option><option value="low" ${task.priority === "low" ? "selected" : ""}>Low</option></select>
          <select name="tag">${TASK_TAGS.filter((t) => t !== "All").map((t) => `<option value="${t}" ${task.tag === t ? "selected" : ""}>${t}</option>`).join("")}</select>
          <input type="date" name="due" value="${escapeHTML(task.due || "")}" class="mono" />
        </div>
        <textarea name="note" placeholder="Optional note...">${escapeHTML(task.note || "")}</textarea>
        <div class="detail-toolbar"><button type="submit" class="btn btn-primary btn-sm">Save</button><button type="button" class="btn btn-ghost btn-sm cancel-task-edit">Cancel</button></div>
      </form>`
    : `${task.note ? `<p class="task-note">${escapeHTML(task.note)}</p>` : ""}
       <div class="subtask-list">${subtasks.map((s) => `<div class="subtask-row ${s.done ? "is-done" : ""}" data-sub-id="${s.id}"><input type="checkbox" class="done-checkbox sub-done-cb" ${s.done ? "checked" : ""} /><span>${escapeHTML(s.title)}</span><button type="button" class="icon-btn-sm danger delete-sub-btn">×</button></div>`).join("")}</div>
       <form class="subtask-add-form" data-id="${task.id}"><input type="text" name="subTitle" placeholder="+ Add subtask..." /><button type="submit" class="btn-tiny">Add</button></form>
       <div class="detail-toolbar"><button type="button" class="btn-tiny edit-task-btn">Edit Task</button></div>`;

  return `<article class="task-card ${task.done ? "is-done" : ""}" draggable="true" data-id="${task.id}">
    <div class="task-head">
      <span class="drag-handle" title="Drag to reorder">⋮⋮</span>
      <input type="checkbox" class="done-checkbox task-done-cb" ${task.done ? "checked" : ""} aria-label="Complete task" />
      <div class="task-main">
        <div class="task-title-line"><span class="priority-dot ${escapeHTML(task.priority)}"></span><span class="task-title">${escapeHTML(task.title)}</span></div>
        <div class="task-meta mono">
          <span class="tag-pill">${escapeHTML(task.tag)}</span>
          ${dueText ? `<span>Due ${dueText}</span>` : ""}
          ${remindLabel ? `<span class="remind-pill">🔔 ${remindLabel}</span>` : ""}
          ${subtasks.length ? `<span>▸ ${subDone}/${subtasks.length}</span>` : ""}
        </div>
      </div>
      <button type="button" class="icon-btn-sm danger delete-task-btn" title="Delete task">×</button>
    </div>
    ${isExpanded ? `<div class="task-expand-body">${expandedBody}</div>` : ""}
  </article>`;
}

function mutateTasks(fn) {
  const tasks = getTasks();
  fn(tasks);
  saveTasks(tasks);
  renderTasks();
}

function wireTaskCardEvents() {
  el.tasksList.querySelectorAll(".task-card").forEach((card) => {
    const id = card.dataset.id;
    card.querySelector(".task-done-cb").addEventListener("change", (e) => { mutateTasks((tasks) => { const t = tasks.find((x) => x.id === id); if (t) t.done = e.target.checked; }); });
    card.querySelector(".task-main").addEventListener("click", () => { if (expandedTaskIds.has(id)) { expandedTaskIds.delete(id); editingTaskIds.delete(id); } else expandedTaskIds.add(id); renderTasks(); });
    card.querySelector(".delete-task-btn").addEventListener("click", () => { expandedTaskIds.delete(id); editingTaskIds.delete(id); mutateTasks((tasks) => { const i = tasks.findIndex((x) => x.id === id); if (i !== -1) tasks.splice(i, 1); }); });
    card.querySelectorAll(".subtask-row").forEach((row) => {
      const subId = row.dataset.subId;
      row.querySelector(".sub-done-cb").addEventListener("change", (e) => { mutateTasks((tasks) => { const s = tasks.find((x) => x.id === id)?.subtasks?.find((x) => x.id === subId); if (s) s.done = e.target.checked; }); });
      row.querySelector(".delete-sub-btn").addEventListener("click", () => { mutateTasks((tasks) => { const t = tasks.find((x) => x.id === id); if (t) t.subtasks = t.subtasks.filter((x) => x.id !== subId); }); });
    });
    card.querySelector(".subtask-add-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const title = String(new FormData(e.target).get("subTitle") || "").trim();
      if (!title) return;
      mutateTasks((tasks) => { const t = tasks.find((x) => x.id === id); if (!t) return; if (!Array.isArray(t.subtasks)) t.subtasks = []; t.subtasks.push({ id: makeId("sub"), title, done: false }); });
    });
    card.querySelector(".edit-task-btn")?.addEventListener("click", () => { editingTaskIds.add(id); renderTasks(); });
    card.querySelector(".cancel-task-edit")?.addEventListener("click", () => { editingTaskIds.delete(id); renderTasks(); });
    card.querySelector(".task-edit-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      editingTaskIds.delete(id);
      mutateTasks((tasks) => {
        const t = tasks.find((x) => x.id === id);
        if (!t) return;
        t.title = String(fd.get("title") || "").trim() || t.title;
        t.priority = String(fd.get("priority") || t.priority);
        t.tag = String(fd.get("tag") || t.tag);
        t.due = String(fd.get("due") || "");
        t.note = String(fd.get("note") || "").trim();
      });
    });
    card.addEventListener("dragstart", (e) => { dragState = { type: "task", id }; card.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", `task:${id}`); });
    card.addEventListener("dragend", () => { dragState = { type: null, id: null }; card.classList.remove("dragging"); document.querySelectorAll(".drag-target-top").forEach((n) => n.classList.remove("drag-target-top")); });
    card.addEventListener("dragover", (e) => { if (dragState.type !== "task" || dragState.id === id) return; e.preventDefault(); e.stopPropagation(); document.querySelectorAll(".drag-target-top").forEach((n) => n.classList.remove("drag-target-top")); card.classList.add("drag-target-top"); });
    card.addEventListener("drop", (e) => {
      if (dragState.type !== "task" || dragState.id === id) return;
      e.preventDefault(); e.stopPropagation();
      mutateTasks((tasks) => { const f = tasks.findIndex((x) => x.id === dragState.id); const t = tasks.findIndex((x) => x.id === id); if (f === -1 || t === -1) return; const [m] = tasks.splice(f, 1); tasks.splice(t, 0, m); });
    });
  });
}

el.tasksPane.addEventListener("dragover", (e) => { if (dragState.type === "email") { e.preventDefault(); el.tasksPane.classList.add("email-drag-over"); } });
el.tasksPane.addEventListener("dragleave", (e) => { if (!el.tasksPane.contains(e.relatedTarget)) el.tasksPane.classList.remove("email-drag-over"); });
el.tasksPane.addEventListener("drop", (e) => { if (dragState.type !== "email") return; e.preventDefault(); el.tasksPane.classList.remove("email-drag-over"); promoteEmailToTask(dragState.id); });

// --- Scratchpad ---
function openScratchpad() { el.scratchpadBackdrop.classList.add("open"); el.scratchpadDrawer.classList.add("open"); setTimeout(() => el.scratchpadText.focus(), 180); }
function closeScratchpad() { el.scratchpadBackdrop.classList.remove("open"); el.scratchpadDrawer.classList.remove("open"); }
el.scratchpadText.addEventListener("input", () => { localStorage.setItem(KEYS.scratchpad, el.scratchpadText.value); el.scratchpadStatus.textContent = "Saved"; });
el.clearScratchpadBtn.addEventListener("click", () => { el.scratchpadText.value = ""; localStorage.setItem(KEYS.scratchpad, ""); el.scratchpadStatus.textContent = "Cleared"; });
el.extractTasksBtn.addEventListener("click", extractTasksFromScratchpad);
el.scratchpadToggleBtn.addEventListener("click", openScratchpad);
el.closeScratchpadBtn.addEventListener("click", closeScratchpad);
el.scratchpadBackdrop.addEventListener("click", closeScratchpad);

// --- Command Palette ---
function buildCmdList(query) {
  const q = query.trim().toLowerCase();
  const actions = [
    { group: "Actions", label: "New Task", sub: "Tasks", run: () => { el.quickAddCollapsible.classList.add("open"); setTimeout(() => el.newTaskTitle.focus(), 160); } },
    { group: "Actions", label: "What should I do now?", sub: "AI", run: () => openModal(el.decideModal) },
    { group: "Actions", label: "Open Scratchpad", sub: "Notes", run: openScratchpad },
    { group: "Actions", label: "Fetch & Summarize Mail", sub: "Gmail", run: runSummarizer },
    { group: "Actions", label: "Toggle Dark / Light Theme", sub: "UI", run: () => el.themeBtn.click() },
    { group: "Actions", label: "Open Settings & Inboxes", sub: "Config", run: openSettingsModal },
    { group: "Actions", label: "Delete Checked Emails", sub: "Cleanup", run: deleteCheckedMail },
    { group: "Actions", label: "Prune Old Emails", sub: "Cleanup", run: deleteOldMail },
  ];
  const taskMatches = getTasks().map((t) => ({ group: "Tasks", label: t.title, sub: `${t.tag} · ${t.priority}`, run: () => { activeTaskFilter = "All"; expandedTaskIds.add(t.id); renderTaskFilterHoverPill(); renderTasks(); } }));
  const mailMatches = (getCurrentDigest()?.items || []).map((m) => ({ group: "Emails", label: m.subject, sub: m.sender, run: () => { collapsedMailGroups.delete(m.category); expandedMailIds.add(m.id); renderCurrentDigest(); } }));
  const all = [...actions, ...taskMatches, ...mailMatches];
  return q ? all.filter((i) => i.label.toLowerCase().includes(q) || i.sub.toLowerCase().includes(q)) : all.slice(0, 14);
}
function renderCmdResults() {
  cmdItems = buildCmdList(el.cmdInput.value);
  if (cmdSelectedIdx >= cmdItems.length) cmdSelectedIdx = 0;
  if (!cmdItems.length) { el.cmdResults.innerHTML = `<p class="muted" style="padding:12px;">No matches found.</p>`; return; }
  let lastGroup = "";
  el.cmdResults.innerHTML = cmdItems.map((item, idx) => {
    const g = item.group !== lastGroup ? `<div class="cmd-group-label">${escapeHTML(item.group)}</div>` : "";
    lastGroup = item.group;
    return `${g}<button type="button" class="cmd-item ${idx === cmdSelectedIdx ? "selected" : ""}" data-cmd-idx="${idx}"><span>${escapeHTML(item.label)}</span><span class="cmd-item-sub mono">${escapeHTML(item.sub)}</span></button>`;
  }).join("");
  el.cmdResults.querySelectorAll(".cmd-item").forEach((btn) => {
    btn.addEventListener("click", () => { const item = cmdItems[Number(btn.dataset.cmdIdx)]; closeModal(el.cmdModal); if (item) item.run(); });
  });
}
function openCommandPalette() { el.cmdInput.value = ""; cmdSelectedIdx = 0; renderCmdResults(); openModal(el.cmdModal); setTimeout(() => el.cmdInput.focus(), 120); }
el.cmdTriggerBtn.addEventListener("click", openCommandPalette);
el.cmdInput.addEventListener("input", () => { cmdSelectedIdx = 0; renderCmdResults(); });
el.cmdInput.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown") { e.preventDefault(); cmdSelectedIdx = (cmdSelectedIdx + 1) % Math.max(cmdItems.length, 1); renderCmdResults(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); cmdSelectedIdx = (cmdSelectedIdx - 1 + Math.max(cmdItems.length, 1)) % Math.max(cmdItems.length, 1); renderCmdResults(); }
  else if (e.key === "Enter" && cmdItems[cmdSelectedIdx]) { e.preventDefault(); const c = cmdItems[cmdSelectedIdx]; closeModal(el.cmdModal); c.run(); }
});
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    if (el.cmdModal.classList.contains("open")) closeModal(el.cmdModal); else openCommandPalette();
  }
  if (e.key === "Escape") { closeModal(el.cmdModal); closeModal(el.settingsModal); closeModal(el.guideModal); closeModal(el.decideModal); closeScratchpad(); closeAllMenus(); }
});

// --- Cleanup Helpers ---
function deleteCheckedMail() { mutateCurrentMail((d) => { d.items = d.items.filter((i) => !i.done); }); }
function deleteOldMail() {
  const days = Math.max(Number(getSettings().pruneDays) || 3, 1);
  const cutoff = Date.now() - days * 86400000;
  mutateCurrentMail((d) => { d.items = d.items.filter((i) => { const ts = new Date(i.date).getTime(); return Number.isNaN(ts) || ts >= cutoff; }); });
}

// --- Event Wiring ---
el.decideNowBtn.addEventListener("click", () => openModal(el.decideModal));
el.runDecideBtn.addEventListener("click", runWhatShouldIDoNow);
el.syncMailBtn.addEventListener("click", runSummarizer);
el.paneFetchBtn.addEventListener("click", runSummarizer);
el.inboxMenuBtn.addEventListener("click", (e) => { e.stopPropagation(); el.taskMenu.classList.add("hidden"); el.accentPopover.classList.add("hidden"); el.inboxMenu.classList.toggle("hidden"); });
el.taskMenuBtn.addEventListener("click", (e) => { e.stopPropagation(); el.inboxMenu.classList.add("hidden"); el.accentPopover.classList.add("hidden"); el.taskMenu.classList.toggle("hidden"); });
document.addEventListener("click", closeAllMenus);
el.deleteCheckedMailBtn.addEventListener("click", deleteCheckedMail);
el.deleteOldMailBtn.addEventListener("click", deleteOldMail);
el.clearCacheBtn.addEventListener("click", () => { saveCurrentDigest(null); expandedMailIds.clear(); editingMailIds.clear(); renderCurrentDigest(); });
el.clearDoneTasksBtn.addEventListener("click", () => { mutateTasks((tasks) => { for (let i = tasks.length - 1; i >= 0; i--) if (tasks[i].done) tasks.splice(i, 1); }); });

el.toggleQuickAddBtn.addEventListener("click", () => {
  el.quickAddCollapsible.classList.toggle("open");
  if (el.quickAddCollapsible.classList.contains("open")) setTimeout(() => el.newTaskTitle.focus(), 180);
});
el.cancelQuickAddBtn.addEventListener("click", () => { el.quickAddCollapsible.classList.remove("open"); el.slashMenu.classList.add("hidden"); });

el.quickAddForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  syncLiveSlashCommands();
  const { title, subtasks } = extractInlineSubtasks(el.newTaskTitle.value.trim());
  const remindAt = parseReminderTime(el.newTaskRemind.value.trim());
  if (remindAt) await ensureNotificationPermission();

  mutateTasks((tasks) => {
    tasks.unshift({
      id: makeId("task"),
      title,
      priority: el.newTaskPriority.value,
      tag: el.newTaskTag.value,
      due: el.newTaskDue.value,
      remindAt: remindAt || null,
      reminded: false,
      note: "",
      done: false,
      subtasks,
    });
  });

  el.quickAddForm.reset();
  el.slashMenu.classList.add("hidden");
  el.quickAddCollapsible.classList.remove("open");
});

el.settingsBtn.addEventListener("click", openSettingsModal);
el.addInboxBtn.addEventListener("click", () => { draftInboxes.push({ id: makeId("inbox"), name: `Inbox ${draftInboxes.length + 1}`, scriptUrl: "", bridgeToken: "" }); renderInboxEditorList(); });
el.saveSettingsBtn.addEventListener("click", handleSaveSettings);
el.guideBtn.addEventListener("click", () => openModal(el.guideModal));
el.guideStartBtn.addEventListener("click", () => { localStorage.setItem(KEYS.seenGuide, "1"); closeModal(el.guideModal); });
el.themeBtn.addEventListener("click", () => applyTheme((document.documentElement.getAttribute("data-theme") || "dark") === "dark" ? "light" : "dark"));
document.querySelectorAll("[data-close]").forEach((btn) => { btn.addEventListener("click", () => { const t = document.getElementById(btn.dataset.close); if (t) closeModal(t); }); });
[el.cmdModal, el.settingsModal, el.guideModal, el.decideModal].forEach((modal) => { modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(modal); }); });

// --- Init ---
(function init() {
  el.cmdShortcutLabel.textContent = navigator.platform.toUpperCase().includes("MAC") ? "⌘ K" : "Ctrl K";
  applyTheme(localStorage.getItem(KEYS.theme) || "dark");
  const savedAccent = localStorage.getItem(KEYS.accent);
  if (savedAccent) applyAccent(savedAccent);
  else el.accentPopover.querySelector(".accent-swatch")?.classList.add("active");

  el.scratchpadText.value = localStorage.getItem(KEYS.scratchpad) || "";
  renderInboxHoverPill();
  renderCurrentDigest();
  renderTaskFilterHoverPill();
  renderTasks();
  if (!localStorage.getItem(KEYS.seenGuide)) openModal(el.guideModal);
})();