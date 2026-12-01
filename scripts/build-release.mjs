#!/usr/bin/env node
// Script de validação e empacotamento de release (zero dependências externas).
// Uso:
//   node scripts/build-release.mjs          -> valida tudo e gera ZIP + SHA256 + notas em dist/
//   node scripts/build-release.mjs --check  -> executa apenas as validações (ideal para CI)

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const EXT_DIR = path.join(ROOT, "extension");
const DIST_DIR = path.join(ROOT, "dist");
const CHECK_ONLY = process.argv.includes("--check");

const IGNORED_NAMES = new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);

function walk(dir, base = dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_NAMES.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(full, base));
    } else if (entry.isFile()) {
      files.push({ full, rel: path.relative(base, full).split(path.sep).join("/") });
    }
  }
  return files.sort((a, b) => a.rel.localeCompare(b.rel));
}

// ------------------------------------------------------------ CRC32 + ZIP (UTF-8, DEFLATE)
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dosDateTime(date) {
  const year = Math.max(1980, date.getUTCFullYear());
  const dosTime = ((date.getUTCHours() & 0x1f) << 11) | ((date.getUTCMinutes() & 0x3f) << 5) | ((date.getUTCSeconds() >> 1) & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | (((date.getUTCMonth() + 1) & 0x0f) << 5) | (date.getUTCDate() & 0x1f);
  return { dosTime, dosDate };
}

function createZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  const fixedDate = new Date("2026-01-01T00:00:00Z"); // timestamp determinístico

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.rel, "utf8");
    const raw = fs.readFileSync(entry.full);
    const compressed = zlib.deflateRawSync(raw, { level: 9 });
    const useStore = compressed.length >= raw.length;
    const payload = useStore ? raw : compressed;
    const method = useStore ? 0 : 8;
    const crc = crc32(raw);
    const { dosTime, dosDate } = dosDateTime(fixedDate);
    const flags = 0x0800; // UTF-8

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, nameBuf, payload);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(flags, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuf);

    offset += local.length + nameBuf.length + payload.length;
  }

  const centralSize = centralParts.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

// ------------------------------------------------------------ validações pré-release
function assert(cond, msg) {
  if (!cond) {
    console.error(`[ERRO] ${msg}`);
    process.exit(1);
  }
}

function validateExtension() {
  const manifestPath = path.join(EXT_DIR, "manifest.json");
  assert(fs.existsSync(manifestPath), "extension/manifest.json não encontrado.");

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch (e) {
    assert(false, `manifest.json inválido: ${e.message}`);
  }

  assert(manifest.manifest_version === 3, "manifest_version deve ser 3.");
  assert(typeof manifest.name === "string" && manifest.name.trim().length > 0, "manifest.name ausente.");
  assert(/^\d+\.\d+\.\d+$/.test(manifest.version || ""), `manifest.version inválida: "${manifest.version}"`);

  // Sincronia de versão com logger.js
  const loggerPath = path.join(EXT_DIR, "src", "logger.js");
  const loggerSrc = fs.readFileSync(loggerPath, "utf8");
  const verMatch = loggerSrc.match(/WAAS\.VERSION\s*=\s*"([^"]+)"/);
  assert(verMatch && verMatch[1] === manifest.version,
    `Versão divergente: manifest.json="${manifest.version}" vs logger.js="${verMatch ? verMatch[1] : "não encontrada"}"`);

  // Verificar existência de todos os arquivos declarados no manifest
  const declared = new Set();
  for (const icon of Object.values(manifest.icons || {})) declared.add(icon);
  for (const icon of Object.values(manifest.action?.default_icon || {})) declared.add(icon);
  if (manifest.background?.service_worker) declared.add(manifest.background.service_worker);
  if (manifest.options_page) declared.add(manifest.options_page);
  for (const cs of manifest.content_scripts || []) {
    for (const js of cs.js || []) declared.add(js);
  }
  for (const war of manifest.web_accessible_resources || []) {
    for (const res of war.resources || []) declared.add(res);
  }
  for (const rel of declared) {
    assert(fs.existsSync(path.join(EXT_DIR, rel)), `Arquivo declarado no manifest não existe: extension/${rel}`);
  }

  const allFiles = walk(EXT_DIR);
  const urlRe = /https?:\/\/[^\s"'`)<>]+/g;
  const trustedTypesRe = /(\.innerHTML|\.outerHTML|\.insertAdjacentHTML|\bdocument\.write\s*\()/;

  for (const file of allFiles) {
    if (file.rel.endsWith(".js")) {
      // Verificação de sintaxe JS nativa do Node
      try {
        execFileSync(process.execPath, ["--check", file.full], { stdio: "pipe" });
      } catch (e) {
        assert(false, `Erro de sintaxe em extension/${file.rel}:\n${e.stderr?.toString() || e.message}`);
      }
    }

    if (file.rel.endsWith(".woff2")) {
      const header = fs.readFileSync(file.full).subarray(0, 4).toString("ascii");
      assert(header === "wOF2", `Fonte WOFF2 inválida em extension/${file.rel}`);
    }

    if (file.rel.endsWith(".js") || file.rel.endsWith(".html") || file.rel.endsWith(".json")) {
      const text = fs.readFileSync(file.full, "utf8");
      if (file.rel.endsWith(".js")) {
        assert(!trustedTypesRe.test(text), `Violação de Trusted Types (innerHTML/similar) em extension/${file.rel}`);
      }
      const urls = text.match(urlRe) || [];
      for (const u of urls) {
        const allowed = u.startsWith("https://web.whatsapp.com") || u.startsWith("http://www.w3.org/2000/svg");
        assert(allowed, `URL externa não autorizada encontrada em extension/${file.rel}: ${u}`);
      }
    }
  }

  console.log(`[OK] Validação concluída (${allFiles.length} arquivos, v${manifest.version}, Trusted Types e privacidade verificados).`);
  return { manifest, allFiles };
}

function extractChangelogSection(version) {
  const clPath = path.join(ROOT, "CHANGELOG.md");
  if (!fs.existsSync(clPath)) return "";
  const content = fs.readFileSync(clPath, "utf8").replace(/\r\n/g, "\n");
  const escaped = version.replace(/\./g, "\\.");
  const re = new RegExp(`(?:^|\\n)## \\[${escaped}\\][^\\n]*\\n([\\s\\S]*?)(?=\\n## \\[|$)`);
  const match = content.match(re);
  return match ? match[1].trim() : "";
}

function buildRelease() {
  const { manifest, allFiles } = validateExtension();
  if (CHECK_ONLY) return;

  fs.mkdirSync(DIST_DIR, { recursive: true });
  const zipName = `Figurinhas-com-Audio-v${manifest.version}-pt-BR.zip`;
  const zipPath = path.join(DIST_DIR, zipName);
  const shaPath = path.join(DIST_DIR, `${zipName}.sha256`);
  const notesPath = path.join(DIST_DIR, "RELEASE_NOTES.md");

  const zipBuf = createZip(allFiles);
  fs.writeFileSync(zipPath, zipBuf);

  const sha256 = crypto.createHash("sha256").update(zipBuf).digest("hex");
  fs.writeFileSync(shaPath, `${sha256}  ${zipName}\n`, "utf8");

  const section = extractChangelogSection(manifest.version);
  const kb = (zipBuf.length / 1024).toFixed(1);
  const notes = [
    `# Figurinhas com Áudio v${manifest.version} (pt-BR)`,
    "",
    section || "- Nova versão empacotada da extensão **Figurinhas com Áudio** em português do Brasil.",
    "",
    "## Instalação rápida",
    "",
    `1. Baixe \`${zipName}\` nos arquivos abaixo e extraia para uma pasta permanente.`,
    "2. Abra `chrome://extensions` (ou `edge://extensions` / `brave://extensions`) e ative o **Modo do desenvolvedor**.",
    "3. Clique em **Carregar sem compactação** e selecione a pasta extraída (onde está o arquivo `manifest.json`).",
    "4. Abra ou recarregue o [WhatsApp Web](https://web.whatsapp.com) e clique no ícone **Figurinhas com Áudio** na barra do navegador.",
    "",
    "## Verificação de integridade",
    "",
    `- **Arquivo:** \`${zipName}\` (${kb} KB · ${allFiles.length} arquivos)`,
    `- **SHA-256:** \`${sha256}\``,
    "",
  ].join("\n");
  fs.writeFileSync(notesPath, notes, "utf8");

  console.log(`[OK] Pacote gerado: dist/${zipName} (${kb} KB)`);
  console.log(`[OK] Checksum:      dist/${zipName}.sha256`);
  console.log(`[OK] Notas:         dist/RELEASE_NOTES.md`);
  console.log(`[SHA256] ${sha256}`);
}

buildRelease();
