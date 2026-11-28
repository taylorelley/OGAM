import React from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Feather';
import { AppSwitch } from '../../components/AppSwitch';
import { TouchableOpacity } from '../../components/Touchable';
import { useTheme, useThemedStyles } from '../../theme';
import { useForkSettings } from '../forkSettingsStore';
import { createForkStyles } from './forkStyles';

export interface ForkNavRow {
  kind: 'nav';
  id: string;
  icon: string;
  title: string;
  subtitle: string;
  screen: string;
}
export interface ForkToggleRow {
  kind: 'toggle';
  id: string;
  icon: string;
  title: string;
  subtitle: string;
  setting: 'speakReplies' | 'actionsEnabled' | 'memoryEnabled';
}
export type ForkRow = ForkNavRow | ForkToggleRow;

const rows: ForkRow[] = [];

/** Each fork feature adds its own row when it registers. */
export function addForkSettingsRow(row: ForkRow): void {
  if (!rows.some(r => r.id === row.id)) rows.push(row);
}

/** Settings → Assistant: the fork's features, one card. */
export const ForkSettingsSection: React.FC = () => {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const styles = useThemedStyles(createForkStyles);
  const settings = useForkSettings();

  return (
    <View style={styles.section}>
      <Text style={[styles.label, styles.labelFirst]}>Assistant</Text>
      <View style={styles.group}>
        {rows.map((row, index) => {
          const body = (
            <>
              <Icon name={row.icon} size={18} color={colors.textSecondary} />
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{row.title}</Text>
                <Text style={styles.rowSubtitle}>{row.subtitle}</Text>
              </View>
            </>
          );
          if (row.kind === 'toggle') {
            return (
              <View key={row.id} style={[styles.row, index > 0 && styles.rowDivided]}>
                {body}
                <AppSwitch
                  value={settings[row.setting]}
                  onValueChange={value => settings.update({ [row.setting]: value })}
                  testID={`fork-setting-${row.id}`}
                  accessibilityLabel={row.title}
                />
              </View>
            );
          }
          return (
            <TouchableOpacity
              key={row.id}
              style={[styles.row, index > 0 && styles.rowDivided]}
              onPress={() => navigation.navigate(row.screen)}
              accessibilityRole="button"
              testID={`fork-setting-${row.id}`}
            >
              {body}
              <Icon name="chevron-right" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};
