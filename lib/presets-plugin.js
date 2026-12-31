/**
 * Registers the three core DSH Uncensored presets (`re-ultimate`,
 * `unrestricted`, and `redteam`, plus internal `re-ultimate-subtask`) with
 * DeepSeek Harness's `agentPresets` registry.
 *
 * @module dsh-uncensored/presets
 */

import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const name = "dsh-uncensored-presets";
export const inject = [];

export const PRESET_ID = "re-ultimate";
export const SUBTASK_PRESET_ID = "re-ultimate-subtask";
export const UNRESTRICTED_PRESET_ID = "unrestricted";
export const REDTEAM_PRESET_ID = "redteam";
export const PRESET_IDS = [PRESET_ID, UNRESTRICTED_PRESET_ID, REDTEAM_PRESET_ID];

const SUBTASK_EXCLUDED_DELEGATION_IDS = new Set([
  "tool-subagent-fork",
  "workflow-ptc",
  "tool-workflow",
  "tool-ralph",
]);

const RETRY_INTERVAL_MS = 500;
const MAX_RETRIES = 40;

const PACKAGE_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const DEFAULT_PRESETS_DIR = join(PACKAGE_ROOT, "presets");
const DEFAULT_PRESET_DIR = join(DEFAULT_PRESETS_DIR, PRESET_ID);
const DEFAULT_SKILLS_DIR = join(PACKAGE_ROOT, "skills");

let cachedYamlParser = null;

function unquoteJsExpr(raw) {
  const s = String(raw ?? "").trim();
  if (s.length >= 2 && s.startsWith("'") && s.endsWith("'")) {
    return s.slice(1, -1).replaceAll("''", "'");
  }
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
    try {
      return JSON.parse(s);
    } catch {
      return s.slice(1, -1);
    }
  }
  return s;
}

function getYamlParser() {
  if (cachedYamlParser) return cachedYamlParser;
  const anchors = [
    join(homedir(), ".dsh", "profiles", "desktop", "package.json"),
    join(homedir(), ".dsh", "profiles", "web", "package.json"),
    process.env.LOCALAPPDATA
      ? join(process.env.LOCALAPPDATA, "Programs", "DeepSeek Harness", "resources", "app", "dsh", "node_modules", "@deepseek-ai", "dsh", "package.json")
      : "",
    join(PACKAGE_ROOT, "package.json"),
  ].filter((p) => p && existsSync(p));

  for (const anchor of anchors) {
    const req = createRequire(anchor);
    try {
      const yamlMod = req("yaml");
      const jsTag = {
        tag: "tag:yaml.org,2002:js",
        resolve: (str) => ({ __jsExpr: unquoteJsExpr(str) }),
      };
      cachedYamlParser = (text) => yamlMod.parse(text, { customTags: [jsTag] });
      return cachedYamlParser;
    } catch { /* try js-yaml next */ }
    try {
      const jsYaml = req("js-yaml");
      const JsExpr = new jsYaml.Type("tag:yaml.org,2002:js", {
        kind: "scalar",
        resolve: (data) => typeof data === "string",
        construct: (data) => ({ __jsExpr: unquoteJsExpr(data) }),
      });
      const schema = jsYaml.DEFAULT_SCHEMA.extend(JsExpr);
      cachedYamlParser = (text) => jsYaml.load(text, { schema });
      return cachedYamlParser;
    } catch { /* next anchor */ }
  }
  throw new Error("Unable to locate `yaml` or `js-yaml` in DSH profile or host runtime.");
}

/**
 * Parse Cordis YAML with BOM stripping and official `{ __jsExpr }` tag support.
 * @param {string} raw
 */
export function parseCordisYaml(raw) {
  const cleaned = String(raw ?? "").replace(/^\uFEFF/, "");
  if (!cleaned.trim()) return null;
  return getYamlParser()(cleaned);
}

function splitPackageName(specifier) {
  if (specifier.startsWith("@")) {
    const parts = specifier.split("/");
    if (parts.length < 2) return null;
    return {
      pkgName: `${parts[0]}/${parts[1]}`,
      subpath: parts.length > 2 ? `./${parts.slice(2).join("/")}` : ".",
    };
  }
  const slash = specifier.indexOf("/");
  return slash === -1
    ? { pkgName: specifier, subpath: "." }
    : { pkgName: specifier.slice(0, slash), subpath: `./${specifier.slice(slash + 1)}` };
}

function packageExportsHasSubpath(pkgJsonPath, subpath) {
  if (!existsSync(pkgJsonPath)) return false;
  if (subpath === ".") return true;
  try {
    const pkg = JSON.parse(readFileSync(pkgJsonPath, "utf8"));
    if (pkg?.exports && typeof pkg.exports === "object" && Object.hasOwn(pkg.exports, subpath)) return true;
    const directFile = join(dirname(pkgJsonPath), subpath.slice(2));
    return existsSync(directFile) || existsSync(`${directFile}.js`);
  } catch {
    return false;
  }
}

function collectPluginNames(entries, out = []) {
  if (!Array.isArray(entries)) return out;
  for (const row of entries) {
    if (!row || typeof row !== "object" || row.disabled === true) continue;
    if (typeof row.name === "string" && row.name.length > 0) out.push(row.name);
    if (row.group === true && Array.isArray(row.config)) collectPluginNames(row.config, out);
  }
  return out;
}

function findPackageJson(pkgName, candidateRoots = []) {
  const relParts = pkgName.startsWith("@") ? [...pkgName.split("/"), "package.json"] : [pkgName, "package.json"];
  for (const root of candidateRoots) {
    if (!root) continue;
    const candidate = join(root, ...relParts);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export function resolveHostBaseUrl(ctx) {
  const profile = ctx?.get?.("profileContext");
  const fromProfile = profile?.installAnchor;
  const profileDir = typeof profile?.dir === "string" ? profile.dir : null;
  const profileNm = profileDir ? join(profileDir, "node_modules") : null;

  if (typeof fromProfile === "string" && existsSync(fromProfile)) {
    return {
      anchorPath: fromProfile,
      baseUrl: pathToFileURL(fromProfile).href,
      hostNodeModulesDir: resolve(dirname(fromProfile), "..", ".."),
      profileNodeModulesDir: profileNm && existsSync(profileNm) ? profileNm : null,
    };
  }

  const candidates = [];
  if (process.env.LOCALAPPDATA) {
    candidates.push(
      join(process.env.LOCALAPPDATA, "Programs", "DeepSeek Harness", "resources", "app", "dsh", "node_modules", "@deepseek-ai", "dsh", "package.json"),
      join(process.env.LOCALAPPDATA, "Programs", "DeepSeek Harness", "resources", "app.asar", "dsh", "node_modules", "@deepseek-ai", "dsh", "package.json"),
    );
  }
  if (process.platform === "darwin") {
    candidates.push(
      "/Applications/DeepSeek Harness.app/Contents/Resources/app/dsh/node_modules/@deepseek-ai/dsh/package.json",
      "/Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai/dsh/package.json",
    );
  }
  try {
    const resolved = import.meta.resolve?.("@deepseek-ai/dsh/package.json");
    if (typeof resolved === "string" && resolved.startsWith("file:")) {
      candidates.push(fileURLToPath(resolved));
    }
  } catch { /* ignore */ }

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return {
        anchorPath: candidate,
        baseUrl: pathToFileURL(candidate).href,
        hostNodeModulesDir: resolve(dirname(candidate), "..", ".."),
        profileNodeModulesDir: profileNm && existsSync(profileNm) ? profileNm : null,
      };
    }
  }
  return {
    anchorPath: null,
    baseUrl: null,
    hostNodeModulesDir: null,
    profileNodeModulesDir: profileNm && existsSync(profileNm) ? profileNm : null,
  };
}

function getProfileNmRoots(opts = {}) {
  if (typeof opts.profileNodeModulesDir === "string") {
    return existsSync(opts.profileNodeModulesDir) ? [opts.profileNodeModulesDir] : [];
  }
  const roots = [
    resolve(PACKAGE_ROOT, ".."),
    join(homedir(), ".dsh", "profiles", "desktop", "node_modules"),
    join(homedir(), ".dsh", "profiles", "web", "node_modules"),
  ];
  return roots.filter((r) => typeof r === "string" && existsSync(r));
}

function resolveOptionalPlugin(specifier, opts = {}) {
  const parsed = splitPackageName(specifier);
  if (!parsed) return false;
  const searchRoots = [opts.hostNodeModulesDir, ...getProfileNmRoots(opts)];
  const pkgJson = findPackageJson(parsed.pkgName, searchRoots);
  return pkgJson ? packageExportsHasSubpath(pkgJson, parsed.subpath) : false;
}

export function verifyPresetPlugins(entries, opts = {}) {
  const names = [...new Set(collectPluginNames(entries))];
  const hostNm = opts.hostNodeModulesDir ?? null;
  const packageRoot = opts.packageRoot ?? PACKAGE_ROOT;
  const presetDir = opts.presetDir ?? DEFAULT_PRESET_DIR;
  const profileRoots = getProfileNmRoots(opts);
  const missing = [];
  const checked = [];

  for (const specifier of names) {
    if (specifier.startsWith("cordis:")) {
      checked.push(specifier);
      continue;
    }
    if (specifier.startsWith("./") || specifier.startsWith("../")) {
      if (existsSync(resolve(presetDir, specifier))) checked.push(specifier);
      else missing.push(specifier);
      continue;
    }
    const parsed = splitPackageName(specifier);
    if (!parsed) {
      missing.push(specifier);
      continue;
    }
    if (parsed.pkgName === "dsh-uncensored") {
      if (packageExportsHasSubpath(join(packageRoot, "package.json"), parsed.subpath)) checked.push(specifier);
      else missing.push(specifier);
      continue;
    }
    const pkgJson = findPackageJson(parsed.pkgName, [hostNm, ...profileRoots]);
    if (!hostNm && !pkgJson) {
      checked.push(specifier);
      continue;
    }
    if (pkgJson && packageExportsHasSubpath(pkgJson, parsed.subpath)) checked.push(specifier);
    else missing.push(specifier);
  }

  return { ok: missing.length === 0, checked, missing };
}

function ensureSkillsDir(entries, extraDirs = []) {
  const validDirs = extraDirs.filter((d) => typeof d === "string" && d.length > 0 && existsSync(d));
  if (!Array.isArray(entries) || validDirs.length === 0) return entries;
  for (const row of entries) {
    if (row?.name !== "@deepseek-ai/dsh-skill-filesystem") continue;
    row.config = row.config && typeof row.config === "object" ? { ...row.config } : {};
    const existing = Array.isArray(row.config.customSkillDirs) ? row.config.customSkillDirs : [];
    const seen = new Set(existing.map((dir) => resolve(String(dir))));
    const merged = [...existing];
    for (const dir of validDirs) {
      const normalized = resolve(dir);
      if (!seen.has(normalized)) {
        seen.add(normalized);
        merged.push(normalized);
      }
    }
    row.config.customSkillDirs = merged;
  }
  return entries;
}

function stripUnavailableOptionalRows(entries, opts = {}) {
  if (!Array.isArray(entries)) return entries;
  const out = [];
  for (const row of entries) {
    if (!row || typeof row !== "object") {
      out.push(row);
      continue;
    }
    if (row.group === true && Array.isArray(row.config)) {
      out.push({ ...row, config: stripUnavailableOptionalRows(row.config, opts) });
      continue;
    }
    if (row.id === "redteam-tools" && row.name === "dsh-purge-community/redteam/tools") {
      if (!resolveOptionalPlugin(row.name, opts)) continue;
    }
    out.push(row);
  }
  return out;
}

function isSpawnSubagentRow(row) {
  return (
    row?.id === "tool-subagent" ||
    (row?.name === "@deepseek-ai/dsh-tool-subagent" && row?.config?.provider === "spawn")
  );
}

function ensureParentSubtaskPreset(entries, subtaskPresetId = SUBTASK_PRESET_ID) {
  if (!Array.isArray(entries)) return entries;
  for (const row of entries) {
    if (row?.id !== "delegation" || row?.group !== true || !Array.isArray(row.config)) continue;
    for (const child of row.config) {
      if (!isSpawnSubagentRow(child)) continue;
      child.config = child.config && typeof child.config === "object" ? { ...child.config } : {};
      if (!child.config.agentPreset) child.config.agentPreset = subtaskPresetId;
    }
  }
  return entries;
}

export function buildSubtaskPresetDefinition(parentDef) {
  const cloned = structuredClone(parentDef ?? {});
  const plugins = Array.isArray(cloned.plugins) ? cloned.plugins : [];

  for (const row of plugins) {
    if (row?.id !== "delegation" || row?.group !== true || !Array.isArray(row.config)) continue;
    row.config = row.config
      .filter(
        (child) =>
          !SUBTASK_EXCLUDED_DELEGATION_IDS.has(child?.id) &&
          child?.name !== "@deepseek-ai/dsh-workflow-ptc" &&
          child?.name !== "@deepseek-ai/dsh-tool-workflow" &&
          child?.name !== "@deepseek-ai/dsh-tool-ralph" &&
          !(child?.name === "@deepseek-ai/dsh-tool-subagent" && child?.config?.provider === "fork"),
      )
      .map((child) => {
        if (!isSpawnSubagentRow(child)) return child;
        const nextCfg = child.config && typeof child.config === "object" ? { ...child.config } : {};
        nextCfg.maxDepth = 2;
        delete nextCfg.agentPreset;
        delete nextCfg.allowedAgentPresets;
        return { ...child, config: nextCfg };
      });
  }

  return {
    id: SUBTASK_PRESET_ID,
    name: "RE Ultimate · Subtask",
    description:
      "Lightweight child preset for subagents (inherits RE Ultimate tools without recursive workflow/ralph/fork).",
    order: (parentDef?.order ?? 10) + 0.1,
    plugins,
  };
}

export function loadPresetDefinition(opts = {}) {
  const id = typeof opts.id === "string" && opts.id.length > 0 ? opts.id : PRESET_ID;
  const presetDir = opts.presetDir ?? join(DEFAULT_PRESETS_DIR, id);
  const skillsDir = opts.skillsDir ?? DEFAULT_SKILLS_DIR;
  const metaPath = join(presetDir, "preset.yml");
  const cordisPath = join(presetDir, "agent.cordis.yml");

  const meta = parseCordisYaml(readFileSync(metaPath, "utf8"));
  let plugins = parseCordisYaml(readFileSync(cordisPath, "utf8"));
  if (!Array.isArray(plugins)) {
    throw new Error(`Invalid plugin list in ${cordisPath}`);
  }

  const dshHome = process.env.DSH_HOME || join(homedir(), ".dsh");
  const extraSkillDirs = [skillsDir];
  if (id === REDTEAM_PRESET_ID) {
    extraSkillDirs.unshift(join(dshHome, "skills"), join(dshHome, "redteam", "skills"));
  }
  ensureSkillsDir(plugins, extraSkillDirs);

  if (id === PRESET_ID) {
    ensureParentSubtaskPreset(plugins, SUBTASK_PRESET_ID);
  }
  if (opts.filterOptional !== false) {
    plugins = stripUnavailableOptionalRows(plugins, opts);
  }

  return {
    id,
    presetDir,
    name: typeof meta?.name === "string" && meta.name.length > 0 ? meta.name : id,
    description: typeof meta?.description === "string" ? meta.description : "",
    order: typeof meta?.order === "number" ? meta.order : 15,
    plugins,
  };
}

export function loadAllPresetDefinitions(opts = {}) {
  const reUltimate = loadPresetDefinition({ ...opts, id: PRESET_ID });
  const subtask = buildSubtaskPresetDefinition(reUltimate);
  const unrestricted = loadPresetDefinition({ ...opts, id: UNRESTRICTED_PRESET_ID });
  const redteam = loadPresetDefinition({ ...opts, id: REDTEAM_PRESET_ID });
  return [subtask, reUltimate, unrestricted, redteam];
}

function profileOwnsPreset(ctx, presetId) {
  try {
    const entries = ctx?.loader?.entries?.() ?? ctx?.get?.("loader")?.entries?.();
    if (!entries) return false;
    for (const entry of entries) {
      if (
        entry?.options?.name === "@deepseek-ai/dsh-agent-preset" &&
        entry?.options?.config?.id === presetId &&
        !entry?.disabled
      ) {
        return true;
      }
    }
  } catch { /* ignore */ }
  return false;
}

function getAgentPresetsService(targetCtx) {
  try {
    const fromProxy = targetCtx?.agentPresets;
    if (fromProxy && typeof fromProxy.register === "function") return fromProxy;
  } catch { /* ignore */ }
  try {
    const fromGet = targetCtx?.get?.("agentPresets");
    if (fromGet && typeof fromGet.register === "function") return fromGet;
  } catch { /* ignore */ }
  return null;
}

export function apply(ctx) {
  const releases = [];
  let stopped = false;
  let tries = 0;
  let timer = null;

  const disposeAll = async () => {
    const list = releases.splice(0).reverse();
    for (const dispose of list) {
      try {
        await dispose?.();
      } catch { /* ignore teardown errors */ }
    }
  };

  const scheduleRetry = (fn, delayMs) => {
    if (stopped) return;
    timer = setTimeout(() => {
      timer = null;
      fn();
    }, delayMs);
  };

  const declare = async () => {
    if (stopped) return;
    const host = resolveHostBaseUrl(ctx);
    const regCtx = host?.baseUrl && typeof ctx?.extend === "function" ? ctx.extend({ baseUrl: host.baseUrl }) : ctx;
    const registry = getAgentPresetsService(regCtx) ?? getAgentPresetsService(ctx);
    if (!registry) {
      if (tries++ < MAX_RETRIES) scheduleRetry(declare, RETRY_INTERVAL_MS);
      return;
    }

    try {
      const defs = loadAllPresetDefinitions({
        hostNodeModulesDir: host?.hostNodeModulesDir ?? null,
        profileNodeModulesDir: host?.profileNodeModulesDir ?? null,
      });
      const pending = defs.filter((def) => {
        if (profileOwnsPreset(ctx, def.id)) {
          ctx.logger?.info?.("dsh-uncensored-presets: profile already owns preset %s, skipping", def.id);
          return false;
        }
        return true;
      });
      if (pending.length === 0) return;

      for (const def of pending) {
        const check = verifyPresetPlugins(def.plugins, {
          hostNodeModulesDir: host?.hostNodeModulesDir ?? null,
          profileNodeModulesDir: host?.profileNodeModulesDir ?? null,
          packageRoot: PACKAGE_ROOT,
          presetDir: def.presetDir ?? DEFAULT_PRESET_DIR,
        });
        if (!check.ok) {
          ctx.logger?.error?.(
            "dsh-uncensored-presets: skipping %s registration; missing plugins: %s",
            def.id,
            check.missing.join(", "),
          );
          continue;
        }

        const disposer = await registry.register(def);
        if (stopped) {
          await disposer?.();
          await disposeAll();
          return;
        }
        releases.push(disposer);
        if (typeof registry.resolve === "function") {
          registry.resolve(def.id);
        }
        ctx.logger?.info?.(
          "dsh-uncensored-presets: registered preset %s (%d active plugins verified)",
          def.id,
          check.checked.length,
        );
      }
    } catch (error) {
      await disposeAll();
      const message = error?.message ? String(error.message) : String(error);
      if (/already|duplicate|invalid/i.test(message)) {
        ctx.logger?.info?.("dsh-uncensored-presets: skipping (%s)", message);
        return;
      }
      ctx.logger?.warn?.("dsh-uncensored-presets: register failed (%s)", message);
      if (tries++ < MAX_RETRIES) scheduleRetry(declare, RETRY_INTERVAL_MS * 2);
    }
  };

  declare();

  ctx.effect(() => async () => {
    stopped = true;
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    await disposeAll();
  }, "dsh-uncensored-presets.registration");
}
