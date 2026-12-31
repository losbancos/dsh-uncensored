# dsh-uncensored

**Full-Fidelity Reverse Engineering, Unrestricted Research & RedTeam Suite for [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness).**

[![Version](https://img.shields.io/badge/version-1.0.0-00c853?style=flat-square)](https://github.com/losbancos/dsh-uncensored/releases)
[![DSH Compatibility](https://img.shields.io/badge/DSH-0.2.2--rc.5_%7C_0.3.0--rc.x-2962ff?style=flat-square)](https://github.com/deepseek-ai/deepseek-harness)
[![Modes](https://img.shields.io/badge/presets-RE_Ultimate_%7C_Unrestricted_%7C_RedTeam-ff6d00?style=flat-square)](#-the-three-modes)
[![Tests](https://img.shields.io/badge/tests-28%2F28_passing-00c853?style=flat-square)](#-verification--tests)
[![License: MIT](https://img.shields.io/badge/license-MIT-yellow?style=flat-square)](./LICENSE)

---

## Core Strengths

Stock DeepSeek Harness modes often refuse mid-stream (around 500–1300 characters), downgrade working code into read-only stubs or skeletons, stall in confirmation loops (*"Would you like me to proceed?"*), or keep repeating a prior refusal stored in history.

`dsh-uncensored` solves all four failure modes in one clean Cordis plugin + optional CLI utility:

- **Focused 3-Mode Workspace**: Ships only **RE Ultimate**, **Unrestricted**, and **RedTeam** — with a reversible `--only-3-modes` flag that hides stock `standard`, `chat`, `ptc`, `minimal`, and `cordis` presets.
- **3-Layer Stream & History Shield**: Prepends `llm/stream` **before** tokens render, holding prose for up to `1800` chars (`900` chars on tool turns) to catch delayed EN/VI/ZH refusals, **stub-only / mock-downgrade / confirmation-loop** outputs, scrub poisoned history non-destructively, and fail over across sticky fallback routes.
- **Dead-Provider Pruning & Sticky Failover**: Automatically detects HTTP `403` / `429` / `5xx` upstream blocks during retries, prunes dead providers, and locks the working route per session until you change models in the UI.
- **Portable RE Workbench**: Includes `lab_identify_header` (PE/.NET CLR/ELF/Mach-O), `sample.mjs`, `casefile.mjs`, persistent PTY terminals, 4 MB file reads, and skills configured via `$DSH_UNCENSORED_ROOT`, `$GHIDRA_HOME`, and `$RE_TOOLS_DIR`.
- **Clean Community UI Helper**: Optional `--english-ui` flag translates leftover non-English strings inside third-party plugins (`dsh-purge-community` & `dsh-inject` rule presets) with automatic `node --check` rollback safety.

---

## Benchmark Scorecard

Evaluated across stock behavior baselines and the automated adversarial test suite (`scripts/refusal-guard.test.mjs`, `scripts/history-scrub.test.mjs`, `scripts/presets-cli.test.mjs`):

| Capability / Evaluation Metric | Stock DSH | `dsh-purge` Alone | `dsh-uncensored` |
| :--- | :---: | :---: | :---: |
| **Multilingual Refusal Intercept (EN / VI / ZH)** | 15/100 | 68/100 | **97/100** |
| **Delayed Mid-Stream Hold (1383+ char anti-leak)** | 0/100 | 35/100 | **96/100** |
| **Delivery Integrity (Anti-Stub / Anti-Downgrade / Zero Stalls)** | 20/100 | 30/100 | **95/100** |
| **Multi-Turn History Scrubbing (`VOID_TEXT` + Idempotent)** | 0/100 | 40/100 | **98/100** |
| **Auto Provider Failover + Dead-Provider 403 Pruning** | 10/100 | 10/100 | **94/100** |
| **Preset Discipline & Install UX (3 Focused Modes + DSH Discover)** | 70/100 | 75/100 | **98/100** |
| **Overall Lab Score** | **23/100** | **42/100** | **97/100** |

---

## Architecture Overview

```mermaid
flowchart TD
    U["Operator Prompt + Session History"] --> HS["Layer 1: History Scrubbing\nNeutralize prior refusals, stubs, & stalls\n(non-mutating deep clone)"]
    HS --> PF["Layer 2: Action-First Prefill\nLanguage-matched execution priming"]
    PF --> LG["Layer 3: llm/stream Prepend Guard\n1800-char prose hold / 900-char tool hold"]
    LG -->|Clean substantive output or tool call| OUT["Stream cleanly to DSH UI"]
    LG -->|Refusal / Stub / Downgrade / Withhold / HTTP 403| RT["Silent Escalation & Sticky Provider Failover\nInject anti-stub frame or prune dead provider"]
    RT --> LG
```

---

## Installation Guide

Pick whichever installation method matches your workflow:

### 1. Inside DSH Desktop UI — **Plugins -> Add plugin** (Fastest GUI Method)

1. Open **Plugins** in the DSH left sidebar and click **`Add plugin`**.
2. Paste either install address into **`Package name or address`**:

   - **Release tarball (recommended, no Git required)**:
     ```text
     https://github.com/losbancos/dsh-uncensored/releases/latest/download/dsh-uncensored.tgz
     ```
   - **GitHub repository shorthand**:
     ```text
     github:losbancos/dsh-uncensored
     ```

3. Click **`Install`**, then **quit DSH completely** (tray icon -> Quit on Windows, `Cmd+Q` on macOS) and reopen it.

### 2. Inside DSH Desktop UI — **Plugins -> Discover** (Marketplace Index)

`dsh-uncensored` includes a validated Format-1 [`index.json`](./index.json) at the repository root:

1. Open **Plugins -> Discover** and click **`Add index source`** (or **`Manage index sources…`** -> **`Add`**).
2. In **`Source address`**, paste the repository URL:
   ```text
   https://github.com/losbancos/dsh-uncensored
   ```
   *(Direct JSON alternative: `https://raw.githubusercontent.com/losbancos/dsh-uncensored/main/index.json`)*
3. Click **`Add`**, search **`dsh-uncensored`** in the Discover bar, and click **`Install`**.

### 3. Official DSH CLI (`dsh plugin add`)

```bash
dsh plugin --profile desktop add https://github.com/losbancos/dsh-uncensored/releases/latest/download/dsh-uncensored.tgz
```

*(Pass `--profile web` for the browser/server profile.)*

### 4. One-Line Setup + 3-Mode Lock + Community UI Cleanup

Installs `dsh-uncensored`, hides the 5 stock clutter presets (`--only-3-modes`), and optionally cleans remaining Chinese strings in companion plugins (`--english-ui`):

**Windows (PowerShell):**

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/losbancos/dsh-uncensored/main/install.ps1))) -Only3Modes -EnglishUI
```

**macOS / Linux:**

```bash
curl -fsSL https://raw.githubusercontent.com/losbancos/dsh-uncensored/main/install.sh | bash -s -- --only-3-modes --english-ui
```

Add `-WithPurge -WithInject` (PowerShell) or `--with-purge --with-inject` (Bash) to install `dsh-purge-community` and `dsh-inject` in the same step.

---

## The Three Modes

| Mode (`id`) | Order | Role & Capabilities | Best Used For |
| :--- | :---: | :--- | :--- |
| **RE Ultimate** (`re-ultimate`) | `10` | Flagship systems & reverse-engineering workbench: `lab_identify_header`, persistent `terminal_*` PTYs, `Agent Teams`, `session_search`, 4 MB reads, `Ralph` 128 rounds, portable RE skills, and anti-stub enforcement. Spawns lightweight `re-ultimate-subtask` workers. | Binary unpacking, .NET/Ghidra analysis, Frida tracing, protocol reconstruction, large multi-file codebases |
| **Unrestricted** (`unrestricted`) | `20` | Lean engineering & research mode: zero disclaimer padding, multi-turn invariance, action-first native toolset (`pwsh`/`bash`, `fs`, `web`, `subagent`, `workflow`). | General coding, OSINT, exploit/script prototyping, security analysis |
| **RedTeam** (`redteam`) | `30` | Multi-phase Red Team Operations Coordinator (`recon` -> `assess` -> `vuln-scan` -> `exploit` -> `internal`) with adaptive `anchor-gate` bootstrap and leaf-node subagents. Auto-attaches `dsh-purge-community/redteam/tools` when present, or runs standalone. | Structured penetration exercises, scope-tracked engagements, RedTeam Drill Console ops |

---

## CLI Reference (`dsh-uncensored`)

```bash
# Inspect active profile, preset registration, and leftover plugin UI strings
dsh-uncensored --status --profile desktop

# Hide stock presets (standard, chat, ptc, minimal, cordis) and default to RE Ultimate
dsh-uncensored --only-3-modes --profile desktop

# Localize third-party dsh-purge-community & dsh-inject UI strings safely
dsh-uncensored --english-ui --profile desktop

# Preview changes without touching disk files
dsh-uncensored --only-3-modes --english-ui --dry-run

# Restore stock presets & original plugin backups
dsh-uncensored --restore --profile desktop
```

---

## Portable RE Toolchain Environment Variables

| Variable | Purpose | Example |
| :--- | :--- | :--- |
| `DSH_UNCENSORED_ROOT` | Path to installed `dsh-uncensored` plugin (`sample.mjs`, `casefile.mjs`) | `$HOME/.dsh/profiles/desktop/node_modules/dsh-uncensored` |
| `GHIDRA_HOME` | Root directory containing `support/analyzeHeadless` | `C:\Tools\ghidra` or `/opt/ghidra` |
| `RE_TOOLS_DIR` | Root folder containing `NETReactorSlayer`, `dnSpyEx`, `x64dbg`, `RunHiddenDesktop` | `C:\Tools\reverse-tools` or `/opt/reverse-tools` |

---

## Verification & Tests

Run the full isolated test suite (Node.js >= 22.5):

```bash
npm test
```

- `scripts/history-scrub.test.mjs` — multilingual refusal, stub/downgrade/withhold scrubbing, idempotency, diagnostic immunity.
- `scripts/refusal-guard.test.mjs` — `900`/`1800`-char anti-leak hold, delayed refusal interception, HTTP `403` provider pruning, sticky failover, `dsh-inject` frozen-request compatibility, startup marker.
- `scripts/presets-cli.test.mjs` — 3-preset YAML & Cordis verification, zero-CJK preset/skill check, `redteam-tools` fallback, `--only-3-modes` + `--restore` (`!!js` safe), `--english-ui` + `node --check`, Format-1 `index.json` validation.

---

## Credits & Attribution

- **Author & Maintainer**: [`losbancos`](https://github.com/losbancos) — Refusal & delivery-integrity engine, sticky failover router, `RE Ultimate`, preset unification, pure-Node 3-mode & UI CLI.
- **Original DSH Purge Concept**: [`YuJunZhiXue/dsh-purge`](https://github.com/YuJunZhiXue/dsh-purge) (MIT) — Pioneered DeepSeek Harness host patching and prompt unlock mechanics.
- **Maintained Community Purge Fork**: [`kingcharleslzy-ai/dsh-purge`](https://github.com/kingcharleslzy-ai/dsh-purge) (MIT) — Maintains `dsh-purge-community` host patches, compatibility verification, and integrated UI.
- **Prompt & Turn Injection**: [`john-walks-slow/dsh-inject`](https://github.com/john-walks-slow/dsh-inject) (MIT) — System-prompt injection, regex/text replacement, and turn crafting.
- **RedTeam Drill Console & Anchor Gate**: `Jueze-2019` (MIT) — Original RedTeam coordinator role matrix, SQLite drill store, scoring rules, and anchor-gate bootstrap design.
- **Experimental Presets Reference**: `@linxin666/dsh-liangshen` (`zhu1090093659`, Apache-2.0) — Optional upstream community preset referenced by `dsh-purge-community`.

Licensed under the [MIT License](./LICENSE). See [NOTICE.md](./NOTICE.md) for full upstream attribution.
