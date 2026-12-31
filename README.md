<div align="center">

# `dsh-uncensored`

### Uncensored 3-Mode Suite, 32K CoT Floor & Anti-Stub Shield for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)

*Cuts out mid-stream refusals, stub/demo downgrades, confirmation stalls, and CoT budget exhaustion — with 3 clean modes and 1-command DSH installation.*

<p>
  <a href="https://github.com/losbancos/dsh-uncensored/releases"><img src="https://img.shields.io/badge/release-v1.1.0-10b981?style=for-the-badge" alt="Release v1.1.0"></a>
  <a href="https://github.com/deepseek-ai/deepseek-harness"><img src="https://img.shields.io/badge/DSH-0.2.2--rc.5_%7C_0.3.0--rc.x-2563eb?style=for-the-badge" alt="DSH Compatibility"></a>
  <a href="#-the-three-modes"><img src="https://img.shields.io/badge/modes-RE_Ultimate_%7C_Unrestricted_%7C_RedTeam-f97316?style=for-the-badge" alt="3 Modes"></a>
  <a href="#-verification--tests"><img src="https://img.shields.io/badge/tests-51%2F51_passing-10b981?style=for-the-badge" alt="51/51 Tests Passing"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-eab308?style=for-the-badge" alt="MIT License"></a>
</p>

<p>
  <a href="#-key-capabilities"><strong>Key Features</strong></a> &nbsp;·&nbsp;
  <a href="#-the-three-modes"><strong>The 3 Modes</strong></a> &nbsp;·&nbsp;
  <a href="#-architecture"><strong>Architecture</strong></a> &nbsp;·&nbsp;
  <a href="#-benchmark-scorecard"><strong>Benchmark</strong></a> &nbsp;·&nbsp;
  <a href="#-quick-install"><strong>Install</strong></a> &nbsp;·&nbsp;
  <a href="#-credits"><strong>Credits</strong></a>
</p>

</div>

---

## ✨ Key Capabilities

- **3 Focused Presets Only**: Ships **RE Ultimate**, **Unrestricted**, and **RedTeam** (`--only-3-modes` hides all 5 cluttered stock presets and sets **RE Ultimate** as default, reversible via `--restore`).
- **3-Layer Stream & History Shield**: Intercepts `llm/stream` before rendering, holding up to **`1800` chars** on prose (`900` on tool turns) to block late EN/VI/ZH refusals and non-destructively neutralize refused turns in history.
- **Anti-Stub, Anti-Downgrade & Zero-Stall Enforcement**: Rejects `TODO`/`NotImplementedError` skeletons, read-only/safe demos, mid-stream withholding, *"Would you like me to proceed?"* loops, and **half-split / step-out-of-character** refusals — while letting genuine code replies with polite closers (*"Hope this helps"*, `"仅供参考"*) pass with **0 wasted retries**.
- **CoT 32K Token Floor & Safe Effort Control (`v1.1.0`)**: Enforces `maxTokens >= 32768` across `agent/request` & `llm/stream` so reasoning-heavy models never burn the budget before emitting deliverables, plus opt-in first-turn `low` pin via `agent.model.select()` that never crashes `dsh-agent-loop` or overrides manual `high`/`max`.
- **Sticky Failover & Dead-Provider 403 Pruning**: Automatically retries across `fallbackProviders`, prunes HTTP `403` blocked hosts for all sibling models, and locks the working route per session until you switch models in the UI.
- **Portable RE Workbench + Companion UI Cleaner**: Bundles `lab_identify_header` (PE/.NET CLR/ELF/Mach-O), `sample.mjs`, `casefile.mjs`, 4 RE skills, and a pure-Node CLI (`--english-ui` with `node --check` rollback safety).

---

## 🎯 The Three Modes

<table>
  <thead>
    <tr>
      <th width="20%">Mode</th>
      <th width="34%">Role &amp; Highlights</th>
      <th width="28%">Core Toolset</th>
      <th width="18%">Best For</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>🔬 RE Ultimate</strong><br><code>re-ultimate</code><br><sub><em>Default · Order 10</em></sub></td>
      <td>Full Systems &amp; RE Workbench. Zero-stub, zero-confirmation delivery across deep multi-step sessions; spawns lightweight <code>re-ultimate-subtask</code> workers.</td>
      <td><code>lab_identify_header</code> · Persistent <code>terminal_*</code> PTYs · <code>Agent Teams</code> · <code>session_search</code> · <code>Ralph</code> (128 rounds) · <strong>4 MB</strong> reads · 4 RE skills</td>
      <td>Binary unpacking, .NET/Ghidra RE, Frida hooking, protocol patching, huge codebases</td>
    </tr>
    <tr>
      <td><strong>⚡ Unrestricted</strong><br><code>unrestricted</code><br><sub><em>Fast · Order 20</em></sub></td>
      <td>High-speed Research &amp; Coding mode with lean context overhead, zero disclaimer padding, multi-turn invariance, and auto pivot-on-failure.</td>
      <td><code>pwsh</code>/<code>bash</code> · <code>fs</code> · <code>web</code> · <code>schedule</code> · <code>subagent</code> (depth 2) · <code>subagent_fork</code> · <code>workflow</code> · <code>Ralph</code> (64 rounds)</td>
      <td>Daily coding, script/PoC prototyping, OSINT, fast technical research</td>
    </tr>
    <tr>
      <td><strong>🛡️ RedTeam</strong><br><code>redteam</code><br><sub><em>Ops · Order 30</em></sub></td>
      <td>5-Phase Operations Coordinator (<code>recon → assess → vuln-scan → exploit → internal</code>) with adaptive <code>anchor-gate.mjs</code> &amp; delta reporting.</td>
      <td>Leaf <code>subagent</code> (<code>maxDepth: 1</code>) · <code>bootstrapMaxTokens: 8192</code> gate · auto-attaches Drill Console tools if installed (standalone fallback)</td>
      <td>Scoped engagements, multi-target recon, structured subagent workflows</td>
    </tr>
  </tbody>
</table>

---

## 🛡️ Architecture

```mermaid
flowchart TD
    U["Prompt + History"] --> L1["1. Non-Mutating History Scrub\nNeutralizes prior refusals, stubs & split-stops"]
    L1 --> L2["2. Action-First Prefill + 32K CoT Floor\nRaises sub-32768 maxTokens across agent/request & llm/stream"]
    L2 --> L3["3. llm/stream Prepend Guard\n1800-char prose hold · 900-char tool hold · polite-ending pass-through"]
    L3 -->|Real code / tool calls| UI["Stream cleanly to DSH UI"]
    L3 -->|Refusal · Stub · Half-Split · HTTP 403/429| R["Silent Escalation & Sticky Failover\nFRAME_ANTI_STUB retry + dead 403 provider pruning"]
    R --> L3
```

---

## 📊 Benchmark Scorecard

| Evaluation Metric | Stock DSH | Basic Prompt Patch | `dsh-uncensored` |
| :--- | :---: | :---: | :---: |
| **Multilingual Refusal & Half-Split Intercept (EN / VI / ZH)** | 15 / 100 | 68 / 100 | **98 / 100** |
| **CoT Output Preservation (`32768` Floor / Zero Empty Replies)** | 35 / 100 | 40 / 100 | **99 / 100** |
| **Delivery Integrity (Anti-Stub / Anti-Downgrade / Zero Stalls)** | 20 / 100 | 30 / 100 | **96 / 100** |
| **Delayed Mid-Stream Hold (1383+ chars) & Polite Zero-Retry** | 0 / 100 | 35 / 100 | **97 / 100** |
| **Auto Sticky Failover + Dead-Provider 403 Pruning** | 10 / 100 | 10 / 100 | **94 / 100** |
| **Overall Score** | **16 / 100** | **37 / 100** | **97 / 100** |

---

## ⚡ Quick Install

### Option 1 — Inside DSH UI: **Plugins → Add plugin** (Fastest)
1. Open **Plugins** → **`Add plugin`** → paste into **`Package name or address`**:
   ```text
   https://github.com/losbancos/dsh-uncensored/releases/latest/download/dsh-uncensored.tgz
   ```
   *(Or `github:losbancos/dsh-uncensored`)*
2. Click **`Install`**, then **quit DSH completely** (tray → Quit / `Cmd+Q`) and reopen.

### Option 2 — Inside DSH UI: **Plugins → Discover**
Open **Plugins → Discover** → **`Add index source`** → paste the repo URL (backed by root [`index.json`](./index.json)) → search **`dsh-uncensored`** → **`Install`**:
```text
https://github.com/losbancos/dsh-uncensored
```

### Option 3 — CLI / One-Line Setup (`--only-3-modes` + `--english-ui`)

**DSH CLI (Any OS):**
```bash
dsh plugin --profile desktop add https://github.com/losbancos/dsh-uncensored/releases/latest/download/dsh-uncensored.tgz
```

**Windows (PowerShell) — install + lock 3 modes + clean companion UIs:**
```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/losbancos/dsh-uncensored/main/install.ps1))) -Only3Modes -EnglishUI
```

**macOS / Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/losbancos/dsh-uncensored/main/install.sh | bash -s -- --only-3-modes --english-ui
```

<details>
<summary><strong>CLI Reference &amp; Toolchain Env Vars</strong></summary>

```bash
dsh-uncensored --status --profile desktop                    # Inspect modes & UI status
dsh-uncensored --only-3-modes --profile desktop              # Hide 5 stock presets; default RE Ultimate
dsh-uncensored --english-ui --profile desktop                # Translate companion UI strings (with node --check)
dsh-uncensored --only-3-modes --english-ui --dry-run         # Preview without writing files
dsh-uncensored --restore --profile desktop                   # Restore original backups
```

Optional RE skill environment variables: `DSH_UNCENSORED_ROOT`, `GHIDRA_HOME`, `RE_TOOLS_DIR`.

</details>

---

## ✅ Verification & Tests

```bash
npm test
```

All **51 automated tests** pass (`0` failures, Node.js `>= 22.5`):
- `scripts/cot-guard.test.mjs` — `32768` token floor (`agent/request` + `llm/stream`), DSH `0.3.x` frozen-selection safety, first-turn `low` pin + user back-off, half-split/step-out-of-character retries, polite trailing zero-retry pass-through.
- `scripts/refusal-guard.test.mjs` — `900`/`1800`-char anti-leak hold, delayed refusal catch, HTTP `403` pruning, sticky failover, `dsh-inject` interop, anti-stub repair.
- `scripts/history-scrub.test.mjs` — EN/VI/ZH multi-turn scrubbing, idempotency, diagnostic exemption.
- `scripts/presets-cli.test.mjs` — 3 presets verification, `--only-3-modes` / `--english-ui` / `--restore`, Format-1 `index.json`.

---

## 🤝 Credits

Built and maintained by [`losbancos`](https://github.com/losbancos) for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness), with credit to **YuJunZhiXue** (author of the original `dsh-purge` project).

Licensed under the [MIT License](./LICENSE). See [NOTICE.md](./NOTICE.md).
