import assert from "node:assert/strict";
import { test } from "node:test";
import { countOn } from "../shared/overview";
import { overviewOf } from "./overview";
import { isSubagent } from "./subagent";

const now = new Date("2026-10-06T12:00:00.000Z");
const agent = (id: string, fields: Record<string, unknown> = {}) => ({ id, title: id, status: "idle", updatedAt: "2026-10-06T10:00:00.000Z", labels: {}, ...fields });
const settings = { startSwitchedOff: true, resumeRules: [{ match: "lane=b", state: "on" as const }] };

test("the overview lists live agents with the decision a new resume would get", () => {
  const rows = overviewOf([
    agent("plain"),
    agent("ruled", { labels: { lane: "b", effort: "retro" } }),
    agent("threaded", { labels: { lane: "b" } }),
    agent("sub", { labels: { "paseo.parent-agent-id": "p" } }),
    agent("archived", { archivedAt: "2026-10-06T11:00:00.000Z" }),
    agent("stale", { updatedAt: "2026-10-05T10:00:00.000Z" }),
    agent("running-old", { status: "running", updatedAt: "2026-10-05T10:00:00.000Z" }),
    agent("errored", { status: "error" }),
  ], settings, { threaded: "off" }, now, (candidate) => !isSubagent(candidate));
  assert.deepEqual(rows.map((row) => [row.agentId, row.off, row.reason, row.choice]), [
    ["plain", true, "default", "default"],
    ["ruled", false, "rule: lane=b", "default"],
    ["threaded", true, "thread", "off"],
    ["running-old", true, "default", "default"],
  ]);
  assert.deepEqual([rows[1]?.lane, rows[1]?.effort], ["b", "retro"]);
  assert.equal(countOn(rows), 1, "the badge counts agents that would resume");
});
