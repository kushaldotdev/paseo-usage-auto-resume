import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_PROVIDER_SETTINGS, isProviderOn, normalizeGatewayUrl, trustedGatewaySet, gatewayKey, switchProvider, type ProviderSettings } from "./settings";

// A settings save replaces the whole stored document, so a provider switch must carry every other value.
test("turning a provider off or on keeps the background switch and the other providers", () => {
  const before: ProviderSettings = { ...DEFAULT_PROVIDER_SETTINGS, disabledProviders: ["codex"], resumeBackground: true, trustedGateways: ["http://127.0.0.1:8317"], startSwitchedOff: true };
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
