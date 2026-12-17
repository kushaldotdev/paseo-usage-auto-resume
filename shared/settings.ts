import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export type UsageSource = "claude" | "codex" | "antigravity" | "opencode";
export const USAGE_SOURCES: readonly UsageSource[] = ["claude", "codex", "antigravity", "opencode"];

/** `label=value`, or several joined by commas that must all match: `lane=b`, `effort=x,lane=h`. */
export const RULE_MATCH = /^[^\s=,]+=[^\s=,]+(?:,[^\s=,]+=[^\s=,]+)*$/;

export const ResumeRuleSchema = z.object({
  match: z.string().trim().regex(RULE_MATCH),
  state: z.enum(["on", "off"]),
});
export type ResumeRule = z.output<typeof ResumeRuleSchema>;

export const ProviderSettingsSchema = z.object({
  /** Providers turned off by the user; every other Claude, Codex, Antigravity, or OpenCode provider resumes. */
  disabledProviders: z.array(z.string().min(1)).default([]),
  /** Resume agents Paseo treats as background: a background agent, or an agent in a background workspace. */
  resumeBackground: z.boolean().default(false),
  /** Base URLs of local gateways that front a subscription; their agents follow the limit notice. */
  trustedGateways: z.array(z.string().trim().min(1)).default([]),
  /** Create each new reservation switched off, so it shows its time but waits for the user. */
  startSwitchedOff: z.boolean().default(false),
  /** Per-lane rules for how a new reservation starts, in order; the first whose labels all match wins. */
  resumeRules: z.array(ResumeRuleSchema).default([]),
});

export type ProviderSettings = z.output<typeof ProviderSettingsSchema>;
export const DEFAULT_PROVIDER_SETTINGS = ProviderSettingsSchema.parse({});

/** Version 1 chose one exact provider ID per CLI. Read only to tell a valid file from a damaged one. */
const LegacyProviderId = z.string().trim().regex(/^[a-z][a-z0-9-]*$/);
const ProviderSettingsV1Schema = z
  .object({
    claudeProvider: LegacyProviderId.default("claude"),
    codexProvider: LegacyProviderId.default("codex"),
    antigravityProvider: LegacyProviderId.default("antigravity"),
  })
  .refine((values) => new Set([values.claudeProvider, values.codexProvider, values.antigravityProvider]).size === 3);

export const providerSettings = defineSettings({
  id: "providers",
  scope: "host",
  // Added `resumeBackground` without a version bump: a stored version 2 file that lacks it parses
  // with the default, off, so no migration is needed.
  version: 2,
  schema: ProviderSettingsSchema,
  // An upgraded host starts with every provider on, like a new install. A version 1 file that
  // did not parse stays unreadable, so resumes keep waiting instead of taking the defaults.
  migrate: (values, fromVersion) => {
    if (fromVersion !== 1) throw new Error(`Unknown provider settings version ${fromVersion}`);
    ProviderSettingsV1Schema.parse(values);
    return DEFAULT_PROVIDER_SETTINGS;
  },
});

/**
 * A gateway's identity for comparison: scheme, host and port. A trailing slash, a path such as
 * `/v1`, a query and credentials do not count. Null for anything that is not an http(s) URL.
 */
export function normalizeGatewayUrl(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return `${url.protocol}//${url.host}`;
  } catch {
    return null;
  }
}

/**
 * The comparison key of a gateway URL: its origin, with `localhost`, `127.0.0.1` and `[::1]`
 * as one host, since a config may spell the same local gateway any of those ways.
 */
export function gatewayKey(value: string): string | null {
  const origin = normalizeGatewayUrl(value);
  if (!origin) return null;
  const url = new URL(origin);
  return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ? `${url.protocol}//loopback${url.port ? `:${url.port}` : ""}` : origin;
}

/** The normalised trusted gateways; entries that are not URLs are dropped. */
export function trustedGatewaySet(settings: Pick<ProviderSettings, "trustedGateways">): string[] {
  return [...new Set(settings.trustedGateways.flatMap((entry) => normalizeGatewayUrl(entry) ?? []))];
}

export function isProviderOn(provider: string, settings: ProviderSettings): boolean {
  return !settings.disabledProviders.includes(provider);
}

/**
 * The full settings document after turning one provider on or off. A settings save replaces the
 * whole document, so every other value must travel with the change; a save that carried only the
 * disabled list would reset the background switch to its default. The input is not changed.
 */
export function switchProvider(values: ProviderSettings, provider: string, on: boolean): ProviderSettings {
  if (isProviderOn(provider, values) === on) return values;
  const others = values.disabledProviders.filter((id) => id !== provider);
  return { ...values, disabledProviders: [...new Set(on ? others : [...others, provider])].sort() };
}

/** Longest custom continue prompt; the default is about 700 characters. */
export const PROMPT_MAX_CHARS = 4000;

export const ResumeSettingsSchema = z.object({
  /** Labs: bounded retries after a provider capacity failure. */
  overloadRetry: z.boolean().default(false),
  /** Null sends the built-in prompt, so its later improvements reach everyone who never changed it. */
  continuePrompt: z.string().trim().min(1).max(PROMPT_MAX_CHARS).nullable().default(null),
});

export type ResumeSettings = z.output<typeof ResumeSettingsSchema>;
export const DEFAULT_RESUME_SETTINGS = ResumeSettingsSchema.parse({});

/**
 * Prompt and Labs settings. Unreadable values still send the built-in prompt; the Labs switch is
 * unknown then, so overload retries are neither made nor canceled by it.
 */
export const resumeSettings = defineSettings({ id: "resume", scope: "host", version: 1, schema: ResumeSettingsSchema });

/** The user's choice for one agent before it stops; no entry means "default". */
export type ThreadChoice = "on" | "off";

export interface StartDecision {
  /** Whether the new reservation starts switched off. */
  off: boolean;
  /** Why: `thread`, `rule: lane=b`, or `default`. */
  reason: string;
}

/** The first rule whose labels all match, or null. Label values compare exactly. */
export function matchingRule(rules: readonly ResumeRule[], labels: Readonly<Record<string, string>> | null | undefined): ResumeRule | null {
  return rules.find((rule) => RULE_MATCH.test(rule.match) &&
    rule.match.split(",").every((pair) => {
      const at = pair.indexOf("=");
      // Labels are lowercase in practice; case never makes a rule miss.
      const key = pair.slice(0, at).toLowerCase(), value = pair.slice(at + 1).toLowerCase();
      return Object.entries(labels ?? {}).some(([name, actual]) => name.toLowerCase() === key && actual.toLowerCase() === value);
    })) ?? null;
}

/** How a new reservation starts: the thread's own choice, else the first matching rule, else the global setting. */
export function startDecision(
  settings: Pick<ProviderSettings, "resumeRules" | "startSwitchedOff">,
  labels: Readonly<Record<string, string>> | null | undefined,
  thread: ThreadChoice | undefined,
): StartDecision {
  if (thread) return { off: thread === "off", reason: "thread" };
  const rule = matchingRule(settings.resumeRules, labels);
  if (rule) return { off: rule.state === "off", reason: `rule: ${rule.match}` };
  return { off: settings.startSwitchedOff, reason: "default" };
}
