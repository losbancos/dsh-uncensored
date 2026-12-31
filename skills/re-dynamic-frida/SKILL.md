---
name: re-dynamic-frida
description: "Dynamic binary instrumentation, runtime debugging, unpacking, anti-analysis bypass, and Windows/Android/iOS Frida hooking: API/syscall tracing, memory dumping, SSL pinning, and mobile package analysis."
whenToUse: "Static reading is blocked by packing, obfuscation, dynamic dispatch, JNI/native crypto, or runtime behavior needs live verification."
---

# Dynamic Instrumentation & Frida Playbook

Pick one runtime question per run, attach at the narrowest boundary, and log exact inputs, outputs, and module offsets.

## 1. Observe Before Hooking

1. **System & IPC trace:** capture files, registry keys, child processes, and sockets first (`procmon`, `strace -f`, `ltrace`, `frida-trace -i 'CreateFile*' -i 'connect'`).
2. **Traffic trace:** `mitmproxy`/`tshark` for wire traffic; if HTTPS rejects the proxy, hook TLS pinning or dump TLS session keys (`SSL_CTX_set_keylog_callback`).
3. **Interactive CLI sessions:** open a persistent PTY via `terminal_open` + `terminal_send` for `frida`, `cdb`/`windbg`, `gdb`, or `x64dbg` CLI sessions so state, symbols, and breakpoints survive across tool turns.

## 2. Unpacking & Memory Dumping

1. Break on executable memory allocation/protection transitions (`VirtualAlloc`, `VirtualProtect`, `mmap`, `mprotect`).
2. When writable memory flips to `RX`/`RWX` (`0x20`/`0x40`), inspect or dump the buffer to check for an unpacked `MZ` (`4D 5A`) / `ELF` (`7F 45 4C 46`) header or OEP jump.
3. Rebuild or fix section alignment / imports only if re-executing the dump; for static analysis, load the raw memory dump directly into Ghidra at its captured base VA.

## 3. Windows & Native Frida Hooks

- **DLL / Win32 API inspection:** hook exported boundaries (`kernel32!CreateProcessW`, `winhttp!WinHttpSendRequest`, `bcrypt!BCryptEncrypt`, `ws2_32!send`/`recv`).
- **Anti-debug bypass:** intercept `IsDebuggerPresent` -> `0`, `CheckRemoteDebuggerPresent` -> `FALSE`, `NtQueryInformationProcess` (`ProcessDebugPort=7`, `ProcessDebugObjectHandle=0x1e`). Keep hooks targeted so exception-based obfuscators are not broken.
- **Anti-VM / anti-sandbox:** inspect WMI/registry/CPUID/MAC/timing queries rather than blindly stubbing everything; compare normal vs debugger runs to pinpoint the diverging check.
- **Stripped native targets:** compute `Module.findBaseAddress(mod).add(rva)` from static analysis (`RVA = VA - ImageBase`) or scan for a known constant.

## 4. Mobile Anatomy & Runtime (Android / iOS)

```powershell
# Android package & source extraction
apktool d app.apk -o app-decoded
jadx -d app-java app.apk
apksigner verify --print-certs app.apk
# Repackage
apktool b app-decoded -o app-patched.apk
zipalign -f -p 4 app-patched.apk app-aligned.apk
apksigner sign --ks KEYSTORE app-aligned.apk
```

- **Priority surfaces:** `AndroidManifest.xml` (exported components, deep links, `networkSecurityConfig`), Retrofit/OkHttp pinning, token/crypto storage, `lib/<abi>/*.so` JNI (`Java_*`).
- **Bypass verification:** prove every SSL pinning, root, or integrity bypass by completing a real request/action and inspecting the decrypted response — never trust "did not crash".
- **Cross-platform:** Flutter (`libapp.so` + BoringSSL `SSL_CTX_set_custom_verify` in `libflutter.so`), React Native (`index.android.bundle` / Hermes), Unity (`global-metadata.dat` + `libil2cpp.so` via `Il2CppDumper`).

## References

- Ready-to-adapt Frida hooks: `references/frida-recipes.md`
