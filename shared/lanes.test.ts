import assert from "node:assert/strict";
import { test } from "node:test";
import { groupLanes, isLaneRule, laneState, withLaneRule } from "./lanes";

const row = (agentId: string, fields: Partial<{ effort: string; lane: string; off: boolean; reason: string }> = {}) => ({ agentId, off: false, reason: "default", ...fields });

test("agents group by lane, with the effort in the title, and lane-less agents go under Other", () => {
  const groups = groupLanes([row("a", { lane: "b", effort: "redesign" }), row("b", { lane: "b", effort: "redesign" }), row("c", { lane: "h" }), row("d")]);
  assert.deepEqual(groups.map((g) => [g.title, g.match, g.rows.map((r) => r.agentId)]), [
    ["Lane b · redesign", "lane=b", ["a", "b"]],
    ["Lane h", "lane=h", ["c"]],
    ["Other", undefined, ["d"]],
  ]);
});

test("the same lane letter under two efforts is two groups whose rules name the effort", () => {
  const groups = groupLanes([row("a", { lane: "b", effort: "one" }), row("b", { lane: "b", effort: "two" }), row("c", { lane: "b", effort: "one" })]);
  assert.deepEqual(groups.map((g) => [g.title, g.match, g.rows.length]), [["Lane b · one", "effort=one,lane=b", 2], ["Lane b · two", "effort=two,lane=b", 1]]);
});

test("a lane header counts the agents that would resume and reports its own rule", () => {
  const group = groupLanes([row("a", { lane: "b", off: false, reason: "rule: lane=b" }), row("b", { lane: "b", off: true, reason: "thread" })])[0]!;
  assert.deepEqual(laneState(group, [{ match: "Lane=B", state: "on" }]), { state: "on", advanced: false, on: 1 });
  assert.equal(laneState(group, []).state, "default");
});

test("an advanced rule in effect is reported, and a lane control rule is not advanced", () => {
  const group = groupLanes([row("a", { lane: "b", reason: "rule: lane=b,effort=x" })])[0]!;
  assert.equal(laneState(group, []).advanced, true);
  assert.equal(isLaneRule("lane=b"), true);
  assert.equal(isLaneRule("effort=x,lane=b"), true);
  assert.equal(isLaneRule("lane=b,effort=x"), false);
  assert.equal(isLaneRule("stage=1"), false);
});

test("the lane control writes, replaces and removes only its own rule", () => {
  const other = { match: "effort=x,lane=h", state: "off" as const };
  const start = [other];
  const added = withLaneRule(start, "lane=b", "on");
  assert.deepEqual(added, [{ match: "lane=b", state: "on" }, other]);
  assert.deepEqual(withLaneRule(added, "LANE=b", "off"), [{ match: "lane=b", state: "off" }, other], "replaced in place, any case");
  assert.deepEqual(withLaneRule(added, "lane=b", "default"), [other]);
  assert.deepEqual(withLaneRule(start, "lane=b", "default"), [other], "removing a rule that is not there changes nothing");
  assert.deepEqual(start, [other], "the input is not changed");
});
