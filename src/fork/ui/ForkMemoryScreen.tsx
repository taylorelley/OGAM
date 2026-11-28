import React, { useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Feather';
import { AliveScreen } from '../../components/AliveScreen';
import { AppSwitch } from '../../components/AppSwitch';
import { Button } from '../../components/Button';
import { ScreenHeader } from '../../components/ScreenHeader';
import { TouchableOpacity } from '../../components/Touchable';
import { useProjectStore } from '../../stores/projectStore';
import { useTheme, useThemedStyles } from '../../theme';
import { useForkSettings } from '../forkSettingsStore';
import { GENERAL_SCOPE, useMemoryStore } from '../memory/memoryStore';
import { createForkStyles } from './forkStyles';

export const FORK_MEMORY_SCREEN = 'ForkMemory';

/**
 * Settings → Memory. What each persona remembers about you: read it, add to it, or remove it.
 * Chats outside a project share the General memory.
 */
export const ForkMemoryScreen: React.FC = () => {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const styles = useThemedStyles(createForkStyles);
  const enabled = useForkSettings(s => s.memoryEnabled);
  const update = useForkSettings(s => s.update);
  const projects = useProjectStore(s => s.projects);
  const [scope, setScope] = useState<string>(GENERAL_SCOPE);
  const memories = useMemoryStore(s => s.memories[scope] ?? []);
  const { add, remove, clear } = useMemoryStore.getState();
  const [draft, setDraft] = useState('');

  const scopes = [{ id: GENERAL_SCOPE, name: 'General' }, ...projects.map(p => ({ id: p.id, name: p.name }))];
  const scopeName = scopes.find(s => s.id === scope)?.name ?? 'General';

  const save = () => {
    if (add(scope, draft)) setDraft('');
  };

  const confirmClear = () =>
    Alert.alert(`Clear ${scopeName} memory?`, 'Everything this persona remembers is removed.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: () => clear(scope) },
    ]);

  return (
    <AliveScreen style={styles.container} edges={['top', 'bottom']}>
      <ScreenHeader title="Memory" onBack={() => navigation.goBack()} backTestID="fork-memory-back" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro}>
          The assistant saves short facts you tell it and reads them in every chat with the same persona.
          Everything stays on this device.
        </Text>
        <View style={styles.group}>
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Remember things about me</Text>
              <Text style={styles.rowSubtitle}>Needs a model that can use tools to save new facts</Text>
            </View>
            <AppSwitch value={enabled} onValueChange={value => update({ memoryEnabled: value })} testID="fork-memory-toggle" />
          </View>
        </View>

        <Text style={styles.label}>Persona</Text>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {scopes.map(s => (
            <TouchableOpacity
              key={s.id}
              style={[styles.chip, s.id === scope && styles.chipActive]}
              onPress={() => setScope(s.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: s.id === scope }}
              testID={`fork-memory-scope-${s.id}`}
            >
              <Text style={styles.chipText}>{s.name}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>What {scopeName} remembers</Text>
        <View style={styles.group}>
          {memories.length === 0 ? (
            <Text style={styles.empty}>Nothing yet.</Text>
          ) : (
            memories.map((m, index) => (
              <View key={m.id} style={[styles.row, index > 0 && styles.rowDivided]}>
                <Text style={[styles.rowTitle, styles.rowText]}>{m.text}</Text>
                <TouchableOpacity
                  onPress={() => remove(scope, m.id)}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel={`Forget ${m.text}`}
                  testID={`fork-memory-remove-${m.id}`}
                >
                  <Icon name="x" size={18} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>
            ))
          )}
        </View>

        <Text style={styles.label}>Add a fact</Text>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={save}
          placeholder="I prefer metric units"
          placeholderTextColor={colors.textMuted}
          returnKeyType="done"
          testID="fork-memory-input"
        />
        <View style={styles.actions}>
          <Button title="Add" onPress={save} disabled={!draft.trim()} size="small" />
          {memories.length > 0 ? <Button title="Clear all" onPress={confirmClear} variant="ghost" size="small" /> : null}
        </View>
      </ScrollView>
    </AliveScreen>
  );
};
