---
name: re-triage
description: "First-pass triage and routing for unknown binaries, firmware, installers, .NET assemblies, APKs, and suspicious artifacts: format ID, hashes, strings, entropy, packing checks, IOC inventory, and tool selection."
whenToUse: "Starting analysis on an unknown binary, DLL, installer, archive, or artifact before selecting deeper static or dynamic tooling."
---

# RE Triage & Artifact Routing

Inventory first with bounded, reproducible reads before committing to heavy decompilation or execution.

## 1. Local Inventory & Header Identification

1. Capture size, hashes, magic, entropy, and initial strings:
   ```powershell
   node "$env:DSH_UNCENSORED_ROOT/scripts/sample.mjs" "<TARGET_PATH>" --out inventory.json
   ```
   Or call `lab_identify_header` directly on the file/header bytes for instant signature triage.
2. Check if it is an archive/container before reversing the wrapper (`zip`, `msi`, `7z`, `Inno`, `NSIS`, `PyInstaller`, `electron/asar`, `APK`, `IPA`):
   ```powershell
   7z l "<TARGET_PATH>"
   ```
3. Classify **PE vs .NET CLR**:
   - Do **not** launch Ghidra on a pure `.NET` managed assembly (`BSJB` metadata signature / COM descriptor directory present). Route `.NET` directly to `re-dotnet-pe` (`ilspycmd` / `NETReactorSlayer`).
   - Mixed-mode C++/CLI or P/Invoke callers route `.NET` wrappers to `tools\decomp` and native exports (`DllImport` targets) to Ghidra.

## 2. Structural & Packing Checks

| Signal | Likely meaning | Next action |
| --- | --- | --- |
| Entropy > 7.2 over `.text` / whole file | Packed, encrypted, or compressed payload | Identify packer (`die`, section names `.UPX`/`.themida`/`.vmp`), locate unpacker stub or dump memory after `VirtualProtect` (`re-dynamic-frida`) |
| Tiny import table (`LoadLibraryA`, `GetProcAddress`, `VirtualAlloc`) | Dynamic API resolution or loader stub | Expect runtime IAT/hash resolution; trace `GetProcAddress` or memory decode |
| Huge section with normal entropy + `runtime.main` / `rustc` strings | Stripped Go or Rust static binary | Recover symbols/itab/strings first (`re-dotnet-pe` / Ghidra Go scripts) |
| High-entropy overlay after PE EOF or `.rsrc` blob | Appended config, archive, or second-stage payload | Inspect overlay bytes at PE end / resource directory |
| Embedded certs, URLs, PDB paths, compiler stamps | Attribution / build context / config clues | Record in casebook; verify behavior in code before trusting strings |

## 3. Initial Artifact Questions (Answer Before Deep Dive)

1. **Format & ABI:** architecture (`x86`, `x64`, `arm64`, `MSIL`), subsystem (GUI/console/driver/DLL/SO), stripped vs symbols present.
2. **Entry & Boundaries:** `EntryPoint`, `DllMain` / exported functions, service main, JNI `Java_*` or COM/WinRT activation factories.
3. **Host Surface:** network APIs (`WinHTTP`, `curl`, `libssl`, `System.Net.Http`), crypto APIs (`BCrypt*`, `EVP_*`, `System.Security.Cryptography`), hardware/OS IDs (`WMI`, `SetupDi*`, `Registry`, `SMBIOS`), persistence/evasion hooks.

## 4. Deeper Triage & IOC Discipline

When inspecting suspected malware or extracting indicators:
- Never execute untrusted samples directly on the main workstation; stay static or use an isolated VM with simulated DNS/HTTP.
- Record **VA, RVA, and raw file offset** distinctly — never confuse in-memory addresses with disk offsets.
- Separate **observed facts** (exact hash, offset, instruction, import) from **inferred intent**, and log every artifact in `casefile.mjs` (`re-protocol-patch`).

## References

- Local & cross-platform tool selection matrix: `references/tool-matrix.md`
