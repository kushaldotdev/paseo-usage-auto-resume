import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { Pressable, Text, View } from "react-native";
import { outlined } from "./button-styles";
import type { SaveFailure } from "./save-failure";
import { bodyText, dangerText } from "./text-styles";
import type { SaveFeedback } from "./use-save-feedback";

type Theme = PluginSurfaceProps["theme"];

/** The failed save's message beside its control. Not a live region: the toast already announces it. */
export function SaveFailureNote({ failure, feedback, saving, colors }: { failure: SaveFailure | null; feedback: SaveFeedback; saving: boolean; colors: Theme["colors"] }) {
  if (!failure) return null;
  return (
    <View style={{ gap: 8, paddingHorizontal: 4, flexDirection: "row", flexWrap: "wrap", alignItems: "center" }}>
      <Text style={[dangerText(colors), { flex: 1, minWidth: 200 }]}>{failure.message}</Text>
      {failure.reload ? (
        <Pressable
          accessibilityRole="button" accessibilityLabel="Reload" accessibilityState={{ disabled: saving }} disabled={saving}
          onPress={() => void feedback.reload()} style={({ pressed }) => outlined(colors, pressed, saving)}
        >
          <Text style={bodyText(colors)}>Reload</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

