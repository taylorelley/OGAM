import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { AliveScreen } from '../../components/AliveScreen';
import { AppSwitch } from '../../components/AppSwitch';
import { Button } from '../../components/Button';
import { ScreenHeader } from '../../components/ScreenHeader';
import { TouchableOpacity } from '../../components/Touchable';
import { useThemedStyles } from '../../theme';
import { useForkSettings } from '../forkSettingsStore';
import { speak, stopSpeaking } from '../voice/systemSpeech';
import { createForkStyles } from './forkStyles';

export const FORK_VOICE_SCREEN = 'ForkVoice';

const RATES = [
  { value: 0.35, label: 'Slow' },
  { value: 0.5, label: 'Normal' },
  { value: 0.65, label: 'Fast' },
];

/** Settings → Assistant → Voice. Replies read aloud with the phone's own voice. */
export const ForkVoiceScreen: React.FC = () => {
  const navigation = useNavigation();
  const styles = useThemedStyles(createForkStyles);
  const speakReplies = useForkSettings(s => s.speakReplies);
  const rate = useForkSettings(s => s.speechRate);
  const update = useForkSettings(s => s.update);

  return (
    <AliveScreen style={styles.container} edges={['top', 'bottom']}>
      <ScreenHeader title="Voice" onBack={() => navigation.goBack()} backTestID="fork-voice-back" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.intro}>
          Replies are read with this phone's own text-to-speech voice. Pick or download voices in the
          system settings (Accessibility → Spoken content on iPhone, Text-to-speech output on Android).
        </Text>
        <View style={styles.group}>
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Read replies aloud</Text>
              <Text style={styles.rowSubtitle}>Each reply is spoken when it finishes</Text>
            </View>
            <AppSwitch value={speakReplies} onValueChange={value => update({ speakReplies: value })} testID="fork-voice-toggle" />
          </View>
        </View>

        <Text style={styles.label}>Speed</Text>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {RATES.map(r => (
            <TouchableOpacity
              key={r.label}
              style={[styles.chip, Math.abs(rate - r.value) < 0.01 && styles.chipActive]}
              onPress={() => update({ speechRate: r.value })}
              accessibilityRole="radio"
              accessibilityState={{ selected: Math.abs(rate - r.value) < 0.01 }}
            >
              <Text style={styles.chipText}>{r.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.actions}>
          <Button title="Try it" onPress={() => speak('This is how replies will sound.')} size="small" variant="secondary" />
          <Button title="Stop" onPress={stopSpeaking} size="small" variant="ghost" />
        </View>
        <Text style={styles.hint}>Any reply can also be read from its message menu (Speak).</Text>
      </ScrollView>
    </AliveScreen>
  );
};
