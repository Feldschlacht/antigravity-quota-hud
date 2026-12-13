/**
 * Antigravity Quota HUD Mod - patcher.js
 * 
 * Safely injects hook.js into Antigravity's app.asar (dist/preload.js)
 * Usage:
 *   ELECTRON_RUN_AS_NODE=1 Antigravity.exe patcher.js [--restore] [--asar <path>]
 */
"use strict";

let fs;
try {
  fs = require("original-fs");
} catch (e) {
  fs = require("fs");
}
const path = require("path");
const crypto = require("crypto");
const os = require("os");

const VERSION = "1.0.4";
const START_MARKER = `// ==Antigravity Quota HUD Mod v${VERSION}==`;
const END_MARKER = `// ==/Antigravity Quota HUD Mod==`;
const HERE = __dirname;
const IS_MAC = process.platform === "darwin";

const DATA_DIR = IS_MAC
  ? path.join(os.homedir(), "Library", "Application Support", "antigravity-quota-hud")
  : path.join(process.env.LOCALAPPDATA || os.homedir(), "antigravity-quota-hud");

const BLOCK_SIZE = 4 * 1024 * 1024;

const args = process.argv.slice(2);
const restore = args.includes("--restore");
const asarArg = args.indexOf("--asar");

const installedAsar = IS_MAC
  ? path.join(os.homedir(), "Applications", "Antigravity.app", "Contents", "Resources", "app.asar")
  : path.join(process.env.LOCALAPPDATA || "", "Programs", "antigravity", "resources", "app.asar");

const defaultAsar = fs.existsSync(installedAsar)
  ? installedAsar
  : (IS_MAC
      ? path.join(path.dirname(process.execPath), "..", "Resources", "app.asar")
      : path.join(path.dirname(process.execPath), "resources", "app.asar"));

const asarPath = asarArg >= 0 ? args[asarArg + 1] : defaultAsar;

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.appendFileSync(path.join(DATA_DIR, "patch.log"), line + "\n");
  } catch (e) {}
  console.log(msg);
}

function readArchive(file) {
  const buf = fs.readFileSync(file);
  const headerSize = buf.readUInt32LE(4);
  const strLen = buf.readUInt32LE(12);
  const jsonStr = buf.toString("utf8", 16, 16 + strLen);
  const header = JSON.parse(jsonStr);
  const dataOffset = 8 + headerSize;
  const data = buf.subarray(dataOffset);
  return { header, data };
}

function extractFile(arc, relPath) {
  const parts = relPath.split("/");
  let node = arc.header;
  for (const part of parts) {
    if (!node.files || !node.files[part]) return null;
    node = node.files[part];
  }
  if (!node.size && node.size !== 0) return null;
  const off = Number(node.offset);
  return arc.data.subarray(off, off + node.size).toString("utf8");
}

function calculateIntegrity(buffer) {
  const blocks = [];
  for (let i = 0; i < buffer.length; i += BLOCK_SIZE) {
    const chunk = buffer.subarray(i, Math.min(i + BLOCK_SIZE, buffer.length));
    blocks.push(crypto.createHash("sha256").update(chunk).digest("hex"));
  }
  return {
    algorithm: "SHA256",
    hash: crypto.createHash("sha256").update(buffer).digest("hex"),
    blockSize: BLOCK_SIZE,
    blocks
  };
}

function stripHook(text) {
  const regex = new RegExp(`\\n?\\/\\/ ==Antigravity Quota HUD Mod v[\\s\\S]*?\\/\\/ ==\\/Antigravity Quota HUD Mod==\\n?`, "g");
  return text.replace(regex, "");
}

function buildArchive(arc, replacements) {
  const header = JSON.parse(JSON.stringify(arc.header));
  const chunks = [];
  let offset = 0;

  (function walk(node, prefix) {
    for (const name of Object.keys(node.files || {})) {
      const e = node.files[name];
      const p = prefix ? `${prefix}/${name}` : name;
      if (e.files) {
        walk(e, p);
        continue;
      }
      if (e.unpacked || e.link) continue;

      let body;
      if (p in replacements) {
        body = Buffer.from(replacements[p], "utf8");
        e.size = body.length;
        e.integrity = calculateIntegrity(body);
      } else {
        const off = Number(e.offset);
        body = arc.data.subarray(off, off + e.size);
      }
      e.offset = String(offset);
      chunks.push(body);
      offset += body.length;
    }
  })(header, "");

  const str = Buffer.from(JSON.stringify(header), "utf8");
  const pad = (4 - (str.length % 4)) % 4;
  const headerPickle = Buffer.alloc(8 + str.length + pad);
  headerPickle.writeUInt32LE(4 + str.length + pad, 0);
  headerPickle.writeUInt32LE(str.length, 4);
  str.copy(headerPickle, 8);

  const sizePickle = Buffer.alloc(8);
  sizePickle.writeUInt32LE(4, 0);
  sizePickle.writeUInt32LE(headerPickle.length, 4);

  return Buffer.concat([sizePickle, headerPickle, ...chunks]);
}

function main() {
  if (!fs.existsSync(asarPath)) {
    log(`[ERROR] asar not found at: ${asarPath}`);
    process.exit(1);
  }

  log(`Reading asar: ${asarPath}`);
  const arc = readArchive(asarPath);

  const preloadContent = extractFile(arc, "dist/preload.js");
  if (!preloadContent) {
    log("[ERROR] dist/preload.js not found in asar");
    process.exit(1);
  }

  if (restore) {
    log("Restoring: removing Quota HUD Mod...");
    if (!preloadContent.includes(START_MARKER)) {
      log("Quota HUD Mod is not installed. Nothing to restore.");
      process.exit(0);
    }
    const cleanPreload = stripHook(preloadContent);
    const newAsar = buildArchive(arc, { "dist/preload.js": cleanPreload });
    fs.writeFileSync(asarPath, newAsar);
    log("[SUCCESS] Quota HUD Mod removed successfully.");
    process.exit(0);
  }

  log("Applying Quota HUD Mod...");
  const hookFile = path.join(HERE, "hook.js");
  if (!fs.existsSync(hookFile)) {
    log(`[ERROR] hook.js not found at: ${hookFile}`);
    process.exit(1);
  }
  const hookContent = fs.readFileSync(hookFile, "utf8");

  let basePreload = stripHook(preloadContent);
  let newPreload;

  const JA_MARKER = "// Antigravity UI Japanese Localization Mod";
  const jaIdx = basePreload.indexOf(JA_MARKER);
  if (jaIdx !== -1) {
    log("Detected Japanese Mod. Inserting Quota HUD Mod before Japanese Mod...");
    newPreload = basePreload.slice(0, jaIdx) + hookContent + "\n\n" + basePreload.slice(jaIdx);
  } else {
    log("Appending Quota HUD Mod to preload.js...");
    newPreload = basePreload + "\n\n" + hookContent;
  }

  const newAsar = buildArchive(arc, { "dist/preload.js": newPreload });
  fs.writeFileSync(asarPath, newAsar);
  log("[SUCCESS] Quota HUD Mod applied successfully.");
}

try {
  main();
} catch (err) {
  log(`[FATAL] ${err.stack || err.message}`);
  process.exit(1);
}
