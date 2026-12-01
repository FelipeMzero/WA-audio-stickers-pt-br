// Conversión en el navegador: video, GIF o imagen + audio -> sticker WebP + audio Ogg/Opus (formato de WhatsApp).
// No depende de WhatsApp; usa <video>, ImageDecoder (GIF), canvas (WebP), WebAudio y WebCodecs.
(() => {
  const WAAS = (window.WAAS = window.WAAS || {});
  const log = (lvl, ev, data) => (WAAS.log ? WAAS.log(lvl, ev, data) : console.log(ev, data));

  const SIDE = 512;                    // lado máximo (WhatsApp usa 512; más grande no se ve mejor y pesa 4 veces más)
  const MAX_STICKER_BYTES = 1_000_000; // el servidor de WhatsApp rechaza stickers más pesados (HTTP 413)
  const SAFE_BYTES = 900_000;          // margen para la estimación (verde = estimado ≤ 900 KB)
  const MAX_AUDIO_BYTES = 1_000_000;   // límite de WhatsApp Web para el audio del sticker
  const SAMPLE_RATE = 48000;
  const CAPTURE_MEM_BYTES = 320e6;     // memoria máxima para los cuadros capturados (10 s a 30 fps caben a 512 px)
  const SIDES = [512, 448, 384, 320, 256, 224, 192, 160, 128, 96, 64];
  const FPS_LIST = [30, 25, 20, 15, 12, 10, 8, 6, 5, 4, 3, 2, 1];
  const Q_MIN = 0.15;
  // Qualidade WebP por lado: com menos pixels convém comprimir menos.
  const Q_BY_SIDE = { 512: 0.75, 448: 0.7, 384: 0.65, 320: 0.6, 256: 0.55, 224: 0.55, 192: 0.5, 160: 0.5, 128: 0.45, 96: 0.45, 64: 0.4 };

  // Preferência para a opção automática: fluidez pesa mais que resolução (na tela uma figurinha
  // é pequena), evitando cair abaixo de ~192 px quando possível.
  const FPS_SCORE = { 30: 101, 25: 100.5, 20: 100, 15: 80, 12: 55, 10: 40, 8: 25, 6: 12, 5: 5, 4: 2, 3: 1, 2: 0.5, 1: 0.1 };
  function score(side, fps) {
    return (FPS_SCORE[fps] || 0) + (40 * side) / 512 - (side < 192 ? (192 - side) / 3 : 0);
  }

  // FPS de captura adaptativo conforme a duração: evita capturar quadros extras que jamais caberiam em 1 MB.
  function captureFpsFor(dur) {
    return dur <= 10 ? 30 : dur <= 20 ? 25 : dur <= 40 ? 20 : dur <= 70 ? 12 : dur <= 110 ? 8 : dur <= 160 ? 5 : 3;
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const yieldMain = () => new Promise((r) => setTimeout(r, 0));
  const te = new TextEncoder();

  function checkAbort(signal) {
    if (signal && signal.aborted) throw new DOMException("Cancelado pelo usuário", "AbortError");
  }

  // ---------------------------------------------------------------- vídeo
  const videoProbeCache = new WeakMap();

  function loadVideo(file, { fast = false, knownMeta = null } = {}) {
    return new Promise((resolve, reject) => {
      const v = document.createElement("video");
      v.muted = true;
      v.playsInline = true;
      v.preload = fast ? "metadata" : "auto";
      const url = URL.createObjectURL(file);
      const timer = setTimeout(() => { URL.revokeObjectURL(url); reject(new Error("Tempo esgotado ao carregar o vídeo")); }, 30000);
      v.onloadeddata = async () => {
        clearTimeout(timer);
        if (knownMeta) {
          v._waasOffset = knownMeta.offset || 0;
          resolve(v);
          return;
        }
        // Alguns vídeos recortados mantêm timestamps que não começam em 0 (ex.: começam em 130 s).
        // O Chrome posiciona no primeiro quadro: esse valor é o desfase (offset).
        v._waasOffset = Number.isFinite(v.currentTime) ? v.currentTime : 0;
        const needsDurationFix = !Number.isFinite(v.duration) || v.duration <= 0 || v._waasOffset > 0.01;
        if (needsDurationFix) {
          const seekWait = (t) => new Promise((r) => {
            const to = setTimeout(r, 3000);
            v.addEventListener("seeked", () => { clearTimeout(to); r(); }, { once: true });
            v.currentTime = t;
          });
          const initialDuration = v.duration;
          for (let i = 0; i < 6 && Number.isFinite(v.duration); i++) {
            const d = v.duration;
            await seekWait(Math.max(0, d - 0.01));
            await sleep(40);
            if (!(v.duration > d + 0.01)) break;
          }
          await seekWait(v._waasOffset);
          if (v.duration !== initialDuration) log("info", "video:duracion-corregida", { inicial: initialDuration, final: v.duration, desfase: v._waasOffset });
        }
        resolve(v);
      };
      v.onerror = () => {
        clearTimeout(timer);
        URL.revokeObjectURL(url);
        const e = v.error;
        reject(new Error("O navegador não conseguiu ler o vídeo" + (e ? ` (código ${e.code}: ${e.message || "formato não suportado"})` : "")));
      };
      v.src = url;
      v._waasUrl = url;
    });
  }

  function seek(v, t) {
    return new Promise((resolve, reject) => {
      if (Math.abs(v.currentTime - t) < 0.0005 && v.readyState >= 2) return resolve();
      const timer = setTimeout(() => { v.removeEventListener("seeked", done); reject(new Error(`Tempo esgotado ao avançar para ${t.toFixed(2)} s`)); }, 8000);
      function done() { clearTimeout(timer); resolve(); }
      v.addEventListener("seeked", done, { once: true });
      v.currentTime = t;
    });
  }

  // Dimensiones de cualquier fuente dibujable: <video>, VideoFrame (GIF) o ImageBitmap (imagen).
  const srcW = (s) => s.videoWidth || s.displayWidth || s.width;
  const srcH = (s) => s.videoHeight || s.displayHeight || s.height;

  function drawFrame(ctx, v, mode, side) {
    const vw = srcW(v), vh = srcH(v);
    ctx.clearRect(0, 0, side, side);
    const s = mode === "recortar" ? Math.max(side / vw, side / vh) : Math.min(side / vw, side / vh);
    const w = vw * s, h = vh * s;
    ctx.drawImage(v, (side - w) / 2, (side - h) / 2, w, h);
  }

  async function probeVideo(file) {
    if (videoProbeCache.has(file)) return videoProbeCache.get(file);
    const v = await loadVideo(file, { fast: true });
    try {
      const offset = v._waasOffset || 0;
      const meta = { duration: v.duration - offset, offset, width: v.videoWidth, height: v.videoHeight };
      videoProbeCache.set(file, meta);
      return meta;
    } finally {
      URL.revokeObjectURL(v._waasUrl);
    }
  }

  function makeSnapper(side, mode) {
    const canvas = new OffscreenCanvas(side, side);
    const ctx = canvas.getContext("2d");
    const fpCanvas = new OffscreenCanvas(32, 32);
    const fpCtx = fpCanvas.getContext("2d", { willReadFrequently: true });
    return (v) => {
      drawFrame(ctx, v, mode, side);
      fpCtx.clearRect(0, 0, 32, 32);
      fpCtx.drawImage(canvas, 0, 0, 32, 32);
      const fp = fpCtx.getImageData(0, 0, 32, 32).data;
      return { bmpPromise: createImageBitmap(canvas), fp, used: false };
    };
  }

  // Captura reproduzindo o vídeo em sequência (requestVideoFrameCallback) com velocidade acelerada em trechos longos.
  // Decodifica cada grupo de quadros (GOP) uma única vez — muito mais rápido que saltar quadro a quadro em vídeos pesados.
  function captureByPlayback(v, t0, dur, fps, side, mode, onProgress, signal) {
    return new Promise((resolve, reject) => {
      if (typeof v.requestVideoFrameCallback !== "function") return reject(new Error("sin requestVideoFrameCallback"));
      const n = Math.max(1, Math.round(dur * fps));
      const T = Array.from({ length: n }, (_, k) => t0 + (k + 0.5) / fps);
      const tEnd = t0 + dur;
      const slots = new Array(n);
      const snap = makeSnapper(side, mode);
      const rate = dur > 35 && fps <= 10 ? 4 : dur > 14 && fps <= 15 ? 2 : 1;
      let next = 0, last = null, pendingFirst = 0, done = false, presented = 0;
      // O elemento é anexado ao documento (quase invisível) para que o Chrome componha os quadros.
      v.style.cssText = "position:fixed;right:0;bottom:0;width:4px;height:4px;opacity:0.01;pointer-events:none;z-index:-1";
      document.body.appendChild(v);
      let watchdog = setTimeout(() => finish(new Error("A reprodução não produziu quadros")), 6000);
      const finish = (err) => {
        if (done) return;
        done = true;
        clearTimeout(watchdog);
        v.pause();
        v.remove();
        if (err) {
          for (const s of new Set(slots.filter(Boolean).concat(last ? [last] : []))) s.bmpPromise.then((b) => b.close());
          return reject(err);
        }
        while (next < n && last) slots[next++] = last;
        if (last) last.used = true;
        resolve({ slots, presented, rate });
      };
      const cb = (now, meta) => {
        if (done) return;
        if (signal && signal.aborted) return finish(new DOMException("Cancelado pelo usuário", "AbortError"));
        clearTimeout(watchdog);
        watchdog = setTimeout(() => finish(new Error("A reprodução travou")), 6000);
        presented++;
        const mt = meta.mediaTime;
        // Os pontos de amostragem anteriores a este quadro pertencem ao quadro anterior.
        while (next < n && T[next] < mt - 1e-4) {
          if (last) { slots[next++] = last; last.used = true; } else { pendingFirst++; next++; }
        }
        if (last && !last.used) last.bmpPromise.then((b) => b.close());
        last = snap(v);
        if (pendingFirst) { for (let i = 0; i < pendingFirst; i++) slots[i] = last; last.used = true; pendingFirst = 0; }
        if (onProgress && presented % 8 === 0) onProgress(`Lendo quadros ${next}/${n}${rate > 1 ? ` (${rate}x)` : ""}`, next / n);
        if (next >= n || mt >= tEnd || v.ended) return finish();
        v.requestVideoFrameCallback(cb);
      };
      v.addEventListener("ended", () => finish(), { once: true });
      seek(v, t0).then(() => {
        v.requestVideoFrameCallback(cb);
        v.playbackRate = rate;
        return v.play();
      }).catch((e) => finish(e));
    });
  }

  // Captura saltando quadro a quadro (precisa para trechos curtos e respaldo se a reprodução falhar).
  async function captureBySeeking(v, t0, dur, fps, side, mode, onProgress, signal) {
    const n = Math.max(1, Math.round(dur * fps));
    const snap = makeSnapper(side, mode);
    const maxT = Math.max(0, v.duration - 0.001);
    const slots = [];
    for (let i = 0; i < n; i++) {
      checkAbort(signal);
      await seek(v, Math.min(t0 + (i + 0.5) / fps, maxT));
      const s = snap(v);
      s.used = true;
      slots.push(s);
      if (onProgress && (i % 5 === 0 || i === n - 1)) onProgress(`Lendo quadros ${i + 1}/${n}`, (i + 1) / n);
      if (i % 8 === 7) await yieldMain();
    }
    return { slots, presented: n, rate: 1 };
  }

  // Escolha inteligente do método de captura:
  // - Trechos curtos (<= 12 s e <= 200 quadros): salto exato quadro a quadro;
  // - Trechos longos / vídeos pesados: reprodução sequencial acelerada (evita centenas de seeks por keyframe).
  async function captureFrames(file, start, dur, fps, side, mode, onProgress, signal, method = "auto") {
    const t0 = performance.now();
    const cached = videoProbeCache.get(file) || null;
    let v = await loadVideo(file, { knownMeta: cached });
    try {
      if (!v.videoWidth || !v.videoHeight) throw new Error("O vídeo não possui trilha de imagem (somente áudio?)");
      const offset = v._waasOffset || 0;
      const preferPlayback = method === "reproduccion" || (method === "auto" && (dur > 12 || Math.round(dur * fps) > 200));
      const methods = preferPlayback ? ["reproduccion", "saltos"] : ["saltos", "reproduccion"];
      let res, metodo;
      for (let i = 0; i < methods.length; i++) {
        metodo = methods[i];
        try {
          res = metodo === "saltos"
            ? await captureBySeeking(v, offset + start, dur, fps, side, mode, onProgress, signal)
            : await captureByPlayback(v, offset + start, dur, fps, side, mode, onProgress, signal);
          break;
        } catch (e) {
          if ((e && e.name === "AbortError") || i === methods.length - 1) throw e;
          log("info", "video:captura-respaldo", { fallo: metodo, motivo: String(e && e.message || e) });
          URL.revokeObjectURL(v._waasUrl);
          v = await loadVideo(file, { knownMeta: cached });
        }
      }
      // Resolver os bitmaps e deduplicar referências.
      const frames = [];
      const cache = new Map();
      for (const s of res.slots) {
        if (!cache.has(s)) cache.set(s, { bmp: await s.bmpPromise, fp: s.fp });
        frames.push(cache.get(s));
      }
      let unique = 0;
      for (let i = 0; i < frames.length; i++) if (i === 0 || !sameBytes(frames[i].fp, frames[i - 1].fp)) unique++;
      log("info", "video:cuadros", { metodo, rate: res.rate, cuadros: frames.length, distintos: unique, mostrados: res.presented, fpsCaptura: fps, ladoCaptura: side, ms: Math.round(performance.now() - t0), ancho: v.videoWidth, alto: v.videoHeight, duracionVideo: v.duration, desfase: offset });
      if (offset > 0) log("info", "video:desfase", `O vídeo começa em ${offset.toFixed(3)} s; compensado`);
      return frames;
    } finally {
      URL.revokeObjectURL(v._waasUrl);
      v.removeAttribute("src");
      v.load();
    }
  }

  // ---------------------------------------------------------------- GIF e imágenes
  // GIF, WebP animado y APNG se decodifican con ImageDecoder (WebCodecs): <video> no los abre.
  const animCache = new WeakMap(); // File -> { durs (ms por cuadro), width, height }

  function isAnimationFile(file) {
    return /^image\/(gif|webp|png|apng)$/i.test(file.type || "") || /\.(gif|webp|png|apng)$/i.test(file.name || "");
  }

  function imageType(file) {
    if (file.type && file.type.startsWith("image/")) return file.type;
    const ext = (file.name || "").split(".").pop().toLowerCase();
    return { gif: "image/gif", webp: "image/webp", png: "image/png", apng: "image/apng", jpg: "image/jpeg", jpeg: "image/jpeg" }[ext] || "image/gif";
  }

  async function openDecoder(file) {
    if (typeof ImageDecoder === "undefined") throw new Error("Este navegador não consegue ler GIFs animados (falta ImageDecoder). Use Chrome ou Edge atualizado.");
    const type = imageType(file);
    if (!(await ImageDecoder.isTypeSupported(type))) throw new Error("O navegador não consegue ler imagens do tipo " + type);
    const dec = new ImageDecoder({ data: await file.arrayBuffer(), type });
    await dec.completed;
    await dec.tracks.ready;
    return dec;
  }

  // Duración de cada cuadro. Los navegadores muestran a 100 ms los cuadros de GIF que dicen durar
  // 10 ms o menos (muchos GIF viejos dicen 0); aquí se hace lo mismo para que se vea igual.
  async function probeAnimation(file) {
    if (animCache.has(file)) return animCache.get(file);
    const dec = await openDecoder(file);
    try {
      const track = dec.tracks.selectedTrack;
      const n = track ? track.frameCount : 1;
      const durs = [];
      let width = 0, height = 0;
      for (let i = 0; i < n; i++) {
        const { image } = await dec.decode({ frameIndex: i });
        if (!i) { width = image.displayWidth; height = image.displayHeight; }
        const ms = image.duration != null ? image.duration / 1000 : 0;
        durs.push(ms > 10 ? ms : 100);
        image.close();
      }
      const info = { frames: n, durs, duration: n > 1 ? durs.reduce((a, b) => a + b, 0) / 1000 : 0, width, height, animated: n > 1 };
      animCache.set(file, info);
      return info;
    } finally {
      dec.close();
    }
  }

  // Captura un GIF a fps fijo durante dur segundos (si dur supera al GIF, este se repite).
  async function captureAnimation(file, dur, fps, side, mode, onProgress, signal) {
    const t0 = performance.now();
    const info = await probeAnimation(file);
    const ends = [];
    let acc = 0;
    for (const d of info.durs) { acc += d; ends.push(acc); }
    const total = acc || 1;
    const n = Math.max(1, Math.round(dur * fps));
    const want = [];
    for (let i = 0; i < n; i++) {
      const t = (((i + 0.5) * 1000) / fps) % total;
      let k = 0;
      while (k < ends.length - 1 && ends[k] <= t) k++;
      want.push(k);
    }
    const needed = [...new Set(want)].sort((a, b) => a - b);
    const snap = makeSnapper(side, mode);
    const byIndex = new Map();
    const dec = await openDecoder(file);
    try {
      for (let j = 0; j < needed.length; j++) {
        checkAbort(signal);
        const { image } = await dec.decode({ frameIndex: needed[j] });
        const s = snap(image);
        image.close();
        byIndex.set(needed[j], { bmp: await s.bmpPromise, fp: s.fp });
        if (onProgress && (j % 5 === 0 || j === needed.length - 1)) onProgress(`Lendo quadros do GIF ${j + 1}/${needed.length}`, (j + 1) / needed.length);
      }
    } finally {
      dec.close();
    }
    const frames = want.map((k) => byIndex.get(k));
    log("info", "gif:cuadros", { cuadrosGif: info.frames, usados: needed.length, cuadros: frames.length, fpsCaptura: fps, ladoCaptura: side, duracionGif: info.duration, ms: Math.round(performance.now() - t0) });
    return frames;
  }

  // Imagen fija (JPG, PNG, WebP…). En un GIF se toma el primer cuadro.
  async function probeImage(file) {
    let bmp;
    try { bmp = await createImageBitmap(file); } catch (e) { throw new Error("O navegador não conseguiu ler a imagem (" + (e && e.message ? e.message : e) + ")"); }
    const out = { width: bmp.width, height: bmp.height, animated: false };
    bmp.close();
    if (isAnimationFile(file) && typeof ImageDecoder !== "undefined") {
      try { out.animated = (await probeAnimation(file)).animated; } catch (e) { /* se usa como imagen fija */ }
    }
    return out;
  }

  async function captureImage(file, side, mode) {
    const bmp = await createImageBitmap(file);
    try {
      const s = makeSnapper(side, mode)(bmp);
      return { bmp: await s.bmpPromise, fp: s.fp };
    } finally {
      bmp.close();
    }
  }

  // Línea de tiempo del sticker: los cuadros capturados (que cubren capDur) se reparten en dur
  // segundos. Si dur es mayor, la animación se repite ("repetir") o se queda en su último cuadro.
  function fitTimeline(captured, capDur, dur, fps, fit) {
    const n = Math.max(1, Math.round(dur * fps));
    if (n === captured.length) return captured;
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / fps;
      const tv = fit === "repetir" ? t % capDur : Math.min(t, capDur);
      out[i] = captured[Math.max(0, Math.min(captured.length - 1, Math.floor(tv * fps)))];
    }
    return out;
  }

  // ---------------------------------------------------------------- WebP
  function readChunks(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const tag = (o) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
    if (tag(0) !== "RIFF" || tag(8) !== "WEBP") throw new Error("O canvas não retornou um WebP válido");
    const chunks = [];
    let i = 12;
    while (i + 8 <= bytes.length) {
      const fourcc = tag(i);
      const size = dv.getUint32(i + 4, true);
      chunks.push({ fourcc, data: bytes.subarray(i + 8, i + 8 + size) });
      i += 8 + size + (size & 1);
    }
    return chunks;
  }

  function chunk(fourcc, data) {
    const pad = data.length & 1;
    const out = new Uint8Array(8 + data.length + pad);
    out.set(te.encode(fourcc), 0);
    new DataView(out.buffer).setUint32(4, data.length, true);
    out.set(data, 8);
    return out;
  }

  function concat(parts) {
    const len = parts.reduce((a, p) => a + p.length, 0);
    const out = new Uint8Array(len);
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }

  function u24(arr, off, v) { arr[off] = v & 255; arr[off + 1] = (v >> 8) & 255; arr[off + 2] = (v >> 16) & 255; }

  // Codifica un cuadro como WebP estático y devuelve los sub-chunks de imagen (ALPH + VP8 / VP8L).
  async function encodeStaticFrame(bitmap, quality, canvas, ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await canvas.convertToBlob({ type: "image/webp", quality });
    if (blob.type !== "image/webp") throw new Error("Este navegador não consegue codificar WebP (retornou " + blob.type + "). Use Chrome ou Edge.");
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const parts = readChunks(bytes).filter((c) => c.fourcc === "ALPH" || c.fourcc === "VP8 " || c.fourcc === "VP8L");
    if (!parts.some((c) => c.fourcc === "VP8 " || c.fourcc === "VP8L")) throw new Error("WebP sem dados de imagem");
    const payload = concat(parts.map((c) => chunk(c.fourcc, c.data)));
    const hasAlpha = parts.some((c) => c.fourcc === "ALPH" || c.fourcc === "VP8L");
    return { payload, hasAlpha };
  }

  function buildAnimatedWebp(frames, exif, side = SIDE) {
    // frames: [{payload, hasAlpha, durationMs}]
    const anyAlpha = frames.some((f) => f.hasAlpha);
    const vp8x = new Uint8Array(10);
    vp8x[0] = 0x02 | (anyAlpha ? 0x10 : 0) | (exif ? 0x08 : 0); // animación, alfa, EXIF
    u24(vp8x, 4, side - 1);
    u24(vp8x, 7, side - 1);
    const anim = new Uint8Array(6); // color de fondo 0 (transparente), bucle infinito
    const parts = [chunk("VP8X", vp8x), chunk("ANIM", anim)];
    for (const f of frames) {
      const hdr = new Uint8Array(16);
      u24(hdr, 0, 0); u24(hdr, 3, 0);
      u24(hdr, 6, side - 1); u24(hdr, 9, side - 1);
      u24(hdr, 12, Math.max(1, Math.min(0xffffff, f.durationMs)));
      hdr[15] = 0x02; // sin mezcla (cada cuadro reemplaza al anterior), sin descarte
      parts.push(chunk("ANMF", concat([hdr, f.payload])));
    }
    if (exif) parts.push(chunk("EXIF", exif));
    const body = concat(parts);
    const riff = new Uint8Array(12);
    riff.set(te.encode("RIFF"), 0);
    new DataView(riff.buffer).setUint32(4, 4 + body.length, true);
    riff.set(te.encode("WEBP"), 8);
    return concat([riff, body]);
  }

  // WebP fijo (un solo cuadro, sin animación) con los metadatos de WhatsApp.
  function buildStillWebp(frame, exif, side = SIDE) {
    const vp8x = new Uint8Array(10);
    vp8x[0] = (frame.hasAlpha ? 0x10 : 0) | (exif ? 0x08 : 0);
    u24(vp8x, 4, side - 1);
    u24(vp8x, 7, side - 1);
    const body = concat([chunk("VP8X", vp8x), frame.payload].concat(exif ? [chunk("EXIF", exif)] : []));
    const riff = new Uint8Array(12);
    riff.set(te.encode("RIFF"), 0);
    new DataView(riff.buffer).setUint32(4, 4 + body.length, true);
    riff.set(te.encode("WEBP"), 8);
    return concat([riff, body]);
  }

  function exifWhatsApp(meta) {
    // Bloque TIFF big-endian con un único tag 0x5741 ("WA") que contiene el JSON (igual que WhatsApp).
    const js = te.encode(JSON.stringify(meta));
    const out = new Uint8Array(26 + js.length);
    const dv = new DataView(out.buffer);
    out.set([0x4d, 0x4d, 0x00, 0x2a], 0);
    dv.setUint32(4, 8);
    dv.setUint16(8, 1);
    dv.setUint16(10, 0x5741);
    dv.setUint16(12, 7);
    dv.setUint32(14, js.length);
    dv.setUint32(18, 26);
    dv.setUint32(22, 0);
    out.set(js, 26);
    return out;
  }

  function sameBytes(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  // Elige qué cuadros capturados usar para un fps y cuánto dura cada uno.
  function plan(nCaptured, dur, fps, captureFps) {
    const totalMs = Math.round(dur * 1000);
    const count = Math.max(1, Math.round(dur * fps));
    const out = [];
    for (let k = 0; k < count; k++) {
      const startMs = Math.round((k * 1000) / fps);
      const endMs = k === count - 1 ? totalMs : Math.min(totalMs, Math.round(((k + 1) * 1000) / fps));
      const idx = Math.min(nCaptured - 1, Math.round((k * captureFps) / fps));
      out.push({ idx, durationMs: Math.max(1, endMs - startMs) });
    }
    return out;
  }

  // Codifica a figurinha para o lado e fps escolhidos, usando lotes paralelos de OffscreenCanvas.
  // Começa na qualidade ideal do lado e reduz apenas se necessário para ficar abaixo de 1 MB.
  async function encodeWebp(an, side, fps, exifMeta, { onProgress, signal, syncMs = 0, still = false }) {
    const { frames, dur, captureFps } = an;
    const POOL = 4;
    const pool = Array.from({ length: POOL }, () => {
      const c = new OffscreenCanvas(side, side);
      return { canvas: c, ctx: c.getContext("2d") };
    });
    const p = plan(frames.length, dur, fps, captureFps);
    const qStart = Q_BY_SIDE[side] || 0.5;
    const qList = [];
    for (let q = qStart; q >= Q_MIN - 1e-9; q -= 0.1) qList.push(+q.toFixed(2));
    if (qList[qList.length - 1] > Q_MIN) qList.push(Q_MIN);
    const attempts = [];
    let best = null;
    for (let i = 0; i < qList.length; i++) {
      const q = qList[i];
      // Com a amostra da análise, pula direto para uma qualidade que provavelmente caiba.
      if (best && an.sampleBytes && i < qList.length - 1) {
        const ratio = sampleAvg(an, side, q) / sampleAvg(an, side, best.q);
        if (ratio > 0 && best.bytes.length * ratio > MAX_STICKER_BYTES * 0.98) { attempts.push({ q, saltado: true, previsto: Math.round(best.bytes.length * ratio) }); continue; }
      }
      // Deduplica quadros consecutivos antes de codificar em lotes paralelos.
      const jobs = [];
      let prevF = null;
      for (let k = 0; k < p.length; k++) {
        const f = frames[p[k].idx];
        if (jobs.length && prevF && (f === prevF || sameBytes(f.fp, prevF.fp))) {
          jobs[jobs.length - 1].durationMs += p[k].durationMs;
        } else {
          jobs.push({ f, durationMs: p[k].durationMs });
          prevF = f;
        }
      }
      const uniqueFrames = [...new Set(jobs.map((j) => j.f))];
      const cache = new Map();
      for (let u = 0; u < uniqueFrames.length; u += POOL) {
        checkAbort(signal);
        const slice = uniqueFrames.slice(u, u + POOL);
        const encoded = await Promise.all(slice.map((f, idx) => encodeStaticFrame(f.bmp, q, pool[idx].canvas, pool[idx].ctx)));
        for (let idx = 0; idx < slice.length; idx++) cache.set(slice[idx], encoded[idx]);
        const doneN = Math.min(uniqueFrames.length, u + POOL);
        if (onProgress && (u % (POOL * 2) === 0 || doneN === uniqueFrames.length)) {
          onProgress(`Codificando (${side} px, ${fps} fps, qualidade ${Math.round(q * 100)}%) ${doneN}/${uniqueFrames.length}`, doneN / uniqueFrames.length);
        }
        await yieldMain();
      }
      const out = [];
      for (const j of jobs) {
        const enc = cache.get(j.f);
        const prev = out[out.length - 1];
        if (prev && sameBytes(prev.payload, enc.payload)) prev.durationMs += j.durationMs;
        else out.push({ payload: enc.payload, hasAlpha: enc.hasAlpha, durationMs: j.durationMs });
      }
      // Compensação de sincronia: o primeiro quadro aguarda syncMs para alinhar imagem e áudio.
      if (syncMs > 0 && !still) out[0] = { ...out[0], durationMs: out[0].durationMs + syncMs };
      const bytes = still ? buildStillWebp(out[0], exifWhatsApp(exifMeta), side) : buildAnimatedWebp(out, exifWhatsApp(exifMeta), side);
      attempts.push({ q, bytes: bytes.length, cuadros: out.length });
      best = { bytes, side, fps, q, frames: out.length };
      if (bytes.length <= MAX_STICKER_BYTES) break;
    }
    log("info", "webp:intentos", { side, fps, intentos: attempts });
    if (!best || best.bytes.length > MAX_STICKER_BYTES) {
      throw new Error(`Passa de 1 MB mesmo na qualidade mínima (${Math.round(best.bytes.length / 1000)} KB). Escolha menos fps ou menor resolução.`);
    }
    return best;
  }

  function sampleAvg(an, side, q) {
    const m = an.sampleBytes && an.sampleBytes[side];
    if (!m) return 0;
    if (m[q] != null) return m[q];
    // Interpolación lineal entre las calidades medidas.
    const qs = Object.keys(m).map(Number).sort((x, y) => x - y);
    if (q <= qs[0]) return m[qs[0]];
    if (q >= qs[qs.length - 1]) return m[qs[qs.length - 1]];
    for (let i = 0; i < qs.length - 1; i++) if (q >= qs[i] && q <= qs[i + 1]) {
      const t = (q - qs[i]) / (qs[i + 1] - qs[i]);
      return m[qs[i]] + t * (m[qs[i + 1]] - m[qs[i]]);
    }
    return 0;
  }

  // ---------------------------------------------------------------- áudio
  // Extração parcial de áudio em MP4/MOV/M4A via file.slice() + WebCodecs AudioDecoder:
  // lê apenas o índice (moov) e os bytes exatos do trecho [start, end], evitando carregar
  // vídeos pesados (centenas de MB / vários minutos) inteiros na memória RAM.
  const mp4AudioCache = new WeakMap();
  const MP4_PARTIAL_MIN_BYTES = 12 * 1024 * 1024; // acima de 12 MB tenta leitura parcial (ou sempre se forçado)

  function fourccAt(b, o) {
    return String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
  }

  function iterBoxes(bytes, start, end) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const out = [];
    let pos = start;
    while (pos + 8 <= end) {
      let size = dv.getUint32(pos);
      const type = fourccAt(bytes, pos + 4);
      let hdr = 8;
      if (size === 1) {
        if (pos + 16 > end) break;
        size = Number(dv.getBigUint64(pos + 8));
        hdr = 16;
      } else if (size === 0) {
        size = end - pos;
      }
      if (size < hdr || pos + size > end) break;
      out.push({ type, start: pos, dataStart: pos + hdr, end: pos + size });
      pos += size;
    }
    return out;
  }

  function parseEsds(bytes, start, end) {
    // FullBox: pula 4 bytes (version + flags)
    let p = start + 4;
    let objectType = 0;
    let asc = null;
    const readLen = () => {
      let len = 0, cnt = 0, byte = 0;
      do {
        if (p >= end || cnt++ > 4) return -1;
        byte = bytes[p++];
        len = (len << 7) | (byte & 0x7f);
      } while (byte & 0x80);
      return len;
    };
    const walkDesc = (lim) => {
      while (p + 2 <= lim) {
        const tag = bytes[p++];
        const len = readLen();
        if (len < 0 || p + len > lim) break;
        const next = p + len;
        if (tag === 0x03) {
          // ES_Descriptor
          if (p + 3 <= next) {
            const flags = bytes[p + 2];
            p += 3;
            if (flags & 0x80) p += 2;
            if (flags & 0x40 && p < next) p += 1 + bytes[p];
            if (flags & 0x20) p += 2;
            walkDesc(next);
          }
        } else if (tag === 0x04) {
          // DecoderConfigDescriptor
          if (p + 13 <= next) {
            objectType = bytes[p];
            p += 13;
            walkDesc(next);
          }
        } else if (tag === 0x05) {
          // DecoderSpecificInfo (AudioSpecificConfig)
          asc = bytes.slice(p, next);
        }
        p = next;
      }
    };
    walkDesc(end);
    return { objectType, asc };
  }

  async function parseMp4AudioIndex(file) {
    if (mp4AudioCache.has(file)) return mp4AudioCache.get(file);
    const p = (async () => {
      if (!file || file.size < 32) return null;
      const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      const firstType = fourccAt(head, 4);
      if (firstType !== "ftyp" && firstType !== "moov" && firstType !== "free" && firstType !== "wide" && firstType !== "mdat") return null;

      // Localiza o box "moov" saltando "mdat" sem ler seus bytes.
      let pos = 0;
      let moovPos = -1, moovSize = 0;
      let guard = 0;
      while (pos + 8 <= file.size && guard++ < 128) {
        const hdrBuf = new Uint8Array(await file.slice(pos, Math.min(file.size, pos + 16)).arrayBuffer());
        if (hdrBuf.length < 8) break;
        const dv = new DataView(hdrBuf.buffer, hdrBuf.byteOffset, hdrBuf.byteLength);
        let size = dv.getUint32(0);
        const type = fourccAt(hdrBuf, 4);
        let hdrLen = 8;
        if (size === 1) {
          if (hdrBuf.length < 16) break;
          size = Number(dv.getBigUint64(8));
          hdrLen = 16;
        } else if (size === 0) {
          size = file.size - pos;
        }
        if (size < hdrLen || pos + size > file.size) break;
        if (type === "moov") { moovPos = pos; moovSize = size; break; }
        pos += size;
      }
      if (moovPos < 0 || moovSize <= 8 || moovSize > 48 * 1024 * 1024) return null;

      const moovBytes = new Uint8Array(await file.slice(moovPos, moovPos + moovSize).arrayBuffer());
      const moovDv = new DataView(moovBytes.buffer, moovBytes.byteOffset, moovBytes.byteLength);
      const moovBox = iterBoxes(moovBytes, 0, moovBytes.length)[0];
      if (!moovBox) return null;

      for (const trak of iterBoxes(moovBytes, moovBox.dataStart, moovBox.end)) {
        if (trak.type !== "trak") continue;
        const mdia = iterBoxes(moovBytes, trak.dataStart, trak.end).find((b) => b.type === "mdia");
        if (!mdia) continue;
        const mdiaKids = iterBoxes(moovBytes, mdia.dataStart, mdia.end);
        const hdlr = mdiaKids.find((b) => b.type === "hdlr");
        if (!hdlr || hdlr.dataStart + 12 > hdlr.end) continue;
        if (fourccAt(moovBytes, hdlr.dataStart + 8) !== "soun") continue;

        const mdhd = mdiaKids.find((b) => b.type === "mdhd");
        const minf = mdiaKids.find((b) => b.type === "minf");
        if (!mdhd || !minf) continue;
        const mdhdVer = moovBytes[mdhd.dataStart];
        const timescale = mdhdVer === 1 ? moovDv.getUint32(mdhd.dataStart + 20) : moovDv.getUint32(mdhd.dataStart + 12);
        const rawDur = mdhdVer === 1 ? Number(moovDv.getBigUint64(mdhd.dataStart + 24)) : moovDv.getUint32(mdhd.dataStart + 16);
        if (!timescale) continue;

        const stbl = iterBoxes(moovBytes, minf.dataStart, minf.end).find((b) => b.type === "stbl");
        if (!stbl) continue;
        const stblKids = iterBoxes(moovBytes, stbl.dataStart, stbl.end);
        const stsd = stblKids.find((b) => b.type === "stsd");
        const stts = stblKids.find((b) => b.type === "stts");
        const stsc = stblKids.find((b) => b.type === "stsc");
        const stsz = stblKids.find((b) => b.type === "stsz");
        const stco = stblKids.find((b) => b.type === "stco") || stblKids.find((b) => b.type === "co64");
        if (!stsd || !stts || !stsc || !stsz || !stco) continue;

        // Parse stsd (codec, canais, sampleRate, AudioSpecificConfig)
        const entry = iterBoxes(moovBytes, stsd.dataStart + 8, stsd.end)[0];
        if (!entry || entry.end - entry.start < 36) continue;
        const qtVer = moovDv.getUint16(entry.start + 16);
        const channels = moovDv.getUint16(entry.start + 24) || 2;
        const sampleRate = (moovDv.getUint32(entry.start + 32) >>> 16) || SAMPLE_RATE;
        const subOff = entry.start + (qtVer === 2 ? 72 : qtVer === 1 ? 52 : 36);
        let codec = null, description = null;
        if (entry.type === "mp4a") {
          const subs = iterBoxes(moovBytes, subOff, entry.end);
          let esds = subs.find((b) => b.type === "esds");
          if (!esds) {
            const wave = subs.find((b) => b.type === "wave");
            if (wave) esds = iterBoxes(moovBytes, wave.dataStart, wave.end).find((b) => b.type === "esds");
          }
          if (esds) {
            const parsed = parseEsds(moovBytes, esds.dataStart, esds.end);
            if (parsed.objectType === 0x40 && parsed.asc && parsed.asc.length >= 2) {
              let aot = parsed.asc[0] >> 3;
              if (aot === 31) aot = 32 + (((parsed.asc[0] & 7) << 3) | (parsed.asc[1] >> 5));
              codec = "mp4a.40." + aot;
              description = parsed.asc;
            } else if (parsed.objectType === 0x69 || parsed.objectType === 0x6b) {
              codec = "mp3";
            }
          }
        } else if (entry.type === "Opus") {
          codec = "opus";
        } else if (entry.type === ".mp3") {
          codec = "mp3";
        }
        if (!codec) continue;

        // Parse stts
        const sttsCount = moovDv.getUint32(stts.dataStart + 4);
        const sttsEntries = [];
        let totalTicks = 0, totalSamplesFromStts = 0;
        for (let i = 0; i < sttsCount; i++) {
          const o = stts.dataStart + 8 + i * 8;
          if (o + 8 > stts.end) break;
          const count = moovDv.getUint32(o);
          const delta = moovDv.getUint32(o + 4);
          sttsEntries.push({ count, delta });
          totalTicks += count * delta;
          totalSamplesFromStts += count;
        }

        // Parse stsz
        const fixedSize = moovDv.getUint32(stsz.dataStart + 4);
        const sampleCount = moovDv.getUint32(stsz.dataStart + 8);
        if (!sampleCount) continue;
        let sizes = null;
        if (fixedSize === 0) {
          sizes = new Uint32Array(sampleCount);
          for (let i = 0; i < sampleCount; i++) {
            const o = stsz.dataStart + 12 + i * 4;
            if (o + 4 > stsz.end) break;
            sizes[i] = moovDv.getUint32(o);
          }
        }

        // Parse stco / co64
        const chunkCount = moovDv.getUint32(stco.dataStart + 4);
        const chunkOffsets = new Float64Array(chunkCount);
        const is64 = stco.type === "co64";
        for (let i = 0; i < chunkCount; i++) {
          const o = stco.dataStart + 8 + i * (is64 ? 8 : 4);
          if (o + (is64 ? 8 : 4) > stco.end) break;
          chunkOffsets[i] = is64 ? Number(moovDv.getBigUint64(o)) : moovDv.getUint32(o);
        }

        // Parse stsc
        const stscCount = moovDv.getUint32(stsc.dataStart + 4);
        const stscEntries = [];
        for (let i = 0; i < stscCount; i++) {
          const o = stsc.dataStart + 8 + i * 12;
          if (o + 12 > stsc.end) break;
          stscEntries.push({
            firstChunk: moovDv.getUint32(o),
            samplesPerChunk: moovDv.getUint32(o + 4),
          });
        }

        const duration = (totalTicks || rawDur) / timescale;
        return {
          codec, description, channels, sampleRate: codec === "opus" ? SAMPLE_RATE : sampleRate,
          timescale, duration, sampleCount: Math.min(sampleCount, totalSamplesFromStts || sampleCount),
          sttsEntries, stscEntries, fixedSize, sizes, chunkOffsets,
        };
      }
      return null;
    })();
    mp4AudioCache.set(file, p);
    return p;
  }

  function mp4SamplesInRange(idx, tStart, tEnd) {
    const startTick = Math.max(0, Math.floor(tStart * idx.timescale));
    const endTick = Math.ceil(tEnd * idx.timescale);
    let sIdx = 0, tick = 0;
    let firstSample = -1, lastSample = -1;
    const sampleTimes = [];
    for (const e of idx.sttsEntries) {
      const blockEndTick = tick + e.count * e.delta;
      if (blockEndTick > startTick && tick <= endTick) {
        const localStart = tick >= startTick ? 0 : Math.floor((startTick - tick) / Math.max(1, e.delta));
        const localEnd = Math.min(e.count - 1, Math.ceil((endTick - tick) / Math.max(1, e.delta)));
        for (let k = localStart; k <= localEnd; k++) {
          const i = sIdx + k;
          if (i >= idx.sampleCount) break;
          if (firstSample < 0) firstSample = i;
          lastSample = i;
          sampleTimes.push({ index: i, tick: tick + k * e.delta, delta: e.delta });
        }
      }
      tick = blockEndTick;
      sIdx += e.count;
      if (tick > endTick || sIdx >= idx.sampleCount) break;
    }
    if (firstSample < 0) return [];

    // Mapeia cada amostra [firstSample..lastSample] ao offset exato em bytes no arquivo.
    const out = [];
    let curSample = 0;
    let targetPtr = 0;
    for (let r = 0; r < idx.stscEntries.length && targetPtr < sampleTimes.length; r++) {
      const firstChunk = idx.stscEntries[r].firstChunk - 1;
      const nextFirstChunk = r + 1 < idx.stscEntries.length ? idx.stscEntries[r + 1].firstChunk - 1 : idx.chunkOffsets.length;
      const spc = idx.stscEntries[r].samplesPerChunk;
      const runSamples = (nextFirstChunk - firstChunk) * spc;
      if (curSample + runSamples <= firstSample) {
        curSample += runSamples;
        continue;
      }
      const skipChunks = curSample < firstSample ? Math.floor((firstSample - curSample) / spc) : 0;
      curSample += skipChunks * spc;
      for (let c = firstChunk + skipChunks; c < nextFirstChunk && targetPtr < sampleTimes.length; c++) {
        let byteOff = idx.chunkOffsets[c];
        for (let j = 0; j < spc && targetPtr < sampleTimes.length; j++, curSample++) {
          const sz = idx.fixedSize || idx.sizes[curSample];
          if (curSample === sampleTimes[targetPtr].index) {
            out.push({
              offset: byteOff,
              size: sz,
              tsUs: Math.round((sampleTimes[targetPtr].tick / idx.timescale) * 1e6),
              durUs: Math.round((sampleTimes[targetPtr].delta / idx.timescale) * 1e6),
            });
            targetPtr++;
          }
          byteOff += sz;
        }
      }
    }
    return out;
  }

  function audioDataToMonoFloat32(ad) {
    const frames = ad.numberOfFrames;
    const chs = ad.numberOfChannels;
    const fmt = ad.format || "f32-planar";
    const mono = new Float32Array(frames);
    const isPlanar = fmt.endsWith("-planar");
    const scale = fmt.startsWith("s16") ? 1 / 32768 : fmt.startsWith("s32") ? 1 / 2147483648 : fmt.startsWith("u8") ? 1 / 128 : 1;
    const makeArr = (len) => fmt.startsWith("s16") ? new Int16Array(len) : fmt.startsWith("s32") ? new Int32Array(len) : fmt.startsWith("u8") ? new Uint8Array(len) : new Float32Array(len);
    const isU8 = fmt.startsWith("u8");

    if (isPlanar) {
      const tmp = makeArr(frames);
      for (let c = 0; c < chs; c++) {
        ad.copyTo(tmp, { planeIndex: c });
        for (let i = 0; i < frames; i++) mono[i] += (isU8 ? tmp[i] - 128 : tmp[i]) * scale;
      }
    } else {
      const tmp = makeArr(frames * chs);
      ad.copyTo(tmp, { planeIndex: 0 });
      for (let i = 0; i < frames; i++) {
        let sum = 0;
        for (let c = 0; c < chs; c++) {
          const v = tmp[i * chs + c];
          sum += (isU8 ? v - 128 : v) * scale;
        }
        mono[i] = sum;
      }
    }
    if (chs > 1) {
      const inv = 1 / chs;
      for (let i = 0; i < frames; i++) mono[i] *= inv;
    }
    return mono;
  }

  async function decodeMp4SampleRange(file, idx, samples) {
    if (!samples.length || typeof AudioDecoder === "undefined") return null;
    const cfg = { codec: idx.codec, sampleRate: idx.sampleRate, numberOfChannels: idx.channels };
    if (idx.description) cfg.description = idx.description;
    const sup = await AudioDecoder.isConfigSupported(cfg).catch(() => ({ supported: false }));
    if (!sup || !sup.supported) return null;

    // Agrupa leituras próximas (até 64 KB de intervalo) em poucas chamadas file.slice().
    const ranges = [];
    for (const s of samples) {
      const last = ranges[ranges.length - 1];
      if (last && s.offset >= last.start && s.offset <= last.end + 65536) {
        last.end = Math.max(last.end, s.offset + s.size);
        last.items.push(s);
      } else {
        ranges.push({ start: s.offset, end: s.offset + s.size, items: [s] });
      }
    }

    const decodedChunks = [];
    let decErr = null;
    let outRate = idx.sampleRate;
    const dec = new AudioDecoder({
      output: (ad) => {
        try {
          outRate = ad.sampleRate || outRate;
          decodedChunks.push({ tsUs: ad.timestamp, pcm: audioDataToMonoFloat32(ad) });
        } finally {
          ad.close();
        }
      },
      error: (e) => { decErr = e; },
    });
    dec.configure(cfg);
    for (const r of ranges) {
      const buf = new Uint8Array(await file.slice(r.start, r.end).arrayBuffer());
      for (const s of r.items) {
        const rel = s.offset - r.start;
        dec.decode(new EncodedAudioChunk({
          type: "key",
          timestamp: s.tsUs,
          duration: s.durUs,
          data: buf.subarray(rel, rel + s.size),
        }));
      }
    }
    await dec.flush();
    dec.close();
    if (decErr || !decodedChunks.length) return null;
    return { decodedChunks, sampleRate: outRate };
  }

  async function extractAudioMp4Partial(file, start, dur, fadeMs = 0) {
    const idx = await parseMp4AudioIndex(file);
    if (!idx) return null;
    if (idx.duration < start + 0.05) throw new Error(`O áudio dura ${idx.duration.toFixed(2)} s e o trecho começa em ${start.toFixed(2)} s`);
    const preRoll = 0.15;
    const samples = mp4SamplesInRange(idx, Math.max(0, start - preRoll), start + dur + 0.15);
    const res = await decodeMp4SampleRange(file, idx, samples);
    if (!res) return null;

    const { decodedChunks, sampleRate } = res;
    const totalLen = decodedChunks.reduce((a, c) => a + c.pcm.length, 0);
    const joined = new Float32Array(totalLen);
    let off = 0;
    for (const c of decodedChunks) { joined.set(c.pcm, off); off += c.pcm.length; }

    // Cria AudioBuffer somente para o pequeno trecho extraído e reamostra para 48 kHz mono.
    const firstSec = decodedChunks[0].tsUs / 1e6;
    const trimOffset = Math.max(0, start - firstSec);
    const outLen = Math.max(1, Math.round(dur * SAMPLE_RATE));
    const octx = new OfflineAudioContext(1, outLen, SAMPLE_RATE);
    const abuf = octx.createBuffer(1, joined.length, sampleRate);
    abuf.getChannelData(0).set(joined);
    const src = octx.createBufferSource();
    src.buffer = abuf;
    src.connect(octx.destination);
    src.start(0, trimOffset, dur);
    const rendered = await octx.startRendering();
    const pcm = rendered.getChannelData(0);
    if (fadeMs > 0) {
      const f = Math.min(Math.floor(pcm.length / 2), Math.round((fadeMs / 1000) * SAMPLE_RATE));
      for (let i = 0; i < f; i++) { const g = i / f; pcm[i] *= g; pcm[pcm.length - 1 - i] *= g; }
    }
    let peak = 0, sumsq = 0;
    for (let i = 0; i < pcm.length; i++) { const a = Math.abs(pcm[i]); if (a > peak) peak = a; sumsq += pcm[i] * pcm[i]; }
    const rms = Math.sqrt(sumsq / pcm.length);
    log("info", "audio:pcm-parcial", { codec: idx.codec, canalesOriginales: idx.channels, rateOriginal: sampleRate, duracionAudio: idx.duration, muestras: pcm.length, pico: +peak.toFixed(4), rms: +rms.toFixed(4) });
    if (peak < 0.0005) log("warn", "audio:silencio", "O trecho escolhido parece não ter som");
    return pcm;
  }

  // Para vídeos MP4/MOV muito grandes (> 40 MB) usados na seção de Áudio: gera forma de onda
  // por amostragem parcial de blocos sem carregar o arquivo inteiro na RAM.
  async function probeAudioMp4Partial(file, buckets = 160) {
    const idx = await parseMp4AudioIndex(file);
    if (!idx || !idx.duration) return null;
    const peaks = new Float32Array(buckets);
    let max = 0;
    const step = idx.duration / buckets;
    const win = Math.min(0.08, step * 0.5);
    const picks = [];
    for (let b = 0; b < buckets; b++) {
      const t = b * step;
      const s = mp4SamplesInRange(idx, t, t + win);
      if (s.length) picks.push({ b, s: s.slice(0, 3) });
    }
    const flatSamples = picks.flatMap((p) => p.s);
    const res = await decodeMp4SampleRange(file, idx, flatSamples);
    if (!res) return null;
    for (const c of res.decodedChunks) {
      const b = Math.min(buckets - 1, Math.max(0, Math.floor((c.tsUs / 1e6 / idx.duration) * buckets)));
      let p = peaks[b];
      for (let i = 0; i < c.pcm.length; i += 4) { const a = Math.abs(c.pcm[i]); if (a > p) p = a; }
      peaks[b] = p;
      if (p > max) max = p;
    }
    return { duration: idx.duration, channels: idx.channels, peaks, peakMax: max, partial: true };
  }

  // O áudio decodificado completo fica em cache apenas para arquivos menores; pode ser liberado ao trocar de arquivo.
  const audioCache = new WeakMap();
  function releaseAudioCache(file) {
    if (file) audioCache.delete(file);
  }

  function decodeAudioFile(file) {
    if (!audioCache.has(file)) {
      const p = (async () => {
        const buf = await file.arrayBuffer();
        try {
          const dctx = new OfflineAudioContext(1, SAMPLE_RATE, SAMPLE_RATE);
          return await dctx.decodeAudioData(buf);
        } catch (e) {
          const err = new Error("Não foi possível ler o áudio. O arquivo possui som? (" + (e && e.message ? e.message : e) + ")");
          err.cause = e;
          throw err;
        }
      })();
      p.catch(() => audioCache.delete(file));
      audioCache.set(file, p);
    }
    return audioCache.get(file);
  }

  // Duração e forma de onda (picos por trecho) de um arquivo de áudio ou vídeo.
  async function probeAudio(file, buckets = 1200) {
    if (file && file.size > 40 * 1024 * 1024) {
      try {
        const partial = await probeAudioMp4Partial(file);
        if (partial) return partial;
      } catch (e) { log("warn", "audio:probe-parcial-fallo", e); }
    }
    const d = await decodeAudioFile(file);
    const chans = Array.from({ length: d.numberOfChannels }, (_, c) => d.getChannelData(c));
    const per = Math.max(1, Math.floor(d.length / buckets));
    const peaks = new Float32Array(Math.ceil(d.length / per));
    let max = 0;
    for (let b = 0; b < peaks.length; b++) {
      let p = 0;
      const end = Math.min(d.length, (b + 1) * per);
      for (const ch of chans) for (let i = b * per; i < end; i += 4) { const a = Math.abs(ch[i]); if (a > p) p = a; }
      peaks[b] = p;
      if (p > max) max = p;
    }
    return { duration: d.duration, channels: d.numberOfChannels, peaks, peakMax: max };
  }

  async function extractAudio(file, start, dur, fadeMs = 0) {
    // Em arquivos grandes (ou quando ainda não está decodificado em cache), tenta extração parcial MP4 primeiro.
    if (!audioCache.has(file) && file && file.size >= MP4_PARTIAL_MIN_BYTES) {
      try {
        const partialPcm = await extractAudioMp4Partial(file, start, dur, fadeMs);
        if (partialPcm) return partialPcm;
      } catch (e) {
        if (e && e.message && e.message.startsWith("O áudio dura")) throw e;
        log("warn", "audio:parcial-fallo", e);
      }
    }
    const decoded = await decodeAudioFile(file);
    if (decoded.duration < start + 0.05) throw new Error(`O áudio dura ${decoded.duration.toFixed(2)} s e o trecho começa em ${start.toFixed(2)} s`);
    const len = Math.max(1, Math.round(dur * SAMPLE_RATE));
    const octx = new OfflineAudioContext(1, len, SAMPLE_RATE);
    const src = octx.createBufferSource();
    src.buffer = decoded;
    src.connect(octx.destination); // mistura para mono
    src.start(0, start, dur);
    const rendered = await octx.startRendering();
    const pcm = rendered.getChannelData(0);
    // Suavização muito curta nas bordas para evitar estalos no corte.
    if (fadeMs > 0) {
      const f = Math.min(Math.floor(pcm.length / 2), Math.round((fadeMs / 1000) * SAMPLE_RATE));
      for (let i = 0; i < f; i++) { const g = i / f; pcm[i] *= g; pcm[pcm.length - 1 - i] *= g; }
    }
    let peak = 0, sumsq = 0;
    for (let i = 0; i < pcm.length; i++) { const a = Math.abs(pcm[i]); if (a > peak) peak = a; sumsq += pcm[i] * pcm[i]; }
    const rms = Math.sqrt(sumsq / pcm.length);
    log("info", "audio:pcm", { canalesOriginales: decoded.numberOfChannels, rateOriginal: decoded.sampleRate, duracionAudio: decoded.duration, muestras: pcm.length, pico: +peak.toFixed(4), rms: +rms.toFixed(4) });
    if (peak < 0.0005) log("warn", "audio:silencio", "O trecho escolhido parece não ter som");
    return pcm;
  }

  async function encodeOpus(pcm, bitrate = 32000) {
    if (typeof AudioEncoder === "undefined") throw new Error("Este navegador não possui WebCodecs (AudioEncoder). Use Chrome ou Edge atualizado.");
    const base = { codec: "opus", sampleRate: SAMPLE_RATE, numberOfChannels: 1, bitrate };
    const candidates = [
      { ...base, bitrateMode: "variable", opus: { frameDuration: 20000, complexity: 10, application: "voip", signal: "voice" } },
      { ...base, bitrateMode: "variable", opus: { frameDuration: 20000 } },
      base,
    ];
    let config = null;
    for (const c of candidates) {
      try { if ((await AudioEncoder.isConfigSupported(c)).supported) { config = c; break; } } catch (e) { /* tentar próxima */ }
    }
    if (!config) throw new Error("Este navegador não consegue codificar Opus com WebCodecs");
    const packets = [];
    let description = null;
    let encError = null;
    const enc = new AudioEncoder({
      output: (chunkOut, meta) => {
        const b = new Uint8Array(chunkOut.byteLength);
        chunkOut.copyTo(b);
        packets.push(b);
        if (!description && meta && meta.decoderConfig && meta.decoderConfig.description) {
          const d = meta.decoderConfig.description;
          description = d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
        }
      },
      error: (e) => { encError = e; },
    });
    enc.configure(config);
    const BLOCK = 960 * 50;
    for (let i = 0; i < pcm.length; i += BLOCK) {
      const n = Math.min(BLOCK, pcm.length - i);
      const data = new Float32Array(pcm.subarray(i, i + n));
      const ad = new AudioData({ format: "f32-planar", sampleRate: SAMPLE_RATE, numberOfFrames: n, numberOfChannels: 1, timestamp: Math.round((i / SAMPLE_RATE) * 1e6), data });
      enc.encode(ad);
      ad.close();
    }
    await enc.flush();
    enc.close();
    if (encError) throw encError;
    let preSkip = 312;
    if (description && description.length >= 12 && String.fromCharCode(...description.subarray(0, 8)) === "OpusHead") {
      preSkip = description[10] | (description[11] << 8);
    }
    return { packets, preSkip, config };
  }

  // Ogg (RFC 3533) + encapsulado Opus (RFC 7845)
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let r = i << 24;
      for (let j = 0; j < 8; j++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
      t[i] = r >>> 0;
    }
    return t;
  })();
  function oggCrc(bytes) {
    let c = 0;
    for (let i = 0; i < bytes.length; i++) c = ((c << 8) ^ CRC_TABLE[((c >>> 24) ^ bytes[i]) & 0xff]) >>> 0;
    return c >>> 0;
  }
  function oggPage(headerType, granule, serial, seq, packetList) {
    const lacing = [];
    for (const p of packetList) {
      let len = p.length;
      while (len >= 255) { lacing.push(255); len -= 255; }
      lacing.push(len);
    }
    if (lacing.length > 255) throw new Error("Página Ogg com segmentos em excesso");
    const dataLen = packetList.reduce((a, p) => a + p.length, 0);
    const page = new Uint8Array(27 + lacing.length + dataLen);
    const dv = new DataView(page.buffer);
    page.set(te.encode("OggS"), 0);
    page[4] = 0;
    page[5] = headerType;
    dv.setBigInt64(6, BigInt(granule), true);
    dv.setUint32(14, serial, true);
    dv.setUint32(18, seq, true);
    dv.setUint32(22, 0, true);
    page[26] = lacing.length;
    page.set(lacing, 27);
    let o = 27 + lacing.length;
    for (const p of packetList) { page.set(p, o); o += p.length; }
    dv.setUint32(22, oggCrc(page), true);
    return page;
  }
  function buildOggOpus(packets, preSkip, totalSamples) {
    const serial = (Math.random() * 0xffffffff) >>> 0;
    const head = new Uint8Array(19);
    head.set(te.encode("OpusHead"), 0);
    head[8] = 1; head[9] = 1;
    new DataView(head.buffer).setUint16(10, preSkip, true);
    new DataView(head.buffer).setUint32(12, SAMPLE_RATE, true);
    const vendor = te.encode("WAAudioStickers");
    const tags = new Uint8Array(8 + 4 + vendor.length + 4);
    tags.set(te.encode("OpusTags"), 0);
    new DataView(tags.buffer).setUint32(8, vendor.length, true);
    tags.set(vendor, 12);
    const pages = [oggPage(0x02, 0, serial, 0, [head]), oggPage(0x00, 0, serial, 1, [tags])];
    const finalGranule = preSkip + totalSamples;
    const PER_PAGE = 50; // ~1 s por página con cuadros de 20 ms
    let seq = 2;
    for (let i = 0; i < packets.length; i += PER_PAGE) {
      const group = packets.slice(i, i + PER_PAGE);
      const last = i + PER_PAGE >= packets.length;
      const granule = last ? finalGranule : Math.min(finalGranule, preSkip + (i + group.length) * 960);
      pages.push(oggPage(last ? 0x04 : 0x00, granule, serial, seq++, group));
    }
    return concat(pages);
  }

  async function sha256b64(bytes) {
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    let s = "";
    for (const b of h) s += String.fromCharCode(b);
    return btoa(s);
  }

  async function verifyOgg(bytes) {
    try {
      const ctx = new OfflineAudioContext(1, SAMPLE_RATE, SAMPLE_RATE);
      const buf = await ctx.decodeAudioData(bytes.slice().buffer);
      return { ok: true, duracion: +buf.duration.toFixed(3) };
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  }

  // ---------------------------------------------------------------- metadatos del sticker
  // WhatsApp muestra el nombre del paquete y el autor bajo el sticker. Los stickers con el mismo
  // paquete y autor comparten identificador (se calcula a partir de ambos) para agruparse.
  async function packIdFor(packName, publisher) {
    if (!packName && !publisher) return crypto.randomUUID();
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", te.encode("stickers-con-sonido|" + packName + "|" + publisher)));
    const x = Array.from(h.subarray(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
    return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
  }
  async function stickerMeta({ packName = "", publisher = "", soundSha }) {
    packName = String(packName || "").trim().slice(0, 128);
    publisher = String(publisher || "").trim().slice(0, 128);
    const meta = { "sticker-pack-id": await packIdFor(packName, publisher) };
    if (packName) meta["sticker-pack-name"] = packName;
    if (publisher) meta["sticker-pack-publisher"] = publisher;
    meta.emojis = ["🔊"];
    meta["sound-sha256"] = soundSha;
    return meta;
  }
  // Cambia los metadatos (EXIF) de un sticker ya creado sin volver a codificarlo.
  async function retagWebp(blob, { packName, publisher, soundSha }) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const chunks = readChunks(bytes).filter((c) => c.fourcc !== "EXIF");
    const vp8x = chunks.find((c) => c.fourcc === "VP8X");
    if (vp8x) { const d = new Uint8Array(vp8x.data); d[0] |= 0x08; vp8x.data = d; }
    const meta = await stickerMeta({ packName, publisher, soundSha });
    const body = concat([te.encode("WEBP")].concat(chunks.map((c) => chunk(c.fourcc, c.data)), [chunk("EXIF", exifWhatsApp(meta))]));
    const riff = new Uint8Array(8);
    riff.set(te.encode("RIFF"), 0);
    new DataView(riff.buffer).setUint32(4, body.length, true);
    return new Blob([concat([riff, body])], { type: "image/webp" });
  }

  // ---------------------------------------------------------------- API pública
  // Paso 1: captura el tramo una sola vez y estima cuánto pesaría cada combinación de
  // resolución y fps. Los cuadros quedan en memoria para crear el sticker sin recapturar.
  //
  // Fuentes:
  // - visual: { kind: "video" | "gif" | "image", file, start, dur }  (un GIF se usa completo: start 0)
  // - audio:  { file, start, dur }  (puede ser otro archivo; por defecto, el mismo video y tramo)
  // - fit, cuando la imagen y el audio duran distinto:
  //   "repetir"       el sticker dura lo que el audio y la animación se repite;
  //   "congelar"      el sticker dura lo que el audio y queda en el último cuadro;
  //   "independiente" cada uno conserva su duración (WhatsApp no exige que coincidan).
  // Si la animación es más larga que el audio, con "repetir"/"congelar" se corta al largo del audio.
  // Una imagen fija siempre dura lo que el audio.
  async function analyze({ file, start = 0, duration, mode = "ajustar", visual, audio, fit = "repetir", onProgress, signal }) {
    if (!visual) visual = { kind: "video", file, start, dur: duration };
    if (!audio) audio = { file: visual.file, start: visual.start, dur: visual.dur };
    const prog = onProgress || (() => {});
    const t0 = performance.now();
    const vDur = visual.kind === "image" ? audio.dur : visual.dur;
    const dur = visual.kind === "image" || fit !== "independiente" ? audio.dur : vDur; // duración del sticker
    const capDur = Math.min(vDur, dur);                                                // lo que se captura
    const base = { file: visual.file, start: visual.start || 0, visual, audio, fit, dur, vDur, mode };

    if (visual.kind === "image") {
      // Un solo cuadro que dura todo el audio: no hay combinaciones de fps que elegir.
      log("info", "analizar:parametros", { tipo: "imagen", archivo: visual.file.name, bytes: visual.file.size, duracionAudio: audio.dur, modo: mode });
      prog("Lendo imagem…", 0.3);
      const f = await captureImage(visual.file, SIDE, mode);
      const cells = SIDES.map((side) => ({ side, fps: 1, estado: "ok", score: side }));
      const an = { ...base, frames: [f], captureFps: 1, captureSide: SIDE, distinct: { 1: 1 }, cells, auto: cells[0], ms: Math.round(performance.now() - t0) };
      prog("Imagem pronta", 1);
      return an;
    }

    const captureFps = captureFpsFor(dur);
    const slots = Math.ceil(capDur * captureFps);
    const captureSide = Math.max(64, Math.min(SIDE, Math.floor(Math.sqrt(CAPTURE_MEM_BYTES / (4 * slots)))));
    log("info", "analizar:parametros", {
      tipo: visual.kind, archivo: visual.file.name, bytes: visual.file.size, inicio: visual.start || 0, duracionImagen: vDur,
      audioAparte: audio.file !== visual.file, duracionAudio: audio.dur, ajuste: fit, duracionSticker: dur, modo: mode, captureFps, captureSide,
    });
    const capProg = (t, f) => prog(t, f * 0.8);
    const captured = visual.kind === "gif"
      ? await captureAnimation(visual.file, capDur, captureFps, captureSide, mode, capProg, signal)
      : await captureFrames(visual.file, visual.start || 0, capDur, captureFps, captureSide, mode, capProg, signal);
    const frames = fitTimeline(captured, capDur, dur, captureFps, fit);
    try {
      const sides = SIDES.filter((x) => x <= captureSide);
      const fpsList = FPS_LIST.filter((x) => x <= captureFps);
      // Cuadros distintos para cada fps (los repetidos se fusionan y casi no pesan).
      const distinct = {};
      for (const f of fpsList) {
        const p = plan(frames.length, dur, f, captureFps);
        let d = 0;
        for (let k = 0; k < p.length; k++) {
          const a = frames[p[k].idx], b = k ? frames[p[k - 1].idx] : null;
          if (!b || (a !== b && !sameBytes(a.fp, b.fp))) d++;
        }
        distinct[f] = d;
      }
      // Amostra: até 16 quadros distintos distribuídos pelo trecho (deslocamento áureo evita
      // coincidir com ciclos periódicos do vídeo).
      const uniq = [];
      for (let i = 0; i < frames.length; i++) if (!i || (frames[i] !== frames[i - 1] && !sameBytes(frames[i].fp, frames[i - 1].fp))) uniq.push(frames[i]);
      const M = Math.min(16, uniq.length);
      const sample = Array.from({ length: M }, (_, i) => uniq[Math.min(uniq.length - 1, Math.floor(((i + ((i * 0.618) % 1)) * uniq.length) / M))]);
      const sampleBytes = {};
      const overhead = 32; // cabeçalho ANMF + chunk
      const minDistinct = Math.min(...fpsList.map((f) => distinct[f]));
      const sidesAsc = [...sides].reverse(); // menor -> maior para poda antecipada
      let done = 0;
      let prunedAbove = false;
      for (const side of sidesAsc) {
        if (prunedAbove) { done++; continue; }
        const canvas = new OffscreenCanvas(side, side);
        const ctx = canvas.getContext("2d");
        const measureQ = async (q) => {
          let sum = 0;
          for (const f of sample) { checkAbort(signal); sum += (await encodeStaticFrame(f.bmp, q, canvas, ctx)).payload.length; }
          return sum / sample.length;
        };
        sampleBytes[side] = {};
        const avgMin = await measureQ(Q_MIN);
        sampleBytes[side][Q_MIN] = avgMin;
        // Se nem na menor taxa de quadros e qualidade mínima cabe em 1 MB, resoluções maiores também não caberão.
        if ((avgMin + overhead) * minDistinct + 400 > SAFE_BYTES) {
          sampleBytes[side][Q_BY_SIDE[side]] = avgMin * 2.2;
          prunedAbove = true;
          done++;
          prog("Calculando opções…", 0.8 + (0.2 * done) / sidesAsc.length);
          await yieldMain();
          continue;
        }
        const qNorm = Q_BY_SIDE[side];
        const avgNorm = qNorm === Q_MIN ? avgMin : await measureQ(qNorm);
        sampleBytes[side][qNorm] = avgNorm;
        // Só mede a qualidade intermediária (0.35) se alguma célula nesta resolução cair em "baja".
        const needsMid = qNorm > 0.35 && fpsList.some((f) => {
          const n = distinct[f];
          return (avgNorm + overhead) * n + 400 > SAFE_BYTES && (avgMin + overhead) * n + 400 <= SAFE_BYTES;
        });
        if (needsMid) sampleBytes[side][0.35] = await measureQ(0.35);
        prog("Calculando opções…", 0.8 + (0.2 * ++done) / sidesAsc.length);
        await yieldMain();
      }
      const cells = [];
      for (const side of SIDES) for (const fps of FPS_LIST) {
        if (side > captureSide || distinct[fps] == null) { cells.push({ side, fps, estado: "fuera" }); continue; }
        if (!sampleBytes[side]) {
          // Poda antecipada: resolução maior que a primeira que já estourou em Q_MIN.
          cells.push({ side, fps, est: MAX_STICKER_BYTES * 2, estMin: MAX_STICKER_BYTES + 1, estado: "no", score: score(side, fps) });
          continue;
        }
        const n = distinct[fps];
        const est = (sampleBytes[side][Q_BY_SIDE[side]] + overhead) * n + 400;
        const estMin = (sampleBytes[side][Q_MIN] + overhead) * n + 400;
        const estado = est <= SAFE_BYTES ? "ok" : estMin <= SAFE_BYTES ? "baja" : "no";
        cells.push({ side, fps, est: Math.round(est), estMin: Math.round(estMin), estado, score: score(side, fps) });
      }
      const pick = (st) => cells.filter((c) => c.estado === st).sort((x, y) => y.score - x.score)[0];
      const auto = pick("ok") || pick("baja") || null;
      const an = { ...base, frames, captureFps, captureSide, sampleBytes, distinct, cells, auto, ms: Math.round(performance.now() - t0) };
      log("info", "analizar:resultado", {
        ms: an.ms, captureFps, captureSide, distintos: distinct, muestra: M,
        auto: auto && { side: auto.side, fps: auto.fps, est: auto.est, estado: auto.estado },
        caben: cells.filter((c) => c.estado === "ok").length, conMenosCalidad: cells.filter((c) => c.estado === "baja").length,
      });
      prog("Opções prontas", 1);
      return an;
    } catch (e) {
      release({ frames });
      throw e;
    }
  }

  function release(an) {
    if (!an || !an.frames) return;
    for (const f of new Set(an.frames)) { try { f.bmp.close(); } catch (e) { /* ya cerrado */ } }
    an.frames = null;
  }

  // Paso 2: codifica el audio y el sticker con la combinación elegida.
  async function create(an, { side, fps, syncMs = 0, still = false, audio = null, onProgress, signal, packName = "", publisher = "" }) {
    if (!an || !an.frames) throw new Error("Calcule as opções do trecho primeiro");
    syncMs = Math.max(0, Math.min(1000, Math.round(+syncMs || 0)));
    still = !!still && an.visual.kind === "image";
    const prog = onProgress || (() => {});
    const t0 = performance.now();
    const { dur } = an;
    // O áudio pode mudar após a análise sem recalcular: em "independiente" não afeta os quadros.
    const A = audio || an.audio;
    if (an.visual.kind === "image" || an.fit !== "independiente") {
      if (Math.abs(A.dur - an.audio.dur) > 0.002) throw new Error("A duração do áudio mudou: recalcule as opções");
    }
    const cell = an.cells.find((c) => c.side === side && c.fps === fps);
    log("info", "crear:parametros", { side, fps, compensacionMs: syncMs, estatico: still, estimado: cell && cell.est, estado: cell && cell.estado });

    // Áudio: a taxa de bits diminui em trechos longos para não ultrapassar 1 MB (limite do WhatsApp).
    const bitrate = Math.max(12000, Math.min(32000, Math.floor((0.9 * MAX_AUDIO_BYTES * 8) / A.dur)));
    if ((bitrate / 8) * A.dur > 0.97 * MAX_AUDIO_BYTES) throw new Error(`Com ${Math.round(A.dur)} s o áudio passa de 1 MB (limite do WhatsApp). O máximo é cerca de ${Math.floor((0.9 * MAX_AUDIO_BYTES * 8) / 12000 / 60)} minutos.`);
    prog("Extraindo áudio…", 0);
    // Um áudio separado é cortado onde o usuário quiser: suaviza as bordas para evitar estalos.
    const pcm = await extractAudio(A.file, A.start, A.dur, A.file !== an.visual.file ? 8 : 0);
    checkAbort(signal);
    prog("Codificando áudio…", 0.05);
    const { packets, preSkip, config } = await encodeOpus(pcm, bitrate);
    const ogg = buildOggOpus(packets, preSkip, pcm.length);
    if (ogg.length > MAX_AUDIO_BYTES) throw new Error(`O áudio ficou com ${Math.round(ogg.length / 1000)} KB (máximo 1000 KB)`);
    const soundSha = await sha256b64(ogg);
    const oggCheck = await verifyOgg(ogg);
    log(oggCheck.ok ? "info" : "error", "audio:ogg", { bytes: ogg.length, paquetes: packets.length, preSkip, config, verificacion: oggCheck, soundSha256: soundSha });
    if (!oggCheck.ok) throw new Error("O áudio gerado não pode ser reproduzido: " + oggCheck.error);

    const exifMeta = await stickerMeta({ packName, publisher, soundSha });
    const w = await encodeWebp(an, side, fps, exifMeta, { onProgress: prog, signal, syncMs, still });
    const info = {
      tipo: an.visual.kind, ajuste: an.fit,
      duracion: dur, duracionAudio: A.dur, segundosAudio: Math.max(1, Math.round(A.dur)),
      fps: an.visual.kind === "image" ? null : w.fps, calidad: w.q, lado: w.side, cuadros: w.frames, isAnimated: !still,
      compensacionMs: syncMs, webpBytes: w.bytes.length, estimado: cell && cell.est,
      oggBytes: ogg.length, audioKbps: Math.round(bitrate / 1000), soundSha256: soundSha, paquete: exifMeta["sticker-pack-name"] || "", autor: exifMeta["sticker-pack-publisher"] || "",
      msTotal: Math.round(performance.now() - t0),
    };
    log("info", "crear:resultado", info);
    prog("Pronto", 1);
    return { webp: new Blob([w.bytes], { type: "image/webp" }), ogg: new Blob([ogg], { type: "audio/ogg; codecs=opus" }), info };
  }

  // Atalho (testes): analisar + escolher (automático ou fixo) + criar.
  async function convert({ file, start = 0, duration, mode = "ajustar", visual, audio, fit, still = false, syncMs = 0, side = "auto", fps = "auto", onProgress, signal }) {
    const an = await analyze({ file, start, duration, mode, visual, audio, fit, onProgress, signal });
    try {
      let c = an.auto;
      if (side !== "auto" || fps !== "auto") {
        const ok = an.cells.filter((x) => (side === "auto" || x.side === +side) && (fps === "auto" || x.fps === +fps) && x.estado !== "no" && x.estado !== "fuera");
        c = ok.sort((x, y) => y.score - x.score)[0];
      }
      if (!c) throw new Error("Nenhuma combinação cabe em menos de 1 MB para este trecho");
      const r = await create(an, { side: c.side, fps: c.fps, syncMs, still, onProgress, signal });
      r.analysis = { auto: an.auto, cells: an.cells, ms: an.ms, captureFps: an.captureFps, captureSide: an.captureSide };
      return r;
    } finally {
      release(an);
    }
  }

  // Comprobaciones del navegador para el diagnóstico.
  async function capabilities() {
    const out = { offscreenCanvas: typeof OffscreenCanvas !== "undefined", webCodecsAudio: typeof AudioEncoder !== "undefined" };
    try {
      const c = new OffscreenCanvas(4, 4);
      c.getContext("2d").fillRect(0, 0, 2, 2);
      const b = await c.convertToBlob({ type: "image/webp", quality: 0.5 });
      out.webpEncode = b.type;
    } catch (e) { out.webpEncode = "error: " + e.message; }
    if (out.webCodecsAudio) {
      try { out.opus = (await AudioEncoder.isConfigSupported({ codec: "opus", sampleRate: 48000, numberOfChannels: 1, bitrate: 32000 })).supported; } catch (e) { out.opus = "error: " + e.message; }
    }
    return out;
  }

  WAAS.convert = convert;
  WAAS.probeVideo = probeVideo;
  WAAS.probeAudio = probeAudio;
  WAAS.probeImage = probeImage;
  WAAS.probeAnimation = probeAnimation;
  WAAS.isAnimationFile = isAnimationFile;
  WAAS.capabilities = capabilities;
  WAAS.analyze = analyze;
  WAAS.retagWebp = retagWebp;
  WAAS.create = create;
  WAAS.release = release;
  WAAS.releaseAudioCache = releaseAudioCache;
  WAAS.limits = { SIDE, MAX_STICKER_BYTES, MAX_AUDIO_BYTES, SIDES, FPS_LIST };
  WAAS._internals = { buildOggOpus, buildAnimatedWebp, buildStillWebp, fitTimeline, exifWhatsApp, readChunks, plan, sha256b64, score, parseMp4AudioIndex, extractAudioMp4Partial, probeAudioMp4Partial };
})();
