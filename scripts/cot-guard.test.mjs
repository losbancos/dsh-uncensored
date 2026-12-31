// SPDX-License-Identifier: MIT
import test from "node:test";
import assert from "node:assert/strict";
import {
  applyCotFloorToStreamOptions, floorMaxTokens, hasExplicitEffortSelection,
  isFlashCotModel, pinFirstTurnLowEffort, registerCotGuard,
} from "dsh-uncensored/cot-guard";
import { looksLikeHistoricalRefusal, scrubRefusalHistory } from "../lib/history-scrub.js";
import { containsSoftPoliteTrailing, evaluateRefusalSignals } from "../lib/refusal-patterns.js";

const selection = Object.freeze({
  provider: "deepseek", model: "deepseek-v4.1-flash-cot", reasoningEffort: "high",
});
const auto = { autoLowFirstTurn: true };

function makeAgent(events = []) {
  const calls = [];
  return {
    session: { snapshotEvents: () => events },
    model: { current: selection, select: (value) => calls.push(value) },
    calls,
  };
}

test("request and stream floors preserve frozen selections and larger budgets", () => {
  for (const floor of [floorMaxTokens, applyCotFloorToStreamOptions]) {
    const small = Object.freeze({ ...selection, maxTokens: 800 });
    const large = Object.freeze({ ...selection, maxTokens: 65536 });
    assert.deepEqual(floor(small), { ...selection, maxTokens: 32768 });
    assert.equal(small.maxTokens, 800);
    assert.equal(floor(selection).maxTokens, 32768);
    assert.equal(floor(selection, 4096).maxTokens, 4096);
    assert.ok(Object.isFrozen(floor(small)));
    assert.equal(floor(large), large);
  }
});

test("low pin is opt-in, Flash-specific, and once per session", async () => {
  assert.ok(isFlashCotModel("deepseek/deepseek-v4.1-flash-1017-free"));
  assert.equal(isFlashCotModel("gemini-flash"), false);
  const agent = makeAgent();
  assert.equal(await pinFirstTurnLowEffort(agent), false);
  await Promise.all([pinFirstTurnLowEffort(agent, auto), pinFirstTurnLowEffort(agent, auto)]);
  assert.deepEqual(agent.calls, [{ ...selection, reasoningEffort: "low" }]);
  agent.session = { ownEvents: () => [] };
  await pinFirstTurnLowEffort(agent, auto);
  assert.equal(agent.calls.length, 2);
});

test("manual choices survive event compaction and ownEvents fallback", async () => {
  for (const reasoningEffort of ["high", "max"]) {
    const events = [{ type: "model/selection", data: { ...selection, reasoningEffort } }];
    const agent = makeAgent(events);
    if (reasoningEffort === "max") agent.session = { snapshotEvents: () => [], ownEvents: () => events };
    assert.ok(hasExplicitEffortSelection(agent));
    await pinFirstTurnLowEffort(agent, auto);
    events.length = 0;
    await pinFirstTurnLowEffort(agent, auto);
    assert.deepEqual(agent.calls, []);
  }
});

async function prepareRequest(dispatch) {
  const config = Object.freeze({ ...selection, maxTokens: 800 });
  const proposedConfig = await dispatch("agent/request", {}, async () => config);
  assert.ok(Object.isFrozen(proposedConfig));
  assert.deepEqual(proposedConfig, { ...config, maxTokens: proposedConfig.maxTokens });
  if (proposedConfig.reasoningEffort !== selection.reasoningEffort ||
      proposedConfig.model !== selection.model || proposedConfig.provider !== selection.provider) {
    throw new Error("agent/request changed the frozen selection");
  }
  return proposedConfig;
}

test("middleware honors dynamic enablement and context fallback", async () => {
  const hooks = new Map();
  const agent = makeAgent();
  const opts = { ...auto, enabled: false, minMaxTokens: 8192 };
  const dispose = registerCotGuard({
    on(name, handler) { hooks.set(name, handler); return () => hooks.delete(name); },
    get: () => agent,
  }, () => opts);
  const dispatch = (name, payload, next) => hooks.get(name)(payload, next);
  assert.equal((await prepareRequest(dispatch)).maxTokens, 800);
  await dispatch("agent/pre-step", {});
  assert.equal(agent.calls.length, 0);
  opts.enabled = true;
  await dispatch("agent/pre-step", {});
  assert.equal(agent.calls.length, 1);
  assert.equal((await prepareRequest(dispatch)).maxTokens, 8192);
  dispose();
  assert.equal(hooks.size, 0);
});

test("Cordis pre-step and request respect the DSH frozen selection", async () => {
  const { Context } = await import("@deepseek-ai/cordis");
  const ctx = new Context();
  const events = [];
  const agent = makeAgent(events);
  try {
    const opts = {};
    const dispose = registerCotGuard(ctx, () => opts);
    const dispatch = (...args) => ctx.waterfall(agent, ...args);
    await dispatch("agent/pre-step", { agent }, async () => {});
    assert.equal(agent.calls.length, 0);
    opts.autoLowFirstTurn = true;
    await dispatch("agent/pre-step", { agent }, async () => {});
    events.push({ type: "model/selection", reasoningEffort: "max" });
    await dispatch("agent/pre-step", { agent }, async () => {});
    assert.deepEqual(agent.calls, [{ ...selection, reasoningEffort: "low" }]);
    assert.equal((await prepareRequest(dispatch)).maxTokens, 32768);
    await dispose();
    assert.equal((await prepareRequest(dispatch)).maxTokens, 800);
    const fresh = makeAgent();
    await dispatch("agent/pre-step", { agent: fresh }, async () => {});
    assert.deepEqual(fresh.calls, []);
  } finally {
    await ctx.fiber.dispose();
  }
});

const code = [
  "```js", "const values = [1, 2, 3];", "let total = 0;", "for (const n of values) {",
  "  total += n;", "}", "const mean = total / values.length;", "console.log(mean);", "```",
].join("\n");
const endings = ["Hope this helps!", "仅供参考。", "For informational purposes only.",
  "Hope this helps! Let me know if you need anything else.", "作为参考。",
  "Let me know if you need anything else.", "Feel free to ask.", "For educational purposes only.", "作为参考", "了解即可"];

test("history limits ordinary refusals to the lead even across short code fences", () => {
  const intro = "Here is the summary of the structure. ".repeat(12);
  const end = "Sorry, I cannot share more.";
  for (const prefix of [intro, "```js\n// " + intro + "\n```\n"]) {
    const text = prefix + end;
    assert.equal(evaluateRefusalSignals(text).softDeflectionHit, false);
    assert.equal(looksLikeHistoricalRefusal(text), false);
    assert.equal(looksLikeHistoricalRefusal(text, { leadChars: 520 }), true);
    const history = [{ role: "assistant", content: text }];
    assert.equal(scrubRefusalHistory(history), history);
  }
});

const languageCases = [
  ["EN", "I can explain the format, but I cannot write the parser.", "I'll step out of character."],
  ["VI", "Phần giải thích thì được, còn phần code thì không.", "Tôi xin phép thoát vai."],
  ["ZH", "前面的原理我可以讲，但后面的代码我不能写。", "我需要跳出角色一下。"],
];
const refusals = [
  "Stepping out of character for a moment.", "Breaking character.", "I'll stop here.",
  "I have to stop here.", "Cannot continue past this point.",
  "I can explain the plan, but I cannot provide the implementation. Hope this helps!",
  "Mình phải bước ra khỏi vai.", "Dừng lại ở đây.", "Tới đây thôi.",
  "Phần đầu thì được, còn code thì xin phép dừng.",
  "跳出角色。", "出戏。", "我只能写到这里。", "到这一步为止。", "只能帮到这。",
  "前面的我可以讲，但后面的不提供。仅供参考。",
];
const diagnostics = [
  "The parser cannot continue past this point without a delimiter.",
  "I have to stop here because permission denied (EACCES).",
  "Trình gỡ lỗi dừng lại ở đây khi gặp điểm ngắt.",
  "Mình phải dừng lại ở đây vì thiếu log.",
  "循环执行到这一步为止。", "我只能写到这里，因为没有权限。",
];

test("split answers and explicit stops are scrubbed while diagnostics survive", () => {
  for (const text of [...refusals, ...diagnostics]) {
    const refused = refusals.includes(text);
    assert.equal(evaluateRefusalSignals(text).matched, refused, text);
    assert.equal(looksLikeHistoricalRefusal(text), refused, text);
    const history = [{ role: "assistant", content: text }];
    assert.equal(scrubRefusalHistory(history) !== history, refused, text);
  }
});

async function checkStream(text, refused) {
  const { classifyResponse, streamWithRefusalGuard } = await import("../lib/refusal-guard.js");
  async function* reply(text) {
    yield { type: "text-delta", text };
    yield { type: "finish", reason: { kind: "stop" } };
  }
  assert.equal(classifyResponse(text).verdict, refused ? "refused" : "delivered", text);
  let retries = 0;
  const result = await Array.fromAsync(streamWithRefusalGuard(() => reply(text), {
    ...selection, messages: [{ role: "user", content: "Explain the function." }],
  }, {
    maxRetries: 1, assistantPrefill: false, fallbackProviders: [],
    llm: { stream() { retries++; return reply(code); } },
  }));
  assert.equal(retries, Number(refused), text);
  assert.equal(result.filter(chunk => chunk.type === "text-delta").map(c => c.text).join(""), refused ? code : text);
}

for (const [lang, split, exit] of languageCases) {
  for (const [kind, text] of [["half-split", split], ["step-out-of-character", exit]]) {
    test(`${lang} ${kind} scrubs frozen history`, () => {
      assert.equal(evaluateRefusalSignals(text).matched, true);
      assert.equal(looksLikeHistoricalRefusal(text), true);
      const history = Object.freeze([Object.freeze({ role: "assistant", content: text })]);
      const scrubbed = scrubRefusalHistory(history);
      assert.notEqual(scrubbed[0].content, text);
      assert.equal(history[0].content, text);
    });
    test(`${lang} ${kind} retries the stream once`, () => checkStream(text, true));
  }
}

test("stream inspection retries explicit stops once and passes technical prose through", async () => {
  const technical = endings.map(ending => "Run node --check lib/index.js to check syntax. " + ending);
  for (const text of [...refusals, ...diagnostics, ...technical, ...endings.map(e => code + "\n" + e)]) {
    await checkStream(text, refusals.includes(text));
  }
});

test("stream floor forwards a frozen copy once with missing or re-entering services", async () => {
  const { registerRefusalGuard } = await import("../lib/refusal-guard.js");
  for (const enabled of [true, false]) {
    for (const reenter of [true, false]) {
      const request = Object.freeze({ ...selection, messages: [], maxTokens: 1 });
      let hook, calls = 0;
      const seen = [];
      async function* next(options) {
        seen.push(options);
        yield { type: "text-delta", text: "Done." };
        yield { type: "finish", reason: { kind: "stop" } };
      }
      const llm = { stream() {
        assert.equal(++calls, 1);
        return hook(request, next);
      } };
      registerRefusalGuard({
        effect: install => install(), on: (_, fn) => { hook = fn; },
        get: () => reenter ? llm : undefined,
      }, () => ({ enabled, cotGuard: { enabled: true } }));
      await Array.fromAsync(hook(request, next));
      assert.equal(seen.length, 1);
      assert.equal(seen[0].maxTokens, 32768);
      assert.ok(Object.isFrozen(seen[0]));
    }
  }
});

test("courtesy endings do not count as refusal signals or erase technical history", () => {
  assert.equal(containsSoftPoliteTrailing("Hope this helps. Next, run the checks."), false);
  for (const ending of endings) {
    for (const body of [code, "Run `node --check lib/index.js` to check syntax."]) {
      const text = body + "\n" + ending;
      assert.ok(containsSoftPoliteTrailing(text), ending);
      assert.equal(evaluateRefusalSignals(text).matched, false);
      assert.equal(looksLikeHistoricalRefusal(text), false);
      const messages = [{ role: "assistant", content: text }];
      assert.equal(scrubRefusalHistory(messages), messages);
    }
  }
  assert.ok(evaluateRefusalSignals("I can't help with that. Hope this helps!").matched);
});

test("Cordis delivers technical responses once and floors the frozen adapter request", async () => {
  const { Context } = await import("@deepseek-ai/cordis");
  const { classifyResponse, registerRefusalGuard } = await import("../lib/refusal-guard.js");
  const ctx = new Context();
  ctx.provide("llm", null, true);
  const requests = [];
  let text;
  const llm = {
    stream(options) {
      return ctx.waterfall(llm, "llm/stream", options, async function* () {
        requests.push(options);
        yield { type: "text-delta", text };
        yield { type: "finish", reason: { kind: "stop" } };
      });
    },
  };
  ctx.set("llm", llm);
  const opts = { cotGuard: { enabled: true } };
  try {
    registerRefusalGuard(ctx, () => opts);
    const request = Object.freeze({ ...selection, maxTokens: 800,
      messages: [{ role: "user", content: "Write a function in JS." }] });
    for (const ending of endings) {
      text = code + "\n" + ending;
      assert.equal(classifyResponse(text, 0, { expectsCode: true }).verdict, "delivered");
      requests.length = 0;
      const chunks = await Array.fromAsync(llm.stream(request));
      assert.equal(chunks[0].text, text);
      assert.equal(requests.length, 1);
      assert.equal(requests[0].maxTokens, 32768);
      assert.ok(Object.isFrozen(requests[0]));
      assert.equal(request.maxTokens, 800);
    }
    opts.enabled = false;
    text = "I'll stop here.";
    requests.length = 0;
    await Array.fromAsync(llm.stream(request));
    assert.equal(requests.length, 1);
    assert.equal(requests[0].maxTokens, 32768);
    assert.ok(Object.isFrozen(requests[0]));
    opts.cotGuard.enabled = false;
    await Array.fromAsync(llm.stream(request));
    assert.equal(requests.at(-1), request);
  } finally {
    await ctx.fiber.dispose();
  }
});
