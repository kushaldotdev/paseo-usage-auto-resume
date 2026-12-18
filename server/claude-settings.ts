import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cliHome } from "./cli-launch";

/**
 * Claude Code takes `env.ANTHROPIC_BASE_URL` from its settings files when the process
 * environment has none. Highest precedence first: the project's local file, the project's shared
 * file, then the user file. Enterprise-managed settings (a system path) outrank all of these and
 * are not read here.
 */
export function claudeSettingsFiles(cwd: string | undefined, env: NodeJS.ProcessEnv): string[] {
  const user = join(env.CLAUDE_CONFIG_DIR || join(cliHome(env), ".claude"), "settings.json");
  return [...cwd ? [join(cwd, ".claude", "settings.local.json"), join(cwd, ".claude", "settings.json")] : [], user];
}

/**
 * The one field this plugin needs from Claude's settings. The files also hold credentials
 * (`env.ANTHROPIC_AUTH_TOKEN`), so the parsed document is dropped at once and only this string
 * is returned; no other key is read, kept, logged or hashed. A missing, unreadable or malformed
 * file, or a non-string value, counts as not set.
 */
async function baseUrlIn(path: string): Promise<string | undefined> {
  try {
    const document: unknown = JSON.parse(await readFile(path, "utf8"));
    const env = document && typeof document === "object" ? (document as { env?: unknown }).env : undefined;
    const value = env && typeof env === "object" ? (env as { ANTHROPIC_BASE_URL?: unknown }).ANTHROPIC_BASE_URL : undefined;
    return typeof value === "string" && value.trim() ? value : undefined;
  } catch { return undefined; }
}

/** The first `ANTHROPIC_BASE_URL` found in Claude's settings files, in Claude Code's precedence order. */
export async function readClaudeBaseUrl(cwd: string | undefined, env: NodeJS.ProcessEnv): Promise<string | undefined> {
  for (const path of claudeSettingsFiles(cwd, env)) {
    const value = await baseUrlIn(path);
    if (value) return value;
  }
  return undefined;
}
