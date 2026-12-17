import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { createJobStore } from "./store";
import { createChoiceStore } from "./choices";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "usage-auto-resume-store-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const row = (agentId: string) => ({
  agentId,
  provider: "codex",
  resetAt: null,
  dueAt: "2026-10-06T05:02:00.000Z",
  baseline: null,
  attempts: 0,
  state: "pending" as const,
  enabled: true,
  retries: 0,
});

test("a write announces a change and a no-op update does not", async () => {
  let changes = 0;
  const store = createJobStore(join(dir, "jobs.json"), () => { changes += 1; });

  // Removing a row that is not there writes nothing.
  await store.update("a1", () => null);
  assert.equal(changes, 0);
  // Keeping the row as it is writes nothing either.
  await store.update("a1", () => undefined);
  assert.equal(changes, 0);

  await store.update("a1", () => row("a1"));
  assert.equal(changes, 1);
  await store.update("a1", () => undefined);
  assert.equal(changes, 1);

  await store.update("a1", () => null);
  assert.equal(changes, 2);
});

test("a saved launch keeps only the origin of a gateway base URL, and a hand-edited one is cleaned", async () => {
  const path = join(dir, "jobs.json");
  const launch = { env: {}, authEnv: { ANTHROPIC_BASE_URL: true }, origins: { ANTHROPIC_BASE_URL: "http://127.0.0.1:8317" } };
  await createJobStore(path).update("a1", () => ({ ...row("a1"), launch }));
  assert.deepEqual((await createJobStore(path).list())[0]?.launch, launch);
  await createJobStore(path).update("a2", () => ({ ...row("a2"), launch: { ...launch, origins: { ANTHROPIC_BASE_URL: "http://u:p@127.0.0.1:8317/v1?k=1", OPENAI_BASE_URL: "junk" } } }));
  assert.deepEqual((await createJobStore(path).list()).find((job) => job.agentId === "a2")?.launch?.origins, { ANTHROPIC_BASE_URL: "http://127.0.0.1:8317" });
});

test("the held mark of a start-off reservation survives a reload", async () => {
  const path = join(dir, "jobs.json");
  await createJobStore(path).update("a1", () => ({ ...row("a1"), enabled: false, held: true as const }));
  assert.equal((await createJobStore(path).list())[0]?.held, true);
});

test("a thread choice survives a reload, and default removes it", async () => {
  const path = join(dir, "choices.json");
  await createChoiceStore(path).set("a1", "off");
  await createChoiceStore(path).set("a2", "on");
  assert.equal(await createChoiceStore(path).get("a1"), "off");
  assert.equal(await createChoiceStore(path).get("a2"), "on");
  await createChoiceStore(path).set("a1", undefined);
  assert.equal(await createChoiceStore(path).get("a1"), undefined);
  assert.equal(await createChoiceStore(join(dir, "none.json")).get("a1"), undefined);
});

test("a start reason survives a reload", async () => {
  const path = join(dir, "jobs.json");
  await createJobStore(path).update("a1", () => ({ ...row("a1"), startReason: "rule: lane=b" }));
  assert.equal((await createJobStore(path).list())[0]?.startReason, "rule: lane=b");
});
