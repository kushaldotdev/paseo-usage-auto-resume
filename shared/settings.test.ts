import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_PROVIDER_SETTINGS, isProviderOn, normalizeGatewayUrl, trustedGatewaySet, gatewayKey, matchingRule, startDecision, ResumeRuleSchema, switchProvider, type ProviderSettings } from "./settings";

// A settings save replaces the whole stored document, so a provider switch must carry every other value.
test("turning a provider off or on keeps the background switch and the other providers", () => {
  const before: ProviderSettings = { ...DEFAULT_PROVIDER_SETTINGS, disabledProviders: ["codex"], resumeBackground: true, trustedGateways: ["http://127.0.0.1:8317"], startSwitchedOff: true, resumeRules: [] };
  const off = switchProvider(before, "claude", false);
  assert.deepEqual(off, { ...before, disabledProviders: ["claude", "codex"] });
  assert.equal(isProviderOn("claude", off), false);
  const on = switchProvider(off, "claude", true);
  assert.deepEqual(on, before);
  assert.deepEqual(before.disabledProviders, ["codex"], "the input is not changed");
});

test("switching a provider to the state it already has changes nothing", () => {
  const values: ProviderSettings = { ...DEFAULT_PROVIDER_SETTINGS, disabledProviders: ["codex"] };
  assert.deepEqual(switchProvider(values, "codex", false), values);
  assert.deepEqual(switchProvider(values, "claude", true), values);
});

test("gateway URLs compare by scheme, host and port only", () => {
  for (const value of ["http://127.0.0.1:8317", "http://127.0.0.1:8317/", "http://127.0.0.1:8317/v1", " http://127.0.0.1:8317/v1/ "]) {
    assert.equal(normalizeGatewayUrl(value), "http://127.0.0.1:8317");
  }
  assert.equal(normalizeGatewayUrl("https://gw.local/v1"), "https://gw.local");
  assert.notEqual(normalizeGatewayUrl("http://127.0.0.1:8318"), normalizeGatewayUrl("http://127.0.0.1:8317"));
  for (const value of ["", "127.0.0.1:8317", "file:///tmp/x", "not a url"]) assert.equal(normalizeGatewayUrl(value), null);
  assert.deepEqual(trustedGatewaySet({ trustedGateways: ["http://a:1/v1", "http://a:1", "junk"] }), ["http://a:1"]);
});

test("userinfo, query and fragment never survive normalisation", () => {
  assert.equal(normalizeGatewayUrl("http://user:secret@127.0.0.1:8317/v1?key=abc#frag"), "http://127.0.0.1:8317");
});

test("localhost, 127.0.0.1 and [::1] are one gateway for the same scheme and port", () => {
  const key = gatewayKey("http://localhost:8317");
  assert.equal(gatewayKey("http://127.0.0.1:8317/v1"), key);
  assert.equal(gatewayKey("http://[::1]:8317"), key);
  assert.notEqual(gatewayKey("https://127.0.0.1:8317"), key);
  assert.notEqual(gatewayKey("http://127.0.0.1:8318"), key);
  assert.notEqual(gatewayKey("http://gw.example:8317"), key);
});

test("a rule needs every label it names; the first matching rule wins; no match is null", () => {
  const rules = [
    { match: "lane=b", state: "on" as const },
    { match: "effort=x,lane=h", state: "off" as const },
    { match: "lane=h", state: "on" as const },
  ];
  assert.equal(matchingRule(rules, { lane: "b", effort: "y" })?.match, "lane=b");
  assert.equal(matchingRule(rules, { effort: "x", lane: "h" })?.match, "effort=x,lane=h", "the multi-label rule before lane=h wins");
  assert.equal(matchingRule(rules, { lane: "h" })?.match, "lane=h", "one of two labels is not a match");
  assert.equal(matchingRule(rules, { lane: "q" }), null);
  assert.equal(matchingRule(rules, null), null);
});

test("rule matches must be label=value lists", () => {
  for (const match of ["lane=b", "effort=x-1,lane=h"]) assert.equal(ResumeRuleSchema.safeParse({ match, state: "on" }).success, true);
  for (const match of ["", "lane", "lane=", "=b", "lane=b,", "lane = b"]) assert.equal(ResumeRuleSchema.safeParse({ match, state: "on" }).success, false, match);
  assert.equal(ResumeRuleSchema.safeParse({ match: "lane=b", state: "maybe" }).success, false);
});

test("start decision: thread choice, then rule, then the global setting", () => {
  const settings = { startSwitchedOff: true, resumeRules: [{ match: "lane=b", state: "on" as const }] };
  assert.deepEqual(startDecision(settings, { lane: "b" }, "off"), { off: true, reason: "thread" });
  assert.deepEqual(startDecision(settings, { lane: "b" }, undefined), { off: false, reason: "rule: lane=b" });
  assert.deepEqual(startDecision(settings, { lane: "c" }, undefined), { off: true, reason: "default" });
  assert.deepEqual(startDecision({ startSwitchedOff: false, resumeRules: [] }, {}, "on"), { off: false, reason: "thread" });
});

test("rule labels and values match without regard to case", () => {
  assert.equal(matchingRule([{ match: "Lane=B", state: "on" }], { lane: "b" })?.state, "on");
  assert.equal(matchingRule([{ match: "lane=b", state: "on" }], { LANE: "B" })?.state, "on");
  assert.equal(matchingRule([{ match: "lane=b", state: "on" }], { lane: "c" }), null);
});
