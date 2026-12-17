import assert from "node:assert/strict";
import { test } from "node:test";
import { groupLanes, isLaneRule, laneState, withLaneRule } from "./lanes";

const row = (agentId: string, fields: Partial<{ effort: string; lane: string; project: string; off: boolean; reason: string }> = {}) => ({ agentId, off: false, reason: "default", ...fields });

test("agents group by lane, with the effort in the title, and lane-less agents go under Other", () => {
  const groups = groupLanes([row("a", { lane: "b", effort: "redesign" }), row("b", { lane: "b", effort: "redesign" }), row("c", { lane: "h" }), row("d")]);
  assert.deepEqual(groups.map((g) => [g.title, g.match, g.rows.map((r) => r.agentId)]), [
    ["Lane b · redesign", "effort=redesign,lane=b", ["a", "b"]],
    ["Lane h", "lane=h", ["c"]],
    ["No project", undefined, ["d"]],
  ]);
});

test("the same lane letter under two efforts is two groups whose rules name the effort", () => {
  const groups = groupLanes([row("a", { lane: "b", effort: "one" }), row("b", { lane: "b", effort: "two" }), row("c", { lane: "b", effort: "one" })]);
  assert.deepEqual(groups.map((g) => [g.title, g.match, g.rows.length]), [["Lane b · one", "effort=one,lane=b", 2], ["Lane b · two", "effort=two,lane=b", 1]]);
  assert.equal(groupLanes([row("a", { lane: "b", effort: "one" }), row("b", { lane: "b" })]).find((g) => g.title === "Lane b")?.match, undefined, "the part with no effort has no switch");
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
  assert.deepEqual(withLaneRule([other, { match: "lane=b", state: "on" }], "LANE=b", "off"), [{ match: "lane=b", state: "off" }, other], "moved to the front, any case");
  assert.deepEqual(withLaneRule(added, "lane=b", "default"), [other]);
  assert.deepEqual(withLaneRule(start, "lane=b", "default"), [other], "removing a rule that is not there changes nothing");
  assert.deepEqual(start, [other], "the input is not changed");
});

test("a header does not claim its own state while another rule decides its agents", () => {
  // Rules [lane=b on, effort=x,lane=b off]: the effort group's own rule is behind the bare lane rule.
  const group = groupLanes([row("a", { lane: "b", effort: "x", off: false, reason: "rule: lane=b" }), row("c", { lane: "b" })]).find((g) => g.match)!;
  const state = laneState(group, [{ match: "lane=b", state: "on" }, { match: "effort=x,lane=b", state: "off" }]);
  assert.equal(state.state, "off");
  assert.equal(state.otherRule, "lane=b", "the header can say another rule decides");
  assert.equal(laneState(group, []).otherRule, "lane=b");
  assert.equal(laneState(groupLanes([row("a", { lane: "b", effort: "x", reason: "rule: effort=x,lane=b" })])[0]!, []).otherRule, undefined);
});

test("agents with no lane are grouped by project, lane agents are unaffected, and no project goes to Other", () => {
  const groups = groupLanes([
    row("l", { lane: "b" }),
    row("p1", { project: "app" }), row("p2", { project: "App" }), row("q", { project: "site", off: true }),
    row("n"),
  ]);
  assert.deepEqual(groups.map((g) => [g.title, g.match, g.rows.map((r) => r.agentId)]), [
    ["Lane b", "lane=b", ["l"]],
    ["app", undefined, ["p1", "p2"]],
    ["site", undefined, ["q"]],
    ["No project", undefined, ["n"]],
  ]);
  assert.equal(laneState(groups[1]!, []).on, 2);
  assert.equal(laneState(groups[2]!, []).on, 0);
});
