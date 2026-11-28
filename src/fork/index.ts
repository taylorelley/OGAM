/**
 * Features this fork adds to the free build, through the same seams the app already exposes
 * (tool extensions, registered screens, Settings sections). Registered once at startup.
 */
import { registerSettingsSection } from '../components/settings/sectionRegistry';
import { registerScreen } from '../navigation/screenRegistry';
import { registerToolExtension } from '../services/tools/extensions';
import { memoryExtension } from './memory/memoryExtension';
import { mcpExtension, refreshAllMcpServers } from './mcp/mcpExtension';
import { useMcpServers } from './mcp/mcpServersStore';
import { FORK_MCP_SCREEN, ForkMcpServersScreen } from './ui/ForkMcpServersScreen';
import { FORK_MEMORY_SCREEN, ForkMemoryScreen } from './ui/ForkMemoryScreen';
import { ForkSettingsSection, addForkSettingsRow } from './ui/ForkSettingsSection';
import { FORK_VOICE_SCREEN, ForkVoiceScreen } from './ui/ForkVoiceScreen';
import { registerVoiceHooks } from './voice/voiceHooks';
import { registerSlot, SLOTS } from '../bootstrap/slotRegistry';
import { actionsExtension } from './actions/actionsExtension';
import { DraftApprovalCard } from './ui/DraftApprovalCard';

let registered = false;

export function registerForkFeatures(): void {
  if (registered) return;
  registered = true;

  registerToolExtension(memoryExtension);
  registerScreen({ name: FORK_MEMORY_SCREEN, component: ForkMemoryScreen, options: { headerShown: false } });
  addForkSettingsRow({
    kind: 'nav',
    id: 'memory',
    icon: 'bookmark',
    title: 'Memory',
    subtitle: 'What each persona remembers about you',
    screen: FORK_MEMORY_SCREEN,
  });

  registerToolExtension(mcpExtension);
  registerScreen({ name: FORK_MCP_SCREEN, component: ForkMcpServersScreen, options: { headerShown: false } });
  addForkSettingsRow({
    kind: 'nav',
    id: 'mcp',
    icon: 'server',
    title: 'MCP servers',
    subtitle: 'Tools from Linear, Notion, GitHub or your own servers',
    screen: FORK_MCP_SCREEN,
  });
  // Tool lists can change on the server; ask again once the saved list has loaded.
  if (useMcpServers.persist.hasHydrated()) refreshAllMcpServers();
  else useMcpServers.persist.onFinishHydration(() => refreshAllMcpServers());

  registerVoiceHooks();
  registerScreen({ name: FORK_VOICE_SCREEN, component: ForkVoiceScreen, options: { headerShown: false } });
  addForkSettingsRow({
    kind: 'nav',
    id: 'voice',
    icon: 'volume-2',
    title: 'Voice',
    subtitle: 'Read replies aloud with the phone’s voice',
    screen: FORK_VOICE_SCREEN,
  });

  registerToolExtension(actionsExtension);
  registerSlot(SLOTS.toolResultAction, DraftApprovalCard);
  addForkSettingsRow({
    kind: 'toggle',
    id: 'actions',
    icon: 'check-square',
    title: 'Draft emails and events',
    subtitle: 'Nothing is sent or added until you approve it',
    setting: 'actionsEnabled',
  });

  registerSettingsSection(ForkSettingsSection);
}
