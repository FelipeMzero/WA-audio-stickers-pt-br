// Ponte (mundo isolado da extensão):
// - salva o registro em chrome.storage.local (sobrevive a recarregamentos e aparece na página de log);
// - envia à página a ordem de abrir o painel (botão da extensão) e avisa o service worker;
// - fornece os arquivos locais da fonte Outfit em ArrayBuffer para respeitar a CSP do WhatsApp Web.
(() => {
  const MAX_ENTRIES = 5000;
  let queue = [];
  let timer = null;
  let writing = Promise.resolve();
  let fontsSent = false;

  const FONT_SPECS = [
    {
      path: "fonts/outfit-latin-ext.woff2",
      unicodeRange: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
    {
      path: "fonts/outfit-latin.woff2",
      unicodeRange: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ];

  async function sendLocalFonts() {
    if (fontsSent) return;
    fontsSent = true;
    try {
      const faces = [];
      const transfers = [];
      for (const spec of FONT_SPECS) {
        const res = await fetch(chrome.runtime.getURL(spec.path));
        if (!res.ok) continue;
        const buffer = await res.arrayBuffer();
        faces.push({ buffer, unicodeRange: spec.unicodeRange });
        transfers.push(buffer);
      }
      if (faces.length) {
        window.postMessage({ __waas: "fontData", family: "Outfit", faces }, location.origin, transfers);
      }
    } catch (e) {
      fontsSent = false;
    }
  }

  function flush() {
    if (timer) { clearTimeout(timer); timer = null; }
    const batch = queue;
    queue = [];
    if (!batch.length) return writing;
    writing = writing.then(() => new Promise((resolve) => {
      chrome.storage.local.get({ log: [] }, (res) => {
        let log = (res.log || []).concat(batch);
        if (log.length > MAX_ENTRIES) log = log.slice(log.length - MAX_ENTRIES);
        chrome.storage.local.set({ log }, resolve);
      });
    }));
    return writing;
  }

  window.addEventListener("message", (ev) => {
    if (ev.source !== window) return;
    const d = ev.data;
    if (!d || typeof d !== "object") return;
    if (d.__waas === "log" && d.entry) {
      queue.push(d.entry);
      if (!timer) timer = setTimeout(flush, 400);
    } else if (d.__waas === "getLog") {
      flush().then(() => {
        chrome.storage.local.get({ log: [] }, (res) => {
          window.postMessage({ __waas: "logResponse", reqId: d.reqId, log: res.log || [] }, location.origin);
        });
      });
    } else if (d.__waas === "clearLog") {
      queue = [];
      writing = writing.then(() => new Promise((r) => chrome.storage.local.set({ log: [] }, r)));
    } else if (d.__waas === "openLog") {
      chrome.runtime.sendMessage({ waas: "openLog" }).catch(() => {});
    } else if (d.__waas === "uiReady") {
      sendLocalFonts();
      chrome.runtime.sendMessage({ waas: "pageReady" }).catch(() => {});
    } else if (d.__waas === "requestFonts") {
      fontsSent = false;
      sendLocalFonts();
    }
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.waas === "togglePanel") window.postMessage({ __waas: "togglePanel" }, location.origin);
  });

  window.addEventListener("pagehide", () => { flush(); });
})();
