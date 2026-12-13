/*
 * Saved link — shared across devices.
 *
 * To enable real cross-device sync, create a free Supabase project
 * (https://supabase.com) and fill in CLOUD below, then run the SQL in README.md.
 * Without it, the link is saved only in this browser (localStorage).
 */

const CLOUD = {
  url: "https://qipjdmsscbdleppyeoaz.supabase.co", // Supabase project URL
  key: "sb_publishable_eyNlU8P-dP_2KtGfzJA6cQ__hmh6YaJ", // publishable (public) key
  table: "shared_links",
  id: "main", // the single row we read/write
};

const READY = Boolean(CLOUD.url && CLOUD.key) && !/YOUR_|example/i.test(CLOUD.url + CLOUD.key);

const LS_KEY = "aicu:sharedLink";
const LS_AT = "aicu:sharedLinkAt";
const POLL_MS = 10000;

/* ---------- elements ---------- */
const input = document.getElementById("sharedInput");
const loadBtn = document.getElementById("loadLinkBtn");
const saveBtn = document.getElementById("saveLinkBtn");
const linkStatus = document.getElementById("linkStatus");
const syncBadge = document.getElementById("syncBadge");

if (input && loadBtn && saveBtn) {
  init();
}

/* ---------- state ---------- */
let lastSynced = "";
let dirty = false;
let pollTimer = null;

/* ---------- status helpers ---------- */
function setLinkStatus(message, isError = false) {
  linkStatus.textContent = message || "";
  linkStatus.classList.toggle("error", Boolean(isError));
}

function setBadge() {
  if (!syncBadge) return;
  if (READY) {
    syncBadge.textContent = "☁ Synced across devices";
    syncBadge.className = "sync-badge on";
    syncBadge.title = "Saved in the cloud — visible on every device";
  } else {
    syncBadge.textContent = "Local only";
    syncBadge.className = "sync-badge off";
    syncBadge.title = "Saved in this browser only. Add Supabase keys to sync across devices.";
  }
}

/* ---------- local storage ---------- */
function localGet() {
  return localStorage.getItem(LS_KEY) || "";
}
function localSet(value) {
  localStorage.setItem(LS_KEY, value);
  localStorage.setItem(LS_AT, String(Date.now()));
}

/* ---------- cloud (Supabase REST) ---------- */
function cloudHeaders() {
  return {
    apikey: CLOUD.key,
    Authorization: `Bearer ${CLOUD.key}`,
    "Content-Type": "application/json",
  };
}

async function cloudGet() {
  const url =
    `${CLOUD.url}/rest/v1/${CLOUD.table}` +
    `?id=eq.${encodeURIComponent(CLOUD.id)}&select=content,updated_at&limit=1`;
  const res = await fetch(url, { headers: cloudHeaders() });
  if (!res.ok) throw new Error(`read failed (${res.status})`);
  const rows = await res.json();
  return rows && rows[0] ? rows[0].content ?? "" : "";
}

async function cloudSet(value) {
  const url = `${CLOUD.url}/rest/v1/${CLOUD.table}?on_conflict=id`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      ...cloudHeaders(),
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify([
      { id: CLOUD.id, content: value, updated_at: new Date().toISOString() },
    ]),
  });
  if (!res.ok) throw new Error(`write failed (${res.status})`);
}

/* ---------- reading the current value ---------- */
async function readCurrent() {
  if (READY) {
    try {
      return await cloudGet();
    } catch (err) {
      console.error(err);
      setLinkStatus("Cloud unreachable — showing the copy saved on this device.", true);
    }
  }
  return localGet();
}

/* ---------- init ---------- */
async function init() {
  setBadge();

  const value = await readCurrent();
  lastSynced = value;
  if (document.activeElement !== input) input.value = value;

  if (READY) {
    setLinkStatus("Synced. Changes from other devices appear automatically.");
    startPolling();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") refreshFromCloud();
    });
  } else {
    setLinkStatus("Saved on this device. Enable cloud sync to share it across devices (see README).");
  }

  input.addEventListener("input", () => {
    dirty = true;
    setLinkStatus("");
  });

  loadBtn.addEventListener("click", onLoad);
  saveBtn.addEventListener("click", onSave);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      onLoad();
    }
  });
}

/* ---------- save ---------- */
async function onSave() {
  const value = input.value;
  saveBtn.disabled = true;
  setLinkStatus("Saving…");
  try {
    if (READY) {
      await cloudSet(value);
      setLinkStatus("Saved — visible on all devices.");
    } else {
      localSet(value);
      setLinkStatus("Saved on this device. Add cloud keys to sync across devices.", false);
    }
    lastSynced = value;
    dirty = false;
  } catch (err) {
    console.error(err);
    localSet(value);
    lastSynced = value;
    dirty = false;
    setLinkStatus("Cloud save failed. Saved on this device only.", true);
  } finally {
    saveBtn.disabled = false;
  }
}

/* ---------- load (open in new tab) ---------- */
function normalizeUrl(text) {
  const raw = (text || "").trim();
  if (!raw) return null;

  // Has an explicit scheme?
  try {
    const u = new URL(raw);
    if (u.protocol === "http:" || u.protocol === "https:") return u.href;
    return null;
  } catch {
    /* fall through */
  }

  // Bare domain like "example.com/path"
  if (/^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(raw)) {
    try {
      return new URL("https://" + raw).href;
    } catch {
      return null;
    }
  }
  return null;
}

async function onLoad() {
  const url = normalizeUrl(input.value);
  if (url) {
    window.open(url, "_blank", "noopener,noreferrer");
    setLinkStatus("Opened in a new tab.");
    return;
  }

  const text = input.value.trim();
  if (!text) {
    setLinkStatus("Nothing to load — type a URL first.", true);
    return;
  }

  // Not a URL: copy the text to the clipboard instead.
  try {
    await navigator.clipboard.writeText(text);
    setLinkStatus("That's not a URL — copied the text to your clipboard instead.");
  } catch {
    setLinkStatus("Enter a valid URL (for example https://example.com) to load.", true);
  }
}

/* ---------- polling for remote changes ---------- */
function startPolling() {
  if (pollTimer) return;
  pollTimer = setInterval(() => {
    if (document.visibilityState === "visible") refreshFromCloud();
  }, POLL_MS);
}

async function refreshFromCloud() {
  if (!READY || dirty || document.activeElement === input) return;
  try {
    const value = await cloudGet();
    if (value !== lastSynced) {
      lastSynced = value;
      if (document.activeElement !== input) {
        input.value = value;
        setLinkStatus("Updated from another device.");
      }
    }
  } catch (err) {
    console.error(err);
  }
}
