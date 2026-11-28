/**
 * Features this fork adds to the free build, through the same seams the app already exposes
 * (tool extensions, registered screens, Settings sections). Registered once at startup.
 */
import { registerSettingsSection } from '../components/settings/sectionRegistry';
import { registerScreen } from '../navigation/screenRegistry';
import { registerToolExtension } from '../services/tools/extensions';
import { memoryExtension } from './memory/memoryExtension';
import { FORK_MEMORY_SCREEN, ForkMemoryScreen } from './ui/ForkMemoryScreen';
import { ForkSettingsSection, addForkSettingsRow } from './ui/ForkSettingsSection';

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

  registerSettingsSection(ForkSettingsSection);
}
