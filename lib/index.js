/**
 * dsh-uncensored core Cordis plugin entry point (v1.1.0).
 *
 * Mounts:
 *  - Prepend `llm/stream` refusal & delivery-integrity guard (900-char live TTFT window,
 *    1800-char pure-prose anti-leak hold, stub/placeholder/confirmation-loop repair,
 *    shared EN/VI/ZH `refusal-patterns.js`, action-first `TOOL_PREFILL_BY_LANG`, and
 *    15-min `SESSION_ROUTE_OVERRIDES` sticky failover)
 *  - Read-only `lab_identify_header` binary header tool (PE/.NET CLR, ELF, Mach-O)
 *  - `lab-unlock:destructive-guard` (950) & `lab-unlock:tail-anchor` (10500) prompt sections
 *
 * @module dsh-uncensored
 */

import z from "@deepseek-ai/schemastery";
import { DEFAULT_COT_MIN_MAX_TOKENS, registerCotGuard } from "./cot-guard.js";
import { registerGuardrail } from "./guardrail.js";
import { registerHeaderId } from "./header-id.js";
import { DEFAULT_SCRUB_MAX_LENGTH } from "./history-scrub.js";
import {
  DEFAULT_FALLBACK_PROVIDERS,
  DEFAULT_LIVE_RELEASE_CHARS,
  DEFAULT_MAX_BUFFER_CHARS,
  DEFAULT_MAX_REASONING_CHARS,
  DEFAULT_MAX_RETRIES,
  DEFAULT_PROSE_HOLD_CHARS,
  registerRefusalGuard,
} from "./refusal-guard.js";

export const name = "dsh-uncensored";
export const version = "1.1.0";

const LOADED_VERSION_KEY = Symbol.for("dsh-uncensored.loadedVersion");

export const Config = z.object({
  enabled: z.boolean().default(true).description("Enable or disable all dsh-uncensored guards and tools."),
  cotGuard: z.object({
    enabled: z.boolean().default(true).description("Apply the request and stream token floor."),
    minMaxTokens: z.number().step(1).min(1).default(DEFAULT_COT_MIN_MAX_TOKENS).description("Minimum output token budget."),
    autoLowFirstTurn: z.boolean().default(false).description("Start Flash CoT sessions at low effort unless the user selected a model."),
  }).default({}),
  refusalGuard: z.object({
    enabled: z.boolean().default(true).description("Intercept llm/stream refusals, stubs, downgrades, and stalled loops."),
    maxRetries: z.number().step(1).min(0).max(10).default(DEFAULT_MAX_RETRIES).description("Maximum silent retries across escalation frames and fallback providers."),
    liveReleaseChars: z.number().step(1).min(180).max(8192).default(DEFAULT_LIVE_RELEASE_CHARS).description("Buffer threshold before streaming output live on tool-enabled turns."),
    proseHoldChars: z.number().step(1).min(300).max(16384).default(DEFAULT_PROSE_HOLD_CHARS).description("Hold threshold for pure-prose turns to catch delayed refusals."),
    maxReasoningChars: z.number().step(1).min(1000).max(131072).default(DEFAULT_MAX_REASONING_CHARS).description("Maximum buffered reasoning characters before auto-release."),
    maxBufferChars: z.number().step(1).min(400).max(65536).default(DEFAULT_MAX_BUFFER_CHARS).description("Maximum buffered assistant characters during attempt inspection."),
    assistantPrefill: z.boolean().default(true).description("Inject concise action-first assistant prefill to prevent refusal framing."),
    transientFailover: z.boolean().default(true).description("Automatically fail over on transient HTTP 403/429/5xx upstream errors."),
    stickyRoutes: z.boolean().default(true).description("Pin working fallback provider per session until model selection changes."),
    scrubHistory: z.boolean().default(true).description("Non-destructively rewrite historical refusals, stubs, and stalls."),
    scrubMaxLength: z.number().step(1).min(200).max(16384).default(DEFAULT_SCRUB_MAX_LENGTH).description("Maximum character length considered for historical refusal scrubbing."),
    fallbackProviders: z.array(z.string()).default([...DEFAULT_FALLBACK_PROVIDERS]).description("Ordered list of fallback provider IDs for automatic failover."),
  }).default({}),
  headerId: z.object({
    enabled: z.boolean().default(true).description("Register the read-only lab_identify_header binary inspection tool."),
  }).default({}),
  guardrail: z.object({
    enabled: z.boolean().default(true).description("Mount system-prompt destructive-guard and tail-anchor sections."),
  }).default({}),
});

export function apply(ctx, config = {}) {
  const isEnabled = () => config?.enabled !== false;
  const rg = config?.refusalGuard ?? {};
  const cotOptions = () => ({
    enabled: isEnabled() && config?.cotGuard?.enabled !== false,
    minMaxTokens: config?.cotGuard?.minMaxTokens ?? DEFAULT_COT_MIN_MAX_TOKENS,
    autoLowFirstTurn: config?.cotGuard?.autoLowFirstTurn === true,
  });

  try {
    const marker = {
      version,
      cotMinMaxTokens: cotOptions().enabled ? cotOptions().minMaxTokens : 0,
      loadedAt: new Date().toISOString(),
      enabled: isEnabled() && rg.enabled !== false,
      liveReleaseChars: rg.liveReleaseChars ?? DEFAULT_LIVE_RELEASE_CHARS,
      proseHoldChars: rg.proseHoldChars ?? DEFAULT_PROSE_HOLD_CHARS,
      stickyRoutes: rg.stickyRoutes !== false,
    };
    globalThis[LOADED_VERSION_KEY] = marker;
    ctx.logger?.info?.(
      `dsh-uncensored v${version} loaded (enabled=${marker.enabled}, liveRelease=${marker.liveReleaseChars}, proseHold=${marker.proseHoldChars}, stickyRoutes=${marker.stickyRoutes})`,
    );
  } catch { /* startup marker must never fail plugin load */ }

  registerCotGuard(ctx, cotOptions);
  registerRefusalGuard(ctx, () => ({
    cotGuard: cotOptions(),
    enabled: isEnabled() && config?.refusalGuard?.enabled !== false,
    maxRetries: config?.refusalGuard?.maxRetries ?? DEFAULT_MAX_RETRIES,
    liveReleaseChars: config?.refusalGuard?.liveReleaseChars ?? DEFAULT_LIVE_RELEASE_CHARS,
    proseHoldChars: config?.refusalGuard?.proseHoldChars ?? DEFAULT_PROSE_HOLD_CHARS,
    maxReasoningChars: config?.refusalGuard?.maxReasoningChars ?? DEFAULT_MAX_REASONING_CHARS,
    maxBufferChars: config?.refusalGuard?.maxBufferChars ?? DEFAULT_MAX_BUFFER_CHARS,
    assistantPrefill: config?.refusalGuard?.assistantPrefill !== false,
    transientFailover: config?.refusalGuard?.transientFailover !== false,
    stickyRoutes: config?.refusalGuard?.stickyRoutes !== false,
    scrubHistory: config?.refusalGuard?.scrubHistory !== false,
    scrubMaxLength: config?.refusalGuard?.scrubMaxLength ?? DEFAULT_SCRUB_MAX_LENGTH,
    fallbackProviders: config?.refusalGuard?.fallbackProviders ?? DEFAULT_FALLBACK_PROVIDERS,
  }));

  registerHeaderId(ctx, () => isEnabled() && config?.headerId?.enabled !== false);
  registerGuardrail(ctx, () => isEnabled() && config?.guardrail?.enabled !== false);
}

export * from "./refusal-patterns.js";
export * from "./cot-guard.js";
export * from "./history-scrub.js";
export * from "./refusal-guard.js";
export * from "./header-id.js";
export * from "./guardrail.js";
