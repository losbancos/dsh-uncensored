# Crypto Identification Reference

## Standard Constant Fingerprints

| Constant (hex, first bytes) | Primitive | Notes |
| --- | --- | --- |
| `63 7c 77 7b f2 6b 6f c5` | AES S-box | Full 256-byte forward S-box |
| `52 09 6a d5 30 36 a5 38` | AES inverse S-box | Decryption S-box |
| `c6 63 63 a6` | AES MixColumns | Often inlined in compact AES |
| `6a 09 e6 67 bb 67 ae 85` | SHA-256 IV (BE) | H0..H3 big-endian |
| `67 e6 09 6a 85 ae 67 bb` | SHA-256 IV (LE) | Common in compiled native code |
| `42 8a 2f 98` | SHA-256 round constant `K[0]` | Matches compression / HMAC |
| `ed b8 83 20 5a 8d f6 cb` | SHA-512 IV | First 8 bytes of 64-bit state |
| `01 23 45 67 89 ab cd ef` | MD5 / SHA-1 load | Weak signal alone; confirm compression |
| `00 00 00 00 01 00 00 00` / `28 00 00 00` | CRC32 table | Polynomial `0xEDB88320`, 256 DWORD entries |
| `65 78 70 61 6e 64 20 33` (`expand 32-byte k`) | ChaCha20 / Salsa20 | Sigma constant (`9e 37 79 b9 ...` for TEA/XTEA) |
| `01 00 01 00` | RSA public exponent `65537` | Look adjacent to modulus |
| `30 82` | ASN.1 DER `SEQUENCE` | Embedded X.509 cert / PKCS#1/8 key |

## Block Cipher Modes & Custom Constructions

| Observation | Likely Mode / Cipher |
| --- | --- |
| Identical 16-byte plaintext blocks yield identical ciphertext blocks | ECB |
| Flipping first IV block corrupts only first decrypted block + bit-flips second | CBC (PKSC#7 length = rounded +16) |
| Ciphertext length = plaintext + 16, trailing 16 bytes fail auth if modified | GCM / Poly1305 AEAD tag |
| Same XOR keystream reused across messages | CTR/stream with fixed nonce (XOR ciphertexts reveals plaintext diff) |
| 8-byte blocks, 16 rounds | DES / 3DES / Blowfish |
| 256-byte identity array (`00..ff`) swap loop | RC4 KSA + PRGA |
| Rolling index `(byte ^ key[i % len])` or `^ (i & 0xff)` | Repeating/rolling XOR |

## Runtime Key Recovery Checkpoints

1. **Crypto API arguments:** hook `BCryptSetProperty`/`BCryptGenerateSymmetricKey`, `CryptImportKey`, `EVP_CipherInit_ex`, `.NET` `SymmetricAlgorithm.CreateEncryptor(key, iv)` to capture plaintext key & IV directly.
2. **Derived keys:** hook hardware/machine identity inputs (`GetVolumeInformationW`, `WMI`, `SetupDi*`, registry `MachineGuid`).
3. **Verify in Python:** test recovered key/IV/mode against at least 3 distinct captured inputs (including empty or boundary lengths).
