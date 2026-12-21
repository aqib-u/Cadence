const KEYS = {
  settings: "ws_settings_v1",
  digests: "gdl_digests_v2",
  activeInbox: "gdl_active_inbox_v2",
  tasks: "ws_tasks_v1",
  netSchema: "cadence_net_schema_v2",
  netRows: "cadence_net_rows_v2",
  appSchema: "cadence_app_schema_v1",
  appRows: "cadence_app_rows_v1",
  calEvents: "cadence_cal_events_v1",
  scratchpad: "ws_scratchpad_v1",
  layout: "cadence_layout_v4",
  theme: "gdl_theme_v1",
  accent: "cadence_accent_v1",
  fontMood: "cadence_font_mood_v1",
  seenGuide: "cadence_seen_guide_v5",
};

const PRESET_COLORS = ["#528bff", "#8b5cf6", "#10b981", "#f59e0b", "#f43f5e", "#06b6d4"];
const MAIL_CATEGORIES = [
  { key: "action", label: "Action Needed" },
  { key: "fyi", label: "Waiting / FYI" },
  { key: "noise", label: "Low Priority / Noise" },
];
const TASK_TAGS = ["All", "School", "Work", "Personal", "Errand"];
const DEFAULT_NET_SCHEMA = [
  { id: "col_name", name: "Name", type: "text" },
  { id: "col_role", name: "Company / Role", type: "text" },
  { id: "col_status", name: "Status", type: "dropdown", options: [
    { label: "To Reach Out", color: "#8b99b0" }, { label: "Reached Out", color: "#528bff" },
    { label: "Scheduled", color: "#f59e0b" }, { label: "Connected", color: "#10b981" },
  ]},
  { id: "col_linkedin", name: "LinkedIn", type: "url" },
  { id: "col_phone", name: "Phone", type: "phone" },
  { id: "col_last", name: "Last Contact", type: "date" },
];
const DEFAULT_APP_SCHEMA = [
  { id: "app_company", name: "Company", type: "text" },
  { id: "app_role", name: "Role", type: "text" },
  { id: "app_status", name: "Status", type: "dropdown", options: [
    { label: "Saved", color: "#8b99b0" }, { label: "Applied", color: "#528bff" },
    { label: "Interview", color: "#f59e0b" }, { label: "Offer", color: "#10b981" }, { label: "Rejected", color: "#f43f5e" },
  ]},
  { id: "app_link", name: "Link", type: "url" },
  { id: "app_deadline", name: "Deadline", type: "date" },
  { id: "app_notes", name: "Notes", type: "text" },
];

let collapsedMailGroups = new Set(["noise"]);
let activeTaskFilter = "All";
let activeSheet = "networking";
let calView = "month";
let calViewDate = new Date();
let netSort = { colId: null, dir: null };
let editingUrlCell = null;
let draftInboxes = [];
let taskUndoStack = [];
let layout = {
  colPct: 42,
  leftRowPct: 60,
  rightRowPct: 60,
  splitMode: false,
  hidden: { postbox: false, calendar: false, tasks: false, networking: false },
};

const el = {
  accentDotBtn: document.getElementById("accentDotBtn"),
  accentPopover: document.getElementById("accentPopover"),
  syncStatusPill: document.getElementById("syncStatusPill"),
  syncStatusText: document.getElementById("syncStatusText"),
  cmdTriggerBtn: document.getElementById("cmdTriggerBtn"),
  cmdShortcutLabel: document.getElementById("cmdShortcutLabel"),
  activeInboxLabel: document.getElementById("activeInboxLabel"),
  inboxHoverOptions: document.getElementById("inboxHoverOptions"),
  undoBtn: document.getElementById("undoBtn"),
  decideNowBtn: document.getElementById("decideNowBtn"),
  scratchpadToggleBtn: document.getElementById("scratchpadToggleBtn"),
  syncMailBtn: document.getElementById("syncMailBtn"),
  settingsBtn: document.getElementById("settingsBtn"),
  guideBtn: document.getElementById("guideBtn"),
  themeBtn: document.getElementById("themeBtn"),
  errorBox: document.getElementById("errorBox"),
  errorText: document.getElementById("errorText"),
  errorCloseBtn: document.getElementById("errorCloseBtn"),

  pairedWorkspace: document.getElementById("pairedWorkspace"),
  leftPair: document.getElementById("leftPair"),
  rightPair: document.getElementById("rightPair"),
  leftStripRestore: document.getElementById("leftStripRestore"),
  rightStripRestore: document.getElementById("rightStripRestore"),
  inboxPane: document.getElementById("inboxPane"),
  calendarPane: document.getElementById("calendarPane"),
  tasksPane: document.getElementById("tasksPane"),
  networkPane: document.getElementById("networkPane"),
  resizerVTop: document.getElementById("resizerVTop"),
  resizerVBot: document.getElementById("resizerVBot"),
  resizerLeftH: document.getElementById("resizerLeftH"),
  resizerRightH: document.getElementById("resizerRightH"),
  centerDragDot: document.getElementById("centerDragDot"),

  floatingPopover: document.getElementById("floatingPopover"),
  cadenceTooltip: document.getElementById("cadenceTooltip"),

  lastUpdated: document.getElementById("lastUpdated"),
  summaryClipWrap: document.getElementById("summaryClipWrap"),
  summaryClipBtn: document.getElementById("summaryClipBtn"),
  overviewText: document.getElementById("overviewText"),
  inboxMenuBtn: document.getElementById("inboxMenuBtn"),
  inboxMenu: document.getElementById("inboxMenu"),
  deleteCheckedMailBtn: document.getElementById("deleteCheckedMailBtn"),
  deleteOldMailBtn: document.getElementById("deleteOldMailBtn"),
  pruneDaysMenuLabel: document.getElementById("pruneDaysMenuLabel"),
  clearCacheBtn: document.getElementById("clearCacheBtn"),
  groupsContainer: document.getElementById("groupsContainer"),

  activeTaskFilterLabel: document.getElementById("activeTaskFilterLabel"),
  taskFilterOptions: document.getElementById("taskFilterOptions"),
  toggleQuickAddBtn: document.getElementById("toggleQuickAddBtn"),
  taskMenuBtn: document.getElementById("taskMenuBtn"),
  taskMenu: document.getElementById("taskMenu"),
  clearDoneTasksBtn: document.getElementById("clearDoneTasksBtn"),
  quickAddCollapsible: document.getElementById("quickAddCollapsible"),
  quickAddForm: document.getElementById("quickAddForm"),
  newTaskTitle: document.getElementById("newTaskTitle"),
  newTaskPriority: document.getElementById("newTaskPriority"),
  newTaskPriorityBtn: document.getElementById("newTaskPriorityBtn"),
  newTaskTag: document.getElementById("newTaskTag"),
  newTaskTagBtn: document.getElementById("newTaskTagBtn"),
  newTaskDue: document.getElementById("newTaskDue"),
  newTaskDueBtn: document.getElementById("newTaskDueBtn"),
  cancelQuickAddBtn: document.getElementById("cancelQuickAddBtn"),
  tasksList: document.getElementById("tasksList"),

  calMonthLabel: document.getElementById("calMonthLabel"),
  calPrevBtn: document.getElementById("calPrevBtn"),
  calTodayBtn: document.getElementById("calTodayBtn"),
  calNextBtn: document.getElementById("calNextBtn"),
  miniCalGrid: document.getElementById("miniCalGrid"),
  calEventsList: document.getElementById("calEventsList"),

  networkCountChip: document.getElementById("networkCountChip"),
  netSearchInput: document.getElementById("netSearchInput"),
  addNetRowBtn: document.getElementById("addNetRowBtn"),
  netTableHead: document.getElementById("netTableHead"),
  netTableBody: document.getElementById("netTableBody"),

  scratchpadBackdrop: document.getElementById("scratchpadBackdrop"),
  scratchpadDrawer: document.getElementById("scratchpadDrawer"),
  scratchpadText: document.getElementById("scratchpadText"),
  closeScratchpadBtn: document.getElementById("closeScratchpadBtn"),
  clearScratchpadBtn: document.getElementById("clearScratchpadBtn"),

  decideModal: document.getElementById("decideModal"),
  cmdModal: document.getElementById("cmdModal"),
  cmdInput: document.getElementById("cmdInput"),
  cmdResults: document.getElementById("cmdResults"),

  settingsModal: document.getElementById("settingsModal"),
  guideModal: document.getElementById("guideModal"),
  fontMoodGrid: document.getElementById("fontMoodGrid"),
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

function loadJSON(k, fb) {
  try {
    const r = localStorage.getItem(k);
    return r ? JSON.parse(r) : fb;
  } catch {
    return fb;
  }
}
function saveJSON(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
function makeId(p = "id") { return `${p}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`; }
function escapeHTML(s = "") {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
function toLocalISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function formatShortDate(iso) {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
function shortDomain(url) {
  try {
    return new URL(url.startsWith("http") ? url : `https://${url}`).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function setLoading(flag, label = "Syncing...") {
  el.accentDotBtn?.classList.toggle("is-loading", flag);
  if (el.syncStatusText) el.syncStatusText.textContent = label;
  el.syncStatusPill?.classList.toggle("hidden", !flag);
}
function showError(msg) {
  if (el.errorText) el.errorText.textContent = msg || "";
  el.errorBox?.classList.toggle("hidden", !msg);
}
if (el.errorCloseBtn) el.errorCloseBtn.onclick = () => showError("");

function applyTheme(t) {
  document.documentElement.setAttribute("data-theme", t);
  localStorage.setItem(KEYS.theme, t);
}
function applyFontMood(mood) {
  document.documentElement.setAttribute("data-font", mood || "clean");
  localStorage.setItem(KEYS.fontMood, mood || "clean");
  el.fontMoodGrid?.querySelectorAll(".font-mood-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.font === (mood || "clean"));
  });
}
function applyAccent(hex) {
  if (!hex) return;
  document.documentElement.style.setProperty("--accent", hex);
  localStorage.setItem(KEYS.accent, hex);
  el.accentPopover?.querySelectorAll(".accent-swatch").forEach((s) => {
    s.classList.toggle("active", s.dataset.accent.toLowerCase() === hex.toLowerCase());
  });
}

function openModal(m) { m?.classList.add("open"); }
function closeModal(m) { m?.classList.remove("open"); }
function closePopover() {
  if (!el.floatingPopover) return;
  el.floatingPopover.classList.add("hidden");
  el.floatingPopover.innerHTML = "";
}
function closeAllMenus() {
  el.inboxMenu?.classList.add("hidden");
  el.taskMenu?.classList.add("hidden");
  el.accentPopover?.classList.add("hidden");
  closePopover();
}

function getEventBadge(title = "") {
  const t = title.toLowerCase();
  if (t.includes("birthday") || t.includes("bday")) return "🎂";
  if (t.includes("deadline") || t.includes("exam") || t.includes("due") || t.includes("midterm") || t.includes("final")) return "❗";
  if (t.includes("meeting") || t.includes("call") || t.includes("interview")) return "📞";
  return "";
}

// Accurate Tooltip Positioning
document.addEventListener("mouseover", (e) => {
  const target = e.target.closest("[data-tooltip]");
  if (!target || !el.cadenceTooltip) return;
  const text = target.getAttribute("data-tooltip");
  if (!text) return;
  el.cadenceTooltip.textContent = text;
  el.cadenceTooltip.classList.remove("hidden");
  const rect = target.getBoundingClientRect();
  const tw = el.cadenceTooltip.offsetWidth || 80;
  const th = el.cadenceTooltip.offsetHeight || 26;
  const left = Math.max(8, Math.min(window.innerWidth - tw - 8, rect.left + rect.width / 2 - tw / 2));
  const top = rect.bottom + th + 10 > window.innerHeight ? rect.top - th - 6 : rect.bottom + 7;
  el.cadenceTooltip.style.left = `${left}px`;
  el.cadenceTooltip.style.top = `${top}px`;
  requestAnimationFrame(() => el.cadenceTooltip.classList.add("show"));
});
document.addEventListener("mouseout", (e) => {
  if (e.target.closest("[data-tooltip]") && el.cadenceTooltip) {
    el.cadenceTooltip.classList.remove("show");
  }
});

// Quick Jump Palette (Ctrl/Cmd + K)
function openQuickJump() {
  openModal(el.cmdModal);
  if (el.cmdInput) el.cmdInput.value = "";
  renderQuickJump("");
  setTimeout(() => el.cmdInput?.focus(), 40);
}
function renderQuickJump(q) {
  if (!el.cmdResults) return;
  const query = q.trim().toLowerCase();
  const actions = [
    { label: "New Task", type: "Action", run: () => { el.quickAddCollapsible?.classList.add("open"); setTimeout(() => el.newTaskTitle?.focus(), 120); } },
    { label: "Sync Postbox & Calendars", type: "Action", run: syncAll },
    { label: "Switch to Networking", type: "Sheet", run: () => switchSheet("networking") },
    { label: "Switch to Applications", type: "Sheet", run: () => switchSheet("applications") },
    { label: "Open Settings", type: "Action", run: openSettingsModal },
    { label: "Toggle Light / Dark Theme", type: "Action", run: () => applyTheme((document.documentElement.getAttribute("data-theme") || "dark") === "dark" ? "light" : "dark") },
  ];
  const tasks = getTasks().map((t) => ({
    label: t.title,
    type: "Task",
    run: () => { activeTaskFilter = "All"; renderTaskFilterHoverPill(); renderTasks(); },
  }));
  const items = [...actions, ...tasks].filter((i) => !query || i.label.toLowerCase().includes(query)).slice(0, 10);
  el.cmdResults.innerHTML = items.length
    ? items.map((i, idx) => `<button type="button" class="cmd-item" data-qj="${idx}"><span>${escapeHTML(i.label)}</span><span class="cmd-item-type">${i.type}</span></button>`).join("")
    : `<p class="muted" style="padding:12px;text-align:center;">No matches found.</p>`;
  el.cmdResults.querySelectorAll("[data-qj]").forEach((b) => {
    b.onclick = () => { items[Number(b.dataset.qj)].run(); closeModal(el.cmdModal); };
  });
}
if (el.cmdTriggerBtn) el.cmdTriggerBtn.onclick = openQuickJump;
if (el.cmdInput) el.cmdInput.oninput = (e) => renderQuickJump(e.target.value);

// Summary Clipboard Pin/Toggle
el.summaryClipBtn?.addEventListener("click", (e) => {
  e.stopPropagation();
  el.summaryClipWrap?.classList.toggle("is-pinned");
});
document.addEventListener("click", () => {
  closeAllMenus();
  el.summaryClipWrap?.classList.remove("is-pinned");
});

// Toggle "..." Menus
if (el.inboxMenuBtn) {
  el.inboxMenuBtn.onclick = (e) => {
    e.stopPropagation();
    const isOpen = !el.inboxMenu.classList.contains("hidden");
    closeAllMenus();
    if (!isOpen) el.inboxMenu.classList.remove("hidden");
  };
}
if (el.taskMenuBtn) {
  el.taskMenuBtn.onclick = (e) => {
    e.stopPropagation();
    const isOpen = !el.taskMenu.classList.contains("hidden");
    closeAllMenus();
    if (!isOpen) el.taskMenu.classList.remove("hidden");
  };
}

// Layout & Resizing
function applyLayout() {
  const anyHidden = Object.values(layout.hidden).some(Boolean);
  const leftAllHidden = layout.hidden.postbox && layout.hidden.calendar;
  const rightAllHidden = layout.hidden.tasks && layout.hidden.networking;

  el.pairedWorkspace?.style.setProperty("--col-pct", `${layout.colPct}%`);
  el.pairedWorkspace?.style.setProperty("--left-row-pct", `${layout.leftRowPct}%`);
  el.pairedWorkspace?.style.setProperty("--right-row-pct", `${layout.rightRowPct}%`);

  el.leftPair?.classList.toggle("is-all-hidden", leftAllHidden);
  el.rightPair?.classList.toggle("is-all-hidden", rightAllHidden);
  el.leftPair?.classList.toggle("fill-rest", rightAllHidden && !leftAllHidden);
  el.rightPair?.classList.toggle("fill-rest", leftAllHidden && !rightAllHidden);

  el.leftStripRestore?.classList.toggle("hidden", !leftAllHidden);
  el.rightStripRestore?.classList.toggle("hidden", !rightAllHidden);

  el.inboxPane?.classList.toggle("is-collapsed", layout.hidden.postbox);
  el.calendarPane?.classList.toggle("is-collapsed", layout.hidden.calendar);
  el.tasksPane?.classList.toggle("is-collapsed", layout.hidden.tasks);
  el.networkPane?.classList.toggle("is-collapsed", layout.hidden.networking);

  el.centerDragDot?.classList.toggle("is-split", layout.splitMode || anyHidden);
  el.centerDragDot?.classList.toggle("is-hidden-dot", leftAllHidden || rightAllHidden);
  saveJSON(KEYS.layout, layout);
}

function snapValue(val, shiftHeld) {
  if (!shiftHeld) return val;
  for (const target of [20, 50, 80]) {
    if (Math.abs(val - target) <= 6) return target;
  }
  return val;
}

el.centerDragDot?.addEventListener("dblclick", (e) => {
  e.stopPropagation();
  if (layout.splitMode || Object.values(layout.hidden).some(Boolean)) {
    layout.splitMode = false;
    layout.hidden = { postbox: false, calendar: false, tasks: false, networking: false };
    const avg = Math.round((layout.leftRowPct + layout.rightRowPct) / 2);
    layout.leftRowPct = avg;
    layout.rightRowPct = avg;
  } else {
    layout.splitMode = true;
  }
  applyLayout();
});

el.centerDragDot?.addEventListener("pointerdown", (e) => {
  if (layout.splitMode || Object.values(layout.hidden).some(Boolean)) return;
  e.preventDefault();
  el.pairedWorkspace.classList.add("is-dragging");
  document.body.classList.add("is-resizing");
  const onMove = (ev) => {
    const r = el.pairedWorkspace.getBoundingClientRect();
    const cx = snapValue(Math.max(15, Math.min(85, ((ev.clientX - r.left) / r.width) * 100)), ev.shiftKey);
    const cy = snapValue(Math.max(18, Math.min(82, ((ev.clientY - r.top) / r.height) * 100)), ev.shiftKey);
    layout.colPct = cx;
    layout.leftRowPct = cy;
    layout.rightRowPct = cy;
    applyLayout();
  };
  const onUp = () => {
    el.pairedWorkspace.classList.remove("is-dragging");
    document.body.classList.remove("is-resizing");
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
});

[el.resizerVTop, el.resizerVBot].forEach((bar) => {
  if (!bar) return;
  bar.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    el.pairedWorkspace.classList.add("is-dragging");
    document.body.classList.add("is-resizing");
    const onMove = (ev) => {
      const r = el.pairedWorkspace.getBoundingClientRect();
      const pct = ((ev.clientX - r.left) / r.width) * 100;
      if (pct <= 10) {
        layout.hidden.postbox = true;
        layout.hidden.calendar = true;
        layout.hidden.tasks = false;
        layout.hidden.networking = false;
      } else if (pct >= 90) {
        layout.hidden.tasks = true;
        layout.hidden.networking = true;
        layout.hidden.postbox = false;
        layout.hidden.calendar = false;
      } else {
        layout.hidden.postbox = false;
        layout.hidden.calendar = false;
        layout.hidden.tasks = false;
        layout.hidden.networking = false;
        layout.colPct = snapValue(pct, ev.shiftKey);
      }
      applyLayout();
    };
    const onUp = () => {
      el.pairedWorkspace.classList.remove("is-dragging");
      document.body.classList.remove("is-resizing");
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  });
});

function wireHorizontalResizer(resizerEl, pairEl, key, topName, botName) {
  if (!resizerEl || !pairEl) return;
  resizerEl.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    el.pairedWorkspace.classList.add("is-dragging");
    document.body.classList.add("is-resizing");
    const onMove = (ev) => {
      const r = pairEl.getBoundingClientRect();
      const pct = ((ev.clientY - r.top) / r.height) * 100;
      if (pct <= 12) {
        layout.hidden[topName] = true;
        layout.hidden[botName] = false;
        layout[key] = 15;
      } else if (pct >= 88) {
        layout.hidden[botName] = true;
        layout.hidden[topName] = false;
        layout[key] = 85;
      } else {
        layout.hidden[topName] = false;
        layout.hidden[botName] = false;
        layout[key] = snapValue(pct, ev.shiftKey);
        if (!layout.splitMode) {
          layout.leftRowPct = layout[key];
          layout.rightRowPct = layout[key];
        }
      }
      applyLayout();
    };
    const onUp = () => {
      el.pairedWorkspace.classList.remove("is-dragging");
      document.body.classList.remove("is-resizing");
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  });
}
wireHorizontalResizer(el.resizerLeftH, el.leftPair, "leftRowPct", "postbox", "calendar");
wireHorizontalResizer(el.resizerRightH, el.rightPair, "rightRowPct", "tasks", "networking");

document.querySelectorAll("[data-widget-toggle]").forEach((node) => {
  node.addEventListener("dblclick", () => {
    const w = node.dataset.widgetToggle;
    layout.hidden[w] = !layout.hidden[w];
    if (!layout.hidden[w] && (w === "postbox" || w === "calendar") && (layout.leftRowPct < 20 || layout.leftRowPct > 80)) {
      layout.leftRowPct = 55;
    }
    if (!layout.hidden[w] && (w === "tasks" || w === "networking") && (layout.rightRowPct < 20 || layout.rightRowPct > 80)) {
      layout.rightRowPct = 55;
    }
    applyLayout();
  });
});

if (el.leftStripRestore) {
  el.leftStripRestore.onclick = () => {
    layout.hidden.postbox = false;
    layout.hidden.calendar = false;
    layout.colPct = 42;
    applyLayout();
  };
}
if (el.rightStripRestore) {
  el.rightStripRestore.onclick = () => {
    layout.hidden.tasks = false;
    layout.hidden.networking = false;
    layout.colPct = 58;
    applyLayout();
  };
}

// Networking / Applications
function switchSheet(sheet) {
  activeSheet = sheet;
  document.querySelectorAll(".sheet-tab").forEach((t) => t.classList.toggle("active", t.dataset.sheet === sheet));
  netSort = { colId: null, dir: null };
  editingUrlCell = null;
  renderNetworkTable();
}
document.querySelectorAll(".sheet-tab").forEach((tab) => {
  tab.addEventListener("click", () => switchSheet(tab.dataset.sheet));
});

function getActiveSheetKeys() {
  return activeSheet === "applications"
    ? { schemaKey: KEYS.appSchema, rowsKey: KEYS.appRows, defaultSchema: DEFAULT_APP_SCHEMA }
    : { schemaKey: KEYS.netSchema, rowsKey: KEYS.netRows, defaultSchema: DEFAULT_NET_SCHEMA };
}
function getSheetSchema() {
  const { schemaKey, defaultSchema } = getActiveSheetKeys();
  return loadJSON(schemaKey, defaultSchema);
}
function getSheetRows() { return loadJSON(getActiveSheetKeys().rowsKey, []); }
function saveSheetRows(r) { saveJSON(getActiveSheetKeys().rowsKey, r); }

function renderNetworkTable() {
  if (!el.netTableHead || !el.netTableBody) return;
  const schema = getSheetSchema();
  const allRows = getSheetRows();
  const q = (el.netSearchInput?.value || "").trim().toLowerCase();
  if (el.networkCountChip) el.networkCountChip.textContent = `${allRows.length} row${allRows.length === 1 ? "" : "s"}`;

  let rows = q ? allRows.filter((r) => schema.some((c) => String(r[c.id] || "").toLowerCase().includes(q))) : [...allRows];
  if (netSort.colId && netSort.dir) {
    rows.sort((a, b) => {
      const av = String(a[netSort.colId] || "").trim();
      const bv = String(b[netSort.colId] || "").trim();
      if (!av && !bv) return 0;
      if (!av) return 1;
      if (!bv) return -1;
      const cmp = av.localeCompare(bv, undefined, { numeric: true, sensitivity: "base" });
      return netSort.dir === "asc" ? cmp : -cmp;
    });
  }

  el.netTableHead.innerHTML = `<tr>${schema.map((col) => `<th><button type="button" class="th-btn" data-col-menu="${col.id}">${escapeHTML(col.name)} <span>${netSort.colId === col.id ? (netSort.dir === "asc" ? "↑" : "↓") : ""}</span></button></th>`).join("")}<th style="width:34px;text-align:center;"><button type="button" class="icon-btn-sm" id="addColBtn" data-tooltip="Add column">+</button></th></tr>`;
  el.netTableBody.innerHTML = rows.length
    ? rows.map((row) => `<tr data-row-id="${row.id}">${schema.map((col) => renderNetCell(row, col)).join("")}<td style="text-align:center;"><button type="button" class="icon-btn-sm danger net-del-row" data-tooltip="Delete row">×</button></td></tr>`).join("")
    : `<tr><td colspan="${schema.length + 1}" class="muted" style="padding:18px;text-align:center;">Click <strong>+</strong> to add a row.</td></tr>`;

  el.netTableBody.querySelectorAll("tr[data-row-id]").forEach((tr) => {
    const rowId = tr.dataset.rowId;
    tr.querySelector(".net-del-row").onclick = () => {
      saveSheetRows(getSheetRows().filter((r) => r.id !== rowId));
      renderNetworkTable();
    };
    tr.querySelectorAll("input[data-col]").forEach((inp) => {
      inp.addEventListener("change", () => {
        const rs = getSheetRows();
        const r = rs.find((x) => x.id === rowId);
        if (r) {
          r[inp.dataset.col] = inp.value;
          saveSheetRows(rs);
        }
      });
    });
  });
}

function renderNetCell(row, col) {
  const val = row[col.id] || "";
  if (col.type === "url" && val) {
    return `<td><div class="net-url-cell"><a class="net-url-link" href="${escapeHTML(val.startsWith("http") ? val : `https://${val}`)}" target="_blank" rel="noopener">${escapeHTML(shortDomain(val))} ↗</a></div></td>`;
  }
  return `<td><input type="text" data-col="${col.id}" value="${escapeHTML(val)}" placeholder="—" /></td>`;
}

if (el.addNetRowBtn) {
  el.addNetRowBtn.onclick = () => {
    const r = getSheetRows();
    r.unshift({ id: makeId("row") });
    saveSheetRows(r);
    renderNetworkTable();
  };
}
if (el.netSearchInput) el.netSearchInput.oninput = renderNetworkTable;

// Calendar D / W / M
document.querySelectorAll("[data-cal-view]").forEach((b) => {
  b.addEventListener("click", () => {
    calView = b.dataset.calView;
    document.querySelectorAll("[data-cal-view]").forEach((x) => x.classList.toggle("active", x === b));
    renderCalendar();
  });
});

function renderCalendar() {
  if (!el.calEventsList || !el.miniCalGrid) return;
  const events = loadJSON(KEYS.calEvents, []);
  const todayISO = toLocalISO(new Date());

  if (calView === "month") {
    const y = calViewDate.getFullYear();
    const m = calViewDate.getMonth();
    el.calMonthLabel.textContent = calViewDate.toLocaleDateString(undefined, { month: "short", year: "numeric" });
    const byDate = {};
    events.forEach((ev) => {
      const iso = toLocalISO(new Date(ev.start));
      (byDate[iso] = byDate[iso] || []).push(ev);
    });
    const first = new Date(y, m, 1).getDay();
    const days = new Date(y, m + 1, 0).getDate();
    const prev = new Date(y, m, 0).getDate();
    let html = ["S", "M", "T", "W", "T", "F", "S"].map((d) => `<div class="cal-dow">${d}</div>`).join("");
    for (let i = first - 1; i >= 0; i--) html += `<div class="cal-cell other-month">${prev - i}</div>`;
    for (let d = 1; d <= days; d++) {
      const iso = toLocalISO(new Date(y, m, d));
      const dayEvs = byDate[iso] || [];
      const badge = dayEvs.map((ev) => getEventBadge(ev.title)).find(Boolean) || "";
      html += `<div class="cal-cell ${iso === todayISO ? "today" : ""} ${dayEvs.length ? "has-event" : ""}">${d}${badge ? `<span class="cal-badge">${badge}</span>` : ""}</div>`;
    }
    el.miniCalGrid.innerHTML = html;
    el.miniCalGrid.classList.remove("hidden");

    const upcoming = events.filter((ev) => new Date(ev.start).getTime() >= Date.now() - 86400000).slice(0, 6);
    el.calEventsList.innerHTML = upcoming.length
      ? upcoming.map((ev) => `<div class="cal-event-item"><span><span class="cal-src-dot" style="background:${ev.sourceColor || "var(--accent)"}"></span>${getEventBadge(ev.title)} ${escapeHTML(ev.title)}</span><span class="cal-event-time">${formatShortDate(ev.start)}</span></div>`).join("")
      : `<p class="empty-center">No upcoming events.</p>`;
  } else if (calView === "week") {
    el.miniCalGrid.classList.add("hidden");
    const start = new Date(calViewDate);
    start.setDate(start.getDate() - start.getDay());
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    el.calMonthLabel.textContent = `${formatShortDate(toLocalISO(start))} – ${formatShortDate(toLocalISO(end))}`;
    const list = events.filter((ev) => {
      const t = new Date(ev.start).getTime();
      return t >= start.setHours(0, 0, 0, 0) && t <= end.setHours(23, 59, 59, 999);
    });
    el.calEventsList.innerHTML = list.length
      ? list.map((ev) => `<div class="cal-event-item"><span><span class="cal-src-dot" style="background:${ev.sourceColor || "var(--accent)"}"></span>${getEventBadge(ev.title)} ${escapeHTML(ev.title)}</span><span class="cal-event-time">${formatShortDate(ev.start)}</span></div>`).join("")
      : `<p class="empty-center">No events this week.</p>`;
  } else {
    el.miniCalGrid.classList.add("hidden");
    const iso = toLocalISO(calViewDate);
    el.calMonthLabel.textContent = formatShortDate(iso);
    const list = events.filter((ev) => toLocalISO(new Date(ev.start)) === iso);
    el.calEventsList.innerHTML = list.length
      ? list.map((ev) => `<div class="cal-event-item"><span><span class="cal-src-dot" style="background:${ev.sourceColor || "var(--accent)"}"></span>${getEventBadge(ev.title)} ${escapeHTML(ev.title)}</span><span class="cal-event-time">${ev.allDay ? "All day" : new Date(ev.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span></div>`).join("")
      : `<p class="empty-center">No events on ${formatShortDate(iso)}.</p>`;
  }
}

// Settings, Postbox & Tasks
function getSettings() {
  const s = loadJSON(KEYS.settings, null);
  if (s && Array.isArray(s.inboxes)) return s;
  const def = {
    geminiKey: "",
    model: "gemini-3.5-flash-lite",
    timeframe: "1d",
    maxEmails: 12,
    pruneDays: 3,
    focusNote: "",
    inboxes: [{ id: makeId("inbox"), name: "Personal", scriptUrl: "", bridgeToken: "" }],
  };
  saveJSON(KEYS.settings, def);
  return def;
}
function getActiveInboxId() {
  const s = getSettings();
  const saved = localStorage.getItem(KEYS.activeInbox);
  return saved && s.inboxes.some((i) => i.id === saved) ? saved : s.inboxes[0]?.id || "";
}
function getActiveInbox() { return getSettings().inboxes.find((i) => i.id === getActiveInboxId()) || null; }
function getDigestMap() { return loadJSON(KEYS.digests, {}); }
function getCurrentDigest() {
  const id = getActiveInboxId();
  return id ? getDigestMap()[id] || null : null;
}
function saveCurrentDigest(obj) {
  const id = getActiveInboxId();
  if (!id) return;
  const m = getDigestMap();
  if (obj) m[id] = obj;
  else delete m[id];
  saveJSON(KEYS.digests, m);
}
function getTasks() { return loadJSON(KEYS.tasks, []); }
function saveTasks(t) { saveJSON(KEYS.tasks, t); }
function pushTaskUndo() {
  taskUndoStack.push(JSON.stringify(getTasks()));
  if (taskUndoStack.length > 20) taskUndoStack.shift();
  if (el.undoBtn) el.undoBtn.disabled = !taskUndoStack.length;
}
function performUndo() {
  if (!taskUndoStack.length) return;
  saveTasks(JSON.parse(taskUndoStack.pop()));
  if (el.undoBtn) el.undoBtn.disabled = !taskUndoStack.length;
  renderTaskFilterHoverPill();
  renderTasks();
}
function mutateTasks(fn) {
  pushTaskUndo();
  const t = getTasks();
  fn(t);
  saveTasks(t);
  renderTaskFilterHoverPill();
  renderTasks();
}

function renderInboxHoverPill() {
  const s = getSettings();
  const active = s.inboxes.find((i) => i.id === getActiveInboxId()) || s.inboxes[0];
  if (el.pruneDaysMenuLabel) el.pruneDaysMenuLabel.textContent = String(s.pruneDays || 3);
  if (el.activeInboxLabel) el.activeInboxLabel.textContent = active ? active.name : "No Inbox";
  if (!el.inboxHoverOptions) return;
  const others = s.inboxes.filter((i) => i.id !== active?.id);
  el.inboxHoverOptions.innerHTML = others.length
    ? others.map((i) => `<button type="button" class="hover-pill-option" data-inbox-id="${escapeHTML(i.id)}">${escapeHTML(i.name)}</button>`).join("")
    : `<button type="button" class="hover-pill-option" data-add-inbox="1">+ Add</button>`;
  el.inboxHoverOptions.querySelectorAll("[data-inbox-id]").forEach((b) => {
    b.onclick = () => {
      localStorage.setItem(KEYS.activeInbox, b.dataset.inboxId);
      renderInboxHoverPill();
      renderCurrentDigest();
    };
  });
  el.inboxHoverOptions.querySelector("[data-add-inbox]")?.addEventListener("click", openSettingsModal);
}

function getTagCount(tag) {
  const o = getTasks().filter((t) => !t.done);
  return tag === "All" ? o.length : o.filter((t) => t.tag === tag).length;
}
function renderTaskFilterHoverPill() {
  if (el.activeTaskFilterLabel) {
    el.activeTaskFilterLabel.innerHTML = `<span>${activeTaskFilter}</span><span class="pill-subcount">${getTagCount(activeTaskFilter)}</span>`;
  }
  if (!el.taskFilterOptions) return;
  el.taskFilterOptions.innerHTML = TASK_TAGS
    .filter((t) => t !== activeTaskFilter)
    .map((t) => `<button type="button" class="hover-pill-option" data-tag="${t}"><span>${t}</span><span class="pill-subcount">${getTagCount(t)}</span></button>`)
    .join("");
  el.taskFilterOptions.querySelectorAll("[data-tag]").forEach((b) => {
    b.onclick = () => {
      activeTaskFilter = b.dataset.tag;
      renderTaskFilterHoverPill();
      renderTasks();
    };
  });
}

function renderCurrentDigest() {
  if (!el.groupsContainer) return;
  const d = getCurrentDigest();
  if (el.overviewText) el.overviewText.textContent = d?.overview || "No cached digest yet.";
  if (el.lastUpdated) {
    el.lastUpdated.textContent = d?.fetchedAt
      ? new Date(d.fetchedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      : "No cache";
  }
  const items = d?.items || [];
  el.groupsContainer.innerHTML = MAIL_CATEGORIES.map((c) => {
    const g = items.filter((i) => i.category === c.key);
    const col = collapsedMailGroups.has(c.key);
    return `<div class="group-block"><button type="button" class="group-header ${c.key}" data-toggle-group="${c.key}"><span class="group-header-left"><span>${col ? "▸" : "▾"}</span><span>${c.label}</span></span><span class="mono">${g.length}</span></button>${
      col
        ? ""
        : g.map((i) => `<article class="email-card ${i.done ? "is-done" : ""}" data-id="${i.id}"><div class="email-row-head"><span class="drag-handle">⋮⋮</span><input type="checkbox" class="done-checkbox mail-cb" ${i.done ? "checked" : ""} /><div class="email-main-trigger"><span class="email-subject">${escapeHTML(i.subject)}</span><div class="email-submeta mono"><span>${escapeHTML(i.sender)}</span></div><div class="email-tldr">${escapeHTML(i.tldr)}</div></div><button type="button" class="icon-btn-sm danger mail-del">×</button></div></article>`).join("") || `<div class="empty-drop">No emails here</div>`
    }</div>`;
  }).join("");
  el.groupsContainer.querySelectorAll("[data-toggle-group]").forEach((b) => {
    b.onclick = () => {
      const c = b.dataset.toggleGroup;
      if (collapsedMailGroups.has(c)) collapsedMailGroups.delete(c);
      else collapsedMailGroups.add(c);
      renderCurrentDigest();
    };
  });
}

function renderTasks() {
  if (!el.tasksList) return;
  const all = getTasks();
  const visible = activeTaskFilter === "All" ? all : all.filter((t) => t.tag === activeTaskFilter);
  el.tasksList.innerHTML = visible.length
    ? visible.map((t) => `<article class="task-card ${t.done ? "is-done" : ""}" data-id="${t.id}"><div class="task-head"><span class="drag-handle">⋮⋮</span><input type="checkbox" class="done-checkbox task-cb" ${t.done ? "checked" : ""} /><div class="task-main"><div class="task-title-line"><span class="priority-dot ${t.priority}"></span><span class="task-title">${escapeHTML(t.title)}</span></div><div class="task-meta mono"><span class="tag-pill">${escapeHTML(t.tag)}</span>${t.due ? `<span>Due ${formatShortDate(t.due)}</span>` : ""}</div></div><button type="button" class="icon-btn-sm danger task-del">×</button></div></article>`).join("")
    : `<p class="empty-center">No tasks here yet.</p>`;

  el.tasksList.querySelectorAll(".task-card").forEach((card) => {
    const id = card.dataset.id;
    card.querySelector(".task-cb").onchange = (e) => mutateTasks((ts) => {
      const t = ts.find((x) => x.id === id);
      if (t) t.done = e.target.checked;
    });
    card.querySelector(".task-del").onclick = () => mutateTasks((ts) => {
      const i = ts.findIndex((x) => x.id === id);
      if (i !== -1) ts.splice(i, 1);
    });
  });
}

// Unified Sync: Postbox (active inbox) + Combined Calendars (ALL configured inboxes)
async function callGeminiJSON(s, prompt) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(s.model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": s.geminiKey },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json" },
    }),
  });
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
  const payload = await res.json();
  const raw = payload.candidates[0].content.parts[0].text
    .replace(/^```json\s*/i, "")
    .replace(/```$/, "")
    .trim();
  return JSON.parse(raw);
}

async function syncAll() {
  const s = getSettings();
  const active = getActiveInbox();
  showError("");
  setLoading(true, "Syncing mail...");
  try {
    if (s.geminiKey && active?.scriptUrl && active?.bridgeToken) {
      const url = new URL(active.scriptUrl);
      url.searchParams.set("token", active.bridgeToken);
      url.searchParams.set("timeframe", s.timeframe || "1d");
      url.searchParams.set("max", String(s.maxEmails || 12));
      const data = await (await fetch(url)).json();
      if (data.error) throw new Error(data.error);

      setLoading(true, "Calling Gemini...");
      const prompt = `Summarize emails into "action", "fyi", or "noise". Return JSON: {"overview":"","items":[{"emailIndex":0,"subject":"","sender":"","category":"action","tldr":""}]}\n${JSON.stringify((data.emails || []).map((e, i) => ({ emailIndex: i, ...e })))}`;
      const parsed = await callGeminiJSON(s, prompt);

      saveCurrentDigest({
        overview: parsed.overview || "",
        items: (parsed.items || []).map((it, idx) => {
          const src = (data.emails && (data.emails[it.emailIndex] || data.emails[idx])) || {};
          return {
            id: makeId("mail"),
            subject: it.subject || src.subject || "(No Subject)",
            sender: it.sender || src.from || "Unknown",
            category: MAIL_CATEGORIES.some((c) => c.key === it.category) ? it.category : "fyi",
            tldr: it.tldr || "",
            date: src.date || new Date().toISOString(),
            done: false,
          };
        }),
        fetchedAt: new Date().toISOString(),
      });
      renderCurrentDigest();
    }

    setLoading(true, "Syncing calendars...");
    const validInboxes = s.inboxes.filter((i) => i.scriptUrl && i.bridgeToken);
    if (validInboxes.length) {
      const merged = [];
      await Promise.all(
        validInboxes.map(async (inb, idx) => {
          const url = new URL(inb.scriptUrl);
          url.searchParams.set("token", inb.bridgeToken);
          url.searchParams.set("action", "calendar");
          const d = await (await fetch(url)).json();
          if (d.events) {
            d.events.forEach((ev) => {
              merged.push({
                ...ev,
                source: inb.name,
                sourceColor: PRESET_COLORS[idx % PRESET_COLORS.length],
              });
            });
          }
        })
      );
      merged.sort((a, b) => new Date(a.start) - new Date(b.start));
      saveJSON(KEYS.calEvents, merged);
      renderCalendar();
    }
  } catch (err) {
    showError(`Sync failed: ${err.message}`);
  } finally {
    setLoading(false);
  }
}

// Settings Modal
function openSettingsModal() {
  const s = getSettings();
  el.geminiKeyInput.value = s.geminiKey || "";
  el.modelSelect.value = s.model || "gemini-2.5-flash";
  el.timeframeSelect.value = s.timeframe || "1d";
  el.maxEmailsInput.value = s.maxEmails || 12;
  el.pruneDaysInput.value = s.pruneDays || 3;
  el.focusNoteInput.value = s.focusNote || "";
  draftInboxes = s.inboxes.map((i) => ({ ...i }));
  renderDraftInboxes();
  openModal(el.settingsModal);
}

function renderDraftInboxes() {
  el.inboxList.innerHTML = draftInboxes.map((i, idx) => `
    <div class="inbox-editor-card" data-idx="${idx}">
      <div class="inbox-editor-top">
        <input type="text" class="in-name" value="${escapeHTML(i.name)}" />
        <button type="button" class="btn btn-danger btn-sm in-del">Remove</button>
      </div>
      <input type="url" class="mono in-url" value="${escapeHTML(i.scriptUrl)}" placeholder="Apps Script URL" />
      <input type="password" class="mono in-tok" value="${escapeHTML(i.bridgeToken)}" placeholder="API_TOKEN" />
    </div>
  `).join("");
  el.inboxList.querySelectorAll(".inbox-editor-card").forEach((c) => {
    const i = Number(c.dataset.idx);
    c.querySelector(".in-name").oninput = (e) => { draftInboxes[i].name = e.target.value; };
    c.querySelector(".in-url").oninput = (e) => { draftInboxes[i].scriptUrl = e.target.value; };
    c.querySelector(".in-tok").oninput = (e) => { draftInboxes[i].bridgeToken = e.target.value; };
    c.querySelector(".in-del").onclick = () => { draftInboxes.splice(i, 1); renderDraftInboxes(); };
  });
}

el.fontMoodGrid?.querySelectorAll(".font-mood-btn").forEach((b) => {
  b.onclick = () => applyFontMood(b.dataset.font);
});
if (el.saveSettingsBtn) {
  el.saveSettingsBtn.onclick = () => {
    saveJSON(KEYS.settings, {
      geminiKey: el.geminiKeyInput.value.trim(),
      model: el.modelSelect.value,
      timeframe: el.timeframeSelect.value,
      maxEmails: Number(el.maxEmailsInput.value) || 12,
      pruneDays: Number(el.pruneDaysInput.value) || 3,
      focusNote: el.focusNoteInput.value.trim(),
      inboxes: draftInboxes.map((i, n) => ({
        id: i.id || makeId("inbox"),
        name: i.name.trim() || `Inbox ${n + 1}`,
        scriptUrl: i.scriptUrl.trim(),
        bridgeToken: i.bridgeToken.trim(),
      })),
    });
    renderInboxHoverPill();
    closeModal(el.settingsModal);
  };
}
if (el.addInboxBtn) {
  el.addInboxBtn.onclick = () => {
    draftInboxes.push({ id: makeId("inbox"), name: `Inbox ${draftInboxes.length + 1}`, scriptUrl: "", bridgeToken: "" });
    renderDraftInboxes();
  };
}
if (el.accentDotBtn) {
  el.accentDotBtn.onclick = (e) => {
    e.stopPropagation();
    closeAllMenus();
    el.accentPopover?.classList.toggle("hidden");
  };
}
el.accentPopover?.querySelectorAll(".accent-swatch").forEach((sw) => {
  sw.onclick = (e) => {
    e.stopPropagation();
    applyAccent(sw.dataset.accent);
    el.accentPopover.classList.add("hidden");
  };
});

// UI Buttons
if (el.toggleQuickAddBtn) {
  el.toggleQuickAddBtn.onclick = () => {
    el.quickAddCollapsible?.classList.toggle("open");
    if (el.quickAddCollapsible?.classList.contains("open")) {
      setTimeout(() => el.newTaskTitle?.focus(), 120);
    }
  };
}
if (el.cancelQuickAddBtn) {
  el.cancelQuickAddBtn.onclick = () => el.quickAddCollapsible?.classList.remove("open");
}
if (el.quickAddForm) {
  el.quickAddForm.onsubmit = (e) => {
    e.preventDefault();
    const title = el.newTaskTitle.value.trim();
    if (!title) return;
    mutateTasks((ts) => ts.unshift({
      id: makeId("task"),
      title,
      priority: el.newTaskPriority.value,
      tag: el.newTaskTag.value,
      due: el.newTaskDue.value,
      done: false,
    }));
    el.newTaskTitle.value = "";
    el.quickAddCollapsible.classList.remove("open");
  };
}
if (el.undoBtn) el.undoBtn.onclick = performUndo;
if (el.syncMailBtn) el.syncMailBtn.onclick = syncAll;
if (el.calPrevBtn) {
  el.calPrevBtn.onclick = () => {
    if (calView === "month") calViewDate.setMonth(calViewDate.getMonth() - 1);
    else calViewDate.setDate(calViewDate.getDate() - (calView === "week" ? 7 : 1));
    renderCalendar();
  };
}
if (el.calNextBtn) {
  el.calNextBtn.onclick = () => {
    if (calView === "month") calViewDate.setMonth(calViewDate.getMonth() + 1);
    else calViewDate.setDate(calViewDate.getDate() + (calView === "week" ? 7 : 1));
    renderCalendar();
  };
}
if (el.calTodayBtn) {
  el.calTodayBtn.onclick = () => {
    calViewDate = new Date();
    renderCalendar();
  };
}
if (el.scratchpadToggleBtn) {
  el.scratchpadToggleBtn.onclick = () => {
    el.scratchpadBackdrop?.classList.add("open");
    el.scratchpadDrawer?.classList.add("open");
  };
}
if (el.closeScratchpadBtn) {
  el.closeScratchpadBtn.onclick = () => {
    el.scratchpadBackdrop?.classList.remove("open");
    el.scratchpadDrawer?.classList.remove("open");
  };
}
if (el.scratchpadBackdrop) {
  el.scratchpadBackdrop.onclick = () => {
    el.scratchpadBackdrop?.classList.remove("open");
    el.scratchpadDrawer?.classList.remove("open");
  };
}
if (el.scratchpadText) {
  el.scratchpadText.oninput = () => localStorage.setItem(KEYS.scratchpad, el.scratchpadText.value);
}
if (el.settingsBtn) el.settingsBtn.onclick = openSettingsModal;
if (el.guideBtn) el.guideBtn.onclick = () => openModal(el.guideModal);
if (el.guideStartBtn) {
  el.guideStartBtn.onclick = () => {
    localStorage.setItem(KEYS.seenGuide, "1");
    closeModal(el.guideModal);
  };
}
if (el.themeBtn) {
  el.themeBtn.onclick = () => {
    applyTheme((document.documentElement.getAttribute("data-theme") || "dark") === "dark" ? "light" : "dark");
  };
}
if (el.decideNowBtn) el.decideNowBtn.onclick = () => openModal(el.decideModal);
if (el.clearDoneTasksBtn) {
  el.clearDoneTasksBtn.onclick = () => mutateTasks((ts) => {
    for (let i = ts.length - 1; i >= 0; i--) {
      if (ts[i].done) ts.splice(i, 1);
    }
  });
}
if (el.floatingPopover) el.floatingPopover.onclick = (e) => e.stopPropagation();

document.querySelectorAll("[data-close]").forEach((b) => {
  b.onclick = () => closeModal(document.getElementById(b.dataset.close));
});

// Keyboard Shortcuts
document.addEventListener("keydown", (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === "k") {
    e.preventDefault();
    openQuickJump();
  } else if (mod && e.key.toLowerCase() === "z" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    e.preventDefault();
    performUndo();
  } else if (e.altKey && e.key.toLowerCase() === "n") {
    e.preventDefault();
    el.quickAddCollapsible?.classList.add("open");
    setTimeout(() => el.newTaskTitle?.focus(), 100);
  } else if (e.altKey && e.key.toLowerCase() === "s") {
    e.preventDefault();
    syncAll();
  } else if (e.altKey && e.key === "1") {
    e.preventDefault();
    switchSheet("networking");
  } else if (e.altKey && e.key === "2") {
    e.preventDefault();
    switchSheet("applications");
  } else if (e.key === "Escape") {
    closeAllMenus();
    [el.cmdModal, el.settingsModal, el.guideModal, el.decideModal].forEach(closeModal);
  }
});

// Init
(function init() {
  if (el.cmdShortcutLabel) {
    el.cmdShortcutLabel.textContent = navigator.platform.toUpperCase().includes("MAC") ? "⌘ K" : "Ctrl K";
  }
  applyTheme(localStorage.getItem(KEYS.theme) || "dark");
  applyAccent(localStorage.getItem(KEYS.accent) || "#528bff");
  applyFontMood(localStorage.getItem(KEYS.fontMood) || "clean");
  layout = { ...layout, ...loadJSON(KEYS.layout, {}) };
  applyLayout();
  if (el.scratchpadText) el.scratchpadText.value = localStorage.getItem(KEYS.scratchpad) || "";
  renderInboxHoverPill();
  renderCurrentDigest();
  renderTaskFilterHoverPill();
  renderTasks();
  renderCalendar();
  renderNetworkTable();
  if (!localStorage.getItem(KEYS.seenGuide)) openModal(el.guideModal);
})();