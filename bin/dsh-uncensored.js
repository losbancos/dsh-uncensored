#!/usr/bin/env node
/**
 * dsh-uncensored CLI: manage the 3-mode preset switcher (`RE Ultimate`,
 * `Unrestricted`, `RedTeam`), community plugin UI localization (`dsh-purge-community`
 * & `dsh-inject`), status inspection, and safe backup restoration.
 */

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { applyEnglishUi, inspectUiLanguageStatus, restoreEnglishUi } from "../scripts/english-ui-patch.mjs";
import { loadAllPresetDefinitions } from "../lib/presets-plugin.js";

const PACKAGE_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const STOCK_PRESET_ROW_IDS = [
  "preset-standard",
  "preset-chat",
  "preset-ptc",
  "preset-minimal",
  "preset-cordis",
];

function getYamlModule() {
  const anchors = [
    join(homedir(), ".dsh", "profiles", "desktop", "package.json"),
    join(homedir(), ".dsh", "profiles", "web", "package.json"),
    join(PACKAGE_ROOT, "package.json"),
  ].filter((p) => existsSync(p));
  for (const a of anchors) {
    try {
      return createRequire(a)("yaml");
    } catch { /* next */ }
  }
  throw new Error("Could not load `yaml` package from DSH profile.");
}

function getPatchPaths(opts = {}) {
  const dshHome = opts.dshHome || process.env.DSH_HOME || join(homedir(), ".dsh");
  const profile = opts.profile || "desktop";
  const profileDir = join(dshHome, "profiles", profile);
  const patchPath = join(profileDir, "cordis.patch.yml");
  const backupPath = join(profileDir, "cordis.patch.yml.uncensored-bak");
  return { dshHome, profile, profileDir, patchPath, backupPath };
}

const JS_CUSTOM_TAG = {
  identify: (v) => Boolean(v && typeof v === "object" && Object.hasOwn(v, "__jsExpr")),
  tag: "tag:yaml.org,2002:js",
  resolve: (str) => ({ __jsExpr: str }),
  stringify: (item) => String(item?.value?.__jsExpr ?? ""),
};

function loadPatchDocument(patchPath) {
  const yaml = getYamlModule();
  if (!existsSync(patchPath)) return yaml.parseDocument("[]\n", { customTags: [JS_CUSTOM_TAG] });
  const src = readFileSync(patchPath, "utf8").replace(/^\uFEFF/, "");
  return yaml.parseDocument(src.trim() ? src : "[]\n", { customTags: [JS_CUSTOM_TAG] });
}

function loadPatchRows(patchPath) {
  if (!existsSync(patchPath)) return [];
  const doc = loadPatchDocument(patchPath);
  const parsed = doc.toJS();
  return Array.isArray(parsed) ? parsed : [];
}

function findSequenceItemById(seqNode, targetId) {
  if (!seqNode || !Array.isArray(seqNode.items)) return -1;
  return seqNode.items.findIndex((item) => {
    if (!item || typeof item.get !== "function") return false;
    return item.get("id") === targetId && item.get("insert") === undefined;
  });
}

export function applyOnlyThreeModes(opts = {}) {
  const { patchPath, backupPath, profileDir } = getPatchPaths(opts);
  const dryRun = Boolean(opts.dryRun);
  const doc = loadPatchDocument(patchPath);
  const yaml = getYamlModule();
  if (!doc.contents || !Array.isArray(doc.contents.items)) {
    doc.contents = doc.createNode([]);
  }

  if (!dryRun && existsSync(patchPath) && !existsSync(backupPath)) {
    mkdirSync(profileDir, { recursive: true });
    copyFileSync(patchPath, backupPath);
  }

  for (const rowId of STOCK_PRESET_ROW_IDS) {
    const idx = findSequenceItemById(doc.contents, rowId);
    if (idx >= 0) {
      doc.contents.items[idx].set("disabled", true);
    } else {
      doc.contents.add(doc.createNode({ id: rowId, disabled: true }));
    }
  }

  const regIdx = findSequenceItemById(doc.contents, "agent-preset-registry");
  if (regIdx >= 0) {
    const regNode = doc.contents.items[regIdx];
    let cfg = regNode.get("config");
    if (!cfg || typeof cfg.set !== "function") {
      regNode.set("config", doc.createNode({ default: "re-ultimate" }));
    } else {
      cfg.set("default", "re-ultimate");
    }
  } else {
    doc.contents.add(doc.createNode({ id: "agent-preset-registry", config: { default: "re-ultimate" } }));
  }

  if (!dryRun) {
    mkdirSync(dirname(patchPath), { recursive: true });
    writeFileSync(patchPath, yaml.stringify(doc, { lineWidth: 120, customTags: [JS_CUSTOM_TAG] }), "utf8");
  }
  return {
    patchPath,
    backupPath,
    disabledPresets: [...STOCK_PRESET_ROW_IDS],
    defaultPreset: "re-ultimate",
    dryRun,
  };
}

export function restoreThreeModes(opts = {}) {
  const { patchPath, backupPath } = getPatchPaths(opts);
  const yaml = getYamlModule();
  if (existsSync(backupPath)) {
    copyFileSync(backupPath, patchPath);
    return { restoredFromBackup: true, patchPath, backupPath };
  }
  if (!existsSync(patchPath)) return { restoredFromBackup: false, patchPath };

  const doc = loadPatchDocument(patchPath);
  if (doc.contents && Array.isArray(doc.contents.items)) {
    doc.contents.items = doc.contents.items.filter((item) => {
      if (!item || typeof item.get !== "function") return true;
      return !(STOCK_PRESET_ROW_IDS.includes(item.get("id")) && item.get("disabled") === true);
    });
    writeFileSync(patchPath, yaml.stringify(doc, { lineWidth: 120, customTags: [JS_CUSTOM_TAG] }), "utf8");
  }
  return { restoredFromBackup: false, cleanedDisabledRows: true, patchPath };
}

function getStatus(opts = {}) {
  const { profile, patchPath, backupPath } = getPatchPaths(opts);
  const rows = loadPatchRows(patchPath);
  const rowMap = new Map(rows.filter((r) => r && typeof r === "object" && r.id).map((r) => [r.id, r]));

  const disabledStock = STOCK_PRESET_ROW_IDS.filter((id) => rowMap.get(id)?.disabled === true);
  const defaultPreset = rowMap.get("agent-preset-registry")?.config?.default || "standard (default)";
  const defs = loadAllPresetDefinitions({ filterOptional: false });
  const ui = inspectUiLanguageStatus(opts);

  return {
    profile,
    patchPath,
    hasModeBackup: existsSync(backupPath),
    only3ModesActive: disabledStock.length === STOCK_PRESET_ROW_IDS.length,
    disabledStockPresets: disabledStock,
    defaultPreset,
    bundledPresets: defs.filter((d) => !d.id.endsWith("-subtask")).map((d) => ({ id: d.id, name: d.name, order: d.order })),
    ui,
  };
}

function printHelp() {
  console.log(`dsh-uncensored v1.1.0 CLI

Usage:
  dsh-uncensored --status [--profile desktop|web]        Show preset modes & English UI status
  dsh-uncensored --only-3-modes [--profile desktop|web]  Hide stock presets so only RE Ultimate,
                                                         Unrestricted, and RedTeam appear (+ default=re-ultimate)
  dsh-uncensored --english-ui [--profile desktop|web]    Translate dsh-purge-community (incl. RedTeam
                                                         Drill Console & CLI) + dsh-inject rules to English
  dsh-uncensored --restore [--profile desktop|web]       Restore original stock presets and UI backups
  dsh-uncensored --dry-run                               Preview changes without modifying disk files
  dsh-uncensored --help                                  Show this help message
`);
}

function parseArgs(argv) {
  const args = {
    status: false,
    only3Modes: false,
    englishUi: false,
    restore: false,
    dryRun: false,
    help: false,
    profile: "desktop",
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--status") args.status = true;
    else if (a === "--only-3-modes") args.only3Modes = true;
    else if (a === "--english-ui") args.englishUi = true;
    else if (a === "--restore") args.restore = true;
    else if (a === "--dry-run") args.dryRun = true;
    else if (a === "-h" || a === "--help") args.help = true;
    else if (a === "--profile" && argv[i + 1]) {
      args.profile = argv[++i];
    }
  }
  return args;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || (!opts.status && !opts.only3Modes && !opts.englishUi && !opts.restore)) {
    printHelp();
    process.exit(0);
  }

  if (opts.restore) {
    const m = restoreThreeModes({ profile: opts.profile });
    const u = restoreEnglishUi({ profile: opts.profile });
    console.log("Restore complete:");
    console.log("  Presets:", m.restoredFromBackup ? `restored from ${m.backupPath}` : "cleaned disabled stock rows");
    console.log("  English UI:", u.restored.length ? `restored ${u.restored.length} file(s)` : "no UI backup present");
  }

  if (opts.only3Modes) {
    const res = applyOnlyThreeModes({ profile: opts.profile, dryRun: opts.dryRun });
    console.log(`${res.dryRun ? "[DRY-RUN] " : ""}3-Mode Lock applied (${res.patchPath}):`);
    console.log(`  Disabled stock presets: ${res.disabledPresets.join(", ")}`);
    console.log(`  Default preset: ${res.defaultPreset}`);
  }

  if (opts.englishUi) {
    const res = applyEnglishUi({ profile: opts.profile, dryRun: opts.dryRun });
    console.log(`${res.dryRun ? "[DRY-RUN] " : ""}English UI applied (${res.updatedFiles.length} file(s) updated, ${res.syntaxChecked} checked):`);
    for (const f of res.updatedFiles) console.log(`  - ${f}`);
  }

  if (opts.status || (!opts.only3Modes && !opts.englishUi && !opts.restore)) {
    const st = getStatus({ profile: opts.profile });
    console.log("dsh-uncensored Status:");
    console.log(`  Profile           : ${st.profile}`);
    console.log(`  Bundled 3 modes   : ${st.bundledPresets.map((p) => `${p.name} (${p.id})`).join(", ")}`);
    console.log(`  3-Mode Only Lock  : ${st.only3ModesActive ? "ACTIVE (5 stock presets hidden)" : "inactive"}`);
    console.log(`  Default preset    : ${st.defaultPreset}`);
    console.log(`  dsh-purge-community: ${st.ui.purgePresent ? `installed (cliCjk=${st.ui.purgeBinCjkLines}, uiCjk=${st.ui.purgeUiCjkLines})` : "not installed"}`);
    console.log(`  dsh-inject        : ${st.ui.injectPresent ? `installed (clientCjk=${st.ui.injectClientCjkLines})` : "not installed"}`);
  }
}
