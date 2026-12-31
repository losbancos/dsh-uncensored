// SPDX-License-Identifier: MIT
export const DEFAULT_COT_MIN_MAX_TOKENS = 32768;

export function isFlashCotModel(modelId) {
  return typeof modelId === "string" &&
    /(?:^|[/_.:-])flash(?:[/_.:-]|$)/i.test(modelId) &&
    /deepseek|(?:^|[/_.:-])cot(?:[/_.:-]|$)/i.test(modelId) &&
    !/non[-_]?thinking|non[-_]?cot/i.test(modelId);
}

export function floorMaxTokens(config, minMaxTokens = DEFAULT_COT_MIN_MAX_TOKENS) {
  if (!config || !Number.isSafeInteger(minMaxTokens) || minMaxTokens <= 0) return config;
  if (config.maxTokens != null && !(config.maxTokens < minMaxTokens)) return config;
  const raised = { ...config, maxTokens: minMaxTokens };
  return Object.isFrozen(config) ? Object.freeze(raised) : raised;
}

export function applyCotFloorToStreamOptions(options, minMaxTokens = DEFAULT_COT_MIN_MAX_TOKENS) {
  return floorMaxTokens(options, minMaxTokens);
}

export function hasExplicitEffortSelection(agent) {
  const session = agent?.session;
  for (const source of ["snapshotEvents", "ownEvents"]) {
    for (const event of session?.[source]?.() ?? []) {
      if (event?.type === "model/selection") return true;
    }
  }
  return false;
}

const consideredSessions = new WeakSet();

export async function pinFirstTurnLowEffort(agent, opts = {}) {
  if (opts.enabled === false || opts.autoLowFirstTurn !== true || !agent?.model?.select) return false;
  const session = agent.session ?? agent;
  if (consideredSessions.has(session)) return false;
  // Reserve before select can cause another pre-step. A manual choice also
  // consumes the opportunity, even if events are later compacted.
  consideredSessions.add(session);
  if (hasExplicitEffortSelection(agent)) return false;
  const model = agent.model;
  const selection = model.getSelection?.() ??
    (typeof model.current === "function" ? model.current() : model.current) ??
    (typeof model.selection === "function" ? model.selection() : model.selection) ??
    model.get?.() ?? model;
  if (!isFlashCotModel(selection?.model) || selection.reasoningEffort === "low") return false;
  await model.select({
    provider: selection.provider,
    model: selection.model,
    reasoningEffort: "low",
  });
  return true;
}

export function registerCotGuard(ctx, getOptions = () => ({})) {
  const install = () => installCotHooks(ctx, getOptions);
  return ctx.effect ? ctx.effect(install) : install();
}

function installCotHooks(ctx, getOptions) {
  const request = ctx.on("agent/request", async (_payload, next) => {
    const config = await next();
    const opts = getOptions() ?? {};
    return opts.enabled === false ? config : floorMaxTokens(config, opts.minMaxTokens);
  });
  const preStep = ctx.on("agent/pre-step", async (payload, next) => {
    const opts = getOptions() ?? {};
    if (opts.enabled !== false && opts.autoLowFirstTurn === true) {
      await pinFirstTurnLowEffort(payload?.agent ?? ctx.get?.("agent"), opts);
    }
    if (typeof next === "function") return next();
  });
  return () => {
    try { request?.(); } finally { preStep?.(); }
  };
}
