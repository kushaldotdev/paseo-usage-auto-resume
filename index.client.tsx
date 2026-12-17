import { useSettings, type PluginClientContext, type PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { providerSettings } from "./shared/settings";
import { Toggle } from "./client/toggle";
import { useOverview } from "./client/overview";
import { countOn } from "./shared/overview";
import { Text, View } from "react-native";
import { useToast } from "@getpaseo/plugin/client/ui";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { AutoResumeScreen } from "./client/screen";
import { ProviderSettingsScreen } from "./client/settings";
import { installConversationControls } from "./client/conversations";
import { ConversationControls } from "./client/conversation";

// A stable ID, so saved `/plugin/usage-auto-resume/scheduled` links keep opening it.
const SCREEN_ID = "scheduled";

/** The global switch in the row's right-hand slot: the same value as the screen's and the settings'. */
function GlobalSwitch({ theme, hostId }: Pick<PluginSidebarItemProps, "theme"> & { hostId: string }) {
  const settings = useSettings(providerSettings);
  const overview = useOverview(hostId);
  const toast = useToast();
  if (settings.status !== "ready") return null;
  const on = overview.data ? countOn(overview.data) : null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      {on === null ? null : <Text accessibilityLabel={`${on} agents would resume`} style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>{on} on</Text>}
      <Toggle
      theme={theme} value={!settings.values.startSwitchedOff} disabled={settings.saving} accessibilityLabel="Auto-resume all agents"
      onValueChange={(on) => void settings.save({ ...settings.values, startSwitchedOff: !on }, settings.revision).catch(() => toast.error("Could not save the switch."))}
      />
    </View>
  );
}

function AutoResumeItem({ currentScreen, openScreen, theme, host }: PluginSidebarItemProps) {
  return (
    <SidebarRow
      trailing={<GlobalSwitch theme={theme} hostId={host.id} />}
      icon="AlarmClock"
      active={currentScreen?.screenId === SCREEN_ID}
      onPress={() => openScreen({ screenId: SCREEN_ID })}
    />
  );
}

export default function contribute(client: PluginClientContext) {
  const removeConversations = installConversationControls(client, ConversationControls);
  const removeSettings = client.addSettingsScreen({
    id: "providers",
    title: "Settings",
    icon: "AlarmClock",
    Component: ProviderSettingsScreen,
  });
  const removeScreen = client.addScreen({ id: SCREEN_ID, title: "Auto Resume", Component: AutoResumeScreen });
  const removeSidebarItem = client.addSidebarHeaderItem({ id: SCREEN_ID, title: "Auto Resume", Component: AutoResumeItem });
  return async () => {
    removeConversations();
    await removeSettings();
    await removeSidebarItem();
    await removeScreen();
  };
}
