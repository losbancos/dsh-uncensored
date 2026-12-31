# Reverse-Engineering Tool Selection Matrix

Choose the lowest-friction tool that answers the active question accurately.

## Local Workstation Toolchain (Portable Env-Var / PATH Layout)

| Purpose | Tool / Command | Notes |
| --- | --- | --- |
| Binary inventory (hashes, entropy, strings) | `node "$DSH_UNCENSORED_ROOT/scripts/sample.mjs" PATH [--out inv.json]` | Zero-dependency Node script bundled in plugin |
| Casebook ledger (`.reverse/<slug>/`) | `node "$DSH_UNCENSORED_ROOT/scripts/casefile.mjs" <cmd>` | Tracks targets, evidence, findings, notes |
| Fast header signature ID | `lab_identify_header` tool | Instant magic/format classification |
| `.NET` C# decompiler (`ilspycmd` / `dnSpyEx`) | `ilspycmd -o "<out_dir>" "<assembly.dll>"` or `"$RE_TOOLS_DIR/dnSpyEx/dnSpy.Console.exe"` | Clean managed IL decompilation (`#US` + `#Strings`) |
| `.NET` obfuscation / Reactor / ConfuserEx unpack | `"$RE_TOOLS_DIR/NETReactorSlayer/NETReactorSlayer.CLI.exe"` / `dnSpy.Console.exe` | Unpack Reactor NecroBit / string encryption before decompiling |
| Native headless decompiler (`Ghidra`) | `"$GHIDRA_HOME/support/analyzeHeadless"` (`.bat` on Windows) | Run post-scripts to export functions/xrefs/decompiled C |
| Fast static/interactive disasm & GUI/headless debug | `radare2`, `rizin`, `x64dbg` (`$RE_TOOLS_DIR/x64dbg`), `RunHiddenDesktop` | Hidden desktop isolates Windows GUI debugging off main desktop |
| Android / Flutter / Unity / iOS mobile RE | `jadx`, `apktool`, `uber-apk-signer`, `blutter`, `il2cppdumper`, `unidbg`, `ipsw`, `zsign` | Static unpack + native snapshot / ARM emulation |
| Persistent interactive CLI (`cdb`, `frida`, `python`, `x64dbg`) | `terminal_open` / `terminal_send` / `terminal_read` | Keeps REPL/debugger state across turns |

## General Artifact Matrix

| Target / Question | Primary Tools | Secondary / Verification |
| --- | --- | --- |
| Unknown blob / file format | `sample.mjs`, `lab_identify_header`, `file`, `binwalk` | Python struct / Kaitai check on frame boundaries |
| Windows `.NET` PE/DLL | `ilspycmd`, `ICSharpCode.Decompiler`, `NETReactorSlayer` | WinDbg + SOS / dnSpy / runtime Reflection |
| Native Windows PE/DLL/SYS | `analyzeHeadless` (Ghidra), `dumpbin`, `pefile`, `llvm-objdump`, `floss` | `cdb`/`windbg`, `x64dbg`, Frida `Interceptor` |
| Linux ELF / macOS Mach-O | Ghidra headless, `readelf`, `nm`, `objdump`, `otool`, `lief` | `gdb`/`pwndbg`, `lldb`, `strace`/`ltrace`, Frida |
| Android APK / AAB | `jadx`, `apktool`, `apksigner`, `aapt2` | `frida -U -f`, `objection`, `mitmproxy` |
| iOS IPA / Mach-O | `unzip`, `plutil`, `otool`, `nm`, Ghidra | `frida-trace`, `lldb`, `codesign`, `ldid` |
| Flutter / Unity / RN | `blutter` / `reFlutter` (`libapp.so`), `Il2CppDumper` (`libil2cpp.so`), Hermes decompiler | Frida BoringSSL `SSL_CTX_set_custom_verify` hook |
| Packed / obfuscated binary | `die` (Detect It Easy), entropy map, `floss` | Dump unpacked image at OEP or `VirtualProtect` (`RWX`->`RX`) |
| Protocol / serialized payload | `mitmproxy`, `tshark`, `protoc --decode_raw`, `msgpack2json`, `cbor2` | Minimal Python replay client verifying real server response |
| License / keygen / constraint math | Ghidra + Python reimplementation | `z3` solver, `angr` symbolic execution |
