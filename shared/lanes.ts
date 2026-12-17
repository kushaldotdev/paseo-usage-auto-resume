import type { ResumeRule } from "./settings";

/** The overview fields lane grouping needs. */
export interface LaneRow {
  agentId: string;
  effort?: string;
  lane?: string;
  /** Whether a limit now would start this agent's resume switched off. */
  off: boolean;
  /** `thread`, `rule: <match>` or `default`. */
  reason: string;
}

export interface LaneGroup<Row extends LaneRow = LaneRow> {
  /** Stable key for lists. */
  key: string;
  /** The lane letter; absent for agents without one ("Other"). */
  lane?: string;
  effort?: string;
  /** The rule text this group's control writes; absent for "Other", which has nothing to match. */
  match?: string;
  title: string;
  rows: Row[];
}

const lower = (value: string) => value.toLowerCase();

/**
 * Groups agents by their `lane` label, one group per lane. When the same lane letter appears under
 * two different efforts, each (effort, lane) pair is its own group and its rule names both labels,
 * so one lane's switch never moves another effort's. Agents without a lane go last, under "Other".
 */
export function groupLanes<Row extends LaneRow>(rows: readonly Row[]): LaneGroup<Row>[] {
  const efforts = new Map<string, Set<string>>();
  for (const row of rows) if (row.lane) {
    const set = efforts.get(lower(row.lane)) ?? new Set<string>();
    set.add(lower(row.effort ?? ""));
    efforts.set(lower(row.lane), set);
  }
  const groups = new Map<string, LaneGroup<Row>>();
  const other: Row[] = [];
  for (const row of rows) {
    if (!row.lane) { other.push(row); continue; }
    const split = (efforts.get(lower(row.lane))?.size ?? 0) > 1;
    const effort = row.effort;
    const key = split ? `${lower(effort ?? "")}|${lower(row.lane)}` : lower(row.lane);
    let group = groups.get(key);
    if (!group) {
      // A lane alone has one rule text; a split lane names its effort too (none: that agent group has no effort label to match).
      const useEffort = split && !!effort;
      group = {
        key, lane: row.lane, ...(effort && (split || efforts.get(lower(row.lane))?.size === 1) ? { effort } : {}),
        match: useEffort ? `effort=${effort},lane=${row.lane}` : `lane=${row.lane}`,
        title: `Lane ${row.lane}${effort ? ` · ${effort}` : ""}`, rows: [],
      };
      groups.set(key, group);
    }
    group.rows.push(row);
  }
  const sorted = [...groups.values()].sort((a, b) => a.title.localeCompare(b.title));
  return other.length ? [...sorted, { key: "other", title: "Other", rows: other }] : sorted;
}

/** `lane=b` and `effort=x,lane=b` are the rules the dashboard writes; anything else is an advanced rule. */
export const isLaneRule = (match: string): boolean => /^(?:effort=[^\s=,]+,)?lane=[^\s=,]+$/i.test(match);

export interface LaneState {
  /** The group's own rule; "default" when it has none. */
  state: "on" | "off" | "default";
  /** An agent in the group is decided by a rule the dashboard did not write, so the lane control does not describe it. */
  advanced: boolean;
  /** Agents in the group that would resume. */
  on: number;
}

export function laneState(group: Pick<LaneGroup, "match" | "rows">, rules: readonly ResumeRule[]): LaneState {
  const own = group.match ? rules.find((rule) => lower(rule.match) === lower(group.match!)) : undefined;
  const advanced = group.rows.some((row) => row.reason.startsWith("rule: ") && !isLaneRule(row.reason.slice(6)));
  return { state: own?.state ?? "default", advanced, on: group.rows.filter((row) => !row.off).length };
}

/**
 * The rules after a lane control change: that lane's own rule is replaced in place, added in
 * front when new (the latest choice wins over older rules), or removed for "default". Every other
 * rule, including advanced ones, is left exactly as it was.
 */
export function withLaneRule(rules: readonly ResumeRule[], match: string, state: "on" | "off" | "default"): ResumeRule[] {
  const index = rules.findIndex((rule) => lower(rule.match) === lower(match));
  if (state === "default") return index < 0 ? [...rules] : rules.filter((_, at) => at !== index);
  if (index < 0) return [{ match, state }, ...rules];
  return rules.map((rule, at) => (at === index ? { match: rule.match, state } : rule));
}
