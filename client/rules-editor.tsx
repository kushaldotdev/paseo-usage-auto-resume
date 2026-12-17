import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { TextInput, useToast } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { filled } from "./button-styles";
import { rulesFromText, rulesToText } from "./format";
import { SaveFailureNote } from "./save-failure-note";
import { accentText, dangerText, inputText, mutedText } from "./text-styles";
import type { SaveFeedback } from "./use-save-feedback";
import type { SettingsState } from "@getpaseo/plugin/client";
import type { ProviderSettingsSchema } from "../shared/settings";

type Theme = PluginSurfaceProps["theme"];
type ReadySettings = Extract<SettingsState<typeof ProviderSettingsSchema>, { status: "ready" }>;

/** Per-lane rules for how a new resume starts: one `label=value[,label=value] on|off` per line, first match wins. */
export function RulesEditor({ settings, theme, feedback }: { settings: ReadySettings; theme: Theme; feedback: SaveFeedback }) {
  const toast = useToast();
  const { colors } = theme;
  const saved = rulesToText(settings.values.resumeRules);
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? saved;
  const { rules, invalid } = rulesFromText(text);
  const canSave = rulesToText(rules) !== saved && invalid.length === 0 && !settings.saving;
  const save = () =>
    void feedback.run("rules", { kind: "named", name: "resume rules" }, () => settings.save({ ...settings.values, resumeRules: rules }, settings.revision)).then((ok) => {
      if (!ok) return;
      setDraft(null);
      toast.show("Resume rules saved", { variant: "success" });
    });
  return (
    <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8 }}>
        <TextInput
          accessibilityLabel="Resume rules"
          multiline
          numberOfLines={4}
          value={text}
          onChangeText={setDraft}
          editable={!settings.saving}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={"lane=b on\neffort=retro,lane=h on"}
          placeholderTextColor={colors.foregroundMuted}
          textAlignVertical="top"
          style={{ ...inputText(colors), minHeight: 96, maxHeight: 240, paddingVertical: 12, paddingHorizontal: 16 }}
        />
        <View style={{ gap: 12, paddingVertical: 12, paddingHorizontal: 16 }}>
          <Text accessibilityLiveRegion="polite" style={invalid.length ? dangerText(colors) : mutedText(colors)}>
            {invalid.length ? `Not a rule (use label=value on|off): ${invalid.join("; ")}` : "One rule per line: agent labels that must all match, then on or off. The first matching rule decides how a new resume starts; a choice made for the thread comes first. Waiting resumes that follow a rule or the default update at once; one you switched or re-timed yourself keeps its switch."}
          </Text>
          <SaveFailureNote failure={feedback.failureFor("rules")} feedback={feedback} saving={settings.saving} colors={colors} />
          <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
            <Pressable
              accessibilityRole="button" accessibilityLabel="Save rules" accessibilityState={{ disabled: !canSave, busy: settings.saving }}
              disabled={!canSave} onPress={save} style={({ pressed }) => filled(colors, pressed, !canSave)}
            >
              {settings.saving ? <ActivityIndicator size="small" color={colors.accentForeground} /> : null}
              <Text style={accentText(colors)}>Save</Text>
            </Pressable>
          </View>
        </View>
    </View>
  );
}

