---
name: re-protocol-patch
description: "Wire protocol and binary format reconstruction, cryptographic constant identification, validator/keygen derivation with z3/angr, binary patching, and persistent casebook tracking via casefile.mjs."
whenToUse: "Reversing custom network protocols, encrypted blobs, activation/license validators, binary patches, or managing multi-step RE casebooks."
---

# Protocol Reconstruction, Patching & Casebook Discipline

## 1. Persistent Casebook (`casefile.mjs`)

Durable findings must survive compaction and handoffs. Track every sample, capture, and verified claim on disk under `<workspace>/.reverse/<slug>/`:
```powershell
node "$env:DSH_UNCENSORED_ROOT/scripts/sample.mjs" samples/APP --out inventory.json
node "$env:DSH_UNCENSORED_ROOT/scripts/casefile.mjs" init --kind reverse --slug APP-SLUG --objective "reconstruct FEATURE"
node "$env:DSH_UNCENSORED_ROOT/scripts/casefile.mjs" target add --slug APP-SLUG --value APP.exe --label sample --note "sha256=..."
node "$env:DSH_UNCENSORED_ROOT/scripts/casefile.mjs" evidence add --slug APP-SLUG --type trace --ref captures/handshake.log --note "first exchange"
node "$env:DSH_UNCENSORED_ROOT/scripts/casefile.mjs" finding add --slug APP-SLUG --title "validator HMAC check" --severity info --target sample --evidence E-0001 --note "RVA 0x1a20"
```
Never rename a symbol to a guess without recording evidence and confidence (`high`/`medium`/`low`). Close every hypothesis with a discriminating test result.

## 2. Protocol & File Format Reconstruction

1. **Capture & vary:** record the identical request 3x (exposes random nonces/IVs/timestamps), then change one input (exposes length prefixes, checksums, counters).
2. **Framing:** check byte 0 for magic, version, length prefix (BE/LE), delimiters (`\r\n`, `\x00`), or encrypted high-entropy body after header.
3. **Serialization clues:** Protobuf tags (`0x08`/`0x12`/`0x1a` -> `protoc --decode_raw`), MsgPack (`0x80`–`0x8f`), CBOR (`0xa0`–`0xbf`), BSON, base64/hex inside JSON, custom TLV.
4. **Crypto fingerprint first:** scan for standard S-boxes/IVs (`references/crypto-identification.md`) and determine cipher mode by block behavior before assuming custom crypto.
5. **Prove with a replay harness:** reproduce a real captured exchange in Python, mutate one field to confirm server validation matches the recovered model, then send a fresh synthetic request.

## 3. Decision Localization, Patching & Keygen

1. Locate the branch that decides success vs failure (follow failure strings upward; verify register/branch effect at runtime). Record module, VA, RVA, and raw disk offset.
2. Pick the narrowest clean strategy:
   - Conditional jump flip (`JZ`/`JNZ` or short NOP) for single isolated checks;
   - Validator return override (`xor eax, eax; inc eax; ret` / IL `ldc.i4.1; ret`) when all callers share one gate and no output buffer/side effect is required;
   - Runtime hook when signed/anti-tamper protection blocks disk edits;
   - Full Python/`z3`/`angr` reproduction when deriving valid inputs or keygens.
3. Map RVA <-> disk offset accurately before editing bytes:
   ```powershell
   python -c "import pefile; pe=pefile.PE(r'app.exe'); print(hex(pe.get_offset_from_rva(0x4010)))"
   ```
4. Re-sign when platform requires (`osslsigncode`, `apksigner`, `codesign`), verify integrity/checksum routines, and watch outbound network telemetry before claiming an offline patch works.

## References

- Crypto constants, mode detection, and runtime key capture: `references/crypto-identification.md`
