import assert from "node:assert/strict";
import { test } from "node:test";
import { saveGlobalSwitch, saveLaneRule } from "./save-actions";
import { DEFAULT_PROVIDER_SETTINGS } from "../shared/settings";

const settings = (ok: boolean | "throw") => {
  const saved: unknown[] = [];
  return {
    saved,
    values: { ...DEFAULT_PROVIDER_SETTINGS, resumeRules: [{ match: "lane=h", state: "off" as const }] }, revision: "r1",
    save: async (values: unknown) => { saved.push(values); if (ok === "throw") throw new Error("x"); return ok; },
  };
};
const toast = () => { const log: string[] = []; return { log, show: (m: string) => log.push(`show:${m}`), error: (m: string) => log.push(`error:${m}`) }; };

test("the global switch reports a save that did not happen as a failure, not a success", async () => {
  const t = toast();
  await saveGlobalSwitch(settings(false), true, t);
  await saveGlobalSwitch(settings("throw"), true, t);
  assert.deepEqual(t.log, ["error:Could not save the switch.", "error:Could not save the switch."]);
  const good = toast();
  const ok = settings(true);
  await saveGlobalSwitch(ok, false, good);
  assert.deepEqual(good.log, ["show:Auto-resume all agents: Off"]);
  assert.equal((ok.saved[0] as { startSwitchedOff: boolean }).startSwitchedOff, true);
});

test("a lane save that did not happen is a failure, and a good one writes only that lane's rule", async () => {
  await assert.rejects(saveLaneRule(settings(false), "lane=b", "on"));
  const ok = settings(true);
  await saveLaneRule(ok, "lane=b", "on");
  assert.deepEqual((ok.saved[0] as { resumeRules: unknown }).resumeRules, [{ match: "lane=b", state: "on" }, { match: "lane=h", state: "off" }]);
});
