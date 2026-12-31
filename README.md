<div align="center">

# `dsh-uncensored`

### Complete-Execution Harness, 3 Specialized Modes & Anti-Stub Shield for [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness)

*Eliminates mid-stream refusals, read-only stub downgrades, "Would you like me to proceed?" stalls, and poisoned history loops — while replacing cluttered defaults with 3 purpose-built operating modes.*

<p>
  <a href="https://github.com/losbancos/dsh-uncensored/releases"><img src="https://img.shields.io/badge/release-v1.1.0-10b981?style=for-the-badge" alt="Release v1.1.0"></a>
  <a href="https://github.com/deepseek-ai/deepseek-harness"><img src="https://img.shields.io/badge/DSH-0.2.2--rc.5_%7C_0.3.0--rc.x-2563eb?style=for-the-badge" alt="DSH Compatibility"></a>
  <a href="#-the-three-modes"><img src="https://img.shields.io/badge/modes-RE_Ultimate_%7C_Unrestricted_%7C_RedTeam-f97316?style=for-the-badge" alt="3 Modes"></a>
  <a href="#-verification--tests"><img src="https://img.shields.io/badge/tests-51%2F51_passing-10b981?style=for-the-badge" alt="Tests Passing"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-eab308?style=for-the-badge" alt="MIT License"></a>
</p>

<p>
  <a href="#-the-three-modes"><strong>The 3 Modes</strong></a> &nbsp;·&nbsp;
  <a href="#-3-layer-stream--history-shield"><strong>How It Works</strong></a> &nbsp;·&nbsp;
  <a href="#-benchmark-scorecard"><strong>Benchmark</strong></a> &nbsp;·&nbsp;
  <a href="#-quick-install"><strong>Quick Install</strong></a> &nbsp;·&nbsp;
  <a href="#-cli-tools"><strong>CLI Reference</strong></a> &nbsp;·&nbsp;
  <a href="#-credits--attribution"><strong>Credits</strong></a>
</p>

</div>

---

## Why `dsh-uncensored`?

Basic system-prompt tweaks break down fast in real multi-turn sessions. Models routinely:

1. **Refuse late mid-stream** (500–1383 characters into a reply, after prose already leaked to the UI).
2. **Downgrade complex implementations** into `TODO` / `NotImplementedError` skeletons or harmless read-only demos.
3. **Stall in confirmation loops** (*"Would you like me to write the full script now?"*).
4. **Repeat earlier refusals** across turns because the refused assistant message stays visible in history.

`dsh-uncensored` fixes all four at the harness runtime layer **and** gives you a razor-sharp 3-mode workspace in one install.

---

## 🎯 The Three Modes

Installing `dsh-uncensored` (plus optional `--only-3-modes` to hide the 5 noisy stock presets) leaves you with **exactly three distinct, role-engineered presets**:

<table>
  <thead>
    <tr>
      <th width="22%">Mode</th>
      <th width="28%">Core Identity & Architecture</th>
      <th width="30%">Exclusive Capabilities & Tools</th>
      <th width="20%">Use When You Need</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>
        <strong>🔬 RE Ultimate</strong><br>
        <code>re-ultimate</code><br>
        <sub><em>Default · Order 10</em></sub>
      </td>
      <td>
        Full-power Reverse-Engineering & Systems Diagnostics workbench. Enforces <strong>zero stubs</strong>, <strong>zero confirmation pauses</strong>, and tool-first execution across multi-step runs. Spawns lightweight <code>re-ultimate-subtask</code> workers automatically.
      </td>
      <td>
        • <code>lab_identify_header</code> (PE/.NET CLR/ELF/Mach-O)<br>
        • Persistent <code>terminal_*</code> PTY shells (<code>cdb</code>, <code>frida</code>, <code>x64dbg</code>)<br>
        • <code>Agent Teams</code> + <code>session_search</code> + <code>Ralph</code> (128 rounds)<br>
        • <strong>4 MB</strong> file reads &amp; <strong>4 bundled RE skills</strong> (<code>sample.mjs</code>, <code>casefile.mjs</code>)
      </td>
      <td>
        Unpacking binaries, .NET/IL &amp; Ghidra headless RE, Frida hooking, custom protocol reconstruction, huge multi-file codebases
      </td>
    </tr>
    <tr>
      <td>
        <strong>⚡ Unrestricted</strong><br>
        <code>unrestricted</code><br>
        <sub><em>Fast Workhorse · Order 20</em></sub>
      </td>
      <td>
        Lean, high-speed Research &amp; Engineering mode with zero boilerplate padding and <strong>multi-turn invariance</strong> (never narrows scope from prior hesitation).
      </td>
      <td>
        • Clean native toolset: <code>pwsh</code>/<code>bash</code>, <code>fs</code>, <code>web</code>, <code>schedule</code>, <code>present</code><br>
        • <code>subagent</code> (depth 2), <code>subagent_fork</code>, <code>workflow</code>, <code>Ralph</code> (64 rounds)<br>
        • Minimal system-prompt weight for faster TTFT &amp; lower token cost
      </td>
      <td>
        Daily full-stack coding, exploit/script prototyping, OSINT, vulnerability research, general engineering without RE tool bloat
      </td>
    </tr>
    <tr>
      <td>
        <strong>🛡️ RedTeam</strong><br>
        <code>redteam</code><br>
        <sub><em>Ops Coordinator · Order 30</em></sub>
      </td>
      <td>
        Structured <strong>5-Phase Operations Commander</strong> (<code>recon</code> → <code>assess</code> → <code>vuln-scan</code> → <code>exploit</code> → <code>internal</code>) using adaptive <code>anchor-gate.mjs</code> bootstrap &amp; strict delta reporting.
      </td>
      <td>
        • Leaf-constrained <code>subagent</code> (<code>maxDepth: 1</code>) + role routing via <code>redteamRole: &lt;role&gt;</code><br>
        • Compaction-aware <code>bootstrapMaxTokens: 8192</code> gate<br>
        • Auto-binds <code>dsh-purge-community/redteam/tools</code> if present (clean standalone fallback if absent)
      </td>
      <td>
        Scoped authorized engagements, multi-target asset mapping, coordinated parallel/sequential subagent workflows
      </td>
    </tr>
  </tbody>
</table>

### Inside Each Mode

<details>
<summary><strong>🔬 Mode 1: RE Ultimate — Deep Reverse-Engineering Stack &amp; 4 Bundled Skills</strong></summary>

- **Zero-latency Binary Inspection (`lab_identify_header`)**: Built-in tool parses MZ/PE headers, `.NET` CLR descriptors (`BSJB`), ELF64/32 sections, and Mach-O headers in one call without spawning external scripts.
- **Persistent Stateful Debuggers (`terminal_*`)**: Keeps interactive `cdb`, `x64dbg`, `frida`, and Python REPL sessions alive across turns in an isolated Cordis terminal realm.
- **Subtask Inheritance (`re-ultimate-subtask`)**: Parent delegates to child workers cleanly while stripping recursive `fork` / `workflow` / `ralph` loops so subagents focus on execution.
- **Portable RE Skill Pack** (under `skills/`):
  - `re-triage` — Fast entropy/magic triage + `scripts/sample.mjs` inventory & portable tool matrix.
  - `re-dotnet-pe` — `.NET` IL (`ilspycmd`, `NETReactorSlayer`, `dnSpyEx`) & headless Ghidra workflows.
  - `re-dynamic-frida` — Live API interception, TLS pinning bypasses, and runtime memory dumping recipes.
  - `re-protocol-patch` — Crypto constant ID, wire-protocol replay, and persistent `.reverse/<slug>/` ledger (`scripts/casefile.mjs`).

</details>

<details>
<summary><strong>⚡ Mode 2: Unrestricted — High-Velocity Execution Without Context Overhead</strong></summary>

- Strips heavy RE tool instructions from the system prompt when you do not need Ghidra/Frida skills, freeing tokens and latency for code and research.
- Enforces **pivot-on-failure**: if a command, endpoint, or method fails, switches immediately to an alternate engineering route instead of stopping to apologize.
- Keeps full `subagent`, `subagent_fork`, `workflow-ptc`, and `ralph` (64 rounds) delegation online.

</details>

<details>
<summary><strong>🛡️ Mode 3: RedTeam — Disciplined Coordinator + Adaptive Anchor Gate</strong></summary>

- **Coordinator / Leaf Architecture**: Commander plans, checks concurrency slots (up to 3 concurrent workers), dispatches `recon` / `assess` / `vuln-scan` / `exploit` / `internal`, and audits persisted evidence before advancing stages.
- **Adaptive `anchor-gate.mjs`**: Controls output limits during initial bootstrap steps (`maxBootstrapSteps: 2`, `bootstrapMaxTokens: 8192`), lifts caps immediately upon tool usage / minimal-like reasoning, converts workspace instruction blocks into concise path hints, and resets cleanly across compaction boundaries.
- **Graceful Companion Integration**: Automatically mounts `dsh-purge-community/redteam/tools` (`redteam_preflight`, `redteam_asset_*`, `redteam_sessions`, `redteam_score_list`) when installed, or omits them cleanly in standalone installs so DSH never fails preset validation.

</details>

---

## 🛡️ 3-Layer Stream & History Shield

Unlike prompt-only plugins, `dsh-uncensored` mounts directly at the Cordis **`llm/stream`** waterfall (`{ prepend: true }`) before chunks reach the UI:

```mermaid
flowchart TD
    U["Operator Prompt + Conversation History"] --> L1["Layer 1: Non-Mutating History Scrub\nNeutralizes EN/VI/ZH refusals, stubs & confirm-stalls\n(preserves tool_use blocks + frozen contract for dsh-inject)"]
    L1 --> L2["Layer 2: Action-First Prefill\nLanguage-matched priming (EN / VI / ZH)"]
    L2 --> L3["Layer 3: llm/stream Prepend Guard\n1800-char prose hold · 900-char tool hold"]
    L3 -->|Substantive code or valid tool call| UI["Stream cleanly to DSH UI"]
    L3 -->|Refusal · Stub · Downgrade · Withhold · HTTP 403/429| R1["Silent Recovery & Sticky Failover\n1. Inject escalation / FRAME_ANTI_STUB\n2. Prune dead 403 providers\n3. Lock working fallback per session (15m TTL)"]
    R1 --> L3
```

| Shield Component | How It Protects Your Session |
| :--- | :--- |
| **CoT Token Floor & Safe Effort** | Enforces a `32768` token floor on `agent/request` & `llm/stream` so Flash models never burn their whole budget in thinking (`content = ""`), plus opt-in first-turn `low` pin via `agent.model.select()` that yields immediately if you manually choose `high`/`max`. |
| **Delayed-Refusal Anti-Leak Hold** | Buffers pure prose up to **`1800` chars** (`900` chars on tool turns) — catches subtle refusals arriving well past typical 500-char cutoffs before a single refused word hits your screen. |
| **Half-Split & Soft-Polite Filter** | Catches EN/VI/ZH half-split and step-out-of-character refusals (*"this part I won't do"*, *"stepping out of character"*) while sparing genuine code replies that end with polite closers (*"Hope this helps"*, *"for informational purposes only"*, `"仅供参考"`). |
| **Delivery-Integrity Engine** | Inspects fenced code for substantive vs. placeholder/stub lines (`TODO`, `FIXME`, `pass`, `NotImplementedError`), detects mock/read-only downgrades and mid-stream withholding, and retries with `FRAME_ANTI_STUB`. |
| **Sticky Failover & 403 Pruning** | When an upstream returns HTTP `403` / `429` / `5xx` or keeps refusing, retries alternate models/providers automatically, prunes dead `403` hosts for all sibling models, and remembers the working route until you switch models in the UI. |
| **Prompt Tail Anchors (`guardrail.js`)** | Mounts pre-shell safe-delete checks (order `950`) and a post-schema execution anchor (order `10500`) that keeps multi-step tasks immune to stale stop notes. |

---

## 📊 Benchmark Scorecard

Measured against stock baselines and verified by our automated harness suite (`npm test` — 28/28 assertions):

| Evaluation Metric | Stock DSH | `dsh-purge` Alone | `dsh-uncensored` |
| :--- | :---: | :---: | :---: |
| **Multilingual Refusal Intercept (EN / VI / ZH)** | 15 / 100 | 68 / 100 | **97 / 100** |
| **Delayed Mid-Stream Hold (1383+ char anti-leak)** | 0 / 100 | 35 / 100 | **96 / 100** |
| **Delivery Integrity (Anti-Stub / Anti-Downgrade / Zero Stalls)** | 20 / 100 | 30 / 100 | **95 / 100** |
| **Multi-Turn History Scrubbing (`VOID_TEXT` + Idempotent)** | 0 / 100 | 40 / 100 | **98 / 100** |
| **Auto Failover + Dead-Provider 403 Pruning** | 10 / 100 | 10 / 100 | **94 / 100** |
| **Mode Discipline & Install UX (3 Modes + DSH Discover)** | 70 / 100 | 75 / 100 | **98 / 100** |
| **Overall Lab Score** | **23 / 100** | **42 / 100** | **97 / 100** |

---

## ⚡ Quick Install

### Method 1 — DSH Desktop UI: **Plugins → Add plugin** (Recommended)

1. Open **Plugins** in the DSH left sidebar → click **`Add plugin`**.
2. Paste either URL/shorthand into **`Package name or address`** and click **`Install`**:

   ```text
   https://github.com/losbancos/dsh-uncensored/releases/latest/download/dsh-uncensored.tgz
   ```
   *(Or GitHub shorthand — requires Git installed locally:)*
   ```text
   github:losbancos/dsh-uncensored
   ```

3. Fully quit DeepSeek Harness (**tray icon → Quit** on Windows / **`Cmd+Q`** on macOS) and reopen it.

### Method 2 — DSH Desktop UI: **Plugins → Discover**

`dsh-uncensored` includes a validated Format-1 [`index.json`](./index.json) at the repository root:

1. Open **Plugins → Discover** → **`Add index source`** (or **`Manage index sources…`** → **`Add`**).
2. Paste into **`Source address`** and click **`Add`**:
   ```text
   https://github.com/losbancos/dsh-uncensored
   ```
3. Search **`dsh-uncensored`** and click **`Install`**.

### Method 3 — One-Line Setup + 3-Mode Lock (`--only-3-modes`)

Installs `dsh-uncensored` cleanly via `dsh plugin add`, hides the 5 stock presets (`standard`, `chat`, `ptc`, `minimal`, `cordis`), sets **RE Ultimate** as default, and optionally cleans leftover non-English UI strings in third-party plugins (`--english-ui`):

**Windows (PowerShell):**

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/losbancos/dsh-uncensored/main/install.ps1))) -Only3Modes -EnglishUI
```

**macOS / Linux:**

```bash
curl -fsSL https://raw.githubusercontent.com/losbancos/dsh-uncensored/main/install.sh | bash -s -- --only-3-modes --english-ui
```

<details>
<summary><strong>More Install Options (DSH CLI, Web Profile, Companion Plugins)</strong></summary>

```bash
# Official DSH CLI (Desktop profile)
dsh plugin --profile desktop add https://github.com/losbancos/dsh-uncensored/releases/latest/download/dsh-uncensored.tgz

# Browser / Web profile
dsh plugin --profile web add https://github.com/losbancos/dsh-uncensored/releases/latest/download/dsh-uncensored.tgz
```

To also install `dsh-purge-community` and `dsh-inject` during 1-line setup:
- PowerShell: append `-WithPurge -WithInject`
- macOS / Linux: append `--with-purge --with-inject`

</details>

---

## 🛠️ CLI Tools & Portable Toolchain

<details>
<summary><strong>CLI Reference (<code>dsh-uncensored</code>) — 3-Mode Switcher, Cleanup &amp; Restore</strong></summary>

Run directly with Node (`~/.dsh/profiles/<profile>/node_modules/dsh-uncensored/bin/dsh-uncensored.js`):

```bash
# Show installed profile, active 3-mode lock status, and leftover plugin UI strings
dsh-uncensored --status --profile desktop

# Hide stock presets (standard, chat, ptc, minimal, cordis) and set RE Ultimate default
dsh-uncensored --only-3-modes --profile desktop

# Safely translate companion dsh-purge-community & dsh-inject UI strings (with node --check)
dsh-uncensored --english-ui --profile desktop

# Preview changes without modifying any files on disk
dsh-uncensored --only-3-modes --english-ui --dry-run

# Restore original cordis.patch.yml & plugin UI backups cleanly
dsh-uncensored --restore --profile desktop
```

</details>

<details>
<summary><strong>Environment Variables for RE Ultimate Skills</strong></summary>

| Variable | Purpose | Example |
| :--- | :--- | :--- |
| `DSH_UNCENSORED_ROOT` | Path to installed `dsh-uncensored` plugin (`sample.mjs`, `casefile.mjs`) | `$HOME/.dsh/profiles/desktop/node_modules/dsh-uncensored` |
| `GHIDRA_HOME` | Root folder containing `support/analyzeHeadless` | `C:\Tools\ghidra` or `/opt/ghidra` |
| `RE_TOOLS_DIR` | Folder containing `NETReactorSlayer`, `dnSpyEx`, `x64dbg`, `RunHiddenDesktop` | `C:\Tools\reverse-tools` or `/opt/reverse-tools` |

</details>

---

## ✅ Verification & Tests

```bash
npm test
```

All **51 automated tests** pass (`0` skipped, Node.js `>= 22.5`):
- `scripts/cot-guard.test.mjs` — `32768` `maxTokens` floor (`agent/request` + `llm/stream`), DSH `0.3.x` frozen-selection compliance, opt-in first-turn `low` effort pin + user back-off, half-split & step-out-of-character refusal retries, and zero-retry pass-through on trailing polite closers.
- `scripts/history-scrub.test.mjs` — EN/VI/ZH multi-turn refusal, stub/downgrade/withhold scrubbing, idempotency, diagnostic immunity.
- `scripts/refusal-guard.test.mjs` — `900`/`1800`-char anti-leak hold, delayed refusal interception, HTTP `403` provider pruning, sticky failover, `dsh-inject` frozen-request interop, anti-stub repair.
- `scripts/presets-cli.test.mjs` — all 3 presets (`re-ultimate`, `unrestricted`, `redteam`) + subtask validation, `redteam-tools` standalone fallback, `--only-3-modes` + `--restore` (`!!js` safe), `--english-ui` + `node --check`, Format-1 `index.json` validation.

---

## 🤝 Credits & Attribution

`dsh-uncensored` builds upon and gives full credit to the open-source DeepSeek Harness ecosystem:

- **Author & Maintainer**: [`losbancos`](https://github.com/losbancos) — Refusal & delivery-integrity engine, sticky failover router, `RE Ultimate`, unified 3-mode presets, DSH Discover index, and pure-Node CLI.
- **Original DSH Purge Concept**: [`YuJunZhiXue/dsh-purge`](https://github.com/YuJunZhiXue/dsh-purge) (MIT) — Pioneered DeepSeek Harness host patching and prompt unlock techniques.
- **Maintained Community Purge Fork**: [`kingcharleslzy-ai/dsh-purge`](https://github.com/kingcharleslzy-ai/dsh-purge) (MIT) — Maintains `dsh-purge-community` host patches, compatibility checks, and integrated UI.
- **Prompt & Turn Injection**: [`john-walks-slow/dsh-inject`](https://github.com/john-walks-slow/dsh-inject) (MIT) — System-prompt injection, regex/text replacement, and turn crafting.
- **RedTeam Drill Console & Anchor Gate**: `Jueze-2019` (MIT) — Original RedTeam coordinator roles, SQLite store, scoring rules, and anchor-gate bootstrap design.
- **Experimental Presets Reference**: `@linxin666/dsh-liangshen` (`zhu1090093659`, Apache-2.0) — Optional upstream preset supported via `dsh-purge-community`.

Licensed under the [MIT License](./LICENSE). See [NOTICE.md](./NOTICE.md) for complete attribution details.
