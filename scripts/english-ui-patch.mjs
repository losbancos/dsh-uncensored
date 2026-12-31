/**
 * Pure-Node idempotent UI & CLI localizer for DeepSeek Harness community plugins
 * (`dsh-purge-community` main panel + RedTeam Drill Console + CLI, and `dsh-inject`).
 *
 * Keeps internal/backend refusal-detection regexes intact while translating all
 * user-facing labels, menus, modals, errors, and CLI output to English.
 *
 * @module dsh-uncensored/english-ui
 */

import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PACKAGE_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const DEFAULT_MAP_PATH = join(PACKAGE_ROOT, "scripts", "i18n-en-map.json");

let cachedMap = null;
export function loadTranslationMap(mapPath = DEFAULT_MAP_PATH) {
  if (mapPath === DEFAULT_MAP_PATH && cachedMap) return cachedMap;
  const parsed = JSON.parse(readFileSync(mapPath, "utf8"));
  if (mapPath === DEFAULT_MAP_PATH) cachedMap = parsed;
  return parsed;
}

export function encodeUnicodeEscapes(str, upper = true) {
  let out = "";
  for (const ch of String(str)) {
    const code = ch.charCodeAt(0);
    if (code > 127) {
      const hex = code.toString(16).padStart(4, "0");
      out += `\\u${upper ? hex.toUpperCase() : hex.toLowerCase()}`;
    } else {
      out += ch;
    }
  }
  return out;
}

export function replaceVariants(text, zh, en) {
  const baseCandidates = [zh];
  if (zh.includes("·")) baseCandidates.push(zh.replaceAll("·", "\\xB7"));

  const expanded = new Set();
  for (const c of baseCandidates) {
    expanded.add(c);
    expanded.add(encodeUnicodeEscapes(c, true));
    expanded.add(encodeUnicodeEscapes(c, false));
  }
  if (zh.includes("·")) {
    for (const c of [encodeUnicodeEscapes(zh, true), encodeUnicodeEscapes(zh, false)]) {
      expanded.add(c.replaceAll("\\u00B7", "\\xB7").replaceAll("\\u00b7", "\\xB7"));
    }
  }

  let next = text;
  for (const pattern of expanded) {
    if (next.includes(pattern)) {
      next = next.split(pattern).join(en);
    }
  }
  return next;
}

function ensureBackup(srcPath, backupPath) {
  if (!existsSync(srcPath) || existsSync(backupPath)) return false;
  mkdirSync(dirname(backupPath), { recursive: true });
  copyFileSync(srcPath, backupPath);
  return true;
}

function restoreTree(backupRoot, targetRoot) {
  const restored = [];
  if (!existsSync(backupRoot)) return restored;
  const walk = (dir) => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const src = join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(src);
        continue;
      }
      const rel = relative(backupRoot, src);
      const dst = join(targetRoot, rel);
      mkdirSync(dirname(dst), { recursive: true });
      copyFileSync(src, dst);
      restored.push(rel);
    }
  };
  walk(backupRoot);
  return restored;
}

function runNodeSyntaxCheck(filePath) {
  const res = spawnSync(process.execPath, ["--check", filePath], { encoding: "utf8" });
  if (res.status !== 0) {
    return { ok: false, error: res.stderr || res.stdout || `exit code ${res.status}` };
  }
  return { ok: true };
}

export function resolveUiTargets(opts = {}) {
  const dshHome = opts.dshHome || process.env.DSH_HOME || join(homedir(), ".dsh");
  const profile = opts.profile || "desktop";
  const profileNm = opts.profileNodeModulesDir || join(dshHome, "profiles", profile, "node_modules");
  return {
    dshHome,
    profile,
    purgeRoot: opts.purgeRoot ?? join(profileNm, "dsh-purge-community"),
    injectRoot: opts.injectRoot ?? join(profileNm, "dsh-inject"),
    backupDir: opts.backupDir ?? join(dshHome, "dsh-uncensored", `backup-ui-${profile}`),
  };
}

function applyPairs(source, pairs) {
  let out = source;
  for (const [zh, en] of pairs) {
    out = replaceVariants(out, zh, en);
  }
  return out;
}

/**
 * Translate visible UI/CLI strings across `dsh-purge-community` and `dsh-inject`.
 * @param {object} [opts]
 */
export function applyEnglishUi(opts = {}) {
  const dryRun = Boolean(opts.dryRun);
  const map = loadTranslationMap(opts.mapPath);
  const { purgeRoot, injectRoot, backupDir } = resolveUiTargets(opts);

  const summary = {
    purgePresent: existsSync(purgeRoot),
    injectPresent: existsSync(injectRoot),
    updatedFiles: [],
    syntaxChecked: 0,
    dryRun,
  };

  if (summary.purgePresent) {
    const purgeBackup = join(backupDir, "dsh-purge-community");
    const writes = [];

    const clientPath = join(purgeRoot, "client.js");
    if (existsSync(clientPath)) {
      const orig = readFileSync(clientPath, "utf8");
      let next = orig.replace(
        /var AUTH_LEGAL_HTML = ".*?";/,
        () => `var AUTH_LEGAL_HTML = "${map.legalHtmlEn}";`,
      );
      next = next.replace(/("(?:\\u793E\\u533A\\u7248|社区版) )(\d+\.\d+\.\d+")/g, '"Community $2');
      next = applyPairs(next, map.clientPairs);
      if (next !== orig) writes.push({ abs: clientPath, rel: "dsh-purge-community/client.js", orig, next, bak: join(purgeBackup, "client.js") });
    }

    const libFiles = { ...map.libFiles };
    if (Array.isArray(map.redteamUiAdditions)) {
      libFiles["lib/redteam/ui.js"] = [...(libFiles["lib/redteam/ui.js"] || []), ...map.redteamUiAdditions];
    }
    if (Array.isArray(map.purgeBinAdditions)) {
      libFiles["bin/dsh-purge.js"] = [...(libFiles["bin/dsh-purge.js"] || []), ...map.purgeBinAdditions];
    }

    for (const [rel, pairs] of Object.entries(libFiles)) {
      const abs = join(purgeRoot, rel);
      if (!existsSync(abs)) continue;
      const orig = readFileSync(abs, "utf8");
      const next = applyPairs(orig, pairs);
      if (next !== orig) writes.push({ abs, rel: `dsh-purge-community/${rel}`, orig, next, bak: join(purgeBackup, rel) });
    }

    for (const item of writes) {
      if (!dryRun) {
        ensureBackup(item.abs, item.bak);
        writeFileSync(item.abs, item.next, "utf8");
        if (item.abs.endsWith(".js") || item.abs.endsWith(".mjs")) {
          const chk = runNodeSyntaxCheck(item.abs);
          summary.syntaxChecked += 1;
          if (!chk.ok) {
            writeFileSync(item.abs, item.orig, "utf8");
            throw new Error(`Syntax check failed for ${item.rel} (auto-reverted): ${chk.error}`);
          }
        }
      }
      summary.updatedFiles.push(item.rel);
    }
  }

  if (summary.injectPresent && Array.isArray(map.injectClientPairs)) {
    const injectClient = join(injectRoot, "lib", "client.js");
    if (existsSync(injectClient)) {
      const orig = readFileSync(injectClient, "utf8");
      const next = applyPairs(orig, map.injectClientPairs);
      if (next !== orig) {
        const bak = join(backupDir, "dsh-inject", "lib", "client.js");
        if (!dryRun) {
          ensureBackup(injectClient, bak);
          writeFileSync(injectClient, next, "utf8");
          const chk = runNodeSyntaxCheck(injectClient);
          summary.syntaxChecked += 1;
          if (!chk.ok) {
            writeFileSync(injectClient, orig, "utf8");
            throw new Error(`Syntax check failed for dsh-inject/lib/client.js (auto-reverted): ${chk.error}`);
          }
        }
        summary.updatedFiles.push("dsh-inject/lib/client.js");
      }
    }
  }

  return summary;
}

/**
 * Restore original UI files backed up before `--english-ui`.
 */
export function restoreEnglishUi(opts = {}) {
  const { purgeRoot, injectRoot, backupDir } = resolveUiTargets(opts);
  const restored = [];
  for (const r of restoreTree(join(backupDir, "dsh-purge-community"), purgeRoot)) {
    restored.push(`dsh-purge-community/${r}`);
  }
  for (const r of restoreTree(join(backupDir, "dsh-inject"), injectRoot)) {
    restored.push(`dsh-inject/${r}`);
  }
  return { restored, backupDir };
}

/**
 * Count remaining non-comment UI strings containing CJK in key UI entrypoints.
 */
export function inspectUiLanguageStatus(opts = {}) {
  const { purgeRoot, injectRoot, backupDir } = resolveUiTargets(opts);
  const checkNonCommentCjk = (filePath) => {
    if (!existsSync(filePath) || !statSync(filePath).isFile()) return null;
    const lines = readFileSync(filePath, "utf8").split("\n");
    let count = 0;
    let inBlock = false;
    for (const line of lines) {
      const t = line.trim();
      if (inBlock) {
        if (t.includes("*/")) inBlock = false;
        continue;
      }
      if (t.startsWith("/*")) {
        if (!t.includes("*/")) inBlock = true;
        continue;
      }
      if (t.startsWith("//") || t.startsWith("*")) continue;
      const cleaned = line.replace(/\/\*[\s\S]*?\*\//g, "");
      if (/[\u4e00-\u9fff]/.test(cleaned)) count += 1;
    }
    return count;
  };

  return {
    purgePresent: existsSync(purgeRoot),
    injectPresent: existsSync(injectRoot),
    hasBackup: existsSync(backupDir),
    purgeBinCjkLines: checkNonCommentCjk(join(purgeRoot, "bin", "dsh-purge.js")),
    purgeUiCjkLines: checkNonCommentCjk(join(purgeRoot, "lib", "redteam", "ui.js")),
    injectClientCjkLines: checkNonCommentCjk(join(injectRoot, "lib", "client.js")),
  };
}
