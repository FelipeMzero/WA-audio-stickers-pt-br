const $ = (id) => document.getElementById(id);
let onlyErrors = false;
let query = "";
let entries = [];

function makePill(text, cls = "") {
  const span = document.createElement("span");
  span.className = "pill" + (cls ? " " + cls : "");
  span.textContent = text;
  return span;
}

function render() {
  const box = $("log");
  box.textContent = "";
  const q = query.trim().toLowerCase();
  const filtered = entries.filter((e) => {
    if (onlyErrors && e.level === "info") return false;
    if (!q) return true;
    const raw = `${e.ts} ${e.level} ${e.event} ${e.data != null ? JSON.stringify(e.data) : ""}`.toLowerCase();
    return raw.includes(q);
  });
  const list = filtered.slice(-2000);
  if (!list.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = entries.length ? "Nenhuma entrada corresponde ao filtro atual." : "Nenhum registro salvo até o momento.";
    box.append(empty);
  } else {
    for (const e of list) {
      const div = document.createElement("div");
      div.className = e.level === "error" ? "e" : e.level === "warn" ? "w" : "";
      div.textContent = `${e.ts.replace("T", " ").slice(0, 19)} [${e.level}] ${e.event}${e.data != null ? " " + JSON.stringify(e.data) : ""}`;
      box.append(div);
    }
    box.scrollTop = box.scrollHeight;
  }

  const errs = entries.filter((e) => e.level === "error").length;
  const warns = entries.filter((e) => e.level === "warn").length;
  const sessions = new Set(entries.map((e) => e.session)).size;
  const summary = $("summary");
  summary.textContent = "";
  summary.append(
    makePill(`${entries.length} registros`),
    makePill(`${errs} erros`, errs ? "err" : ""),
    makePill(`${warns} avisos`, warns ? "warn" : ""),
    makePill(`${sessions} sessões`)
  );
}

function load() {
  chrome.storage.local.get({ log: [] }, (res) => { entries = res.log || []; render(); });
}

$("search").addEventListener("input", (ev) => {
  query = ev.target.value || "";
  render();
});

$("dl").addEventListener("click", () => {
  const content = JSON.stringify({ exportado: new Date().toISOString(), version: chrome.runtime.getManifest().version, ua: navigator.userAgent, entradas: entries }, null, 1);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type: "application/json" }));
  a.download = "figurinhas-com-audio-log-" + new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19) + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});

$("copy").addEventListener("click", async () => {
  await navigator.clipboard.writeText(JSON.stringify(entries, null, 1));
  $("copy").textContent = "Copiado!";
  setTimeout(() => ($("copy").textContent = "Copiar"), 1500);
});

$("errors").addEventListener("click", () => {
  onlyErrors = !onlyErrors;
  $("errors").classList.toggle("active", onlyErrors);
  $("errors").textContent = onlyErrors ? "Mostrar tudo" : "Apenas erros e avisos";
  render();
});

$("clear").addEventListener("click", () => {
  if (!confirm("Limpar todo o histórico de registro?")) return;
  chrome.storage.local.set({ log: [] }, load);
});

chrome.storage.onChanged.addListener((changes) => { if (changes.log) { entries = changes.log.newValue || []; render(); } });
load();
