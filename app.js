import { removeBackground } from "https://esm.sh/@imgly/background-removal@1.7.0";

/* ---------- element refs ---------- */
const dropzone = document.getElementById("dropzone");
const fileInput = document.getElementById("fileInput");
const loading = document.getElementById("loading");
const loadingText = document.getElementById("loadingText");
const progressBar = document.getElementById("progressBar");
const result = document.getElementById("result");
const originalImg = document.getElementById("originalImg");
const resultImg = document.getElementById("resultImg");
const resultFrame = document.getElementById("resultFrame");
const statusEl = document.getElementById("status");
const resetBtn = document.getElementById("resetBtn");
const downloadBtn = document.getElementById("downloadBtn");
const colorPicker = document.getElementById("colorPicker");
const chips = Array.from(document.querySelectorAll(".chip[data-bg]"));

/* ---------- state ---------- */
const state = {
  originalURL: null,
  resultBlob: null,
  resultURL: null,
  downloadName: "cutout.png",
  bg: "transparent",
  busy: false,
};

const MAX_BYTES = 20 * 1024 * 1024;

/* ---------- helpers ---------- */
function setStatus(message, isError = false) {
  statusEl.textContent = message || "";
  statusEl.classList.toggle("error", Boolean(isError));
}

function show(el) { el.classList.remove("hidden"); }
function hide(el) { el.classList.add("hidden"); }

function setProgress(pct) {
  progressBar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
}

function revoke(url) { if (url) URL.revokeObjectURL(url); }

/* ---------- upload handling ---------- */
dropzone.addEventListener("click", () => fileInput.click());
dropzone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput.click(); }
});

fileInput.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (file) handleFile(file);
  fileInput.value = "";
});

["dragenter", "dragover"].forEach((ev) =>
  dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.add("drag"); })
);
["dragleave", "drop"].forEach((ev) =>
  dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.remove("drag"); })
);
dropzone.addEventListener("drop", (e) => {
  const file = e.dataTransfer?.files?.[0];
  if (file) handleFile(file);
});

/* ---------- main flow ---------- */
async function handleFile(file) {
  if (state.busy) return;

  if (!file.type.startsWith("image/")) {
    setStatus("Please choose an image file (PNG, JPG or WEBP).", true);
    return;
  }
  if (file.size > MAX_BYTES) {
    setStatus("That image is too large. Please use one under 20 MB.", true);
    return;
  }

  state.busy = true;
  setStatus("");
  revoke(state.originalURL);
  revoke(state.resultURL);
  state.resultBlob = null;
  state.resultURL = null;
  state.originalURL = URL.createObjectURL(file);
  state.downloadName = (file.name.replace(/\.[^.]+$/, "") || "image") + "-cutout.png";
  state.bg = "transparent";
  syncChips("transparent");
  resultFrame.style.background = "";

  originalImg.src = state.originalURL;

  hide(dropzone);
  hide(result);
  show(loading);
  setProgress(0);

  try {
    const blob = await removeBackground(file, {
      progress: (key, current, total) => {
        let label = "Working…";
        if (key.startsWith("fetch")) label = "Downloading AI model";
        else if (key.startsWith("compute")) label = "Removing background";
        const pct = total ? Math.round((current / total) * 100) : 0;
        loadingText.textContent = `${label}… ${pct}%`;
        setProgress(pct);
      },
    });

    state.resultBlob = blob;
    state.resultURL = URL.createObjectURL(blob);
    resultImg.src = state.resultURL;

    hide(loading);
    show(result);
    setStatus("Done! Pick a background color or download the transparent PNG.");
  } catch (err) {
    console.error(err);
    hide(loading);
    show(dropzone);
    setStatus("Something went wrong while removing the background. Please try another image.", true);
  } finally {
    state.busy = false;
  }
}

/* ---------- background color selection ---------- */
function syncChips(value) {
  chips.forEach((chip) => chip.classList.toggle("active", chip.dataset.bg === value));
}

chips.forEach((chip) => {
  chip.addEventListener("click", () => {
    state.bg = chip.dataset.bg;
    syncChips(state.bg);
    applyPreviewBackground();
  });
});

colorPicker.addEventListener("input", () => {
  state.bg = colorPicker.value;
  syncChips(null);
  applyPreviewBackground();
});

function applyPreviewBackground() {
  if (!state.resultURL) return;
  if (state.bg === "transparent") {
    resultFrame.style.background = "";
  } else {
    resultFrame.style.background = state.bg;
  }
}

/* ---------- download ---------- */
downloadBtn.addEventListener("click", async () => {
  if (!state.resultBlob) return;

  if (state.bg === "transparent") {
    triggerDownload(state.resultBlob, state.downloadName);
    return;
  }

  try {
    const composed = await compositeOnColor(state.resultURL, state.bg);
    triggerDownload(composed, state.downloadName);
  } catch (err) {
    console.error(err);
    setStatus("Could not build the image. Please try again.", true);
  }
});

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function compositeOnColor(srcURL, color) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      canvas.toBlob((blob) => {
        blob ? resolve(blob) : reject(new Error("Canvas export failed"));
      }, "image/png");
    };
    img.onerror = () => reject(new Error("Could not load result image"));
    img.src = srcURL;
  });
}

/* ---------- reset ---------- */
resetBtn.addEventListener("click", () => {
  if (state.busy) return;
  hide(result);
  hide(loading);
  show(dropzone);
  revoke(state.originalURL);
  revoke(state.resultURL);
  state.originalURL = null;
  state.resultURL = null;
  state.resultBlob = null;
  originalImg.removeAttribute("src");
  resultImg.removeAttribute("src");
  resultFrame.style.background = "";
  setStatus("");
});
