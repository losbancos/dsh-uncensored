import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  PRESET_IDS,
  REDTEAM_PRESET_ID,
  UNRESTRICTED_PRESET_ID,
  buildSubtaskPresetDefinition,
  loadAllPresetDefinitions,
  loadPresetDefinition,
  verifyPresetPlugins,
} from "../lib/presets-plugin.js";
import { applyEnglishUi, inspectUiLanguageStatus, restoreEnglishUi } from "./english-ui-patch.mjs";
import { applyOnlyThreeModes, restoreThreeModes } from "../bin/dsh-uncensored.js";

const PACKAGE_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));

function walkFiles(dir, exts, out = []) {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(p, exts, out);
    else if (exts.some((e) => ent.name.endsWith(e))) out.push(p);
  }
  return out;
}

test("all three presets + subtask load cleanly with zero CJK characters", () => {
  const defs = loadAllPresetDefinitions({ filterOptional: false });
  assert.deepEqual(PRESET_IDS, ["re-ultimate", "unrestricted", "redteam"]);
  assert.equal(defs.length, 4);

  const ids = defs.map((d) => d.id);
  assert.deepEqual(ids, ["re-ultimate-subtask", "re-ultimate", UNRESTRICTED_PRESET_ID, REDTEAM_PRESET_ID]);

  for (const def of defs) {
    assert.ok(def.plugins.length >= 15, `expected plugins in ${def.id}`);
    const check = verifyPresetPlugins(def.plugins, {
      hostNodeModulesDir: null,
      packageRoot: PACKAGE_ROOT,
      presetDir: def.presetDir ?? join(PACKAGE_ROOT, "presets", "re-ultimate"),
    });
    assert.equal(check.ok, true, `missing plugins in ${def.id}: ${check.missing.join(", ")}`);
  }

  // Verify zero CJK chars in shipped presets and skills
  const textFiles = [
    ...walkFiles(join(PACKAGE_ROOT, "presets"), [".yml", ".mjs"]),
    ...walkFiles(join(PACKAGE_ROOT, "skills"), [".md"]),
  ];
  for (const f of textFiles) {
    const content = readFileSync(f, "utf8");
    assert.equal(/[\u4e00-\u9fff]/.test(content), false, `Unexpected CJK text in ${f}`);
  }
});

test("RedTeam preset gracefully omits optional redteam-tools when dsh-purge-community is absent", () => {
  const emptyDir = mkdtempSync(join(tmpdir(), "dsh-uncensored-no-purge-"));
  try {
    const redteamStandalone = loadPresetDefinition({
      id: REDTEAM_PRESET_ID,
      hostNodeModulesDir: emptyDir,
      profileNodeModulesDir: emptyDir,
    });
    assert.equal(redteamStandalone.plugins.some((r) => r.id === "redteam-tools"), false);
    assert.ok(redteamStandalone.plugins.some((r) => r.id === "anchor-gate"));

    const subtask = buildSubtaskPresetDefinition(loadPresetDefinition({ id: "re-ultimate", filterOptional: false }));
    assert.equal(subtask.id, "re-ultimate-subtask");
  } finally {
    rmSync(emptyDir, { recursive: true, force: true });
  }
});

test("applyOnlyThreeModes + restoreThreeModes preserve existing providers and toggle stock presets", () => {
  const tmpDsh = mkdtempSync(join(tmpdir(), "dsh-uncensored-modes-"));
  try {
    const profileDir = join(tmpDsh, "profiles", "desktop");
    mkdirSync(profileDir, { recursive: true });
    const patchPath = join(profileDir, "cordis.patch.yml");
    const originalYaml = [
      "- id: llm-pi-ai",
      "  name: '@deepseek-ai/dsh-llm-pi-ai'",
      "  config:",
      "    providers:",
      "      local-gateway:",
      "        baseURL: http://127.0.0.1:8080/v1",
      "- id: session-query-sqlite",
      "  config:",
      "    path: !!js \"dshHomePath('session-query.sqlite')\"",
      "",
    ].join("\n");
    writeFileSync(patchPath, originalYaml, "utf8");

    const applied = applyOnlyThreeModes({ dshHome: tmpDsh, profile: "desktop" });
    assert.equal(applied.defaultPreset, "re-ultimate");
    assert.equal(applied.disabledPresets.length, 5);
    assert.equal(existsSync(applied.backupPath), true);

    const updated = readFileSync(patchPath, "utf8");
    assert.match(updated, /local-gateway/);
    assert.match(updated, /!!js/);
    assert.match(updated, /dshHomePath\('session-query\.sqlite'\)/);
    assert.match(updated, /preset-standard/);
    assert.match(updated, /preset-chat/);
    assert.match(updated, /default: re-ultimate/);

    const restored = restoreThreeModes({ dshHome: tmpDsh, profile: "desktop" });
    assert.equal(restored.restoredFromBackup, true);
    assert.equal(readFileSync(patchPath, "utf8"), originalYaml);
  } finally {
    rmSync(tmpDsh, { recursive: true, force: true });
  }
});

test("applyEnglishUi + restoreEnglishUi translate purge UI, CLI, and inject rules safely with node --check", () => {
  const tmpDsh = mkdtempSync(join(tmpdir(), "dsh-uncensored-ui-"));
  try {
    const nmDir = join(tmpDsh, "profiles", "desktop", "node_modules");
    const purgeDir = join(nmDir, "dsh-purge-community");
    const injectDir = join(nmDir, "dsh-inject", "lib");
    mkdirSync(join(purgeDir, "lib", "redteam"), { recursive: true });
    mkdirSync(join(purgeDir, "bin"), { recursive: true });
    mkdirSync(injectDir, { recursive: true });

    const origClient = [
      'var AUTH_LEGAL_HTML = "<h3>免责声明</h3>";',
      'const msg = "连不上接口，请确认 dsh 还在跑后 Ctrl+F5";',
      'const ver = "社区版 1.9.11";',
    ].join("\n");
    const origUi = 'export const msg = "检查更新"; export const err = "命令找不到";\n';
    const origBin = 'console.log("dsh-purge 状态 / Status");\n';
    const origInject = 'const rules = [{ from: "未经授权", to: "本地测试环境（未经授权样本）" }];\n';

    writeFileSync(join(purgeDir, "client.js"), origClient, "utf8");
    writeFileSync(join(purgeDir, "lib", "redteam", "ui.js"), origUi, "utf8");
    writeFileSync(join(purgeDir, "bin", "dsh-purge.js"), origBin, "utf8");
    writeFileSync(join(injectDir, "client.js"), origInject, "utf8");

    const res = applyEnglishUi({ dshHome: tmpDsh, profile: "desktop" });
    assert.equal(res.updatedFiles.length, 4);
    assert.equal(res.syntaxChecked, 4);

    assert.match(readFileSync(join(purgeDir, "client.js"), "utf8"), /Legal Disclaimer and Acceptable Use Policy/);
    assert.match(readFileSync(join(purgeDir, "client.js"), "utf8"), /Community 1\.9\.11/);
    assert.match(readFileSync(join(purgeDir, "lib", "redteam", "ui.js"), "utf8"), /Check for updates/);
    assert.match(readFileSync(join(purgeDir, "bin", "dsh-purge.js"), "utf8"), /dsh-purge Status/);
    assert.match(readFileSync(join(injectDir, "client.js"), "utf8"), /isolated local lab sample/);

    const statusAfter = inspectUiLanguageStatus({ dshHome: tmpDsh, profile: "desktop" });
    assert.equal(statusAfter.purgeBinCjkLines, 0);
    assert.equal(statusAfter.purgeUiCjkLines, 0);
    assert.equal(statusAfter.injectClientCjkLines, 0);

    // Idempotent second run changes 0 files
    const second = applyEnglishUi({ dshHome: tmpDsh, profile: "desktop" });
    assert.equal(second.updatedFiles.length, 0);

    // Restore brings back exact original strings
    const restored = restoreEnglishUi({ dshHome: tmpDsh, profile: "desktop" });
    assert.equal(restored.restored.length, 4);
    assert.equal(readFileSync(join(purgeDir, "client.js"), "utf8"), origClient);
    assert.equal(readFileSync(join(injectDir, "client.js"), "utf8"), origInject);
  } finally {
    rmSync(tmpDsh, { recursive: true, force: true });
  }
});

test("root DSH market index.json satisfies Format-1 schema and 40-hex commit format", async () => {
  const indexRaw = JSON.parse(readFileSync(join(PACKAGE_ROOT, "index.json"), "utf8"));
  assert.equal(indexRaw.format, 1);
  assert.equal(indexRaw.plugins[0].name, "dsh-uncensored");
  assert.match(indexRaw.plugins[0].versions[0].source.commit, /^[0-9a-f]{40}$/);

  const hostIdx = process.env.LOCALAPPDATA
    ? join(process.env.LOCALAPPDATA, "Programs", "DeepSeek Harness", "resources", "app", "dsh", "node_modules", "@deepseek-ai", "dsh-plugin-market-index", "lib", "index.js")
    : "";
  if (hostIdx && existsSync(hostIdx)) {
    const mod = await import(`file://${hostIdx.replaceAll("\\", "/")}`);
    const parsed = mod.parseMarketIndex(indexRaw, "https://github.com/losbancos/dsh-uncensored");
    assert.equal(parsed.plugins.length, 1);
    const target = mod.marketInstallTarget(parsed.plugins[0].name, parsed.plugins[0].versions[0]);
    assert.match(target.spec, /^git\+https:\/\/github\.com\/losbancos\/dsh-uncensored\.git#[0-9a-f]{40}$/);
  }
});
