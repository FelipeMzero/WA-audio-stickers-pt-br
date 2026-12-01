// Interface: painel em Shadow DOM aberto pelo botão da extensão no WhatsApp Web.
// Três abas: vídeo com som, imagem + áudio, e vídeo ou GIF + outro áudio.
// Sem innerHTML (o WhatsApp Web exige Trusted Types): todo o DOM e SVGs são criados via createElement / createElementNS.
(() => {
  const WAAS = (window.WAAS = window.WAAS || {});
  const log = (lvl, ev, data) => WAAS.log(lvl, ev, data);
  const FRAME = 1 / 30;     // passo do ajuste fino (1 quadro a 30 fps)
  const MIN_LEN = 0.3;      // duração mínima de um trecho
  const DEFAULT_LEN = 10;   // duração inicial ao abrir um arquivo

  // ------------------------------------------------------------ carregamento local da fonte Outfit
  let fontsLoaded = false;
  async function registerFontFaces(faces) {
    if (fontsLoaded || !faces || !faces.length || typeof FontFace === "undefined") return;
    fontsLoaded = true;
    for (const f of faces) {
      try {
        const ff = new FontFace("Outfit", f.buffer, {
          weight: "300 800",
          style: "normal",
          unicodeRange: f.unicodeRange,
        });
        await ff.load();
        document.fonts.add(ff);
      } catch (e) {
        log("warn", "ui:fonte-erro", e);
      }
    }
  }

  window.addEventListener("message", (ev) => {
    if (ev.source !== window) return;
    const d = ev.data;
    if (d && d.__waas === "fontData" && Array.isArray(d.faces)) {
      registerFontFaces(d.faces);
    }
  });

  // Fallback para páginas locais de teste (dev/ui-test.html) onde bridge.js não está presente.
  async function loadFallbackLocalFonts() {
    if (fontsLoaded || location.hostname === "web.whatsapp.com") return;
    const specs = [
      {
        url: "../extension/fonts/outfit-latin-ext.woff2",
        unicodeRange: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
      },
      {
        url: "../extension/fonts/outfit-latin.woff2",
        unicodeRange: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
      },
    ];
    try {
      const faces = [];
      for (const s of specs) {
        const res = await fetch(s.url);
        if (res.ok) faces.push({ buffer: await res.arrayBuffer(), unicodeRange: s.unicodeRange });
      }
      if (faces.length) await registerFontFaces(faces);
    } catch (e) { /* segue com fallback do sistema */ }
  }

  // ------------------------------------------------------------ estilos (Shadow DOM)
  const CSS = `
  :host { all: initial; }
  *, *::before, *::after {
    box-sizing: border-box;
    font-family: "Outfit", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  }
  @keyframes waasFade { from { opacity: 0; } to { opacity: 1; } }
  @keyframes waasPop { from { opacity: 0; transform: translateY(10px) scale(.985); } to { opacity: 1; transform: translateY(0) scale(1); } }

  .overlay {
    position: fixed; inset: 0; z-index: 2147483001;
    background: rgba(11, 20, 26, .6);
    backdrop-filter: blur(6px);
    -webkit-backdrop-filter: blur(6px);
    display: flex; align-items: center; justify-content: center;
    padding: 16px;
    animation: waasFade .16s ease-out;
  }

  .panel {
    --bg: #ffffff;
    --surface: #f7f9fa;
    --surface-2: #edf1f4;
    --fg: #111b21;
    --muted: #54656f;
    --border: #dfe5e9;
    --border-strong: #c8d2d8;
    --accent: #00a884;
    --accent-hover: #008f72;
    --accent-soft: rgba(0, 168, 132, .12);
    --accent-ring: rgba(0, 168, 132, .32);
    --accent-fg: #ffffff;
    --ok: #1ea952;
    --ok-bg: rgba(30, 169, 82, .14);
    --warn: #b77900;
    --warn-bg: rgba(234, 179, 8, .18);
    --no: #8696a0;
    --err: #d13b3b;
    --err-bg: rgba(209, 59, 59, .1);
    --shadow-sm: 0 1px 2px rgba(17, 27, 33, .06);
    --shadow-lg: 0 24px 64px rgba(11, 20, 26, .38), 0 2px 8px rgba(11, 20, 26, .12);
    --checker-a: #d8dee4;
    --checker-b: #f1f4f7;

    width: min(720px, 100%);
    max-height: 92vh;
    display: flex;
    flex-direction: column;
    background: var(--bg);
    color: var(--fg);
    border: 1px solid var(--border);
    border-radius: 20px;
    box-shadow: var(--shadow-lg);
    font-size: 14px;
    line-height: 1.45;
    overflow: hidden;
    animation: waasPop .2s cubic-bezier(.16, 1, .3, 1);
  }

  .panel.dark {
    --bg: #111b21;
    --surface: #182229;
    --surface-2: #202c33;
    --fg: #e9edef;
    --muted: #8696a0;
    --border: #25343d;
    --border-strong: #344752;
    --accent: #00c49a;
    --accent-hover: #00daa9;
    --accent-soft: rgba(0, 196, 154, .14);
    --accent-ring: rgba(0, 196, 154, .34);
    --accent-fg: #081c17;
    --ok: #25d366;
    --ok-bg: rgba(37, 211, 102, .18);
    --warn: #f0b429;
    --warn-bg: rgba(240, 180, 41, .18);
    --no: #667781;
    --err: #f87171;
    --err-bg: rgba(248, 113, 113, .14);
    --shadow-sm: 0 1px 3px rgba(0, 0, 0, .28);
    --shadow-lg: 0 24px 68px rgba(0, 0, 0, .65), 0 0 0 1px rgba(255, 255, 255, .04);
    --checker-a: #223038;
    --checker-b: #1a252c;
  }

  /* Header fixo */
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 16px 20px 14px;
    border-bottom: 1px solid var(--border);
    background: var(--bg);
    flex-shrink: 0;
  }
  .brand { display: flex; align-items: center; gap: 12px; min-width: 0; }
  .logo {
    width: 38px; height: 38px; border-radius: 12px; flex-shrink: 0;
    background: linear-gradient(135deg, #00a884 0%, #00c897 100%);
    color: #fff;
    display: inline-flex; align-items: center; justify-content: center;
    box-shadow: 0 4px 12px rgba(0, 168, 132, .28);
  }
  .brand-txt { min-width: 0; }
  .title-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  h2 { margin: 0; font-size: 18px; font-weight: 700; letter-spacing: -.015em; line-height: 1.2; }
  .ver-pill {
    font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px;
    background: var(--accent-soft); color: var(--accent); letter-spacing: .01em;
  }
  .subtitle { color: var(--muted); font-size: 12.5px; margin-top: 2px; }
  .hdr-r { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }

  .icon-btn {
    width: 34px; height: 34px; border-radius: 10px;
    border: 1px solid var(--border); background: var(--surface); color: var(--muted);
    display: inline-flex; align-items: center; justify-content: center;
    cursor: pointer; transition: background .15s, color .15s, border-color .15s, transform .1s;
  }
  .icon-btn:hover { background: var(--surface-2); color: var(--fg); border-color: var(--border-strong); }
  .icon-btn:active { transform: scale(.95); }
  .icon-btn.close-btn:hover { color: var(--err); border-color: rgba(209, 59, 59, .35); background: var(--err-bg); }

  /* Corpo rolável */
  .scroll-body {
    overflow-y: auto;
    padding: 14px 20px 18px;
    flex: 1;
    scrollbar-width: thin;
    scrollbar-color: var(--border-strong) transparent;
  }
  .scroll-body::-webkit-scrollbar { width: 8px; }
  .scroll-body::-webkit-scrollbar-track { background: transparent; }
  .scroll-body::-webkit-scrollbar-thumb { background: var(--border-strong); border-radius: 999px; border: 2px solid transparent; background-clip: content-box; }

  .muted { color: var(--muted); font-size: 12.5px; }
  .note {
    color: var(--warn); background: var(--warn-bg);
    border-radius: 10px; padding: 8px 12px; font-size: 12.5px; font-weight: 500; margin-top: 8px;
  }
  .hint-info {
    color: var(--fg); background: var(--accent-soft);
    border: 1px solid var(--accent-ring);
    border-radius: 10px; padding: 8px 12px; font-size: 12.5px; margin-top: 8px;
  }
  .presets { display: inline-flex; gap: 4px; align-items: center; flex-wrap: wrap; }
  .presets button {
    padding: 3px 9px; border-radius: 999px;
    border: 1px solid var(--border-strong); background: var(--surface); color: var(--muted);
    font-size: 11.5px; font-weight: 600; transition: background .14s, color .14s, border-color .14s;
  }
  .presets button:hover:not(:disabled) { border-color: var(--accent); color: var(--fg); background: var(--accent-soft); }

  /* Abas segmentadas em pílula */
  .tabs {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 5px;
    padding: 4px;
    background: var(--surface-2);
    border-radius: 14px;
    border: 1px solid var(--border);
    margin-bottom: 10px;
  }
  .tabs button {
    border: none; background: transparent; color: var(--muted);
    padding: 9px 10px; border-radius: 10px;
    font-size: 13px; font-weight: 600;
    display: inline-flex; align-items: center; justify-content: center; gap: 7px;
    transition: background .16s, color .16s, box-shadow .16s;
    white-space: nowrap;
  }
  .tabs button:hover:not(:disabled):not(.on) { color: var(--fg); background: rgba(128, 128, 128, .08); }
  .tabs button.on {
    background: var(--bg); color: var(--fg);
    box-shadow: var(--shadow-sm);
  }
  .tabs button.on svg { color: var(--accent); }
  .tabdesc {
    margin: 0 0 12px;
    padding: 8px 12px;
    border-radius: 10px;
    background: var(--surface);
    border: 1px solid var(--border);
    font-size: 12.5px;
    color: var(--muted);
  }

  /* Cartões de etapa */
  section {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 14px 16px;
    margin: 10px 0;
    transition: opacity .2s ease, border-color .2s ease;
  }
  section.off { opacity: .45; pointer-events: none; }
  h3 {
    margin: 0 0 11px;
    font-size: 14.5px;
    font-weight: 600;
    letter-spacing: -.01em;
    display: flex;
    align-items: center;
    gap: 9px;
  }
  h3 .n {
    display: inline-flex; width: 24px; height: 24px; border-radius: 999px;
    background: var(--surface-2); border: 1px solid var(--border-strong); color: var(--fg);
    align-items: center; justify-content: center;
    font-size: 12px; font-weight: 700; flex-shrink: 0;
    transition: background .18s, color .18s, border-color .18s;
  }
  section.done h3 .n {
    background: var(--accent); border-color: var(--accent); color: var(--accent-fg);
  }

  .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin: 7px 0; }
  .grow { flex: 1; }

  button { font: inherit; cursor: pointer; }
  button:disabled { opacity: .45; cursor: not-allowed; }
  button:focus-visible, input:focus-visible, select:focus-visible, summary:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .act {
    padding: 9px 18px; border-radius: 11px; border: none;
    background: var(--accent); color: var(--accent-fg);
    font-weight: 600; font-size: 13.5px;
    display: inline-flex; align-items: center; justify-content: center; gap: 7px;
    box-shadow: 0 2px 8px rgba(0, 168, 132, .22);
    transition: background .15s, transform .1s, box-shadow .15s;
  }
  .act:hover:not(:disabled) { background: var(--accent-hover); box-shadow: 0 4px 14px rgba(0, 168, 132, .3); }
  .act:active:not(:disabled) { transform: scale(.98); }

  .sec {
    padding: 6px 12px; border-radius: 10px;
    border: 1px solid var(--border-strong); background: var(--bg); color: var(--fg);
    font-size: 12.5px; font-weight: 500;
    display: inline-flex; align-items: center; justify-content: center; gap: 5px;
    transition: background .14s, border-color .14s, color .14s;
  }
  .sec:hover:not(:disabled) { background: var(--surface-2); border-color: var(--accent); }
  .sec.playing { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); }
  .icon { width: 30px; height: 30px; padding: 0; font-size: 15px; font-weight: 600; }

  /* Dropzone interativa de arquivos */
  .dropzone {
    display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
    padding: 14px 16px;
    border: 1.5px dashed var(--border-strong);
    border-radius: 12px;
    background: var(--bg);
    transition: border-color .16s, background .16s, box-shadow .16s;
  }
  .dropzone:hover { border-color: var(--accent); }
  .dropzone.drag {
    border-color: var(--accent);
    background: var(--accent-soft);
    box-shadow: 0 0 0 3px var(--accent-ring);
  }
  .dropzone.loaded {
    border-style: solid;
    border-color: var(--border);
    padding: 10px 14px;
  }
  .dropzone.error {
    border-style: solid;
    border-color: rgba(209, 59, 59, .45);
    background: var(--err-bg);
  }
  .dz-icon {
    width: 38px; height: 38px; border-radius: 10px; flex-shrink: 0;
    background: var(--accent-soft); color: var(--accent);
    display: inline-flex; align-items: center; justify-content: center;
  }
  .dropzone.error .dz-icon { background: var(--err-bg); color: var(--err); }
  .dz-body { flex: 1; min-width: 180px; }
  .dz-info { font-size: 13px; color: var(--fg); font-weight: 500; word-break: break-word; }
  .dz-sub { font-size: 12px; color: var(--muted); margin-top: 2px; }
  .dropzone.error .dz-info { color: var(--err); }

  /* Entradas */
  input[type=text], input[type=number], select {
    padding: 7px 10px;
    border-radius: 9px;
    border: 1px solid var(--border-strong);
    background: var(--bg);
    color: var(--fg);
    font: inherit;
    font-size: 13px;
    transition: border-color .15s, box-shadow .15s;
  }
  input[type=text]:focus, input[type=number]:focus, select:focus {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px var(--accent-ring);
    outline: none;
  }
  input[type=text] { width: 100%; }
  input[type=number] { width: 82px; font-variant-numeric: tabular-nums; text-align: center; }
  select { max-width: 100%; cursor: pointer; }

  .meta {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    margin: 8px 0 12px;
  }
  .field { display: flex; flex-direction: column; gap: 4px; }
  .field-lbl { font-size: 12px; font-weight: 600; color: var(--muted); }

  label.chk { display: flex; gap: 9px; align-items: flex-start; margin: 8px 0; cursor: pointer; font-size: 13px; }
  label.chk input[type=checkbox] { margin-top: 3px; accent-color: var(--accent); width: 15px; height: 15px; cursor: pointer; }

  /* Vídeo e pré-visualização */
  video {
    display: block; width: 100%; max-height: 260px;
    background: #090e12; border-radius: 12px;
    border: 1px solid var(--border);
  }
  .thumb {
    width: 152px; height: 152px; object-fit: contain;
    border-radius: 12px;
    border: 1px solid var(--border);
    background: repeating-conic-gradient(var(--checker-a) 0 25%, var(--checker-b) 0 50%) 50% / 16px 16px;
    margin-top: 10px;
  }
  .result .thumb { margin-top: 0; }

  /* Linha do tempo */
  .track {
    position: relative; height: 38px; margin: 14px 8px 6px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: 9px;
    cursor: pointer; touch-action: none; user-select: none;
  }
  .track.audio { height: 56px; }
  .track canvas { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: 8px; pointer-events: none; }
  .track .sel {
    position: absolute; top: -1px; bottom: -1px;
    background: rgba(0, 168, 132, .22);
    border-top: 2px solid var(--accent);
    border-bottom: 2px solid var(--accent);
    pointer-events: none;
  }
  .track .handle {
    position: absolute; top: -5px; bottom: -5px; width: 14px; margin-left: -7px;
    background: var(--accent);
    border-radius: 6px;
    cursor: ew-resize;
    box-shadow: 0 2px 8px rgba(0, 0, 0, .28);
    transition: transform .1s, background .12s;
  }
  .track .handle:hover { transform: scaleX(1.12); background: var(--accent-hover); }
  .track .handle::after {
    content: ""; position: absolute; left: 4px; top: 11px; bottom: 11px; width: 4px;
    border-left: 1.5px solid rgba(255, 255, 255, .85);
    border-right: 1.5px solid rgba(255, 255, 255, .85);
  }
  .track .ph {
    position: absolute; top: -7px; bottom: -7px; width: 2px; margin-left: -1px;
    background: var(--fg); border-radius: 2px; pointer-events: none;
    box-shadow: 0 0 6px rgba(0, 0, 0, .35);
  }
  .track .ph::before {
    content: ""; position: absolute; top: -3px; left: -3px;
    width: 8px; height: 8px; border-radius: 999px; background: var(--fg);
  }
  .times {
    display: flex; justify-content: space-between;
    font-size: 11.5px; color: var(--muted); margin: 0 8px 6px;
    font-variant-numeric: tabular-nums;
  }
  .trim {
    display: grid;
    grid-template-columns: 52px auto 1fr;
    gap: 8px 10px;
    align-items: center;
    margin-top: 8px;
    padding: 10px 12px;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 11px;
  }
  .trim-lbl { font-size: 12.5px; font-weight: 600; color: var(--muted); }
  .dur-badge {
    font-size: 12px; font-weight: 600; color: var(--accent);
    background: var(--accent-soft); padding: 4px 10px; border-radius: 999px;
    font-variant-numeric: tabular-nums;
  }
  .cursor-pill {
    font-size: 12px; font-weight: 500; color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  /* Controle segmentado (Enquadramento) */
  .seg {
    display: inline-flex; padding: 3px; gap: 3px;
    border: 1px solid var(--border); background: var(--surface-2);
    border-radius: 11px;
  }
  .seg button {
    border: none; padding: 6px 13px; border-radius: 8px;
    background: transparent; color: var(--muted); font-size: 12.5px; font-weight: 600;
    transition: background .15s, color .15s, box-shadow .15s;
  }
  .seg button.on {
    background: var(--bg); color: var(--fg); box-shadow: var(--shadow-sm);
  }

  .summary {
    background: var(--bg); border: 1px solid var(--border);
    border-radius: 10px; padding: 10px 12px; margin: 6px 0 8px;
    font-size: 13px; color: var(--fg);
  }

  /* Matriz resolução × fps */
  .grid-wrap { overflow-x: auto; padding-bottom: 4px; }
  table.grid { border-collapse: separate; border-spacing: 4px; margin: 6px 0; font-size: 12px; }
  table.grid th { color: var(--muted); font-weight: 600; padding: 3px 5px; text-align: center; font-variant-numeric: tabular-nums; }
  table.grid th.side { text-align: right; padding-right: 8px; }
  table.grid td button {
    width: 56px; padding: 6px 0; border-radius: 8px;
    border: 1.5px solid transparent;
    font-size: 12px; font-weight: 500; font-variant-numeric: tabular-nums;
    background: transparent; color: var(--no);
    transition: transform .1s, border-color .14s, background .14s, box-shadow .14s;
  }
  table.grid td button.ok { background: var(--ok-bg); color: var(--fg); }
  table.grid td button.baja { background: var(--warn-bg); color: var(--fg); }
  table.grid td button.ok:hover:not(:disabled), table.grid td button.baja:hover:not(:disabled) {
    transform: translateY(-1px); border-color: var(--accent);
  }
  table.grid td button.no, table.grid td button.fuera { cursor: default; opacity: .55; }
  table.grid td button.sel {
    border-color: var(--accent);
    box-shadow: 0 0 0 2px var(--accent-ring);
    font-weight: 700;
  }
  .sel-pill {
    display: inline-flex; align-items: center; gap: 6px;
    padding: 6px 12px; border-radius: 10px;
    background: var(--accent-soft); color: var(--fg);
    font-size: 13px; font-weight: 600; margin: 4px 0 6px;
  }
  .legend {
    display: flex; gap: 12px; flex-wrap: wrap;
    font-size: 12px; color: var(--muted); margin-top: 4px;
  }
  .legend i {
    display: inline-block; width: 12px; height: 12px; border-radius: 4px;
    vertical-align: -2px; margin-right: 5px;
  }
  .stale {
    color: var(--warn); background: var(--warn-bg);
    border-radius: 10px; padding: 8px 12px;
    font-size: 12.5px; font-weight: 600; margin: 8px 0;
  }

  /* Barra de progresso */
  .bar {
    height: 7px; background: var(--surface-2);
    border-radius: 999px; overflow: hidden; margin-top: 10px;
  }
  .bar > div {
    height: 100%; width: 0;
    background: linear-gradient(90deg, var(--accent) 0%, #25d366 100%);
    border-radius: 999px;
    transition: width .22s ease;
  }
  .status { font-size: 13px; margin: 8px 0 0; min-height: 19px; color: var(--muted); font-weight: 500; }
  .status.ok { color: var(--ok); }
  .status.err { color: var(--err); font-weight: 600; }

  /* Card de resultado */
  .result {
    display: flex; gap: 16px; align-items: center; flex-wrap: wrap;
    margin-top: 12px; padding: 14px;
    background: var(--bg); border: 1px solid var(--border); border-radius: 14px;
  }
  .result-side { flex: 1; min-width: 220px; display: flex; flex-direction: column; gap: 8px; }
  .result audio { width: 100%; height: 38px; }
  .specs { display: flex; flex-wrap: wrap; gap: 6px; }
  .spec-chip {
    font-size: 11.5px; font-weight: 500; color: var(--muted);
    background: var(--surface); border: 1px solid var(--border);
    padding: 3px 8px; border-radius: 7px; font-variant-numeric: tabular-nums;
  }
  .send-bar {
    display: flex; gap: 8px; align-items: center; flex-wrap: wrap;
    margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--border);
  }
  .send-bar select { flex: 1; min-width: 210px; }

  /* Acordeões (Avançado e Ferramentas) */
  details {
    margin-top: 10px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--bg);
    padding: 8px 12px;
  }
  summary {
    cursor: pointer; color: var(--muted); font-size: 12.5px; font-weight: 600;
    list-style: none; display: flex; align-items: center; gap: 6px;
  }
  summary::-webkit-details-marker { display: none; }
  summary::before { content: "▸"; font-size: 11px; transition: transform .15s; display: inline-block; }
  details[open] > summary::before { transform: rotate(90deg); }
  details[open] > summary { margin-bottom: 8px; color: var(--fg); }

  .logbox {
    max-height: 150px; overflow: auto;
    font: 11px/1.4 ui-monospace, "Cascadia Code", Consolas, monospace;
    background: var(--surface); border: 1px solid var(--border);
    padding: 8px 10px; border-radius: 8px; white-space: pre-wrap; margin-top: 8px;
  }
  .logbox .e { color: var(--err); }
  .logbox .w { color: var(--warn); }

  @media (max-width: 560px) {
    .tabs { grid-template-columns: 1fr; }
    .meta { grid-template-columns: 1fr; }
    .trim { grid-template-columns: auto 1fr; }
    .trim > :nth-child(3n) { grid-column: 1 / -1; }
  }

  /* Ícone flutuante minimizado (processamento em segundo plano sem atrapalhar o WhatsApp) */
  @keyframes waasSpin { to { transform: rotate(360deg); } }
  @keyframes waasPulse {
    0%, 100% { box-shadow: 0 10px 30px rgba(11, 20, 26, .28), 0 0 0 0 rgba(0, 168, 132, .45); }
    50% { box-shadow: 0 10px 30px rgba(11, 20, 26, .28), 0 0 0 8px rgba(0, 168, 132, 0); }
  }
  .mini-pill {
    --bg: #ffffff;
    --surface: #f7f9fa;
    --fg: #111b21;
    --muted: #54656f;
    --border: #d7dfe4;
    --accent: #00a884;
    --accent-soft: rgba(0, 168, 132, .14);
    --err: #d13b3b;
    --err-bg: rgba(209, 59, 59, .12);

    position: fixed;
    right: 22px;
    bottom: 22px;
    z-index: 2147483002;
    display: inline-flex;
    align-items: center;
    gap: 10px;
    max-width: min(310px, calc(100vw - 24px));
    padding: 8px 12px 8px 9px;
    border-radius: 999px;
    background: var(--bg);
    color: var(--fg);
    border: 1px solid var(--border);
    box-shadow: 0 12px 34px rgba(11, 20, 26, .26), 0 2px 8px rgba(11, 20, 26, .1);
    cursor: pointer;
    user-select: none;
    touch-action: none;
    animation: waasPop .18s cubic-bezier(.16, 1, .3, 1);
    transition: border-color .16s, transform .12s, box-shadow .16s;
  }
  .mini-pill.dark {
    --bg: #182229;
    --surface: #202c33;
    --fg: #e9edef;
    --muted: #8696a0;
    --border: #2c3e49;
    --accent: #00c49a;
    --accent-soft: rgba(0, 196, 154, .18);
    --err: #f87171;
    --err-bg: rgba(248, 113, 113, .16);
    box-shadow: 0 14px 38px rgba(0, 0, 0, .55), 0 0 0 1px rgba(255, 255, 255, .05);
  }
  .mini-pill:hover { border-color: var(--accent); transform: translateY(-1px); }
  .mini-pill.dragging { cursor: grabbing; transform: scale(1.02); transition: none; }
  .mini-pill.done { border-color: var(--accent); animation: waasPulse 1.8s ease-in-out 3; }
  .mini-pill.err { border-color: var(--err); }

  .mini-ring {
    position: relative;
    width: 38px;
    height: 38px;
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .mini-ring svg.ring-svg {
    position: absolute;
    inset: 0;
    width: 38px;
    height: 38px;
    transform: rotate(-90deg);
  }
  .mini-ring svg.ring-svg.spin { animation: waasSpin 1.1s linear infinite; transform-origin: center; }
  .mini-ring .ring-track { fill: none; stroke: var(--accent-soft); stroke-width: 3; }
  .mini-ring .ring-prog {
    fill: none;
    stroke: var(--accent);
    stroke-width: 3;
    stroke-linecap: round;
    transition: stroke-dashoffset .22s ease;
  }
  .mini-pill.err .mini-ring .ring-track { stroke: var(--err-bg); }
  .mini-pill.err .mini-ring .ring-prog { stroke: var(--err); }
  .mini-core {
    width: 28px;
    height: 28px;
    border-radius: 999px;
    background: linear-gradient(135deg, #00a884 0%, #00c897 100%);
    color: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .mini-pill.err .mini-core { background: var(--err); }

  .mini-txt { min-width: 0; display: flex; flex-direction: column; gap: 1px; }
  .mini-title {
    font-size: 13px;
    font-weight: 700;
    line-height: 1.2;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    font-variant-numeric: tabular-nums;
  }
  .mini-sub {
    font-size: 11.5px;
    color: var(--muted);
    line-height: 1.2;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .mini-x {
    width: 26px;
    height: 26px;
    border-radius: 999px;
    border: none;
    background: transparent;
    color: var(--muted);
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background .14s, color .14s;
  }
  .mini-x:hover { background: var(--err-bg); color: var(--err); }
  `;

  function h(tag, props, ...children) {
    const el = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (k === "class") el.className = v;
        else if (k === "style") el.style.cssText = v;
        else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
        else if (k in el) el[k] = v;
        else el.setAttribute(k, v);
      }
    }
    for (const c of children.flat()) if (c != null) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  }

  // Ícones SVG criados com createElementNS (100% compatível com Trusted Types)
  const SVG_NS = "http://www.w3.org/2000/svg";
  function svg(paths, size = 16, viewBox = "0 0 24 24", strokeWidth = 2) {
    const el = document.createElementNS(SVG_NS, "svg");
    el.setAttribute("width", String(size));
    el.setAttribute("height", String(size));
    el.setAttribute("viewBox", viewBox);
    el.setAttribute("fill", "none");
    el.setAttribute("stroke", "currentColor");
    el.setAttribute("stroke-width", String(strokeWidth));
    el.setAttribute("stroke-linecap", "round");
    el.setAttribute("stroke-linejoin", "round");
    el.setAttribute("aria-hidden", "true");
    for (const d of paths) {
      const p = document.createElementNS(SVG_NS, "path");
      p.setAttribute("d", d);
      el.append(p);
    }
    return el;
  }

  const ICONS = {
    brand: () => svg([
      "M11 5L6 9H2v6h4l5 4V5z",
      "M15.54 8.46a5 5 0 0 1 0 7.07",
      "M19.07 4.93a10 10 0 0 1 0 14.14",
    ], 20, "0 0 24 24", 2.1),
    video: () => svg([
      "M23 7l-7 5 7 5V7z",
      "M3 5h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z",
    ], 15),
    image: () => svg([
      "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z",
      "M8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z",
      "M21 15l-5-5L5 21",
    ], 15),
    mix: () => svg([
      "M9 18V5l12-2v13",
      "M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
      "M18 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
    ], 15),
    upload: () => svg([
      "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4",
      "M17 8l-5-5-5 5",
      "M12 3v12",
    ], 18),
    check: () => svg(["M20 6L9 17l-5-5"], 15, "0 0 24 24", 2.4),
    close: () => svg(["M18 6L6 18", "M6 6l12 12"], 17, "0 0 24 24", 2.2),
    minimize: () => svg(["M5 12h14"], 16, "0 0 24 24", 2.3),
    alert: () => svg(["M12 8v5", "M12 16.5h.01", "M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"], 15, "0 0 24 24", 2.1),
    sun: () => svg([
      "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
      "M12 2v2", "M12 20v2", "M4.93 4.93l1.41 1.41", "M17.66 17.66l1.41 1.41",
      "M2 12h2", "M20 12h2", "M6.34 17.66l-1.41 1.41", "M19.07 4.93l-1.41 1.41",
    ], 16),
    moon: () => svg(["M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"], 16),
    autoTheme: () => svg([
      "M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9z",
      "M12 3v18",
    ], 16),
    send: () => svg(["M22 2L11 13", "M22 2l-7 20-4-9-9-4 20-7z"], 15),
    download: () => svg([
      "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4",
      "M7 10l5 5 5-5",
      "M12 15V3",
    ], 15),
    sparkles: () => svg([
      "M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4L12 3z",
      "M19 14l.9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14z",
    ], 15),
  };

  function attachStyles(root) {
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
      root.adoptedStyleSheets = [sheet];
    } catch (e) {
      log("warn", "ui:estilos-fallback", e);
      root.append(h("style", { textContent: CSS }));
    }
  }

  function download(blob, name) {
    const a = h("a", { href: URL.createObjectURL(blob), download: name });
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  async function saveLog() {
    const stored = await WAAS.getStoredLog();
    const entries = stored && stored.length ? stored : WAAS.entries;
    const content = JSON.stringify({ exportado: new Date().toISOString(), version: WAAS.VERSION, ua: navigator.userAgent, entradas: entries }, null, 1);
    const blob = new Blob([content], { type: "application/json" });
    const name = "figurinhas-com-audio-log-" + new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19) + ".json";
    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: "Log JSON", accept: { "application/json": [".json"] } }] });
        const w = await handle.createWritable();
        await w.write(blob);
        await w.close();
        log("info", "registro:guardado", { nombre: handle.name, entradas: entries.length });
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
        log("warn", "registro:selector-fallo", e);
      }
    }
    download(blob, name);
    log("info", "registro:descargado", { nombre: name, entradas: entries.length });
  }
  WAAS.saveLog = saveLog;

  const fmtT = (t) => (t >= 60 ? Math.floor(t / 60) + ":" + (t % 60).toFixed(2).padStart(5, "0") : t.toFixed(2) + " s");
  const fmtB = (b) => (b >= 1e6 ? (b / 1e6).toFixed(2) + " MB" : Math.round(b / 1000) + " KB");
  const isSystemDark = () => {
    try {
      return document.body.classList.contains("dark") || document.documentElement.classList.contains("dark") ||
        matchMedia("(prefers-color-scheme: dark)").matches;
    } catch (e) { return false; }
  };
  const store = {
    get(k, def) { try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } },
  };
  const baseName = (f) => (f && f.name.replace(/\.[^.]+$/, "")) || "figurinha";

  function mount() {
    if (document.getElementById("waas-root")) return;
    const host = h("div", { id: "waas-root" });
    document.body.append(host);
    const root = host.attachShadow({ mode: "open" });
    attachStyles(root);
    loadFallbackLocalFonts();

    // Estado compartilhado: apenas uma operação ativa por vez em todo o painel.
    const G = {
      busy: false, minimized: false, task: null, forms: [], waves: [],
      refreshTabs: () => {},
      minimize: () => {},
      bgUpdate: () => {},
    };
    const TASK_LABEL = {
      analizar: "Calculando opções",
      crear: "Criando figurinha",
      enviar: "Enviando figurinha",
      video: "Lendo vídeo",
      audio: "Lendo áudio",
      imagen: "Lendo imagem",
      animacion: "Lendo animação",
    };
    const TASK_DONE = {
      analizar: "Opções prontas!",
      crear: "Figurinha pronta!",
      enviar: "Figurinha enviada!",
      video: "Vídeo carregado!",
      audio: "Áudio carregado!",
      imagen: "Imagem carregada!",
      animacion: "Animação carregada!",
    };
    const setBusy = (b) => { G.busy = b; G.forms.forEach((f) => f.refresh()); G.refreshTabs(); };
    const run = async (name, fn) => {
      const ac = new AbortController();
      G.abort = ac;
      G.task = name;
      setBusy(true);
      G.bgUpdate({ state: "busy", title: (TASK_LABEL[name] || "Processando") + "…", sub: "Em segundo plano · clique para abrir", frac: 0 });
      try {
        const res = await WAAS.run(name, () => fn(ac.signal));
        G.bgUpdate({ state: "done", title: TASK_DONE[name] || "Concluído!", sub: "Clique para abrir no painel", frac: 1, task: name });
        return res;
      } catch (err) {
        if (err && err.name === "AbortError") {
          G.bgUpdate({ state: "idle", title: "Figurinhas com Áudio", sub: "Cancelado · clique para abrir", frac: 0 });
        } else {
          G.bgUpdate({ state: "err", title: "Erro no processamento", sub: (err && err.message) || "Clique para ver detalhes", frac: 0 });
        }
        throw err;
      } finally {
        G.abort = null;
        G.task = null;
        setBusy(false);
      }
    };

    // ============================================================ linha do tempo com alças
    // kind "video": exibe o vídeo e salta exatamente para o quadro das alças.
    // kind "audio": exibe a forma de onda colorida; o player fica oculto.
    function makeTrimmer(kind, hint) {
      const isVideo = kind === "video";
      const media = isVideo ? h("video", { playsInline: true, preload: "auto" }) : h("audio", { preload: "auto" });
      const wave = isVideo ? null : h("canvas");
      const selBar = h("div", { class: "sel" });
      const hS = h("div", { class: "handle", title: "Início do trecho (arraste)" });
      const hE = h("div", { class: "handle", title: "Fim do trecho (arraste)" });
      const ph = h("div", { class: "ph" });
      const track = h("div", { class: "track" + (isVideo ? "" : " audio"), title: "Clique ou arraste para mover o cursor" }, wave, selBar, ph, hS, hE);
      const tLeft = h("span"), tRight = h("span");
      const playSegBtn = h("button", { class: "sec", textContent: "▶ Trecho" });
      const playCurBtn = h("button", { class: "sec", textContent: "▶ Do cursor" });
      const playEndBtn = h("button", { class: "sec", textContent: "▶ Final" });
      const curLbl = h("span", { class: "cursor-pill grow", style: "text-align:right" });
      const startNum = h("input", { type: "number", min: 0, step: 0.01 });
      const endNum = h("input", { type: "number", min: 0, step: 0.01 });
      const startCur = h("button", { class: "sec", textContent: "⤓ usar cursor", title: "Definir início na posição do cursor" });
      const endCur = h("button", { class: "sec", textContent: "⤓ usar cursor", title: "Definir fim na posição do cursor" });
      const lenLbl = h("span", { class: "dur-badge" });
      const t = { start: 0, end: 0, playhead: 0, stopAt: null, dur: 0, offset: 0, url: null, peaks: null, peakMax: 1, muted: false };
      const listeners = new Set();
      const emit = () => listeners.forEach((fn) => fn());
      const mkStep = (txt, title, fn) => h("button", { class: "sec icon", textContent: txt, title, onclick: fn });
      const snapLen = (sec) => {
        if (!t.dur) return;
        if (sec == null) { t.start = 0; setEnd(t.dur, false); seekTo(0); return; }
        setEnd(Math.min(t.dur, t.start + sec));
      };
      const presets = h("span", { class: "presets" },
        h("button", { type: "button", textContent: "5 s", title: "Ajustar duração para 5 segundos", onclick: () => snapLen(5) }),
        h("button", { type: "button", textContent: "10 s", title: "Ajustar duração para 10 segundos", onclick: () => snapLen(10) }),
        h("button", { type: "button", textContent: "30 s", title: "Ajustar duração para 30 segundos", onclick: () => snapLen(30) }),
        h("button", { type: "button", textContent: "Tudo", title: "Selecionar o arquivo inteiro", onclick: () => snapLen(null) }));

      const el = h("div", null,
        isVideo ? media : null, track, h("div", { class: "times" }, tLeft, tRight),
        h("div", { class: "row" }, playSegBtn, playCurBtn, playEndBtn, curLbl),
        h("div", { class: "trim" },
          h("span", { class: "trim-lbl" }, "Início"),
          h("span", { class: "row", style: "margin:0;gap:5px" }, mkStep("−", "Voltar 1 quadro", () => setStart(t.start - FRAME)), startNum, mkStep("+", "Avançar 1 quadro", () => setStart(t.start + FRAME))),
          h("span", { class: "row", style: "margin:0;justify-content:space-between" }, startCur, lenLbl),
          h("span", { class: "trim-lbl" }, "Fim"),
          h("span", { class: "row", style: "margin:0;gap:5px" }, mkStep("−", "Voltar 1 quadro", () => setEnd(t.end - FRAME)), endNum, mkStep("+", "Avançar 1 quadro", () => setEnd(t.end + FRAME))),
          h("span", { class: "row", style: "margin:0;justify-content:space-between" }, endCur, presets)),
        hint ? h("div", { class: "muted", style: "margin-top:8px" }, hint) : null);

      const drawWave = () => {
        if (!wave) return;
        const w = track.clientWidth, hh = track.clientHeight;
        if (!w) return;
        const dpr = window.devicePixelRatio || 1;
        wave.width = Math.round(w * dpr); wave.height = Math.round(hh * dpr);
        const ctx = wave.getContext("2d");
        ctx.clearRect(0, 0, wave.width, wave.height);
        if (!t.peaks) return;
        const cs = getComputedStyle(track);
        const accentColor = cs.getPropertyValue("--accent").trim() || "#00a884";
        const mutedColor = cs.getPropertyValue("--muted").trim() || "#667781";
        const n = t.peaks.length;
        const barW = Math.max(2, Math.round(2 * dpr));
        const gap = Math.max(1, Math.round(1.5 * dpr));
        const step = barW + gap;
        const cols = Math.floor(wave.width / step);
        const mid = wave.height / 2;
        const norm = 1 / (t.peakMax || 1);
        const d = t.dur || 1;
        const sFrac = t.start / d;
        const eFrac = t.end / d;
        for (let c = 0; c < cols; c++) {
          const frac = (c + 0.5) / cols;
          const a = Math.floor((c / cols) * n), b = Math.max(a + 1, Math.floor(((c + 1) / cols) * n));
          let p = 0;
          for (let i = a; i < b && i < n; i++) if (t.peaks[i] > p) p = t.peaks[i];
          const hgt = Math.max(3 * dpr, p * norm * (wave.height - 8 * dpr));
          const inside = frac >= sFrac && frac <= eFrac;
          ctx.fillStyle = inside ? accentColor : mutedColor;
          ctx.globalAlpha = inside ? 0.88 : 0.34;
          const x = c * step;
          const y = mid - hgt / 2;
          if (ctx.roundRect) {
            ctx.beginPath();
            ctx.roundRect(x, y, barW, hgt, barW / 2);
            ctx.fill();
          } else {
            ctx.fillRect(x, y, barW, hgt);
          }
        }
        ctx.globalAlpha = 1;
      };

      const layout = () => {
        const d = t.dur || 1;
        const pct = (x) => Math.max(0, Math.min(100, (x / d) * 100)) + "%";
        selBar.style.left = pct(t.start);
        selBar.style.width = Math.max(0, ((t.end - t.start) / d) * 100) + "%";
        hS.style.left = pct(t.start);
        hE.style.left = pct(t.end);
        ph.style.left = pct(t.playhead);
        tLeft.textContent = "0 s";
        tRight.textContent = fmtT(t.dur);
        curLbl.textContent = "Cursor: " + fmtT(t.playhead);
        if (root.activeElement !== startNum) startNum.value = t.start.toFixed(2);
        if (root.activeElement !== endNum) endNum.value = t.end.toFixed(2);
        lenLbl.textContent = "Duração: " + fmtT(t.end - t.start);
        if (wave && t.peaks) drawWave();
      };
      if (wave) {
        G.waves.push(drawWave);
        if (typeof ResizeObserver !== "undefined") new ResizeObserver(drawWave).observe(track);
      }

      // Saltos encadeados: o próximo é disparado quando o anterior termina (arrasto fluido).
      let seeking = false, pendingSeek = null;
      const seekTo = (x) => { pendingSeek = x; if (!seeking) doSeek(); };
      const doSeek = () => {
        if (pendingSeek == null) return;
        const x = pendingSeek; pendingSeek = null; seeking = true;
        t.playhead = x;
        media.currentTime = t.offset + x;
        layout();
      };
      media.addEventListener("seeked", () => { seeking = false; if (pendingSeek != null) doSeek(); });

      const changed = () => { layout(); emit(); };
      const setStart = (x, seek = true) => {
        if (!t.dur) return;
        t.start = Math.max(0, Math.min(x, t.end - MIN_LEN));
        changed();
        if (seek) { stop(); seekTo(t.start); }
      };
      const setEnd = (x, seek = true) => {
        if (!t.dur) return;
        t.end = Math.min(t.dur, Math.max(x, t.start + MIN_LEN));
        changed();
        if (seek) { stop(); seekTo(Math.max(t.start, t.end - FRAME)); }
      };

      const tAt = (ev) => {
        const r = track.getBoundingClientRect();
        return Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * t.dur;
      };
      let drag = null;
      track.addEventListener("pointerdown", (ev) => {
        if (!t.dur || G.busy) return;
        drag = ev.target === hS ? "s" : ev.target === hE ? "e" : "p";
        track.setPointerCapture(ev.pointerId);
        stop();
        applyDrag(ev);
      });
      track.addEventListener("pointermove", (ev) => { if (drag) applyDrag(ev); });
      const endDrag = () => { drag = null; };
      track.addEventListener("pointerup", endDrag);
      track.addEventListener("pointercancel", endDrag);
      const applyDrag = (ev) => {
        const x = tAt(ev);
        if (drag === "s") setStart(x);
        else if (drag === "e") setEnd(x);
        else seekTo(x);
      };
      startNum.addEventListener("change", () => setStart(+startNum.value || 0));
      endNum.addEventListener("change", () => setEnd(+endNum.value || 0));
      startCur.addEventListener("click", () => setStart(t.playhead));
      endCur.addEventListener("click", () => setEnd(t.playhead));

      let raf = 0;
      const setPlayingUi = (on) => {
        playSegBtn.classList.toggle("playing", on);
        playSegBtn.textContent = on ? "■ Parar" : "▶ Trecho";
      };
      const tick = () => {
        t.playhead = Math.max(0, media.currentTime - t.offset);
        layout();
        if (t.stopAt != null && media.currentTime >= t.offset + t.stopAt) { stop(); return; }
        if (!media.paused) raf = requestAnimationFrame(tick);
      };
      function stop() {
        cancelAnimationFrame(raf);
        if (!media.paused) media.pause();
        t.stopAt = null;
        setPlayingUi(false);
      }
      const play = (from, to, muted = t.muted) => {
        stop();
        t.stopAt = to;
        media.muted = muted;
        seeking = false; pendingSeek = null;
        media.currentTime = t.offset + from;
        return media.play().then(() => { setPlayingUi(true); raf = requestAnimationFrame(tick); }).catch((e) => log("warn", "ui:reproducir", e));
      };
      media.addEventListener("ended", () => setPlayingUi(false));
      const toggleRange = (from, to) => { if (!media.paused) stop(); else play(from, to); };
      playSegBtn.addEventListener("click", () => toggleRange(t.start, t.end));
      playCurBtn.addEventListener("click", () => toggleRange(t.playhead >= t.start && t.playhead < t.end - 0.1 ? t.playhead : t.start, t.end));
      playEndBtn.addEventListener("click", () => toggleRange(Math.max(t.start, t.end - 2), t.end));

      const load = (file, { duration, offset = 0, peaks = null, peakMax = 1 }) => {
        stop();
        if (t.url) URL.revokeObjectURL(t.url);
        t.url = URL.createObjectURL(file);
        Object.assign(t, { dur: duration, offset, start: 0, end: Math.min(duration, DEFAULT_LEN), playhead: 0, peaks, peakMax });
        media.addEventListener("loadeddata", () => seekTo(0), { once: true });
        media.src = t.url;
        changed();
        requestAnimationFrame(drawWave);
      };
      const clear = () => {
        stop();
        if (t.url) URL.revokeObjectURL(t.url);
        t.url = null;
        media.removeAttribute("src");
        Object.assign(t, { dur: 0, start: 0, end: 0, playhead: 0, peaks: null });
        changed();
        drawWave();
      };

      layout();
      return {
        el, media, load, clear, stop, play, layout, drawWave,
        onChange: (fn) => listeners.add(fn),
        setMuted: (m) => { t.muted = m; media.muted = m; },
        get loaded() { return t.dur > 0; },
        get start() { return t.start; },
        get end() { return t.end; },
        get len() { return t.end - t.start; },
        get key() { return t.start.toFixed(3) + "-" + t.end.toFixed(3); },
      };
    }

    // ============================================================ seções comuns
    const section = (n, title, ...body) => {
      const badge = h("span", { class: "n" }, String(n));
      const el = h("section", { class: "off" }, h("h3", null, badge, title), ...body);
      el._num = String(n);
      el._badge = badge;
      el._setDone = (done) => {
        el.classList.toggle("done", done);
        badge.textContent = done ? "✓" : el._num;
      };
      return el;
    };

    // Seletor de arquivo com suporte a clique e arrastar e soltar (drag & drop).
    function makePicker(label, accept, hint) {
      const input = h("input", { type: "file", accept, style: "display:none" });
      const iconBox = h("div", { class: "dz-icon" }, ICONS.upload());
      const info = h("div", { class: "dz-info" }, hint);
      const sub = h("div", { class: "dz-sub" }, "Clique no botão ou arraste e solte o arquivo aqui.");
      const btn = h("button", { class: "act", textContent: label });
      const zone = h("div", { class: "dropzone" }, iconBox, h("div", { class: "dz-body" }, info, sub), btn, input);
      let pickCb = null;

      btn.addEventListener("click", () => input.click());
      input.addEventListener("change", () => {
        const f = input.files && input.files[0];
        input.value = "";
        if (f && pickCb) pickCb(f);
      });

      const stopEv = (ev) => { ev.preventDefault(); ev.stopPropagation(); };
      zone.addEventListener("dragenter", (ev) => { stopEv(ev); if (!G.busy) zone.classList.add("drag"); });
      zone.addEventListener("dragover", (ev) => { stopEv(ev); if (!G.busy) zone.classList.add("drag"); });
      zone.addEventListener("dragleave", (ev) => { stopEv(ev); if (!zone.contains(ev.relatedTarget)) zone.classList.remove("drag"); });
      zone.addEventListener("drop", (ev) => {
        stopEv(ev);
        zone.classList.remove("drag");
        if (G.busy) return;
        const f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
        if (f && pickCb) pickCb(f);
      });

      const setState = (state, mainText, subText) => {
        zone.classList.toggle("loaded", state === "loaded");
        zone.classList.toggle("error", state === "error");
        info.textContent = mainText;
        sub.textContent = subText != null ? subText : (state === "loaded" ? "Arraste outro arquivo ou clique em Trocar para substituir." : "Clique no botão ou arraste e solte o arquivo aqui.");
        btn.className = state === "loaded" ? "sec" : "act";
        btn.textContent = state === "loaded" ? "Trocar arquivo" : label;
        iconBox.textContent = "";
        iconBox.append(state === "loaded" ? ICONS.check() : ICONS.upload());
      };

      return {
        el: zone, btn, info, setState,
        onPick: (fn) => { pickCb = fn; },
      };
    }

    // Seção de áudio separado (abas 2 e 3): arquivo + trecho com forma de onda.
    function makeAudioSource(onChange) {
      const picker = makePicker("Escolher áudio…", "audio/*,video/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac,.mp4,.mov,.webm",
        "MP3, M4A, OGG, WAV… ou um vídeo para extrair o som.");
      const trimmer = makeTrimmer("audio", "Defina o início e o fim. Arraste as alças verdes ou digite os segundos.");
      const wrap = h("div", { style: "display:none;margin-top:8px" }, trimmer.el);
      const s = { file: null };
      picker.onPick(async (f) => {
        if (s.file && WAAS.releaseAudioCache) WAAS.releaseAudioCache(s.file);
        picker.setState("idle", "Lendo " + f.name + "…", f.size > 40e6 ? "Lendo trilha de áudio em modo leve (arquivo grande)…" : "Decodificando trilha de áudio…");
        await run("audio", async () => {
          try {
            const a = await WAAS.probeAudio(f);
            s.file = f;
            trimmer.load(f, { duration: a.duration, peaks: a.peaks, peakMax: a.peakMax });
            wrap.style.display = "";
            picker.setState("loaded", f.name, `${fmtT(a.duration)}${a.partial ? " · leitura leve" : ""}${a.peakMax < 0.001 ? " · parece não ter som" : " · áudio pronto"}`);
            log("info", "ui:audio-elegido", { nombre: f.name, tipo: f.type, bytes: f.size, duracion: a.duration, canales: a.channels, pico: +a.peakMax.toFixed(4) });
          } catch (e) {
            log("error", "ui:audio-error", e);
            picker.setState("error", "Não foi possível ler: " + e.message, "Tente outro arquivo de áudio ou vídeo com som.");
            s.file = null;
            trimmer.clear();
            wrap.style.display = "none";
          }
        });
        onChange();
      });
      trimmer.onChange(onChange);
      return {
        els: [picker.el, wrap], trimmer, picker,
        get ready() { return !!s.file && trimmer.loaded; },
        get params() { return s.file ? { file: s.file, start: trimmer.start, dur: trimmer.len } : null; },
        get key() { return s.file ? s.file.name + s.file.size + "|" + trimmer.key : ""; },
      };
    }

    // Formato: enquadramento + tabela (opcional) de resolução × fps.
    function makeFormat({ getParams, grid = true, sync = true, still = false, extras = [] }) {
      const f = { mode: "ajustar", an: null, anKey: null, sel: null };
      const segAjustar = h("button", { textContent: "Ajustar (bordas transparentes)", class: "on" });
      const segRecortar = h("button", { textContent: "Recortar (preencher quadro)" });
      const calcBtn = h("button", { class: "act" }, ICONS.sparkles(), "Calcular opções");
      const calcMinBtn = h("button", { class: "sec", textContent: "Minimizar", style: "display:none", title: "Continuar no WhatsApp enquanto calcula", onclick: () => G.minimize() });
      const calcInfo = h("span", { class: "muted" });
      const staleLbl = h("div", { class: "stale", style: "display:none" }, "Algo mudou: recalcule as opções para atualizar a tabela.");
      const calcBarIn = h("div");
      const calcBar = h("div", { class: "bar", style: "display:none" }, calcBarIn);
      const gridHost = h("div", { class: "grid-wrap" });
      const selLbl = h("div", { class: "sel-pill", style: "display:none" });
      const legend = h("div", { class: "legend" },
        h("span", null, h("i", { style: "background:var(--ok-bg);border:1px solid var(--ok)" }), "cabe"),
        h("span", null, h("i", { style: "background:var(--warn-bg);border:1px solid var(--warn)" }), "cabe com menos qualidade"),
        h("span", null, h("i", { style: "border:1px solid var(--border-strong)" }), "✕ passa de 1 MB (o WhatsApp recusa)"),
        h("span", null, "★ recomendado · valores em KB"));
      const syncNum = h("input", { type: "number", min: 0, max: 1000, step: 10, value: store.get("waas-compensacion-ms", 0) });
      syncNum.addEventListener("change", () => { store.set("waas-compensacion-ms", +syncNum.value || 0); api.onUpdate(); });
      const stillChk = h("input", { type: "checkbox", onchange: () => api.onUpdate() });
      const advRows = [];
      if (sync) advRows.push(h("div", { class: "row" }, h("span", { style: "font-weight:500" }, "Compensação de sincronia (ms)"), syncNum,
        h("span", { class: "muted" }, "Normalmente 0. Se o áudio atrasar em alguns celulares, a imagem aguarda esse tempo.")));
      if (still) advRows.push(h("label", { class: "chk" }, stillChk, h("span", null, "Enviar como imagem estática (experimental)",
        h("div", { class: "muted" }, "Por padrão, a imagem é enviada como figurinha animada de 1 quadro com a duração do áudio, no mesmo formato das figurinhas oficiais. Marque para testar como figurinha fixa."))));
      const advanced = advRows.length ? h("details", null, h("summary", null, "Opções avançadas"), ...advRows) : null;

      const fileId = (x) => (x ? x.name + "|" + x.size + "|" + x.lastModified : "");
      const key = () => {
        const p = getParams();
        if (!p) return null;
        const v = p.visual;
        const followsAudio = v.kind === "image" || p.fit !== "independiente";
        return JSON.stringify([v.kind, fileId(v.file), v.start, v.dur, followsAudio ? p.fit : "", followsAudio ? +p.audio.dur.toFixed(3) : "", f.mode]);
      };
      const fullKey = () => {
        const p = getParams();
        if (!p) return null;
        return JSON.stringify([key(), fileId(p.audio.file), +p.audio.start.toFixed(3), +p.audio.dur.toFixed(3), p.fit, f.sel, api.options()]);
      };
      const fresh = () => !!f.an && f.anKey === key();
      const CALC_HINT = "Lê o trecho uma única vez e estima o peso de cada combinação.";
      const reset = () => {
        if (f.an) WAAS.release(f.an);
        f.an = null; f.sel = null;
        gridHost.textContent = "";
        selLbl.textContent = ""; selLbl.style.display = "none";
        calcInfo.textContent = CALC_HINT;
      };
      calcInfo.textContent = CALC_HINT;

      const renderGrid = () => {
        gridHost.textContent = "";
        const an = f.an;
        if (!an) return;
        const L = WAAS.limits;
        // Oculta colunas de FPS e linhas de resolução 100% fora de alcance para manter a tabela enxuta
        // (exibe 30..5 fps em clipes curtos e libera 4..1 fps automaticamente em clipes longos).
        const showLowFps = an.dur > 35 || !an.cells.some((c) => c.fps >= 5 && (c.estado === "ok" || c.estado === "baja"));
        const fpsCols = L.FPS_LIST.filter((fps) => (showLowFps || fps >= 5) && an.cells.some((c) => c.fps === fps && c.estado !== "fuera"));
        const sideRows = L.SIDES.filter((side) => an.cells.some((c) => c.side === side && c.estado !== "fuera"));
        const thead = h("tr", null, h("th", { class: "side" }, "px \\ fps"), fpsCols.map((x) => h("th", null, String(x))));
        const rows = sideRows.map((side) => h("tr", null, h("th", { class: "side" }, String(side)), fpsCols.map((fps) => {
          const c = an.cells.find((x) => x.side === side && x.fps === fps);
          const isAuto = an.auto && an.auto.side === side && an.auto.fps === fps;
          const isSel = f.sel && f.sel.side === side && f.sel.fps === fps;
          const can = !!c && (c.estado === "ok" || c.estado === "baja");
          const label = !c || c.estado === "fuera" ? "·" : c.estado === "no" ? "✕" : (isAuto ? "★" : "") + Math.round(c.est / 1000);
          const title = !c || c.estado === "fuera" ? "Indisponível para este trecho"
            : c.estado === "no" ? `≈ ${fmtB(c.estMin)} mesmo na qualidade mínima: ultrapassa 1 MB`
            : c.estado === "baja" ? `≈ ${fmtB(c.est)} na qualidade normal: a qualidade será reduzida para caber`
            : `≈ ${fmtB(c.est)}`;
          return h("td", null, h("button", {
            class: (c ? c.estado : "fuera") + (isSel ? " sel" : ""), textContent: label, title, disabled: !can,
            onclick: () => { f.sel = { side, fps }; renderGrid(); api.onUpdate(); },
          }));
        })));
        gridHost.append(h("table", { class: "grid" }, thead, rows));
        const c = f.sel && an.cells.find((x) => x.side === f.sel.side && x.fps === f.sel.fps);
        selLbl.style.display = "";
        selLbl.textContent = c
          ? `Selecionado: ${c.side} px · ${c.fps} fps · ≈ ${fmtB(c.est)}${c.estado === "baja" ? " (qualidade reduzida)" : ""}`
          : "Nenhuma combinação cabe em menos de 1 MB: encurte o trecho ou use a aba «Imagem + áudio».";
      };

      segAjustar.addEventListener("click", () => { f.mode = "ajustar"; api.onUpdate(); });
      segRecortar.addEventListener("click", () => { f.mode = "recortar"; api.onUpdate(); });
      calcBtn.addEventListener("click", async () => {
        const p = getParams();
        if (!p) return;
        reset();
        const k = key();
        api.onUpdate();
        try {
          const an = await run("analizar", (signal) => WAAS.analyze({
            ...p, mode: f.mode, signal,
            onProgress: (txt, frac) => {
              calcInfo.textContent = txt;
              api.setProgress(frac);
              G.bgUpdate({ state: "busy", title: `Calculando… ${Math.round((frac || 0) * 100)}%`, sub: txt, frac: frac || 0 });
            },
          }));
          f.an = an; f.anKey = k;
          f.sel = an.auto ? { side: an.auto.side, fps: an.auto.fps } : null;
          calcInfo.textContent = `Pronto em ${(an.ms / 1000).toFixed(1)} s. Escolha uma célula (★ = recomendado).`;
          renderGrid();
        } catch (e) {
          calcInfo.textContent = e.name === "AbortError" ? "Cancelado" : "Erro: " + e.message;
        }
        api.setProgress(0);
        api.onUpdate();
      });

      const body = [...extras, h("div", { class: "row" }, h("span", { style: "font-weight:500" }, "Enquadramento"), h("span", { class: "seg" }, segAjustar, segRecortar))];
      if (grid) body.push(h("div", { class: "row", style: "margin-top:10px" }, calcBtn, calcMinBtn, calcInfo), calcBar, staleLbl, gridHost, selLbl, legend);
      if (advanced) body.push(advanced);

      const api = {
        body,
        onUpdate: () => {},
        setProgress: (frac) => { calcBar.style.display = frac > 0 ? "" : "none"; calcBarIn.style.width = Math.round(frac * 100) + "%"; },
        refresh() {
          const has = !!getParams();
          const stale = !!f.an && !fresh();
          staleLbl.style.display = stale ? "" : "none";
          gridHost.style.opacity = stale ? ".35" : "";
          gridHost.style.pointerEvents = stale ? "none" : "";
          calcBtn.disabled = G.busy || !has;
          calcMinBtn.style.display = G.busy && G.task === "analizar" ? "" : "none";
          segAjustar.disabled = segRecortar.disabled = G.busy;
          segAjustar.classList.toggle("on", f.mode === "ajustar");
          segRecortar.classList.toggle("on", f.mode === "recortar");
        },
        get ready() { return grid ? fresh() && !!f.sel : !!getParams(); },
        reset,
        fullKey,
        options: () => ({ syncMs: sync ? +syncNum.value || 0 : 0, still: still && stillChk.checked }),
        async prepare(signal, onProgress) {
          const p = getParams();
          if (grid) return { an: f.an, side: f.sel.side, fps: f.sel.fps, audio: p.audio, temp: false };
          const an = await WAAS.analyze({ ...p, mode: f.mode, signal, onProgress });
          return { an, side: an.auto.side, fps: an.auto.fps, audio: p.audio, temp: true };
        },
      };
      return api;
    }

    // Criar e enviar: metadados do pacote, geração, prévia e envio.
    function makeCreate({ fmt, getBase }) {
      const META_KEY = "waas-metadatos";
      const packInput = h("input", { type: "text", maxLength: 128, placeholder: "Ex.: Meus memes" });
      const authorInput = h("input", { type: "text", maxLength: 128, placeholder: "Ex.: seu nome ou @perfil" });
      const loadMeta = () => { const m = store.get(META_KEY, {}) || {}; packInput.value = m.paquete || ""; authorInput.value = m.autor || ""; };
      const saveMeta = () => store.set(META_KEY, { paquete: packInput.value, autor: authorInput.value });
      loadMeta();
      packInput.addEventListener("change", saveMeta);
      authorInput.addEventListener("change", saveMeta);
      const createBtn = h("button", { class: "act", textContent: "Criar figurinha" });
      const cancelBtn = h("button", { class: "sec", textContent: "Cancelar", style: "display:none" });
      const bgMinBtn = h("button", { class: "sec", textContent: "Minimizar", style: "display:none", title: "Continuar no WhatsApp enquanto processa", onclick: () => G.minimize() });
      const barIn = h("div");
      const status = h("div", { class: "status" });
      const resImg = h("img", { class: "thumb", alt: "Prévia da figurinha" });
      const resAudio = h("audio", { controls: true });
      const resSpecs = h("div", { class: "specs" });
      const togetherBtn = h("button", { class: "sec", textContent: "▶ Testar juntos" });
      const destSel = h("select", null,
        h("option", { value: "abierto-solo", textContent: "Enviar na conversa aberta" }),
        h("option", { value: "abierto", textContent: "Enviar na conversa aberta e abrir Encaminhar" }),
        h("option", { value: "propio", textContent: "Salvar na conversa própria (Você) e abrir Encaminhar" }));
      const sendBtn = h("button", { class: "act" }, ICONS.send(), "Enviar figurinha");
      const dlBtn = h("button", { class: "sec" }, ICONS.download(), "Baixar .webp e .ogg");
      const staleNote = h("div", { class: "stale", style: "display:none;margin-top:8px" },
        "Algo mudou após criar esta figurinha. Clique em «Recriar figurinha»; se enviar agora, será enviada a versão anterior.");
      const resultBox = h("div", { class: "result" },
        resImg,
        h("div", { class: "result-side" }, resAudio, h("div", { class: "row", style: "margin:0" }, togetherBtn), resSpecs));
      const result = h("div", { style: "display:none" }, staleNote, resultBox,
        h("div", { class: "send-bar" }, destSel, sendBtn, dlBtn));
      const c = { result: null, key: null, urls: [] };
      const setStatus = (txt, frac, kind = "") => {
        status.textContent = txt || "";
        status.className = "status" + (kind === true || kind === "err" ? " err" : kind === "ok" ? " ok" : "");
        if (frac != null) barIn.style.width = Math.round(frac * 100) + "%";
        if (G.busy && (G.task === "crear" || G.task === "enviar") && txt) {
          const pct = frac != null && frac > 0 ? ` ${Math.round(frac * 100)}%` : "";
          const baseTitle = G.task === "enviar" ? "Enviando…" : "Criando figurinha…";
          G.bgUpdate({ state: "busy", title: baseTitle + pct, sub: txt, frac: frac != null ? frac : 0 });
        }
      };
      const revoke = () => { c.urls.forEach((u) => URL.revokeObjectURL(u)); c.urls = []; };
      const clear = () => { c.result = null; c.key = null; result.style.display = "none"; revoke(); setStatus("", 0); };

      const renderSpecs = (i) => {
        resSpecs.textContent = "";
        const chips = [];
        if (Math.abs(i.duracion - i.duracionAudio) > 0.05) {
          chips.push(`Imagem ${fmtT(i.duracion)}`, `Áudio ${fmtT(i.duracionAudio)}`);
        } else {
          chips.push(fmtT(i.duracion));
        }
        chips.push(`${i.lado} px`);
        if (i.fps) chips.push(`${i.fps} fps`);
        if (!i.isAnimated) chips.push("Estática");
        chips.push(`Qualidade ${Math.round(i.calidad * 100)}%`);
        chips.push(`WebP ${fmtB(i.webpBytes)}`);
        chips.push(`Áudio ${fmtB(i.oggBytes)} · ${i.audioKbps} kbps`);
        for (const txt of chips) resSpecs.append(h("span", { class: "spec-chip" }, txt));
      };

      createBtn.addEventListener("click", async () => {
        if (!fmt.ready) return;
        result.style.display = "none";
        try {
          const k = fmt.fullKey();
          const res = await run("crear", async (signal) => {
            const p = await fmt.prepare(signal, (t, f) => setStatus(t, f * 0.3));
            try {
              return await WAAS.create(p.an, {
                side: p.side, fps: p.fps, audio: p.audio, ...fmt.options(),
                packName: packInput.value, publisher: authorInput.value,
                onProgress: (t, f) => setStatus(t, f), signal,
              });
            } finally {
              if (p.temp) WAAS.release(p.an);
            }
          });
          c.result = res;
          c.key = k;
          revoke();
          const u1 = URL.createObjectURL(res.webp), u2 = URL.createObjectURL(res.ogg);
          c.urls.push(u1, u2);
          resImg.src = u1; resAudio.src = u2;
          renderSpecs(res.info);
          result.style.display = "";
          setStatus("Figurinha pronta! Confira a prévia abaixo e envie.", 1, "ok");
        } catch (e) {
          setStatus(e.name === "AbortError" ? "Cancelado" : "Erro: " + e.message, 0, e.name !== "AbortError");
        }
        api.onUpdate();
      });
      cancelBtn.addEventListener("click", () => { if (G.abort) G.abort.abort(); });

      togetherBtn.addEventListener("click", () => {
        if (!c.result) return;
        const u = resImg.src;
        resImg.src = "";
        resImg.src = u;
        resAudio.currentTime = 0;
        resAudio.play().catch((e) => log("warn", "ui:reproducir", e));
      });

      sendBtn.addEventListener("click", async () => {
        if (!c.result) return;
        const dest = destSel.value;
        try {
          await run("enviar", async () => {
            const i = c.result.info;
            if (packInput.value.trim() !== (i.paquete || "") || authorInput.value.trim() !== (i.autor || "")) {
              c.result.webp = await WAAS.retagWebp(c.result.webp, { packName: packInput.value, publisher: authorInput.value, soundSha: i.soundSha256 });
              i.paquete = packInput.value.trim(); i.autor = authorInput.value.trim();
              log("info", "metadatos:actualizados", { paquete: i.paquete, autor: i.autor, webpBytes: c.result.webp.size });
            }
            saveMeta();
            await WAAS.wa.publish(c.result, {
              destino: dest === "propio" ? "propio" : "abierto",
              abrirReenviar: dest !== "abierto-solo",
              onProgress: (t) => setStatus(t),
            });
          });
          setStatus(dest === "abierto-solo" ? "Enviada com sucesso!" : "Enviada! Escolha para quais conversas encaminhar na janela do WhatsApp.", 1, "ok");
          api.onSent();
        } catch (e) {
          setStatus("Erro ao enviar: " + e.message, 0, true);
        }
      });

      dlBtn.addEventListener("click", () => {
        if (!c.result) return;
        const base = getBase();
        download(c.result.webp, base + ".webp");
        download(c.result.ogg, base + ".ogg");
        log("info", "ui:descarga-archivos", { base });
      });

      const api = {
        body: [
          h("div", null,
            h("div", { class: "muted" }, "Metadados da figurinha (opcional): exibidos pelo WhatsApp abaixo da figurinha e salvos automaticamente."),
            h("div", { class: "meta" },
              h("label", { class: "field" }, h("span", { class: "field-lbl" }, "Nome do pacote"), packInput),
              h("label", { class: "field" }, h("span", { class: "field-lbl" }, "Autor"), authorInput))),
          h("div", { class: "row" }, createBtn, bgMinBtn, cancelBtn),
          h("div", { class: "bar" }, barIn),
          status,
          result,
        ],
        onSent: () => {},
        onUpdate: () => {},
        setStatus, clear, loadMeta,
        get hasResult() { return !!c.result; },
        refresh() {
          const stale = !!c.result && c.key !== fmt.fullKey();
          const done = !!c.result && !stale;
          createBtn.textContent = done ? "✓ Figurinha criada" : c.result ? "Recriar figurinha" : "Criar figurinha";
          createBtn.disabled = G.busy || !fmt.ready || done;
          staleNote.style.display = stale ? "" : "none";
          resultBox.style.opacity = stale ? ".45" : "";
          sendBtn.disabled = G.busy || !c.result;
          const activeBusy = G.busy && api.isActive();
          cancelBtn.style.display = activeBusy ? "" : "none";
          bgMinBtn.style.display = activeBusy && (G.task === "crear" || G.task === "enviar") ? "" : "none";
        },
        isActive: () => true,
      };
      return api;
    }

    // Monta um formulário completo a partir das seções de origem.
    function makeForm({ id, title, icon, desc, sources, fmt, getBase, onShow, stop }) {
      const create = makeCreate({ fmt, getBase });
      let n = 0;
      const secs = sources.map((s) => section(++n, s.title, ...s.body));
      const secFmt = section(++n, "Formato e qualidade", ...fmt.body);
      const secCreate = section(++n, "Criar e enviar", ...create.body);
      const el = h("div", { style: "display:none" }, h("div", { class: "tabdesc" }, desc), ...secs, secFmt, secCreate);
      const form = {
        id, title, icon, el, create, stop,
        refresh() {
          sources.forEach((s, i) => {
            const ready = s.ready();
            secs[i].classList.toggle("off", G.busy || (s.enabled ? !s.enabled() : false));
            secs[i]._setDone(ready);
          });
          const allSourcesReady = sources.every((s) => s.ready());
          secFmt.classList.toggle("off", !allSourcesReady);
          secFmt._setDone(allSourcesReady && fmt.ready);
          secCreate.classList.toggle("off", !fmt.ready && !create.hasResult);
          secCreate._setDone(create.hasResult);
          fmt.refresh();
          create.refresh();
        },
        show(on) { el.style.display = on ? "" : "none"; if (on) { create.loadMeta(); if (onShow) onShow(); } else stop(); },
      };
      fmt.onUpdate = () => form.refresh();
      create.onUpdate = () => form.refresh();
      create.isActive = () => el.style.display !== "none";
      create.onSent = () => handleSent();
      return form;
    }

    // ============================================================ aba 1: vídeo com som
    function videoForm() {
      const picker = makePicker("Escolher vídeo…", "video/*,.mov,.mp4,.webm,.mkv", "Qualquer vídeo com som (MP4, MOV, WebM, MKV).");
      const heavyHint = h("div", { class: "hint-info", style: "display:none" });
      const longClipWarn = h("div", { class: "note", style: "display:none" });
      const trimmer = makeTrimmer("video", "Arraste as alças verdes: o vídeo mostra o quadro exato. Clique ou arraste na barra para navegar.");
      const s = { file: null };
      const updateHints = () => {
        const showLong = trimmer.loaded && trimmer.len > 45;
        longClipWarn.style.display = showLong ? "" : "none";
        if (showLong) {
          longClipWarn.textContent = `Trecho animado longo (${fmtT(trimmer.len)}): o limite do WhatsApp é 1 MB por figurinha, então serão usadas taxas de 1–8 fps. Para áudios longos (2+ min) com imagem nítida, prefira a aba «Imagem + áudio».`;
        }
      };
      const changed = () => { updateHints(); form.refresh(); };
      const fmt = makeFormat({
        getParams: () => (s.file && trimmer.loaded ? {
          visual: { kind: "video", file: s.file, start: trimmer.start, dur: trimmer.len },
          audio: { file: s.file, start: trimmer.start, dur: trimmer.len }, fit: "repetir",
        } : null),
      });
      picker.onPick(async (f) => {
        if (s.file && WAAS.releaseAudioCache) WAAS.releaseAudioCache(s.file);
        trimmer.stop();
        fmt.reset();
        form.create.clear();
        heavyHint.style.display = "none";
        picker.setState("idle", "Lendo " + f.name + "…", "Carregando metadados do vídeo…");
        await run("video", async () => {
          try {
            const meta = await WAAS.probeVideo(f);
            s.file = f;
            trimmer.load(f, meta);
            picker.setState("loaded", f.name, `${fmtT(meta.duration)} · ${meta.width}×${meta.height} · ${fmtB(f.size)}`);
            if (f.size > 60e6 || meta.duration > 120) {
              heavyHint.textContent = `Vídeo grande/longo (${fmtB(f.size)} · ${fmtT(meta.duration)}): o recorte inicial foi ajustado para ${DEFAULT_LEN} s. Em arquivos MP4/MOV, apenas o áudio do trecho selecionado é lido sem carregar o vídeo inteiro na memória.`;
              heavyHint.style.display = "";
            }
            log("info", "ui:video-elegido", { nombre: f.name, tipo: f.type, bytes: f.size, ...meta });
          } catch (e) {
            log("error", "ui:video-error", e);
            picker.setState("error", "Não foi possível ler: " + e.message, "Tente outro vídeo (MP4/WebM).");
            s.file = null;
            trimmer.clear();
          }
        });
        changed();
      });
      trimmer.onChange(changed);
      const form = makeForm({
        id: "video", title: "Vídeo", icon: ICONS.video,
        desc: "Um vídeo com o próprio som: recorte o trecho desejado mantendo imagem e áudio sincronizados.",
        sources: [
          { title: "Vídeo", body: [picker.el, heavyHint], ready: () => !!s.file },
          { title: "Recortar trecho", body: [trimmer.el, longClipWarn], ready: () => trimmer.loaded, enabled: () => trimmer.loaded },
        ],
        fmt, getBase: () => baseName(s.file), stop: () => trimmer.stop(),
      });
      return form;
    }

    // ============================================================ aba 2: imagem + áudio
    function imageForm() {
      const picker = makePicker("Escolher imagem…", "image/*", "JPG, PNG, WebP… (foto, desenho ou meme).");
      const thumb = h("img", { class: "thumb", alt: "Imagem selecionada", style: "display:none" });
      const animNote = h("div", { class: "note", style: "display:none" }, "Esta é uma imagem animada: aqui será usado apenas o primeiro quadro. Para manter a animação, use a aba «Vídeo ou GIF + áudio».");
      const s = { file: null, url: null };
      const changed = () => form.refresh();
      const audio = makeAudioSource(changed);
      const fmt = makeFormat({
        grid: false, sync: false, still: true,
        getParams: () => (s.file && audio.ready ? { visual: { kind: "image", file: s.file }, audio: audio.params, fit: "repetir" } : null),
      });
      picker.onPick(async (f) => {
        form.create.clear();
        picker.setState("idle", "Lendo " + f.name + "…", "Verificando dimensões da imagem…");
        await run("imagen", async () => {
          try {
            const meta = await WAAS.probeImage(f);
            s.file = f;
            if (s.url) URL.revokeObjectURL(s.url);
            s.url = URL.createObjectURL(f);
            thumb.src = s.url; thumb.style.display = "";
            animNote.style.display = meta.animated ? "" : "none";
            picker.setState("loaded", f.name, `${meta.width}×${meta.height}`);
            log("info", "ui:imagen-elegida", { nombre: f.name, tipo: f.type, bytes: f.size, ...meta });
          } catch (e) {
            log("error", "ui:imagen-error", e);
            picker.setState("error", "Não foi possível ler: " + e.message, "Tente uma imagem JPG, PNG ou WebP.");
            s.file = null; thumb.style.display = "none"; animNote.style.display = "none";
          }
        });
        changed();
      });
      const form = makeForm({
        id: "imagen", title: "Imagem + áudio", icon: ICONS.image,
        desc: "Uma imagem fixa com qualquer som à sua escolha. A figurinha terá a mesma duração do trecho de áudio.",
        sources: [
          { title: "Imagem", body: [picker.el, thumb, animNote], ready: () => !!s.file },
          { title: "Áudio", body: audio.els, ready: () => audio.ready },
        ],
        fmt, getBase: () => baseName(s.file), stop: () => audio.trimmer.stop(),
      });
      return form;
    }

    // ============================================================ aba 3: vídeo ou GIF + outro áudio
    function mixForm() {
      const picker = makePicker("Escolher vídeo ou GIF…", "video/*,image/gif,image/webp,image/apng,.gif,.mov,.mp4,.webm,.mkv",
        "Um vídeo (o som original é ignorado) ou um GIF animado.");
      const vTrim = makeTrimmer("video", "Escolha o trecho da animação. O som deste vídeo não será utilizado.");
      vTrim.setMuted(true);
      const vWrap = h("div", { style: "display:none;margin-top:8px" }, vTrim.el);
      const gifImg = h("img", { class: "thumb", alt: "GIF selecionado", style: "display:none" });
      const s = { file: null, kind: null, gif: null, url: null };
      const changed = () => { updateSummary(); form.refresh(); };
      const audio = makeAudioSource(changed);

      const FIT_KEY = "waas-ajuste-duracion-v2";
      const fitSel = h("select", null,
        h("option", { value: "independiente", textContent: "Manter cada um com sua própria duração" }),
        h("option", { value: "repetir", textContent: "Repetir animação em loop até o áudio terminar" }),
        h("option", { value: "congelar", textContent: "Congelar último quadro até o áudio terminar" }));
      fitSel.value = store.get(FIT_KEY, "independiente");
      fitSel.addEventListener("change", () => { store.set(FIT_KEY, fitSel.value); changed(); });
      const summary = h("div", { class: "summary" });
      const fitRow = h("div", null, h("div", { class: "row" }, h("span", { style: "font-weight:500" }, "Se as durações forem diferentes"), fitSel));
      const testBtn = h("button", { class: "sec", textContent: "▶ Testar juntos" });
      const vDur = () => (s.kind === "gif" ? s.gif.duration : vTrim.len);

      function updateSummary() {
        summary.textContent = "";
        if (!s.file || !audio.ready) { summary.append("Escolha a animação e o áudio para ver a duração final da figurinha."); fitRow.style.display = "none"; return; }
        const v = vDur(), a = audio.params.dur;
        const same = Math.abs(v - a) < 0.05;
        fitRow.style.display = same ? "none" : "";
        if (same) { summary.append(`Animação e áudio têm a mesma duração: ${fmtT(a)}.`); return; }
        const fit = fitSel.value;
        let txt = `Animação ${fmtT(v)} · áudio ${fmtT(a)}. `;
        if (fit === "independiente") txt += "Cada um mantém sua duração: ao tocar, animação e áudio começam juntos e terminam separadamente. Alterar o áudio não exige recalcular as opções.";
        else if (v > a) txt += `A animação é mais longa: será cortada em ${fmtT(a)}.`;
        else if (fit === "repetir") txt += `A figurinha durará ${fmtT(a)}: a animação se repete ${(a / v).toFixed(1)} vezes.`;
        else txt += `A figurinha durará ${fmtT(a)}: a animação congela no último quadro em ${fmtT(v)}.`;
        summary.append(txt);
      }

      testBtn.addEventListener("click", () => {
        if (!s.file || !audio.ready) return;
        const a = audio.params;
        if (s.kind === "gif") { const u = gifImg.src; gifImg.src = ""; gifImg.src = u; }
        else vTrim.play(vTrim.start, vTrim.end, true);
        audio.trimmer.play(a.start, a.start + a.dur, false);
      });

      const fmt = makeFormat({
        extras: [summary, fitRow, h("div", { class: "row" }, testBtn, h("span", { class: "muted" }, "Prévia: a animação toca uma vez, como no WhatsApp."))],
        getParams: () => {
          if (!s.file || !audio.ready) return null;
          const visual = s.kind === "gif" ? { kind: "gif", file: s.file, start: 0, dur: s.gif.duration } : { kind: "video", file: s.file, start: vTrim.start, dur: vTrim.len };
          return { visual, audio: audio.params, fit: fitSel.value };
        },
      });

      picker.onPick(async (f) => {
        vTrim.stop();
        fmt.reset();
        form.create.clear();
        picker.setState("idle", "Lendo " + f.name + "…", "Analisando animação…");
        await run("animacion", async () => {
          try {
            if (s.url) { URL.revokeObjectURL(s.url); s.url = null; }
            if (WAAS.isAnimationFile(f) || (f.type || "").startsWith("image/")) {
              const g = await WAAS.probeAnimation(f);
              if (!g.animated) throw new Error("é uma imagem fixa. Use a aba «Imagem + áudio».");
              s.file = f; s.kind = "gif"; s.gif = g;
              s.url = URL.createObjectURL(f);
              gifImg.src = s.url; gifImg.style.display = ""; vWrap.style.display = "none";
              vTrim.clear();
              picker.setState("loaded", f.name, `${fmtT(g.duration)} · ${g.frames} quadros · ${g.width}×${g.height} · animação completa`);
              log("info", "ui:gif-elegido", { nombre: f.name, tipo: f.type, bytes: f.size, cuadros: g.frames, duracion: g.duration, ancho: g.width, alto: g.height });
            } else {
              const meta = await WAAS.probeVideo(f);
              s.file = f; s.kind = "video"; s.gif = null;
              vTrim.load(f, meta);
              vWrap.style.display = ""; gifImg.style.display = "none";
              picker.setState("loaded", f.name, `${fmtT(meta.duration)} · ${meta.width}×${meta.height}`);
              log("info", "ui:video-elegido", { nombre: f.name, tipo: f.type, bytes: f.size, sinSuAudio: true, ...meta });
            }
          } catch (e) {
            log("error", "ui:animacion-error", e);
            picker.setState("error", "Não foi possível usar: " + e.message, "Escolha um vídeo ou GIF animado.");
            s.file = null; s.kind = null; s.gif = null;
            vTrim.clear(); vWrap.style.display = "none"; gifImg.style.display = "none";
          }
        });
        changed();
      });
      vTrim.onChange(changed);
      updateSummary();

      const form = makeForm({
        id: "mezcla", title: "Vídeo ou GIF + áudio", icon: ICONS.mix,
        desc: "Combine uma animação (vídeo sem som ou GIF) com qualquer arquivo de áudio.",
        sources: [
          { title: "Animação", body: [picker.el, vWrap, gifImg], ready: () => !!s.file },
          { title: "Áudio", body: audio.els, ready: () => audio.ready },
        ],
        fmt, getBase: () => baseName(s.file),
        stop: () => { vTrim.stop(); audio.trimmer.stop(); },
      });
      return form;
    }

    // ============================================================ tema e painel
    const THEME_KEY = "waas-tema";
    let themeMode = store.get(THEME_KEY, "auto"); // "auto" | "dark" | "light"
    const themeBtn = h("button", { class: "icon-btn", type: "button" });
    const applyTheme = () => {
      const dark = themeMode === "dark" || (themeMode === "auto" && isSystemDark());
      panel.classList.toggle("dark", dark);
      miniPill.classList.toggle("dark", dark);
      themeBtn.textContent = "";
      if (themeMode === "dark") {
        themeBtn.append(ICONS.moon());
        themeBtn.title = "Tema: Escuro (clique para mudar)";
      } else if (themeMode === "light") {
        themeBtn.append(ICONS.sun());
        themeBtn.title = "Tema: Claro (clique para mudar)";
      } else {
        themeBtn.append(ICONS.autoTheme());
        themeBtn.title = "Tema: Automático (segue o WhatsApp)";
      }
      // Redesenha formas de onda com as cores do tema atual
      G.waves.forEach((fn) => fn());
    };
    themeBtn.addEventListener("click", () => {
      const sysDark = isSystemDark();
      const opposite = sysDark ? "light" : "dark";
      const sameAsSys = sysDark ? "dark" : "light";
      themeMode = themeMode === "auto" ? opposite : themeMode === opposite ? sameAsSys : "auto";
      store.set(THEME_KEY, themeMode);
      applyTheme();
    });

    G.forms = [videoForm(), imageForm(), mixForm()];
    const TAB_KEY = "waas-pestana";
    let active = Math.max(0, G.forms.findIndex((f) => f.id === store.get(TAB_KEY, "video")));
    const tabBtns = G.forms.map((f, i) => h("button", { type: "button", onclick: () => selectTab(i) }, f.icon(), f.title));
    function selectTab(i) {
      if (G.busy) return;
      active = i;
      store.set(TAB_KEY, G.forms[i].id);
      G.forms.forEach((f, j) => f.show(j === i));
      G.refreshTabs();
      G.forms[i].refresh();
      log("info", "ui:pestana", { pestana: G.forms[i].id });
    }
    G.refreshTabs = () => tabBtns.forEach((b, i) => { b.classList.toggle("on", i === active); b.disabled = G.busy && i !== active; });

    const logBox = h("div", { class: "logbox" });
    const tools = h("details", null, h("summary", null, "Ferramentas de diagnóstico e log"),
      h("div", { class: "row" },
        h("button", { class: "sec", textContent: "Diagnóstico", onclick: () => WAAS.wa.diagnose().catch((e) => log("error", "diagnostico:error", e)) }),
        h("button", { class: "sec", textContent: "Salvar log…", onclick: () => saveLog().catch((e) => log("error", "registro:error", e)) }),
        h("button", { class: "sec", textContent: "Ver log completo", onclick: () => window.postMessage({ __waas: "openLog" }, location.origin) })),
      logBox);

    const minBtn = h("button", { class: "icon-btn", type: "button", title: "Minimizar para segundo plano" }, ICONS.minimize());
    const closeBtn = h("button", { class: "icon-btn close-btn", type: "button", title: "Fechar (Esc) — minimiza se estiver processando" }, ICONS.close());
    const panel = h("div", { class: "panel", role: "dialog", "aria-label": "Figurinhas com Áudio" },
      h("header", null,
        h("div", { class: "brand" },
          h("div", { class: "logo" }, ICONS.brand()),
          h("div", { class: "brand-txt" },
            h("div", { class: "title-row" },
              h("h2", null, "Figurinhas com Áudio"),
              h("span", { class: "ver-pill" }, "v" + WAAS.VERSION)),
            h("div", { class: "subtitle" }, "100% local no navegador · limite de 1 MB por figurinha"))),
        h("div", { class: "hdr-r" }, themeBtn, minBtn, closeBtn)),
      h("div", { class: "scroll-body" },
        h("nav", { class: "tabs", role: "tablist" }, tabBtns),
        G.forms.map((f) => f.el),
        tools));
    const overlay = h("div", { class: "overlay", style: "display:none" }, panel);

    // ============================================================ ícone flutuante minimizado
    const RING_R = 16;
    const RING_C = +(2 * Math.PI * RING_R).toFixed(2);
    const ringSvg = document.createElementNS(SVG_NS, "svg");
    ringSvg.setAttribute("class", "ring-svg");
    ringSvg.setAttribute("viewBox", "0 0 38 38");
    const ringTrack = document.createElementNS(SVG_NS, "circle");
    ringTrack.setAttribute("class", "ring-track");
    ringTrack.setAttribute("cx", "19"); ringTrack.setAttribute("cy", "19"); ringTrack.setAttribute("r", String(RING_R));
    const ringProg = document.createElementNS(SVG_NS, "circle");
    ringProg.setAttribute("class", "ring-prog");
    ringProg.setAttribute("cx", "19"); ringProg.setAttribute("cy", "19"); ringProg.setAttribute("r", String(RING_R));
    ringProg.setAttribute("stroke-dasharray", String(RING_C));
    ringProg.setAttribute("stroke-dashoffset", String(RING_C));
    ringSvg.append(ringTrack, ringProg);

    const miniCore = h("div", { class: "mini-core" }, ICONS.brand());
    const miniTitle = h("div", { class: "mini-title" }, "Figurinhas com Áudio");
    const miniSub = h("div", { class: "mini-sub" }, "Clique para abrir · arraste para mover");
    const miniAction = h("button", { class: "mini-x", type: "button", title: "Fechar" }, ICONS.close());
    const miniPill = h("div", {
      class: "mini-pill",
      role: "button",
      tabIndex: 0,
      style: "display:none",
      title: "Clique para restaurar o painel ou arraste para mover",
    }, h("div", { class: "mini-ring" }, ringSvg, miniCore), h("div", { class: "mini-txt" }, miniTitle, miniSub), miniAction);

    root.append(overlay, miniPill);

    // Posição arrastável persistida do ícone minimizado
    const MINI_POS_KEY = "waas-mini-pos";
    const applyMiniPos = (pos) => {
      if (!pos || typeof pos.x !== "number" || typeof pos.y !== "number") return;
      const w = miniPill.offsetWidth || 220;
      const hh = miniPill.offsetHeight || 56;
      const x = Math.max(8, Math.min(window.innerWidth - w - 8, pos.x));
      const y = Math.max(8, Math.min(window.innerHeight - hh - 8, pos.y));
      miniPill.style.left = x + "px";
      miniPill.style.top = y + "px";
      miniPill.style.right = "auto";
      miniPill.style.bottom = "auto";
    };
    window.addEventListener("resize", () => {
      if (miniPill.style.left) applyMiniPos({ x: parseFloat(miniPill.style.left), y: parseFloat(miniPill.style.top) });
    });

    let miniDrag = null;
    miniPill.addEventListener("pointerdown", (ev) => {
      if (ev.target === miniAction || miniAction.contains(ev.target)) return;
      const r = miniPill.getBoundingClientRect();
      miniDrag = { id: ev.pointerId, startX: ev.clientX, startY: ev.clientY, origX: r.left, origY: r.top, moved: false };
      miniPill.setPointerCapture(ev.pointerId);
    });
    miniPill.addEventListener("pointermove", (ev) => {
      if (!miniDrag || ev.pointerId !== miniDrag.id) return;
      const dx = ev.clientX - miniDrag.startX;
      const dy = ev.clientY - miniDrag.startY;
      if (!miniDrag.moved && Math.hypot(dx, dy) > 5) {
        miniDrag.moved = true;
        miniPill.classList.add("dragging");
      }
      if (miniDrag.moved) applyMiniPos({ x: miniDrag.origX + dx, y: miniDrag.origY + dy });
    });
    const finishMiniDrag = (ev) => {
      if (!miniDrag || ev.pointerId !== miniDrag.id) return;
      const wasMoved = miniDrag.moved;
      miniDrag = null;
      miniPill.classList.remove("dragging");
      if (wasMoved) {
        store.set(MINI_POS_KEY, { x: parseFloat(miniPill.style.left), y: parseFloat(miniPill.style.top) });
      } else {
        open();
      }
    };
    miniPill.addEventListener("pointerup", finishMiniDrag);
    miniPill.addEventListener("pointercancel", () => { miniDrag = null; miniPill.classList.remove("dragging"); });
    miniPill.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); open(); }
    });
    miniAction.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (G.busy && G.abort) {
        G.abort.abort();
      } else {
        close(true);
      }
    });

    let autoHideTimer = 0;
    const clearAutoHide = () => { if (autoHideTimer) { clearTimeout(autoHideTimer); autoHideTimer = 0; } };
    const bgState = { state: "idle", title: "Figurinhas com Áudio", sub: "Clique para abrir · arraste para mover", frac: 0 };
    const renderMini = () => {
      miniPill.classList.toggle("done", bgState.state === "done");
      miniPill.classList.toggle("err", bgState.state === "err");
      miniTitle.textContent = bgState.title;
      miniSub.textContent = bgState.sub;
      miniCore.textContent = "";
      if (bgState.state === "done") miniCore.append(ICONS.check());
      else if (bgState.state === "err") miniCore.append(ICONS.alert());
      else miniCore.append(ICONS.brand());

      if (bgState.state === "busy") {
        const f = Math.max(0, Math.min(1, bgState.frac || 0));
        const indeterminate = f <= 0.01;
        ringSvg.classList.toggle("spin", indeterminate);
        ringProg.setAttribute("stroke-dashoffset", String(indeterminate ? RING_C * 0.72 : RING_C * (1 - f)));
        miniAction.title = "Cancelar processamento";
      } else if (bgState.state === "done") {
        ringSvg.classList.remove("spin");
        ringProg.setAttribute("stroke-dashoffset", "0");
        miniAction.title = "Fechar aviso";
      } else {
        ringSvg.classList.remove("spin");
        ringProg.setAttribute("stroke-dashoffset", String(RING_C));
        miniAction.title = "Fechar";
      }
    };
    G.bgUpdate = (patch) => {
      Object.assign(bgState, patch);
      renderMini();
    };
    renderMini();

    const showEntry = (e) => {
      logBox.append(h("div", { class: e.level === "error" ? "e" : e.level === "warn" ? "w" : "" },
        e.ts.slice(11, 19) + " " + e.event + (e.data != null ? " " + JSON.stringify(e.data).slice(0, 260) : "")));
      while (logBox.childNodes.length > 200) logBox.firstChild.remove();
      logBox.scrollTop = logBox.scrollHeight;
    };
    WAAS.entries.slice(-30).forEach(showEntry);
    WAAS.onLog(showEntry);

    const open = () => {
      clearAutoHide();
      G.minimized = false;
      applyTheme();
      miniPill.style.display = "none";
      overlay.style.display = "";
      G.forms[active].show(true);
      log("info", "ui:abrir", null);
    };
    function minimize() {
      clearAutoHide();
      G.minimized = true;
      G.forms.forEach((f) => f.stop());
      overlay.style.display = "none";
      if (!G.busy && bgState.state !== "done" && bgState.state !== "err") {
        const readyForm = G.forms[active] && G.forms[active].create && G.forms[active].create.hasResult;
        G.bgUpdate({
          state: readyForm ? "done" : "idle",
          title: readyForm ? "Figurinha pronta!" : "Figurinhas com Áudio",
          sub: readyForm ? "Abra o chat e clique para enviar" : "Clique para abrir · arraste para mover",
          frac: readyForm ? 1 : 0,
        });
      }
      applyTheme();
      miniPill.style.display = "";
      const savedPos = store.get(MINI_POS_KEY, null);
      if (savedPos) requestAnimationFrame(() => applyMiniPos(savedPos));
      log("info", "ui:minimizar", { ocupado: G.busy, tarefa: G.task });
    }
    G.minimize = minimize;

    function handleSent() {
      if (G.minimized) {
        G.bgUpdate({ state: "done", title: "Figurinha enviada!", sub: "Envio concluído no WhatsApp", frac: 1 });
        clearAutoHide();
        autoHideTimer = setTimeout(() => {
          if (G.minimized && !G.busy) close(true);
        }, 2800);
      } else {
        close(true);
      }
    }

    function close(force) {
      if (G.busy && force !== true) {
        minimize();
        return;
      }
      clearAutoHide();
      G.minimized = false;
      G.forms.forEach((f) => f.stop());
      overlay.style.display = "none";
      miniPill.style.display = "none";
      if (!G.busy) G.bgUpdate({ state: "idle", title: "Figurinhas com Áudio", sub: "Clique para abrir · arraste para mover", frac: 0 });
    }
    const toggle = () => {
      if (overlay.style.display === "none") open();
      else if (G.busy) minimize();
      else close();
    };
    window.addEventListener("message", (ev) => {
      if (ev.source === window && ev.data && ev.data.__waas === "togglePanel") toggle();
    });
    window.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && overlay.style.display !== "none") close();
    });
    WAAS.togglePanel = toggle;
    WAAS.minimizePanel = minimize;
    minBtn.addEventListener("click", minimize);
    closeBtn.addEventListener("click", () => close());
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });

    applyTheme();
    selectTab(active);
    log("info", "ui:montada", null);
    window.postMessage({ __waas: "uiReady" }, location.origin);
  }

  WAAS.mountUI = mount;
})();
