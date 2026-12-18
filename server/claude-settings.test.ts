import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { PaseoAgent, PaseoApi } from "./paseo-types";
import { readClaudeBaseUrl } from "./claude-settings";
import { captureLaunch, createSubscriptionReader } from "./subscription";

const at = new Date("2026-12-18T10:00:00Z");
const TOKEN = "sk-secret-settings-token";
const settings = (url: string | undefined, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ env: { ...url ? { ANTHROPIC_BASE_URL: url } : {}, ANTHROPIC_AUTH_TOKEN: TOKEN, ...extra }, other: TOKEN });

async function fixture(files: { user?: string; project?: string; local?: string }, t: { after: (fn: () => Promise<void>) => void }) {
  const root = await mkdtemp(join(tmpdir(), "claude-settings-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const home = join(root, "home"), cwd = join(root, "project");
  await mkdir(join(home, ".claude"), { recursive: true });
  await mkdir(join(cwd, ".claude"), { recursive: true });
  if (files.user !== undefined) await writeFile(join(home, ".claude", "settings.json"), files.user);
  if (files.project !== undefined) await writeFile(join(cwd, ".claude", "settings.json"), files.project);
  if (files.local !== undefined) await writeFile(join(cwd, ".claude", "settings.local.json"), files.local);
  return { cwd, env: { HOME: home } as NodeJS.ProcessEnv };
}

const agent = (cwd: string) => ({ id: "a", provider: "claude", cwd, model: "claude-opus-5-5" }) as PaseoAgent;
const api = { config: { get: async () => ({ config: { providers: {} } }) } } as unknown as Pick<PaseoApi, "config">;
const refuse = async () => { throw new Error("no probe may run"); };
const check = async (cwd: string, home: string, gateways: string[], launch = captureLaunch({ env: { HOME: home } })) => {
  // The reader merges process.env, so point HOME at the temp home through the launch.
  const read = createSubscriptionReader({ run: refuse, fetch: refuse as never });
  return read(api, agent(cwd), "claude", at, launch, "usage", undefined, gateways);
};

test("the user settings file's gateway is trusted and follows the notice", async (t) => {
  const { cwd, env } = await fixture({ user: settings("http://127.0.0.1:8317") }, t);
  const result = await check(cwd, env.HOME!, ["http://127.0.0.1:8317"]);
  assert.equal(result.auth, "subscription");
  assert.equal(result.status, "ready");
  assert.match(result.identity ?? "", /^[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(result).includes(TOKEN));
});

test("project .claude/settings.local.json overrides the shared and user files", async (t) => {
  const { cwd, env } = await fixture({
    user: settings("http://127.0.0.1:9001"), project: settings("http://127.0.0.1:9002"), local: settings("http://127.0.0.1:8317"),
  }, t);
  assert.equal(await readClaudeBaseUrl(cwd, env), "http://127.0.0.1:8317");
  assert.equal((await check(cwd, env.HOME!, ["http://127.0.0.1:8317"])).auth, "subscription");
  const shared = await fixture({ user: settings("http://127.0.0.1:9001"), project: settings("http://127.0.0.1:8317") }, t);
  assert.equal(await readClaudeBaseUrl(shared.cwd, shared.env), "http://127.0.0.1:8317");
});

test("an untrusted settings gateway stays on the API route and is named", async (t) => {
  const { cwd, env } = await fixture({ user: settings("http://127.0.0.1:9001/v1") }, t);
  const result = await check(cwd, env.HOME!, ["http://127.0.0.1:8317"]);
  assert.deepEqual(result, { auth: "api", status: "unknown", gateway: "http://127.0.0.1:9001" });
});

test("missing or malformed settings files leave the behaviour unchanged", async (t) => {
  const none = await fixture({}, t);
  assert.equal(await readClaudeBaseUrl(none.cwd, none.env), undefined);
  const bad = await fixture({ user: "{not json", project: "[]", local: JSON.stringify({ env: { ANTHROPIC_BASE_URL: 7 } }) }, t);
  assert.equal(await readClaudeBaseUrl(bad.cwd, bad.env), undefined);
  // With nothing found the reader goes on to `claude auth status`, which here refuses: unknown.
  assert.equal((await check(bad.cwd, bad.env.HOME!, ["http://127.0.0.1:8317"])).auth, "unknown");
});

test("the launch's own base URL wins over the settings files", async (t) => {
  const { cwd, env } = await fixture({ user: settings("http://127.0.0.1:9001") }, t);
  const launch = captureLaunch({ env: { HOME: env.HOME!, ANTHROPIC_BASE_URL: "http://127.0.0.1:8317" } });
  assert.equal((await check(cwd, env.HOME!, ["http://127.0.0.1:8317"], launch)).auth, "subscription");
});

test("only env.ANTHROPIC_BASE_URL leaves the reader; the token in the same file never does", async (t) => {
  const { cwd, env } = await fixture({ user: settings("http://127.0.0.1:8317") }, t);
  const value = await readClaudeBaseUrl(cwd, env);
  assert.equal(value, "http://127.0.0.1:8317");
  assert.ok(!String(value).includes(TOKEN));
  // A file with a token and no URL yields nothing at all.
  const tokenOnly = await fixture({ user: settings(undefined) }, t);
  assert.equal(await readClaudeBaseUrl(tokenOnly.cwd, tokenOnly.env), undefined);
  // The stored launch for a gateway agent carries no token either.
  const result = await check(cwd, env.HOME!, ["http://127.0.0.1:8317"]);
  assert.ok(!JSON.stringify(result).includes(TOKEN));
});

test("CLAUDE_CONFIG_DIR selects the user settings directory, and an oversized file is skipped", async (t) => {
  const { cwd, env } = await fixture({ user: settings("http://127.0.0.1:9001") }, t);
  const custom = join(cwd, "..", "custom-config");
  await mkdir(custom, { recursive: true });
  await writeFile(join(custom, "settings.json"), settings("http://127.0.0.1:8317"));
  assert.equal(await readClaudeBaseUrl(cwd, { ...env, CLAUDE_CONFIG_DIR: custom }), "http://127.0.0.1:8317");
  await writeFile(join(custom, "settings.json"), settings("http://127.0.0.1:8317", { pad: "x".repeat(1024 * 1024) }));
  assert.equal(await readClaudeBaseUrl(cwd, { ...env, CLAUDE_CONFIG_DIR: custom }), undefined);
});
