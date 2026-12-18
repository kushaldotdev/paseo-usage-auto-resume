import assert from "node:assert/strict";
import { test } from "node:test";
import type { PaseoAgent, PaseoApi } from "./paseo-types";
import { captureLaunch, createSubscriptionReader } from "./subscription";

const at = new Date("2026-12-17T10:00:00Z");
const GATEWAY = "http://127.0.0.1:8317";
const agent = (provider: string, model = "claude-opus-5-5") => ({ id: "a", provider, cwd: "/tmp", model }) as PaseoAgent;
const api = (providers: Record<string, unknown> = {}) => ({ config: { get: async () => ({ config: { providers } }) } }) as unknown as Pick<PaseoApi, "config">;
const refuse = async () => { throw new Error("no probe, credential read or network call is allowed for a gateway agent"); };
const reader = (extra: Parameters<typeof createSubscriptionReader>[0] = {}) =>
  createSubscriptionReader({ readClaudeBaseUrl: async () => undefined, run: refuse, fetch: refuse as never, ...extra });
const claudeEnv = (url: string) => ({ ANTHROPIC_BASE_URL: url, ANTHROPIC_AUTH_TOKEN: "secret-gateway-token" });

test("a Claude agent on a trusted gateway follows the notice, with no credential read", async () => {
  const check = await reader()(api(), agent("claude"), "claude", at, captureLaunch({ env: claudeEnv(`${GATEWAY}/`) }), "usage", undefined, [GATEWAY]);
  assert.equal(check.auth, "subscription");
  assert.equal(check.status, "ready");
  assert.match(check.identity ?? "", /^[0-9a-f]{64}$/);
  assert.equal(check.windows, undefined);
  assert.ok(!JSON.stringify(check).includes("secret-gateway-token"));
});

test("an unset or different gateway list keeps the API route", async () => {
  const launch = captureLaunch({ env: claudeEnv(GATEWAY) });
  for (const gateways of [undefined, [], ["http://127.0.0.1:9999"]]) {
    const check = await reader()(api(), agent("claude"), "claude", at, launch, "usage", undefined, gateways);
    assert.equal(check.auth, "api");
  }
});

test("a gateway's identity changes with its URL and model, not with the token", async () => {
  const read = (url: string, model: string, token: string) => reader()(
    api(), agent("claude", model), "claude", at,
    captureLaunch({ env: { ANTHROPIC_BASE_URL: url, ANTHROPIC_AUTH_TOKEN: token } }), "usage", undefined, [GATEWAY, "http://127.0.0.1:8320"],
  );
  const base = (await read(`${GATEWAY}/v1`, "claude-opus-5-5", "one")).identity;
  assert.equal((await read(GATEWAY, "claude-opus-5-5", "two")).identity, base);
  assert.notEqual((await read("http://127.0.0.1:8320", "claude-opus-5-5", "one")).identity, base);
  assert.notEqual((await read(GATEWAY, "claude-sonnet-5-5", "one")).identity, base);
});

test("the base URL survives in the saved launch as an origin only", () => {
  const launch = captureLaunch({ env: { ANTHROPIC_BASE_URL: "http://user:pass@127.0.0.1:8317/v1?key=x" } });
  assert.deepEqual(launch.origins, { ANTHROPIC_BASE_URL: GATEWAY });
  assert.ok(!JSON.stringify(launch).includes("pass"));
  assert.equal(captureLaunch({ env: {} }).origins, undefined);
});

const codexSnapshot = (config: Record<string, unknown>) => async () => ({
  account: { account: { type: "apikey" } }, config: { config }, authStatus: { authMethod: "apikey" },
});

test("a Codex custom provider on a trusted gateway follows the notice; others stay API", async () => {
  const config = { model_provider: "cpa", model_providers: { cpa: { base_url: "http://127.0.0.1:8318/v1" } } };
  const read = reader({ codex: codexSnapshot(config) });
  const launch = captureLaunch({ env: {} });
  const trusted = await read(api(), agent("codex", "gpt-6"), "codex", at, launch, "usage", undefined, ["http://127.0.0.1:8318"]);
  assert.deepEqual({ auth: trusted.auth, status: trusted.status }, { auth: "subscription", status: "ready" });
  assert.ok(trusted.identity);
  assert.equal((await read(api(), agent("codex", "gpt-6"), "codex", at, launch, "usage", undefined, [])).auth, "api");
  assert.equal((await read(api(), agent("codex", "gpt-6"), "codex", at, launch, "usage", undefined, [GATEWAY])).auth, "api");
});

test("a Codex OPENAI_BASE_URL on a trusted gateway follows the notice", async () => {
  const check = await reader({ codex: refuse as never })(
    api(), agent("codex", "gpt-6"), "codex", at, captureLaunch({ env: { OPENAI_BASE_URL: "http://127.0.0.1:8318/v1", OPENAI_API_KEY: "k" } }),
    "usage", undefined, ["http://127.0.0.1:8318"],
  );
  assert.equal(check.auth, "subscription");
});

test("a gateway listed as localhost matches an agent that reaches it as 127.0.0.1 or [::1]", async () => {
  for (const url of ["http://127.0.0.1:8317", "http://[::1]:8317/v1"]) {
    const check = await reader()(api(), agent("claude"), "claude", at, captureLaunch({ env: claudeEnv(url) }), "usage", undefined, ["http://localhost:8317"]);
    assert.equal(check.auth, "subscription", url);
  }
  const other = await reader()(api(), agent("claude"), "claude", at, captureLaunch({ env: claudeEnv("http://127.0.0.1:9000") }), "usage", undefined, ["http://localhost:8317"]);
  assert.equal(other.auth, "api");
});
