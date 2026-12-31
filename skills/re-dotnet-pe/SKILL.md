---
name: re-dotnet-pe
description: "Static reverse engineering for .NET assemblies and native PE/ELF/Mach-O binaries using local ICSharpCode.Decompiler, _us_extract.py, headless Ghidra 12.2, pefile/lief, and decompiler cleanup."
whenToUse: "Decompiling .NET DLLs/EXEs or statically analyzing native functions, structs, imports, cross-references, and stripped binaries."
---

# Static .NET & Native PE/Binary Analysis

## 1. .NET Managed Assemblies (First Choice When CLR Header Exists)

Never use native disassembly on pure `.NET` IL binaries: native disassemblers miss the `#US`/`#Strings` metadata heaps and show raw stub thunks instead of classes and methods.

### Fast String / Metadata Extraction & Decompilation (`ilspycmd`, `NETReactorSlayer`, `dnSpyEx`)
```powershell
# Decompile clean assembly directly via ILSpy CLI:
ilspycmd -o "<out_dir>" "<path\to\assembly.dll>"

# Unpack .NET Reactor / NecroBit / ConfuserEx string encryption first when obfuscated:
& "$env:RE_TOOLS_DIR\NETReactorSlayer\NETReactorSlayer.CLI.exe" "<path\to\assembly.dll>"
& "$env:RE_TOOLS_DIR\dnSpyEx\dnSpy.Console.exe" -o "<out_dir>" "<path\to\assembly.dll>"
```
- `ilspycmd` and `dnSpyEx` (`$RE_TOOLS_DIR/dnSpyEx`) handle clean decompilation and quick IL edits cleanly.
- Filter narrowly on large assemblies (`Auth`, `Crypto`, `Client`, `License`) to keep decompiled output lean.
- Compiler-generated async state machines (`<MethodName>d__NN`) occasionally fail decompilation; inspect the parent method or enclosing class directly.
- Map mixed-mode P/Invoke boundaries via `[DllImport("...")]` attributes and switch to Ghidra for the target native `.dll`.

## 2. Native Binaries — Ghidra Headless Workflow

Point `$GHIDRA_HOME` at your local Ghidra installation and use temporary/scratch project directories outside source folders when scripting headless runs:
```powershell
& "$env:GHIDRA_HOME\support\analyzeHeadless.bat" `
  "<proj_dir>" "<proj_name>" `
  -import "<target_binary>" `
  -scriptPath "<scripts_dir>" `
  -postScript "<ExportDecompOrXrefs.java|py>" `
  -deleteProject
```
Keep a persistent Ghidra project directory (omit `-deleteProject`, use `-process` on repeat queries) once the binary takes >30s to auto-analyze.

## 3. Native Entry & Graph Navigation

1. **Anchor from ground truth:** entry point (`EntryPoint` / `main` / `WinMain` / `DllMain` / exported ordinals), unique log/error strings, crypto constants, or import xrefs (`CryptEncrypt`, `BCrypt*`, `WinHttp*`, `DeviceIoControl`).
2. **Work backward on failure branches:** trace from the error string or non-zero return code upward to the validator/branch condition.
3. **Inspect structure before details:** inspect function call tree, caller count, and callee fan-out first; defer reading leaf utility helpers.
4. **Normalize addresses immediately:** convert Ghidra/IDA image-base VA <-> RVA (`VA - ImageBase`) <-> raw file offset via `pefile`:
   ```powershell
   python -c "import pefile; pe=pefile.PE(r'app.exe'); print(hex(pe.get_offset_from_rva(0x12340)))"
   ```

## 4. Decompiler Cleanup & Hard Binaries

Decompilers misread ABI boundaries until types and calling conventions are fixed:
- Set exact parameter types, calling convention (`__thiscall`, `__fastcall`, `__stdcall`, SysV/Win64), and struct field offsets so indirect calls (`*(vtable + 0x18)`) become readable.
- Mark non-returning wrappers (`abort`, `exit`, `__fastfail`, panic helpers) so control flow stops bleeding into unrelated blocks.
- **Go / Rust:** locate `.gopclntab` / string tables before trusting function splits; avoid manually reading hundreds of runtime scheduler/std wrapper functions.
- **C++:** reconstruct vtable arrays and RTTI type descriptors (`??_7...`) to connect base interface calls to concrete implementations.
- **Stripped / obfuscated control flow:** inspect control-flow flattening switch dispatchers or opaque predicates statically, then confirm dead branches dynamically before spending hours unfolding them by hand.
