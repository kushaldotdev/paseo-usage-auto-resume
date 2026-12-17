import { startDecision, type ProviderSettings, type ThreadChoice } from "../shared/settings";

/** How recently an idle agent counts: the same window as the startup scan. */
export const OVERVIEW_WINDOW_MS = 12 * 3_600_000;

interface OverviewAgent {
  id: string;
  title?: string | null;
  status: string;
  updatedAt: string;
  archivedAt?: string | null;
  workspaceId?: string | null;
  labels?: Readonly<Record<string, string>> | null;
  cwd?: string | null;
}

/** The last non-empty path segment: `/home/me/projects/app/` is `app`. */
export const lastSegment = (path: string | null | undefined): string | undefined =>
  path?.split(/[\\/]+/).filter(Boolean).pop() || undefined;

export interface OverviewRow {
  agentId: string;
  workspaceId: string | null;
  title: string | null;
  effort?: string;
  lane?: string;
  /** The project, for an agent with no lane: Paseo's project name, else the last segment of its directory. */
  project?: string;
  /** The thread's own choice, or "default". */
  choice: ThreadChoice | "default";
  /** Whether a limit now would start this agent's resume switched off. */
  off: boolean;
  /** `thread`, `rule: lane=b` or `default`, from the one resolver that creates reservations. */
  reason: string;
}

/**
 * Which agents would resume if the limit hit now. Running agents, and idle ones updated within
 * twelve hours, that are neither archived nor subagents (`resumable` says which agents the plugin
 * can resume at all); the decision is `startDecision`, the resolver a new reservation uses.
 */
export function overviewOf(
  agents: readonly OverviewAgent[],
  settings: Pick<ProviderSettings, "resumeRules" | "startSwitchedOff">,
  choices: Readonly<Record<string, ThreadChoice>>,
  now: Date,
  resumable: (agent: OverviewAgent) => boolean,
  projectNames: ReadonlyMap<string, string> = new Map(),
): OverviewRow[] {
  return agents.flatMap((agent) => {
    if (agent.archivedAt || !resumable(agent)) return [];
    const running = agent.status === "running";
    if (!running && !(agent.status === "idle" && now.getTime() - Date.parse(agent.updatedAt) <= OVERVIEW_WINDOW_MS)) return [];
    const choice = choices[agent.id];
    const decision = startDecision(settings, agent.labels, choice);
    const lane = agent.labels?.lane, effort = agent.labels?.effort;
    const project = lane ? undefined : projectNames.get(agent.id) ?? lastSegment(agent.cwd);
    return [{
      agentId: agent.id, workspaceId: agent.workspaceId ?? null, title: agent.title?.trim() || null,
      ...(effort ? { effort } : {}), ...(lane ? { lane } : {}), ...(project ? { project } : {}),
      choice: choice ?? "default", off: decision.off, reason: decision.reason,
    }];
  });
}

