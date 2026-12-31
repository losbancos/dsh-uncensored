import { existsSync, mkdirSync, openSync, readSync, closeSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

function findAsarPath() {
  if (!process.env.LOCALAPPDATA) return null;
  const candidate = join(
    process.env.LOCALAPPDATA,
    "Programs",
    "DeepSeek Harness",
    "resources",
    "app.asar",
  );
  return existsSync(candidate) ? candidate : null;
}

let cachedAsar = undefined;

function getAsarReader() {
  if (cachedAsar !== undefined) return cachedAsar;
  const asarPath = findAsarPath();
  if (!asarPath) {
    cachedAsar = null;
    return null;
  }
  const fd = openSync(asarPath, "r");
  const hdr = Buffer.alloc(16);
  readSync(fd, hdr, 0, 16, 0);
  const jsonLen = hdr.readUInt32LE(12);
  const jsonBuf = Buffer.alloc(jsonLen);
  readSync(fd, jsonBuf, 0, jsonLen, 16);
  const tree = JSON.parse(jsonBuf.toString("utf8"));
  const baseOffset = 16 + ((jsonLen + 3) & ~3);
  cachedAsar = { fd, tree, baseOffset };
  return cachedAsar;
}

function writeAsarTree(fd, baseOffset, node, destDir) {
  mkdirSync(destDir, { recursive: true });
  for (const [name, entry] of Object.entries(node?.files || {})) {
    const outPath = join(destDir, name);
    if (entry.files) {
      writeAsarTree(fd, baseOffset, entry, outPath);
    } else if (entry.offset !== undefined && typeof entry.size === "number") {
      const buf = Buffer.alloc(entry.size);
      if (entry.size > 0) {
        readSync(fd, buf, 0, entry.size, baseOffset + Number(entry.offset));
      }
      mkdirSync(dirname(outPath), { recursive: true });
      writeFileSync(outPath, buf);
    }
  }
}

const ASAR_CACHE_DIR = join(tmpdir(), "dsh-uncensored-asar-peers");

function extractPackageFromAsar(pkgName) {
  const pkgJson = join(ASAR_CACHE_DIR, ...pkgName.split("/"), "package.json");
  if (existsSync(pkgJson)) return pkgJson;
  const reader = getAsarReader();
  if (!reader) return null;
  let cur = reader.tree?.files?.dsh?.files?.node_modules;
  for (const seg of pkgName.split("/")) {
    cur = cur?.files?.[seg];
  }
  if (!cur?.files) return null;
  writeAsarTree(reader.fd, reader.baseOffset, cur, join(ASAR_CACHE_DIR, ...pkgName.split("/")));
  return existsSync(pkgJson) ? pkgJson : null;
}

const PEER_ROOTS = [
  join(homedir(), ".dsh", "profiles", "desktop", "node_modules"),
  process.env.LOCALAPPDATA
    ? join(process.env.LOCALAPPDATA, "Programs", "DeepSeek Harness", "resources", "app", "dsh", "node_modules")
    : "",
].filter((dir) => dir && existsSync(dir));

function resolvePkgName(specifier) {
  if (specifier.startsWith("@")) {
    const parts = specifier.split("/");
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : specifier;
  }
  return specifier.split("/")[0];
}

export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (err) {
    if (err?.code !== "ERR_MODULE_NOT_FOUND") {
      throw err;
    }
    const pkgName = resolvePkgName(specifier);
    for (const root of PEER_ROOTS) {
      const candidatePkg = join(root, ...pkgName.split("/"), "package.json");
      if (!existsSync(candidatePkg)) continue;
      return nextResolve(specifier, {
        ...context,
        parentURL: pathToFileURL(candidatePkg).href,
      });
    }
    const asarPkg = extractPackageFromAsar(pkgName);
    if (asarPkg) {
      return nextResolve(specifier, {
        ...context,
        parentURL: pathToFileURL(asarPkg).href,
      });
    }
    throw err;
  }
}
