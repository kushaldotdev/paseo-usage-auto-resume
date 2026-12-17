import { withLaneRule } from "../shared/lanes";
import type { ProviderSettings } from "../shared/settings";

interface SaveSettings {
  values: ProviderSettings;
  revision: string;
  /** Resolves false, never throws, when the values were not written (for example a stale revision). */
  save(values: ProviderSettings, revision: string): Promise<boolean>;
}

/** Saves the global switch (On = start new resumes switched on) and reports the real outcome. */
export async function saveGlobalSwitch(
  settings: SaveSettings, on: boolean, toast: { show(message: string): void; error(message: string): void },
): Promise<void> {
  const ok = await settings.save({ ...settings.values, startSwitchedOff: !on }, settings.revision).catch(() => false);
  if (ok) toast.show(`Auto-resume all agents: ${on ? "On" : "Off"}`);
  else toast.error("Could not save the switch.");
}

/** Writes or removes one lane's rule; throws when the save did not happen, so the caller shows a failure. */
export async function saveLaneRule(settings: SaveSettings, match: string, state: "on" | "off" | "default"): Promise<void> {
  const ok = await settings.save({ ...settings.values, resumeRules: withLaneRule(settings.values.resumeRules, match, state) }, settings.revision);
  if (!ok) throw new Error("save failed");
}
