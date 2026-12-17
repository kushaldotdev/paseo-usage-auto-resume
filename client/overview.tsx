import { useRpc } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pressable, Text, View } from "react-native";
import { overviewRpc, setThreadChoiceRpc, type OverviewRowView } from "../shared/rpc";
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

/** "If the limit hits now": one row per live agent with the decision, its reason and the thread choice inline. */
export function OverviewSection({ hostId, theme, onOpen }: { hostId: string; theme: { colors: Parameters<typeof mutedText>[0] }; onOpen?: (agentId: string) => void }) {
  const { colors } = theme;
  const query = useOverview(hostId);
  const write = useRpc(setThreadChoiceRpc);
  const queryClient = useQueryClient();
  const toast = useToast();
  const save = useMutation({
    mutationFn: (input: { agentId: string; choice: "on" | "off" | "default" }) => write(input),
    onSuccess: () => notifyScheduleChanged(),
    onError: () => toast.error("Could not save the choice."),
    onSettled: () => queryClient.invalidateQueries({ queryKey: overviewQueryKey(hostId) }),
  });
  const rows = query.data;
  return (
    <View style={{ gap: 8 }} testID="resume-overview">
      <Text accessibilityRole="header" style={headingText(colors)}>If the limit hits now</Text>
      <Text style={mutedText(colors)}>Agents billed by API key are not resumed, and neither are background agents while those are off.</Text>
      {!rows ? (
        <Text style={mutedText(colors)}>{query.isError ? "Couldn’t load the agents." : "Loading…"}</Text>
      ) : rows.length === 0 ? (
        <Text style={mutedText(colors)}>No running or recently idle agents.</Text>
      ) : rows.map((row) => <OverviewRow key={row.agentId} row={row} colors={colors} busy={save.isPending} onOpen={onOpen}
        onChoose={(choice) => save.mutate({ agentId: row.agentId, choice })} />)}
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
      <View style={{ flexDirection: "row", gap: 6 }}>
        {(["on", "off", "default"] as const).map((choice) => {
          const selected = row.choice === choice;
          return (
            <Pressable
              key={choice} accessibilityRole="button" accessibilityLabel={`${choice === "default" ? "Default" : choice === "on" ? "On" : "Off"} for ${row.title ?? "agent"}`}
              accessibilityState={{ disabled: busy, selected }} disabled={busy} onPress={() => onChoose(choice)}
              style={({ pressed }) => (selected ? filled(colors, pressed, busy) : outlined(colors, pressed, busy))}
            >
              <Text style={selected ? accentText(colors) : bodyText(colors)}>{choice === "default" ? "Default" : choice === "on" ? "On" : "Off"}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
