const KEYS = {
  settings: "gdl_settings_v2",
  oldSettings: "gdl_settings_v1",
  digests: "gdl_digests_v2", // map of inboxId -> { overview, items, fetchedAt }
  activeInbox: "gdl_active_inbox_v2",
  theme: "gdl_theme_v1",
  seenGuide: "gdl_seen_guide_v1",
};

const CATEGORIES = [
  { key: "action", label: "Action Needed" },
  { key: "fyi", label: "Waiting / FYI" },
  { key: "noise", label: "Low Priority / Noise" },
];

// Runtime UI state
let draggedItemId = null;
let expandedIds = new Set();
let editingIds = new Set();
let draftInboxes = [];

// DOM refs
const el = {
  statusBadge: document.getElementById("statusBadge"),
  inboxSelect: document.getElementById("inboxSelect"),
  timeframeSelect: document.getElementById("timeframeSelect"),
  maxInput: document.getElementById("maxInput"),
  focusInput: document.getElementById("focusInput"),
  summarizeBtn: document.getElementById("summarizeBtn"),
  clearCacheBtn: document.getElementById("clearCacheBtn"),
  deleteCheckedBtn: document.getElementById("deleteCheckedBtn"),
  deleteOldBtn: document.getElementById("deleteOldBtn"),
  pruneDaysInput: document.getElementById("pruneDaysInput"),
  lastUpdated: document.getElementById("lastUpdated"),
  errorBox: document.getElementById("errorBox"),

  activeInboxPill: document.getElementById("activeInboxPill"),
  overviewText: document.getElementById("overviewText"),
  countAction: document.getElementById("countAction"),
  countFyi: document.getElementById("countFyi"),
  countNoise: document.getElementById("countNoise"),
  countDone: document.getElementById("countDone"),
  groupsContainer: document.getElementById("groupsContainer"),

  settingsBtn: document.getElementById("settingsBtn"),
  guideBtn: document.getElementById("guideBtn"),
  themeBtn: document.getElementById("themeBtn"),

  settingsModal: document.getElementById("settingsModal"),
  guideModal: document.getElementById("guideModal"),
  geminiKeyInput: document.getElementById("geminiKeyInput"),
  modelSelect: document.getElementById("modelSelect"),
  inboxList: document.getElementById("inboxList"),
  addInboxBtn: document.getElementById("addInboxBtn"),
  saveSettingsBtn: document.getElementById("saveSettingsBtn"),
  guideStartBtn: document.getElementById("guideStartBtn"),
};

// --- Storage Helpers ---
function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function makeId(prefix = "id") {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function escapeHTML(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatShortDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function setStatus(text, isLoading = false) {
  el.statusBadge.textContent = text;
  el.statusBadge.classList.toggle("loading", isLoading);
}

function showError(msg) {
  if (!msg) {
    el.errorBox.classList.add("hidden");
    el.errorBox.textContent = "";
    return;
  }
  el.errorBox.textContent = msg;
  el.errorBox.classList.remove("hidden");
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(KEYS.theme, theme);
}

function openModal(modal) {
  modal.classList.remove("hidden");
}

function closeModal(modal) {
  modal.classList.add("hidden");
}

// --- Settings (with automatic migration from v1) ---
function getSettings() {
  const v2 = loadJSON(KEYS.settings, null);
  if (v2 && Array.isArray(v2.inboxes)) return v2;

  const v1 = loadJSON(KEYS.oldSettings, null);
  const migrated = {
    geminiKey: v1?.geminiKey || "",
    model: v1?.model || "gemini-3.8-flash",
    inboxes: v1?.scriptUrl
      ? [
          {
            id: makeId("inbox"),
            name: "Primary Gmail",
            scriptUrl: v1.scriptUrl,
            bridgeToken: v1.bridgeToken || "",
          },
        ]
      : [
          {
            id: makeId("inbox"),
            name: "Personal",
            scriptUrl: "",
            bridgeToken: "",
          },
        ],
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
  const s = getSettings();
  const id = getActiveInboxId();
  return s.inboxes.find((i) => i.id === id) || null;
}

function getDigestMap() {
  return loadJSON(KEYS.digests, {});
}

function getCurrentDigest() {
  const inboxId = getActiveInboxId();
  if (!inboxId) return null;
  return getDigestMap()[inboxId] || null;
}

function saveCurrentDigest(digestObj) {
  const inboxId = getActiveInboxId();
  if (!inboxId) return;
  const map = getDigestMap();
  if (digestObj) {
    map[inboxId] = digestObj;
  } else {
    delete map[inboxId];
  }
  saveJSON(KEYS.digests, map);
}

// --- Inbox Selector & Settings Modal ---
function renderInboxDropdown() {
  const s = getSettings();
  const activeId = getActiveInboxId();

  if (s.inboxes.length === 0) {
    el.inboxSelect.innerHTML = `<option value="">No inboxes yet</option>`;
    el.activeInboxPill.textContent = "No inbox";
    return;
  }

  el.inboxSelect.innerHTML = s.inboxes
    .map(
      (i) =>
        `<option value="${escapeHTML(i.id)}" ${i.id === activeId ? "selected" : ""}>${escapeHTML(
          i.name || "Untitled Inbox"
        )}</option>`
    )
    .join("");

  const active = s.inboxes.find((i) => i.id === activeId) || s.inboxes[0];
  el.activeInboxPill.textContent = active ? active.name : "No inbox";
}

function renderInboxEditorList() {
  if (draftInboxes.length === 0) {
    el.inboxList.innerHTML = `<p class="muted">Click <strong>+ Add Inbox</strong> to connect a Gmail account.</p>`;
    return;
  }

  el.inboxList.innerHTML = draftInboxes
    .map(
      (inbox, idx) => `
      <div class="inbox-editor-card" data-idx="${idx}">
        <div class="inbox-editor-top">
          <input
            type="text"
            class="inbox-name-input"
            value="${escapeHTML(inbox.name)}"
            placeholder="Inbox name (e.g., Work, School, Personal)"
          />
          <button type="button" class="btn btn-danger btn-sm remove-inbox-btn">Remove</button>
        </div>
        <div class="field">
          <label>Apps Script Web App URL</label>
          <input
            type="url"
            class="mono inbox-url-input"
            value="${escapeHTML(inbox.scriptUrl)}"
            placeholder="https://script.google.com/macros/s/.../exec"
          />
        </div>
        <div class="field">
          <label>Apps Script API_TOKEN</label>
          <input
            type="password"
            class="mono inbox-token-input"
            value="${escapeHTML(inbox.bridgeToken)}"
            placeholder="Secret token matching Script Properties"
          />
        </div>
      </div>
    `
    )
    .join("");

  el.inboxList.querySelectorAll(".inbox-editor-card").forEach((card) => {
    const idx = Number(card.dataset.idx);
    card.querySelector(".inbox-name-input").addEventListener("input", (e) => {
      draftInboxes[idx].name = e.target.value;
    });
    card.querySelector(".inbox-url-input").addEventListener("input", (e) => {
      draftInboxes[idx].scriptUrl = e.target.value;
    });
    card.querySelector(".inbox-token-input").addEventListener("input", (e) => {
      draftInboxes[idx].bridgeToken = e.target.value;
    });
    card.querySelector(".remove-inbox-btn").addEventListener("click", () => {
      draftInboxes.splice(idx, 1);
      renderInboxEditorList();
    });
  });
}

function openSettingsModal() {
  const s = getSettings();
  el.geminiKeyInput.value = s.geminiKey || "";
  el.modelSelect.value = s.model || "gemini-3.8-flash";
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

  const updated = {
    geminiKey: el.geminiKeyInput.value.trim(),
    model: el.modelSelect.value,
    inboxes: cleanedInboxes,
  };

  saveJSON(KEYS.settings, updated);

  const currentId = localStorage.getItem(KEYS.activeInbox);
  if (!cleanedInboxes.some((i) => i.id === currentId)) {
    localStorage.setItem(KEYS.activeInbox, cleanedInboxes[0]?.id || "");
  }

  renderInboxDropdown();
  renderCurrentDigest();
  closeModal(el.settingsModal);
  showError("");
  setStatus("Saved");
}

// --- API Calls ---
async function fetchEmailsFromBridge(inbox, timeframe, maxEmails) {
  const url = new URL(inbox.scriptUrl);
  url.searchParams.set("token", inbox.bridgeToken);
  url.searchParams.set("timeframe", timeframe);
  url.searchParams.set("max", String(maxEmails));

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`Apps Script returned HTTP ${res.status}`);
  }
  const data = await res.json();
  if (data.error) {
    throw new Error(`Bridge error: ${data.error}`);
  }
  return data;
}

async function summarizeWithGemini(settings, emails, focusNote) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    settings.model
  )}:generateContent`;

  const prompt = `
You are an executive email assistant. Summarize the emails below and sort each one into exactly one category:
- "action": Requires a reply, payment, decision, or task from the user.
- "fyi": Useful updates, receipts, or information worth knowing with no immediate action.
- "noise": Newsletters, promos, automated alerts, or low-priority bulk mail.

${focusNote ? `Extra user focus: ${focusNote}` : ""}

Return ONLY valid JSON matching this exact structure (no markdown code fences):
{
  "overview": "2-sentence summary of the inbox right now.",
  "items": [
    {
      "emailIndex": 0,
      "subject": "Original or cleaned subject",
      "sender": "Short sender name",
      "category": "action",
      "tldr": "One concise sentence summarizing the email.",
      "bullets": ["Key detail 1", "Key detail 2"],
      "deadline": "Date/time if mentioned, otherwise empty string"
    }
  ]
}

Use "emailIndex" matching the 0-based index of the input array.

Emails JSON:
${JSON.stringify(emails.map((e, i) => ({ emailIndex: i, ...e })))}
`.trim();

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": settings.geminiKey,
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API HTTP ${res.status}: ${errText.slice(0, 240)}`);
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) throw new Error("Gemini returned an empty response.");

  const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
  const parsed = JSON.parse(cleaned);

  // Attach stable IDs, original dates, and done state
  const items = (Array.isArray(parsed.items) ? parsed.items : []).map((item, idx) => {
    const src = emails[item.emailIndex] || emails[idx] || {};
    return {
      id: makeId("mail"),
      subject: item.subject || src.subject || "(No Subject)",
      sender: item.sender || src.from || "Unknown",
      category: CATEGORIES.some((c) => c.key === item.category) ? item.category : "fyi",
      tldr: item.tldr || "",
      bullets: Array.isArray(item.bullets) ? item.bullets : [],
      deadline: item.deadline || "",
      date: src.date || new Date().toISOString(),
      done: false,
    };
  });

  return {
    overview: parsed.overview || "Summary ready.",
    items,
  };
}

// --- Rendering ---
function renderCurrentDigest() {
  const current = getCurrentDigest();
  const activeInbox = getActiveInbox();
  el.activeInboxPill.textContent = activeInbox ? activeInbox.name : "No inbox";

  if (!current || !Array.isArray(current.items)) {
    el.overviewText.innerHTML = activeInbox
      ? `No cached digest for <strong>${escapeHTML(activeInbox.name)}</strong> yet. Click <strong>Fetch &amp; Summarize</strong>.`
      : `Add an inbox in Settings to get started.`;
    el.lastUpdated.textContent = "No cached digest yet.";
    el.countAction.textContent = "0";
    el.countFyi.textContent = "0";
    el.countNoise.textContent = "0";
    el.countDone.textContent = "0";
    renderGroups([]);
    return;
  }

  el.overviewText.textContent = current.overview || "Summary ready.";
  el.lastUpdated.textContent = current.fetchedAt
    ? `Updated: ${new Date(current.fetchedAt).toLocaleString()}`
    : "No cached digest yet.";

  const counts = { action: 0, fyi: 0, noise: 0, done: 0 };
  for (const item of current.items) {
    if (counts[item.category] !== undefined) counts[item.category]++;
    if (item.done) counts.done++;
  }

  el.countAction.textContent = String(counts.action);
  el.countFyi.textContent = String(counts.fyi);
  el.countNoise.textContent = String(counts.noise);
  el.countDone.textContent = String(counts.done);

  renderGroups(current.items);
}

function renderGroups(items) {
  el.groupsContainer.innerHTML = CATEGORIES.map((cat) => {
    const groupItems = items.filter((item) => item.category === cat.key);
    const cardsHtml = groupItems.length
      ? groupItems.map((item) => renderEmailCard(item)).join("")
      : `<div class="empty-drop">Drag emails here</div>`;

    return `
      <div class="group-block" data-category="${cat.key}">
        <div class="group-header ${cat.key}">
          <span>${cat.label}</span>
          <span class="mono">${groupItems.length}</span>
        </div>
        <div class="group-list" data-category="${cat.key}">
          ${cardsHtml}
        </div>
      </div>
    `;
  }).join("");

  wireGroupDragAndDrop();
  wireEmailCardEvents();
}

function renderEmailCard(item) {
  const isExpanded = expandedIds.has(item.id);
  const isEditing = editingIds.has(item.id);
  const shortDate = formatShortDate(item.date);

  const bulletsHtml =
    Array.isArray(item.bullets) && item.bullets.length
      ? `<ul>${item.bullets.map((b) => `<li>${escapeHTML(b)}</li>`).join("")}</ul>`
      : "";

  const deadlineHtml = item.deadline
    ? `<span class="email-deadline mono">Deadline: ${escapeHTML(item.deadline)}</span>`
    : "";

  const detailsBody = isEditing
    ? `
      <form class="edit-form" data-id="${item.id}">
        <div class="edit-form-grid">
          <div class="field">
            <label>Subject</label>
            <input type="text" name="subject" value="${escapeHTML(item.subject)}" />
          </div>
          <div class="field">
            <label>Priority</label>
            <select name="category">
              ${CATEGORIES.map(
                (c) =>
                  `<option value="${c.key}" ${c.key === item.category ? "selected" : ""}>${c.label}</option>`
              ).join("")}
            </select>
          </div>
        </div>
        <div class="field">
          <label>TL;DR</label>
          <textarea name="tldr">${escapeHTML(item.tldr)}</textarea>
        </div>
        <div class="field">
          <label>Deadline (optional)</label>
          <input type="text" name="deadline" value="${escapeHTML(item.deadline || "")}" placeholder="e.g., Friday 5 PM" />
        </div>
        <div class="detail-toolbar">
          <button type="submit" class="btn btn-primary btn-sm">Save Changes</button>
          <button type="button" class="btn btn-ghost btn-sm cancel-edit-btn">Cancel</button>
        </div>
      </form>
    `
    : `
      ${bulletsHtml}
      <div class="detail-toolbar">
        ${deadlineHtml}
        <button type="button" class="btn btn-ghost btn-sm edit-item-btn">Edit</button>
      </div>
    `;

  return `
    <article
      class="email-card ${item.done ? "is-done" : ""}"
      draggable="true"
      data-id="${item.id}"
      data-category="${item.category}"
    >
      <div class="email-row-head">
        <span class="drag-handle" title="Drag to reorder or change priority">⋮⋮</span>
        <input
          type="checkbox"
          class="done-checkbox"
          ${item.done ? "checked" : ""}
          aria-label="Mark email as done"
        />
        <div class="email-main-trigger" title="Click to expand details">
          <div class="email-top">
            <span class="email-subject">${escapeHTML(item.subject)}</span>
            <span class="email-meta mono">${escapeHTML(item.sender)}${shortDate ? ` · ${shortDate}` : ""}</span>
          </div>
          <div class="email-tldr">${escapeHTML(item.tldr)}</div>
        </div>
        <div class="email-row-actions">
          <button type="button" class="icon-btn-sm edit-quick-btn" title="Edit email">✎</button>
          <button type="button" class="icon-btn-sm danger delete-item-btn" title="Delete from dashboard">🗑</button>
        </div>
      </div>
      ${isExpanded ? `<div class="email-details">${detailsBody}</div>` : ""}
    </article>
  `;
}

// --- Card Actions & Mutations ---
function mutateCurrentItems(mutator) {
  const current = getCurrentDigest();
  if (!current) return;
  mutator(current);
  saveCurrentDigest(current);
  renderCurrentDigest();
}

function wireEmailCardEvents() {
  el.groupsContainer.querySelectorAll(".email-card").forEach((card) => {
    const id = card.dataset.id;

    // Checkbox -> toggle strikethrough
    card.querySelector(".done-checkbox").addEventListener("change", (e) => {
      mutateCurrentItems((d) => {
        const target = d.items.find((x) => x.id === id);
        if (target) target.done = e.target.checked;
      });
    });

    // Click main area -> expand/collapse
    card.querySelector(".email-main-trigger").addEventListener("click", () => {
      if (expandedIds.has(id)) {
        expandedIds.delete(id);
        editingIds.delete(id);
      } else {
        expandedIds.add(id);
      }
      renderCurrentDigest();
    });

    // Quick edit icon
    card.querySelector(".edit-quick-btn").addEventListener("click", () => {
      expandedIds.add(id);
      editingIds.add(id);
      renderCurrentDigest();
    });

    // Single delete icon
    card.querySelector(".delete-item-btn").addEventListener("click", () => {
      expandedIds.delete(id);
      editingIds.delete(id);
      mutateCurrentItems((d) => {
        d.items = d.items.filter((x) => x.id !== id);
      });
    });

    // Inside expanded details
    const editBtn = card.querySelector(".edit-item-btn");
    if (editBtn) {
      editBtn.addEventListener("click", () => {
        editingIds.add(id);
        renderCurrentDigest();
      });
    }

    const cancelEditBtn = card.querySelector(".cancel-edit-btn");
    if (cancelEditBtn) {
      cancelEditBtn.addEventListener("click", () => {
        editingIds.delete(id);
        renderCurrentDigest();
      });
    }

    const editForm = card.querySelector(".edit-form");
    if (editForm) {
      editForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const fd = new FormData(editForm);
        editingIds.delete(id);
        mutateCurrentItems((d) => {
          const target = d.items.find((x) => x.id === id);
          if (!target) return;
          target.subject = String(fd.get("subject") || "").trim() || target.subject;
          target.category = String(fd.get("category") || target.category);
          target.tldr = String(fd.get("tldr") || "").trim();
          target.deadline = String(fd.get("deadline") || "").trim();
        });
      });
    }

    // Drag start / end
    card.addEventListener("dragstart", (e) => {
      draggedItemId = id;
      card.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", id);
    });

    card.addEventListener("dragend", () => {
      draggedItemId = null;
      card.classList.remove("dragging");
      document
        .querySelectorAll(".drag-over, .drag-target-top")
        .forEach((n) => n.classList.remove("drag-over", "drag-target-top"));
    });

    // Allow dropping directly onto another card to reorder before it
    card.addEventListener("dragover", (e) => {
      if (!draggedItemId || draggedItemId === id) return;
      e.preventDefault();
      e.stopPropagation();
      document
        .querySelectorAll(".drag-target-top")
        .forEach((n) => n.classList.remove("drag-target-top"));
      card.classList.add("drag-target-top");
    });

    card.addEventListener("dragleave", () => {
      card.classList.remove("drag-target-top");
    });

    card.addEventListener("drop", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const sourceId = draggedItemId || e.dataTransfer.getData("text/plain");
      if (!sourceId || sourceId === id) return;
      const targetCategory = card.dataset.category;
      moveItem(sourceId, targetCategory, id);
    });
  });
}

function wireGroupDragAndDrop() {
  el.groupsContainer.querySelectorAll(".group-block").forEach((block) => {
    const targetCategory = block.dataset.category;

    block.addEventListener("dragover", (e) => {
      if (!draggedItemId) return;
      e.preventDefault();
      block.classList.add("drag-over");
    });

    block.addEventListener("dragleave", (e) => {
      if (!block.contains(e.relatedTarget)) {
        block.classList.remove("drag-over");
      }
    });

    block.addEventListener("drop", (e) => {
      e.preventDefault();
      block.classList.remove("drag-over");
      const sourceId = draggedItemId || e.dataTransfer.getData("text/plain");
      if (!sourceId) return;
      moveItem(sourceId, targetCategory, null);
    });
  });
}

function moveItem(sourceId, targetCategory, beforeItemId) {
  mutateCurrentItems((d) => {
    const idx = d.items.findIndex((x) => x.id === sourceId);
    if (idx === -1) return;
    const [moved] = d.items.splice(idx, 1);
    moved.category = targetCategory;

    if (beforeItemId) {
      const targetIdx = d.items.findIndex((x) => x.id === beforeItemId);
      if (targetIdx !== -1) {
        d.items.splice(targetIdx, 0, moved);
        return;
      }
    }
    d.items.push(moved);
  });
}

// --- Cleanup Tools ---
el.deleteCheckedBtn.addEventListener("click", () => {
  const current = getCurrentDigest();
  if (!current) return;
  const doneCount = current.items.filter((i) => i.done).length;
  if (doneCount === 0) {
    showError("No checked emails to delete.");
    return;
  }
  showError("");
  mutateCurrentItems((d) => {
    d.items = d.items.filter((i) => !i.done);
  });
  setStatus(`Removed ${doneCount}`);
});

el.deleteOldBtn.addEventListener("click", () => {
  const current = getCurrentDigest();
  if (!current) return;
  const days = Math.max(Number(el.pruneDaysInput.value) || 3, 1);
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const before = current.items.length;

  mutateCurrentItems((d) => {
    d.items = d.items.filter((i) => {
      const ts = new Date(i.date).getTime();
      return Number.isNaN(ts) || ts >= cutoff;
    });
  });

  const removed = before - (getCurrentDigest()?.items.length || 0);
  showError("");
  setStatus(removed > 0 ? `Pruned ${removed}` : "Nothing older");
});

// --- Main Fetch Flow ---
async function runSummarizer() {
  showError("");
  const settings = getSettings();
  const inbox = getActiveInbox();

  if (!settings.geminiKey || !inbox || !inbox.scriptUrl || !inbox.bridgeToken) {
    openSettingsModal();
    showError("Please add your Gemini API key plus the active inbox's Apps Script URL and API_TOKEN.");
    return;
  }

  const timeframe = el.timeframeSelect.value;
  const maxEmails = Math.min(Math.max(Number(el.maxInput.value) || 12, 1), 30);
  const focusNote = el.focusInput.value.trim();

  el.summarizeBtn.disabled = true;
  try {
    setStatus("Fetching mail...", true);
    const mailData = await fetchEmailsFromBridge(inbox, timeframe, maxEmails);

    if (!mailData.emails || mailData.emails.length === 0) {
      saveCurrentDigest({
        overview: "No matching emails found for that timeframe.",
        items: [],
        fetchedAt: mailData.fetchedAt || new Date().toISOString(),
      });
      renderCurrentDigest();
      setStatus("Empty");
      return;
    }

    setStatus(`Summarizing ${mailData.emails.length}...`, true);
    const summary = await summarizeWithGemini(settings, mailData.emails, focusNote);
    saveCurrentDigest({
      overview: summary.overview,
      items: summary.items,
      fetchedAt: mailData.fetchedAt || new Date().toISOString(),
    });

    expandedIds.clear();
    editingIds.clear();
    renderCurrentDigest();
    setStatus("Done");
  } catch (err) {
    showError(err.message || "Something went wrong.");
    setStatus("Error");
  } finally {
    el.summarizeBtn.disabled = false;
  }
}

// --- Event Wiring ---
el.inboxSelect.addEventListener("change", () => {
  localStorage.setItem(KEYS.activeInbox, el.inboxSelect.value);
  expandedIds.clear();
  editingIds.clear();
  showError("");
  renderCurrentDigest();
  setStatus(getCurrentDigest() ? "Cached" : "Idle");
});

el.summarizeBtn.addEventListener("click", runSummarizer);

el.clearCacheBtn.addEventListener("click", () => {
  saveCurrentDigest(null);
  expandedIds.clear();
  editingIds.clear();
  showError("");
  renderCurrentDigest();
  setStatus("Cleared");
});

el.settingsBtn.addEventListener("click", openSettingsModal);

el.addInboxBtn.addEventListener("click", () => {
  draftInboxes.push({
    id: makeId("inbox"),
    name: `Inbox ${draftInboxes.length + 1}`,
    scriptUrl: "",
    bridgeToken: "",
  });
  renderInboxEditorList();
});

el.saveSettingsBtn.addEventListener("click", handleSaveSettings);

el.guideBtn.addEventListener("click", () => openModal(el.guideModal));
el.guideStartBtn.addEventListener("click", () => {
  localStorage.setItem(KEYS.seenGuide, "1");
  closeModal(el.guideModal);
});

el.themeBtn.addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme") || "dark";
  applyTheme(current === "dark" ? "light" : "dark");
});

document.querySelectorAll("[data-close]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = document.getElementById(btn.dataset.close);
    if (target) closeModal(target);
  });
});

[el.settingsModal, el.guideModal].forEach((modal) => {
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal(modal);
  });
});

// --- Init ---
(function init() {
  const savedTheme = localStorage.getItem(KEYS.theme) || "dark";
  applyTheme(savedTheme);
  renderInboxDropdown();
  renderCurrentDigest();
  if (getCurrentDigest()) setStatus("Cached");

  if (!localStorage.getItem(KEYS.seenGuide)) {
    openModal(el.guideModal);
  }
})();