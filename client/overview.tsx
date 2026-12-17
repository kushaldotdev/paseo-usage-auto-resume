import { useRpc, useSettings, type PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { groupLanes, laneState } from "../shared/lanes";
import { saveLaneRule } from "./save-actions";
import { overviewRpc, setThreadChoiceRpc, type OverviewRowView } from "../shared/rpc";
import { providerSettings } from "../shared/settings";
import { RulesEditor } from "./rules-editor";
import { useSaveFeedback } from "./use-save-feedback";
import { filled, outlined } from "./button-styles";
import { startReasonLabel } from "./format";
import { notifyScheduleChanged } from "./schedule-changes";
import { accentText, bodyText, headingText, mutedText } from "./text-styles";
import { useScheduleChanges } from "./use-changes";

export const overviewQueryKey = (hostId: string) => ["usage-auto-resume", "overview", hostId];

/** The agents a limit now would resume; shared by the section and the sidebar badge. */
export function useOverview(hostId: string) {
  const read = useRpc(overviewRpc);
  const queryClient = useQueryClient();
  const key = overviewQueryKey(hostId);
  const query = useQuery({ queryKey: key, queryFn: async () => (await read({})).agents, refetchInterval: 120_000 });
  useScheduleChanges(queryClient, [key]);
  return query;
}

type Colors = Parameters<typeof mutedText>[0];
type Choice = "on" | "off" | "default";

const choiceLabel = (choice: Choice) => (choice === "default" ? "Default" : choice === "on" ? "On" : "Off");

/** An On / Off / Default control; the selected one is filled. */
function ChoiceButtons({ value, colors, busy, label, onChoose }: { value: Choice; colors: Colors; busy: boolean; label: string; onChoose(choice: Choice): void }) {
  return (
    <View style={{ flexDirection: "row", gap: 6 }}>
      {(["on", "off", "default"] as const).map((choice) => {
        const selected = value === choice;
        return (
          <Pressable
            key={choice} accessibilityRole="button" accessibilityLabel={`${choiceLabel(choice)} for ${label}`}
            accessibilityState={{ disabled: busy, selected }} disabled={busy} onPress={() => onChoose(choice)}
            style={({ pressed }) => (selected ? filled(colors, pressed, busy) : outlined(colors, pressed, busy))}
          >
            <Text style={selected ? accentText(colors) : bodyText(colors)}>{choiceLabel(choice)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * "If the limit hits now": live agents grouped by lane, each lane with its own On / Off / Default
 * (the matching rule in the same `resumeRules` setting the advanced editor edits), each agent with
 * its thread choice.
 */
export function OverviewSection({ hostId, theme, onOpen }: { hostId: string; theme: PluginSurfaceProps["theme"]; onOpen?: (agentId: string) => void }) {
  const { colors } = theme;
  const query = useOverview(hostId);
  const write = useRpc(setThreadChoiceRpc);
  const settings = useSettings(providerSettings);
  const queryClient = useQueryClient();
  const toast = useToast();
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: overviewQueryKey(hostId) });
  const save = useMutation({
    mutationFn: (input: { agentId: string; choice: Choice }) => write(input),
    onSuccess: () => notifyScheduleChanged(),
    onError: () => toast.error("Could not save the choice."),
    onSettled: refresh,
  });
  const lane = useMutation({
    mutationFn: async (input: { match: string; state: Choice }) => {
      if (settings.status !== "ready") throw new Error("Settings are not loaded.");
      await saveLaneRule(settings, input.match, input.state);
    },
    onSuccess: () => notifyScheduleChanged(),
    onError: () => toast.error("Could not save the lane switch."),
    onSettled: refresh,
  });
  const feedback = useSaveFeedback(settings);
  const rows = query.data;
  const rules = settings.status === "ready" ? settings.values.resumeRules : [];
  const groups = rows ? groupLanes(rows) : [];
  return (
    <View style={{ gap: 8 }} testID="resume-overview">
      <Text accessibilityRole="header" style={headingText(colors)}>If the limit hits now</Text>
      <Text style={mutedText(colors)}>Agents billed by API key are not resumed, and neither are background agents while those are off.</Text>
      {!rows ? (
        <Text style={mutedText(colors)}>{query.isError ? "Couldn’t load the agents." : "Loading…"}</Text>
      ) : rows.length === 0 ? (
        <Text style={mutedText(colors)}>No running or recently idle agents.</Text>
      ) : groups.map((group) => {
        const state = laneState(group, rules);
        return (
          <View key={group.key} style={{ gap: 4, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 }}>
            <Text accessibilityRole="header" style={bodyText(colors)}>{group.title}</Text>
            <Text style={mutedText(colors)}>
              {state.on} of {group.rows.length} would resume{!group.match ? "" : state.advanced ? " · set by an advanced rule" : state.otherRule ? ` · set by rule ${state.otherRule}` : state.state !== "default" ? ` · lane ${state.state}` : ""}
            </Text>
            {group.match ? (
              <ChoiceButtons value={state.state} colors={colors} busy={lane.isPending || settings.status !== "ready" || settings.saving} label={group.title}
                onChoose={(choice) => lane.mutate({ match: group.match!, state: choice })} />
            ) : null}
            {group.rows.map((row) => <OverviewRow key={row.agentId} row={row} colors={colors} busy={save.isPending} onOpen={onOpen}
              onChoose={(choice) => save.mutate({ agentId: row.agentId, choice })} />)}
          </View>
        );
      })}
      <Pressable accessibilityRole="button" accessibilityLabel="Advanced rules" accessibilityState={{ expanded: advancedOpen }} onPress={() => setAdvancedOpen(!advancedOpen)}>
        <Text style={bodyText(colors)}>{advancedOpen ? "▾" : "▸"} Advanced rules</Text>
      </Pressable>
      {advancedOpen ? settings.status === "ready"
        ? <RulesEditor settings={settings} theme={theme} feedback={feedback} />
        : <Text style={mutedText(colors)}>Settings are not loaded.</Text> : null}
    </View>
  );
}

function OverviewRow({ row, colors, busy, onOpen, onChoose }: {
  row: OverviewRowView; colors: Parameters<typeof mutedText>[0]; busy: boolean; onOpen?: (agentId: string) => void; onChoose(choice: "on" | "off" | "default"): void;
}) {
  const labels = [row.effort ? `effort=${row.effort}` : null, row.lane ? `lane=${row.lane}` : null].filter(Boolean).join(" · ");
  return (
    <View style={{ gap: 4, paddingVertical: 6 }}>
      <Pressable accessibilityRole="link" accessibilityLabel={`Open ${row.title ?? "agent"}`} disabled={!onOpen} onPress={() => onOpen?.(row.agentId)}>
        <Text style={bodyText(colors)} numberOfLines={1}>{row.title ?? "Untitled agent"}</Text>
      </Pressable>
      <Text style={mutedText(colors)} numberOfLines={1}>
        {row.off ? "Off" : "On"} · {startReasonLabel(row.reason)}{labels ? ` · ${labels}` : ""}
      </Text>
      <ChoiceButtons value={row.choice} colors={colors} busy={busy} label={row.title ?? "agent"} onChoose={onChoose} />
    </View>
  );
}
