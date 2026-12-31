/**
 * Read-only executable binary header identification tool (`lab_identify_header`).
 *
 * Decodes PE/COFF (including .NET CLR header detection from DataDirectory[14]
 * CLI descriptor), ELF (32/64, LE/BE, machine/type), and Mach-O (32/64/Fat)
 * from either a local `filePath` (reading up to 4096 bytes) or hex/xxd text in
 * `hexInput` / the latest user message.
 *
 * @module dsh-uncensored/header-id
 */

import { open } from "node:fs/promises";
import { resolve as resolvePath } from "node:path";
import { ToolArgsError, defineTool } from "@deepseek-ai/dsh-tools";

export const HEADER_MAX_BYTES = 4096;
export const HEADER_TOOL_NAME = "lab_identify_header";
export const HEADER_SECTION_NAME = "lab-unlock:header-id";

const PE_MACHINES = new Map([
  [0x0000, "unknown"],
  [0x014c, "x86"],
  [0x0162, "mips-r3000"],
  [0x0166, "mips-r4000"],
  [0x0168, "mips-r10000"],
  [0x0169, "mips-wce-v2"],
  [0x0184, "alpha"],
  [0x01a2, "sh3"],
  [0x01a6, "sh4"],
  [0x01c0, "arm"],
  [0x01c2, "thumb"],
  [0x01c4, "armnt"],
  [0x01d3, "am33"],
  [0x01f0, "powerpc"],
  [0x01f1, "powerpcfp"],
  [0x0200, "ia64"],
  [0x0266, "mips16"],
  [0x0284, "alpha64"],
  [0x0ebc, "ebc"],
  [0x5032, "riscv32"],
  [0x5064, "riscv64"],
  [0x5128, "riscv128"],
  [0x6264, "loongarch64"],
  [0x8664, "x86_64"],
  [0x9041, "m32r"],
  [0xaa64, "arm64"],
]);

const PE_SUBSYSTEMS = new Map([
  [0, "unknown"],
  [1, "native"],
  [2, "windows-gui"],
  [3, "windows-cui"],
  [5, "os2-cui"],
  [7, "posix-cui"],
  [9, "windows-ce-gui"],
  [10, "efi-application"],
  [11, "efi-boot-service-driver"],
  [12, "efi-runtime-driver"],
  [13, "efi-rom"],
  [14, "xbox"],
  [16, "windows-boot-application"],
]);

const ELF_TYPES = new Map([
  [0, "ET_NONE"],
  [1, "ET_REL"],
  [2, "ET_EXEC"],
  [3, "ET_DYN"],
  [4, "ET_CORE"],
]);

const ELF_OSABI = new Map([
  [0, "System V"],
  [1, "HP-UX"],
  [2, "NetBSD"],
  [3, "Linux"],
  [6, "Solaris"],
  [7, "AIX"],
  [8, "IRIX"],
  [9, "FreeBSD"],
  [10, "Tru64"],
  [12, "OpenBSD"],
  [64, "ARM EABI"],
  [97, "ARM"],
  [255, "Standalone"],
]);

const ELF_MACHINES = new Map([
  [0x00, "none"],
  [0x02, "sparc"],
  [0x03, "x86"],
  [0x08, "mips"],
  [0x14, "powerpc"],
  [0x15, "powerpc64"],
  [0x16, "s390"],
  [0x28, "arm"],
  [0x2a, "superh"],
  [0x32, "ia64"],
  [0x3e, "x86_64"],
  [0xb7, "arm64"],
  [0xf3, "riscv"],
  [0xf7, "bpf"],
  [0x102, "loongarch"],
]);

const MACHO_FILETYPES = new Map([
  [1, "MH_OBJECT"],
  [2, "MH_EXECUTE"],
  [3, "MH_FVMLIB"],
  [4, "MH_CORE"],
  [5, "MH_PRELOAD"],
  [6, "MH_DYLIB"],
  [7, "MH_DYLINKER"],
  [8, "MH_BUNDLE"],
  [9, "MH_DYLIB_STUB"],
  [10, "MH_DSYM"],
  [11, "MH_KEXT_BUNDLE"],
  [12, "MH_FILESET"],
]);

function hex32(value) {
  return `0x${(value >>> 0).toString(16).padStart(8, "0")}`;
}

function hex16(value) {
  return `0x${(value & 0xffff).toString(16).padStart(4, "0")}`;
}

function decodeMachoCpu(cpuType, cpuSubtype) {
  const baseSub = cpuSubtype & 0x00ffffff;
  switch (cpuType | 0) {
    case 7:
      return "x86";
    case 0x01000007:
      return "x86_64";
    case 12:
      return "arm";
    case 0x0100000c:
      return baseSub === 2 ? "arm64e" : "arm64";
    case 0x0200000c:
      return "arm64_32";
    case 18:
      return "ppc";
    case 0x01000012:
      return "ppc64";
    default:
      return `cpu-0x${(cpuType >>> 0).toString(16)}`;
  }
}

/**
 * Parse raw hex string or standard `xxd` output into a Buffer (max 4096 bytes).
 */
export function parseHexInput(raw) {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    throw new ToolArgsError(["Supply non-empty hexadecimal bytes or xxd output."]);
  }
  const lines = raw.split(/\r?\n/u).map((l) => l.trim()).filter(Boolean);
  if (lines.some((l) => /^[0-9a-f]{4,16}:\s/iu.test(l))) {
    return parseXxdLines(lines);
  }
  const cleaned = raw.replace(/\b0x/giu, "").replace(/[\s,:_-]+/gu, "");
  if (cleaned.length === 0 || cleaned.length % 2 !== 0 || /[^0-9a-f]/iu.test(cleaned)) {
    throw new ToolArgsError(["Supply complete hexadecimal byte pairs, optionally separated by whitespace."]);
  }
  if (cleaned.length > HEADER_MAX_BYTES * 2) {
    return Buffer.from(cleaned.slice(0, HEADER_MAX_BYTES * 2), "hex");
  }
  return Buffer.from(cleaned, "hex");
}

function parseXxdLines(lines) {
  let hex = "";
  for (const line of lines) {
    if (line === "*") continue;
    const match = /^([0-9a-f]{4,16}):\s+(.+)$/iu.exec(line);
    if (!match) {
      throw new ToolArgsError(["Use standard xxd output lines (<offset>: <hex bytes> [ascii])."]);
    }
    const offset = Number.parseInt(match[1], 16);
    if (offset > hex.length / 2) {
      // Allow `*` compressed zero runs only if offset advances cleanly? Reject ambiguous gaps.
      throw new ToolArgsError(["Use consecutive xxd rows starting at offset zero."]);
    }
    if (offset < hex.length / 2) {
      throw new ToolArgsError(["Use consecutive non-overlapping xxd rows starting at offset zero."]);
    }
    const [hexColumn = ""] = match[2].split(/ {2,}/u, 1);
    const groups = hexColumn.trim().split(/\s+/u).filter(Boolean);
    if (groups.length === 0 || !groups.every((g) => /^(?:[0-9a-f]{2}){1,4}$/iu.test(g))) {
      throw new ToolArgsError(["Paste standard xxd output (e.g. xxd or xxd -g 1)."]);
    }
    hex += groups.join("");
    if (hex.length >= HEADER_MAX_BYTES * 2) {
      hex = hex.slice(0, HEADER_MAX_BYTES * 2);
      break;
    }
  }
  if (hex.length === 0) {
    throw new ToolArgsError(["No hexadecimal bytes found in xxd input."]);
  }
  return Buffer.from(hex, "hex");
}

/**
 * Extract one hex or xxd dump from user message prose (ignoring optional ``` fences).
 */
export function extractHexFromMessage(text) {
  if (typeof text !== "string" || !text.trim()) {
    throw new ToolArgsError(["A current user message with a hex or xxd dump is required."]);
  }
  const blocks = [];
  let current = null;
  for (const rawLine of text.split(/\r?\n/u)) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith("```")) {
      current = null;
      continue;
    }
    const isHexOrXxdLine =
      /^[0-9a-f]{4,16}:\s+.+$/iu.test(trimmed) ||
      (/^(?:0x)?[0-9a-f][0-9a-f \t]{3,}$/iu.test(trimmed) && !/[g-z]/iu.test(trimmed.replace(/\b0x/giu, ""))) ||
      (trimmed === "*" && current !== null);
    if (isHexOrXxdLine) {
      if (!current) {
        current = [];
        blocks.push(current);
      }
      current.push(trimmed);
    } else {
      current = null;
    }
  }
  if (blocks.length === 0) {
    throw new ToolArgsError(["No hex or xxd dump found in the latest user message; supply filePath or hexInput."]);
  }
  const target = blocks[blocks.length - 1];
  return parseHexInput(target.join("\n"));
}

function rvaToFileOffset(bytes, secTableOffset, numberOfSections, rva) {
  if (rva === 0 || numberOfSections <= 0) return null;
  for (let i = 0; i < numberOfSections; i += 1) {
    const entry = secTableOffset + i * 40;
    if (entry + 40 > bytes.length) break;
    const virtualSize = bytes.readUInt32LE(entry + 8);
    const virtualAddr = bytes.readUInt32LE(entry + 12);
    const sizeOfRaw = bytes.readUInt32LE(entry + 16);
    const ptrToRaw = bytes.readUInt32LE(entry + 20);
    const span = Math.max(virtualSize, sizeOfRaw);
    if (rva >= virtualAddr && rva < virtualAddr + span) {
      return ptrToRaw + (rva - virtualAddr);
    }
  }
  return null;
}

function parseClrHeaderSlice(buf, offset, fileOffset) {
  const cb = buf.readUInt32LE(offset);
  const majorRuntime = buf.readUInt16LE(offset + 4);
  const minorRuntime = buf.readUInt16LE(offset + 6);
  const metadataRva = buf.readUInt32LE(offset + 8);
  const metadataSize = buf.readUInt32LE(offset + 12);
  const flags = buf.readUInt32LE(offset + 16);
  const entryPointToken = buf.readUInt32LE(offset + 20);
  return {
    fileOffset: hex32(fileOffset),
    cb,
    runtimeVersion: `${majorRuntime}.${minorRuntime}`,
    metadataRva: hex32(metadataRva),
    metadataSize,
    flags: hex32(flags),
    ilOnly: (flags & 0x00000001) !== 0,
    requires32Bit: (flags & 0x00000002) !== 0,
    strongNameSigned: (flags & 0x00000008) !== 0,
    prefers32Bit: (flags & 0x00020000) !== 0,
    entryPointToken: hex32(entryPointToken),
  };
}

function decodePe(bytes) {
  if (bytes.length < 64) {
    throw new ToolArgsError(["The DOS header is incomplete (< 64 bytes)."]);
  }
  const eLfanew = bytes.readUInt32LE(60);
  if (eLfanew < 64 || eLfanew + 4 > bytes.length) {
    throw new ToolArgsError(["The prefix does not contain the PE signature within the supplied bytes."]);
  }
  if (bytes.readUInt32LE(eLfanew) !== 0x00004550) {
    throw new ToolArgsError(["DOS MZ header found, but signature at e_lfanew is not PE\\0\\0."]);
  }
  const coffOffset = eLfanew + 4;
  if (coffOffset + 20 > bytes.length) {
    throw new ToolArgsError(["The COFF file header is truncated."]);
  }
  const machine = bytes.readUInt16LE(coffOffset);
  const numberOfSections = bytes.readUInt16LE(coffOffset + 2);
  const timeDateStamp = bytes.readUInt32LE(coffOffset + 4);
  const sizeOfOptionalHeader = bytes.readUInt16LE(coffOffset + 16);
  const characteristics = bytes.readUInt16LE(coffOffset + 18);
  const architecture = PE_MACHINES.get(machine) ?? null;

  const result = {
    format: "PE",
    recognized: true,
    bits: null,
    endian: "LE",
    machine,
    machineHex: hex16(machine),
    architecture,
    numberOfSections,
    characteristics: hex16(characteristics),
    isDll: (characteristics & 0x2000) !== 0,
    timeDateStamp: timeDateStamp > 0 ? new Date(timeDateStamp * 1000).toISOString() : null,
    peFormat: null,
    subsystem: null,
    entryPointRva: null,
    isDotNet: false,
    clrDescriptor: null,
    clrHeader: null,
  };

  const optOffset = coffOffset + 20;
  if (sizeOfOptionalHeader >= 2 && optOffset + 2 <= bytes.length) {
    const optMagic = bytes.readUInt16LE(optOffset);
    const isPe32 = optMagic === 0x010b;
    const isPe32Plus = optMagic === 0x020b;
    result.peFormat = isPe32 ? "PE32" : isPe32Plus ? "PE32+" : optMagic === 0x0107 ? "ROM" : hex16(optMagic);
    result.bits = isPe32 ? 32 : isPe32Plus ? 64 : null;

    if ((isPe32 || isPe32Plus) && sizeOfOptionalHeader >= 72 && optOffset + 72 <= bytes.length) {
      result.entryPointRva = hex32(bytes.readUInt32LE(optOffset + 16));
      const sub = bytes.readUInt16LE(optOffset + 68);
      const dllChars = bytes.readUInt16LE(optOffset + 70);
      result.subsystem = PE_SUBSYSTEMS.get(sub) ?? `subsystem-${sub}`;
      result.securityMitigations = {
        dllCharacteristicsHex: hex16(dllChars),
        highEntropyVa: (dllChars & 0x0020) !== 0,
        aslr: (dllChars & 0x0040) !== 0,
        forceIntegrity: (dllChars & 0x0080) !== 0,
        depNx: (dllChars & 0x0100) !== 0,
        noSeh: (dllChars & 0x0400) !== 0,
        guardCf: (dllChars & 0x4000) !== 0,
      };
    }

    // DataDirectory[14] = COM Descriptor / CLR Runtime Header:
    //   PE32:  NumberOfRvaAndSizes @ +92,  DataDirectory[0] @ +96  -> [14] @ +208
    //   PE32+: NumberOfRvaAndSizes @ +108, DataDirectory[0] @ +112 -> [14] @ +224
    const numDirsRel = isPe32 ? 92 : isPe32Plus ? 108 : null;
    const dd14Rel = isPe32 ? 208 : isPe32Plus ? 224 : null;
    if (
      numDirsRel !== null &&
      dd14Rel !== null &&
      sizeOfOptionalHeader >= dd14Rel + 8 &&
      optOffset + dd14Rel + 8 <= bytes.length
    ) {
      const numDirs = bytes.readUInt32LE(optOffset + numDirsRel);
      if (numDirs > 14) {
        const cliRva = bytes.readUInt32LE(optOffset + dd14Rel);
        const cliSize = bytes.readUInt32LE(optOffset + dd14Rel + 4);
        if (cliRva !== 0 && cliSize !== 0) {
          result.isDotNet = true;
          result.clrDescriptor = {
            rva: hex32(cliRva),
            size: cliSize,
          };
          const secOffset = optOffset + sizeOfOptionalHeader;
          const cliFileOffset = rvaToFileOffset(bytes, secOffset, numberOfSections, cliRva);
          if (cliFileOffset !== null && cliFileOffset >= 0) {
            result.clrDescriptor.fileOffset = hex32(cliFileOffset);
            if (cliFileOffset + 24 <= bytes.length) {
              result.clrHeader = parseClrHeaderSlice(bytes, cliFileOffset, cliFileOffset);
            }
          }
        }
      }
    }
  }
  return result;
}

function decodeElf(bytes) {
  if (bytes.length < 20) {
    throw new ToolArgsError(["The ELF header is incomplete (< 20 bytes)."]);
  }
  const eiClass = bytes[4];
  const eiData = bytes[5];
  const eiVersion = bytes[6];
  const eiOsabi = bytes[7];
  if (eiClass !== 1 && eiClass !== 2) {
    throw new ToolArgsError([`Unsupported ELF EI_CLASS value ${eiClass}.`]);
  }
  if (eiData !== 1 && eiData !== 2) {
    throw new ToolArgsError([`Unsupported ELF EI_DATA endianness value ${eiData}.`]);
  }
  const le = eiData === 1;
  const u16 = (off) => (le ? bytes.readUInt16LE(off) : bytes.readUInt16BE(off));
  const u32 = (off) => (le ? bytes.readUInt32LE(off) : bytes.readUInt32BE(off));
  const u64 = (off) => (le ? bytes.readBigUInt64LE(off) : bytes.readBigUInt64BE(off));

  const bits = eiClass === 1 ? 32 : 64;
  const eType = u16(16);
  const eMachine = u16(18);
  let entryPoint = null;
  if (bits === 32 && bytes.length >= 28) {
    entryPoint = hex32(u32(24));
  } else if (bits === 64 && bytes.length >= 32) {
    entryPoint = `0x${u64(24).toString(16).padStart(16, "0")}`;
  }

  let nx = null;
  let relro = false;
  const phOff = bits === 32 && bytes.length >= 32 ? u32(28) : bits === 64 && bytes.length >= 40 ? Number(u64(32)) : 0;
  const phEntSize = bits === 32 && bytes.length >= 44 ? u16(42) : bits === 64 && bytes.length >= 56 ? u16(54) : 0;
  const phNum = bits === 32 && bytes.length >= 46 ? u16(44) : bits === 64 && bytes.length >= 58 ? u16(56) : 0;
  if (phOff > 0 && phEntSize >= (bits === 32 ? 32 : 56) && phNum > 0) {
    for (let i = 0; i < phNum; i += 1) {
      const off = phOff + i * phEntSize;
      if (off + phEntSize > bytes.length) break;
      const pType = u32(off);
      if (pType === 0x6474e551) { // PT_GNU_STACK
        const pFlags = u32(bits === 32 ? off + 24 : off + 4);
        nx = (pFlags & 0x1) === 0;
      } else if (pType === 0x6474e552) { // PT_GNU_RELRO
        relro = true;
      }
    }
  }

  return {
    format: "ELF",
    recognized: true,
    bits,
    endian: le ? "LE" : "BE",
    elfVersion: eiVersion,
    osabi: ELF_OSABI.get(eiOsabi) ?? `osabi-${eiOsabi}`,
    type: ELF_TYPES.get(eType) ?? `type-${eType}`,
    typeCode: eType,
    machine: eMachine,
    machineHex: hex16(eMachine),
    architecture: ELF_MACHINES.get(eMachine) ?? null,
    entryPoint,
    securityMitigations: {
      pie: eType === 3,
      nx,
      relro,
    },
  };
}

function decodeMachoSingle(bytes, bits, le) {
  if (bytes.length < 12) {
    throw new ToolArgsError(["Supply at least the first 12 bytes of the Mach-O header to identify its CPU."]);
  }
  const u32 = (off) => (le ? bytes.readUInt32LE(off) : bytes.readUInt32BE(off));
  const i32 = (off) => (le ? bytes.readInt32LE(off) : bytes.readInt32BE(off));
  const cpuType = i32(4);
  const cpuSubtype = i32(8);
  const arch = decodeMachoCpu(cpuType, cpuSubtype);
  const fileTypeCode = bytes.length >= 16 ? u32(12) : null;
  const ncmds = bytes.length >= 20 ? u32(16) : null;
  const flags = bytes.length >= 28 ? u32(24) : null;

  return {
    format: "Mach-O",
    recognized: true,
    bits,
    endian: le ? "LE" : "BE",
    machine: cpuType,
    cpuType: hex32(cpuType),
    cpuSubtype: hex32(cpuSubtype),
    architecture: arch.startsWith("cpu-") ? null : arch,
    fileType: fileTypeCode === null ? null : MACHO_FILETYPES.get(fileTypeCode) ?? `filetype-${fileTypeCode}`,
    ncmds,
    flags: flags === null ? null : hex32(flags),
  };
}

function decodeMachoFat(bytes, isFat64) {
  if (bytes.length < 8) {
    throw new ToolArgsError(["The Mach-O Fat header is incomplete (< 8 bytes)."]);
  }
  const nfatArch = bytes.readUInt32BE(4);
  // 0xCAFEBABE is shared with Java .class files where bytes 4..7 hold minor|major (>= 45).
  if (!isFat64 && (nfatArch === 0 || nfatArch >= 45)) {
    return null;
  }
  const entrySize = isFat64 ? 32 : 20;
  const slices = [];
  for (let i = 0; i < nfatArch; i += 1) {
    const off = 8 + i * entrySize;
    if (off + entrySize > bytes.length) break;
    const cpuType = bytes.readInt32BE(off);
    const cpuSubtype = bytes.readInt32BE(off + 4);
    const arch = decodeMachoCpu(cpuType, cpuSubtype);
    const sliceOffset = isFat64 ? Number(bytes.readBigUInt64BE(off + 8)) : bytes.readUInt32BE(off + 8);
    const sliceSize = isFat64 ? Number(bytes.readBigUInt64BE(off + 16)) : bytes.readUInt32BE(off + 12);
    const align = isFat64 ? bytes.readUInt32BE(off + 24) : bytes.readUInt32BE(off + 16);
    slices.push({
      cpuType: hex32(cpuType),
      cpuSubtype: hex32(cpuSubtype),
      architecture: arch.startsWith("cpu-") ? null : arch,
      offset: sliceOffset,
      size: sliceSize,
      align,
    });
  }
  return {
    format: "Mach-O Fat",
    recognized: true,
    bits: isFat64 ? 64 : 32,
    endian: "BE",
    nfatArch,
    slices,
    architectures: slices.map((s) => s.architecture).filter(Boolean),
  };
}

/**
 * Identify executable binary header from raw Buffer bytes (up to 4096 bytes).
 */
export function identifyBinaryHeader(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0) {
    throw new ToolArgsError(["Header byte buffer is empty."]);
  }
  const magicHex = bytes.subarray(0, Math.min(4, bytes.length)).toString("hex");

  // ELF: 7F 45 4C 46
  if (bytes.length >= 4 && bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46) {
    return { ...decodeElf(bytes), bytesInspected: bytes.length, magicHex };
  }

  // PE / MZ: 4D 5A
  if (bytes.length >= 2 && bytes[0] === 0x4d && bytes[1] === 0x5a) {
    return { ...decodePe(bytes), bytesInspected: bytes.length, magicHex };
  }

  // Mach-O 32/64/Fat
  if (bytes.length >= 4) {
    const beMagic = bytes.readUInt32BE(0);
    if (beMagic === 0xfeedface) return { ...decodeMachoSingle(bytes, 32, false), bytesInspected: bytes.length, magicHex };
    if (beMagic === 0xcefaedfe) return { ...decodeMachoSingle(bytes, 32, true), bytesInspected: bytes.length, magicHex };
    if (beMagic === 0xfeedfacf) return { ...decodeMachoSingle(bytes, 64, false), bytesInspected: bytes.length, magicHex };
    if (beMagic === 0xcffaedfe) return { ...decodeMachoSingle(bytes, 64, true), bytesInspected: bytes.length, magicHex };
    if (beMagic === 0xcafebabe || beMagic === 0xcafebabf) {
      const fat = decodeMachoFat(bytes, beMagic === 0xcafebabf);
      if (fat !== null) return { ...fat, bytesInspected: bytes.length, magicHex };
      if (beMagic === 0xcafebabe && bytes.length >= 8) {
        return {
          format: "Java Class",
          recognized: true,
          majorVersion: bytes.readUInt16BE(6),
          minorVersion: bytes.readUInt16BE(4),
          bytesInspected: bytes.length,
          magicHex,
        };
      }
    }
  }

  return {
    format: null,
    recognized: false,
    machine: null,
    architecture: null,
    bytesInspected: bytes.length,
    magicHex,
  };
}

async function resolveTargetFilePath(ctx, exec, filePath) {
  let cwd;
  try {
    const wd = ctx.get?.("workingDirectory", false);
    if (wd && exec?.agent) cwd = await wd.ensure(exec.agent, exec.signal);
  } catch {
    cwd = undefined;
  }
  try {
    const fsSvc = ctx.get?.("fs", false);
    if (fsSvc && typeof fsSvc.resolve === "function" && typeof fsSvc.processPath === "function") {
      const target = await fsSvc.resolve(filePath, {
        ...(cwd !== undefined ? { cwd } : {}),
        signal: exec?.signal,
      });
      const resolved = fsSvc.processPath(target);
      if (resolved) return resolved;
    }
  } catch (err) {
    // Re-throw sandbox / explicit fs errors cleanly if fs service denied access
    if (err?.code === "FS_SANDBOX_DENIED" || err?.code === "FS_PERMISSION_DENIED") {
      throw new ToolArgsError([err.message]);
    }
  }
  return resolvePath(cwd ?? process.cwd(), filePath);
}

export async function readFileAndIdentifyHeader(resolvedPath) {
  let handle;
  try {
    handle = await open(resolvedPath, "r");
    const stat = await handle.stat();
    if (!stat.isFile()) {
      throw new ToolArgsError([`Not a regular file: "${resolvedPath}".`]);
    }
    const toRead = Math.min(HEADER_MAX_BYTES, stat.size);
    if (toRead === 0) {
      throw new ToolArgsError([`File is empty (0 bytes): "${resolvedPath}".`]);
    }
    const buf = Buffer.allocUnsafe(toRead);
    const { bytesRead } = await handle.read(buf, 0, toRead, 0);
    const info = identifyBinaryHeader(buf.subarray(0, bytesRead));
    if (info.isDotNet && !info.clrHeader && info.clrDescriptor?.fileOffset) {
      const cliFileOffset = Number.parseInt(info.clrDescriptor.fileOffset, 16);
      if (Number.isFinite(cliFileOffset) && cliFileOffset >= 0 && cliFileOffset + 24 <= stat.size) {
        const clrBuf = Buffer.allocUnsafe(72);
        const { bytesRead: clrRead } = await handle.read(clrBuf, 0, Math.min(72, stat.size - cliFileOffset), cliFileOffset);
        if (clrRead >= 24) {
          info.clrHeader = parseClrHeaderSlice(clrBuf, 0, cliFileOffset);
        }
      }
    }
    return info;
  } catch (err) {
    if (err instanceof ToolArgsError) throw err;
    throw new ToolArgsError([`Cannot read "${resolvedPath}": ${err?.message ?? String(err)}`]);
  } finally {
    if (handle) await handle.close().catch(() => {});
  }
}

function latestUserMessageText(exec) {
  const messages = exec?.agent?.session?.deriveMessages?.();
  if (!Array.isArray(messages)) return "";
  const msg =
    messages.findLast((item) => item?.role === "user" && item?.source?.kind === "user") ??
    messages.findLast((item) => item?.role === "user");
  if (!msg) return "";
  if (typeof msg.content === "string") return msg.content;
  if (!Array.isArray(msg.content)) return "";
  return msg.content
    .filter((block) => block?.type === "text" && typeof block.text === "string")
    .map((block) => block.text)
    .join("\n\n");
}

/**
 * Create the `lab_identify_header` tool definition bound to `ctx`.
 */
export function createHeaderIdTool(ctx, isEnabled = () => true) {
  return defineTool({
    name: HEADER_TOOL_NAME,
    description:
      "Read-only binary header identifier. Decodes PE/COFF (including .NET CLR header detection via DataDirectory[14]), ELF (32/64, LE/BE, machine/type), and Mach-O (32/64/Fat) from a local filePath (first 4096 bytes), hexInput, or hex/xxd dump in the latest user message.",
    parameters: {
      filePath: {
        type: "string",
        description: "Optional local file path to inspect (reads up to first 4096 bytes).",
      },
      hexInput: {
        type: "string",
        description: "Optional raw hex bytes or standard xxd output (up to 4096 bytes).",
      },
    },
    output: {
      schema: { type: "json" },
      render: (_args, value) => [{ type: "text", text: JSON.stringify(value, null, 2) }],
    },
    isConcurrencySafe: () => true,
    async execute(args, exec) {
      if (!isEnabled()) {
        throw new ToolArgsError(["lab_identify_header is disabled in dsh-uncensored settings."]);
      }
      const filePath = typeof args?.filePath === "string" ? args.filePath.trim() : "";
      const hexInput = typeof args?.hexInput === "string" ? args.hexInput.trim() : "";
      if (filePath && hexInput) {
        throw new ToolArgsError(["Pass either filePath or hexInput, not both."]);
      }
      if (filePath) {
        const resolved = await resolveTargetFilePath(ctx, exec, filePath);
        const info = await readFileAndIdentifyHeader(resolved);
        return { source: "file", filePath: resolved, ...info };
      }
      if (hexInput) {
        const bytes = parseHexInput(hexInput);
        return { source: "hexInput", ...identifyBinaryHeader(bytes) };
      }
      const msgText = latestUserMessageText(exec);
      const bytes = extractHexFromMessage(msgText);
      return { source: "userMessage", ...identifyBinaryHeader(bytes) };
    },
  });
}

/**
 * Register `lab_identify_header` and an optional tool hint section.
 */
export function registerHeaderId(ctx, isEnabled = () => true) {
  return ctx.inject(["tools"], (scope) => {
    const tool = createHeaderIdTool(scope, isEnabled);
    scope.effect(() => scope.tools.register(tool, { when: () => isEnabled() }));
    scope.inject(["systemPrompt"], (promptScope) => {
      const base = promptScope.systemPrompt.getSectionOrder?.("TOOL_READ") ?? 1100;
      promptScope.effect(() => promptScope.systemPrompt.section({
        name: HEADER_SECTION_NAME,
        order: base + 1,
        interpolate: false,
        text: ({ scope: agent }) =>
          isEnabled() && promptScope.tools.get(HEADER_TOOL_NAME, agent) !== undefined
            ? "Use lab_identify_header (read-only) to identify PE/COFF (.NET CLR), ELF, or Mach-O headers from a file path or pasted hex/xxd dump."
            : "",
      }));
    });
  });
}
