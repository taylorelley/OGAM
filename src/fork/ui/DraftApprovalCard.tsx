import React, { useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { Button } from '../../components/Button';
import { useTheme, useThemedStyles } from '../../theme';
import { addCalendarEvent, openEmailDraft } from '../actions/draftActions';
import { draftIdIn, useDrafts, type Draft } from '../actions/draftsStore';
import { DRAFT_EMAIL, DRAFT_EVENT } from '../actions/actionsExtension';
import { createForkStyles } from './forkStyles';

const when = (draft: Extract<Draft, { kind: 'event' }>): string => {
  const start = new Date(draft.start);
  const end = new Date(draft.end);
  if (draft.allDay) return `${start.toLocaleDateString()} (all day)`;
  const sameDay = start.toDateString() === end.toDateString();
  return `${start.toLocaleString()} – ${sameDay ? end.toLocaleTimeString() : end.toLocaleString()}`;
};

const STATUS_TEXT: Record<Exclude<Draft['status'], 'pending'>, { email: string; event: string }> = {
  approved: { email: 'Opened in your mail app', event: 'Added to your calendar' },
  discarded: { email: 'Discarded', event: 'Discarded' },
  failed: { email: 'Not opened', event: 'Not added' },
};

/**
 * The approve step under a draft tool's row in the chat. The draft can be edited here; Approve
 * opens the email in the mail app (sent from there) or adds the event to the calendar.
 */
export const DraftApprovalCard: React.FC<{ message: { toolName?: string; content?: string } }> = ({ message }) => {
  const { colors } = useTheme();
  const styles = useThemedStyles(createForkStyles);
  const id = message.toolName === DRAFT_EMAIL || message.toolName === DRAFT_EVENT ? draftIdIn(message.content) : null;
  const draft = useDrafts(s => (id ? s.drafts[id] : undefined));
  const [busy, setBusy] = useState(false);
  if (!draft) return null;
  const { setStatus, update } = useDrafts.getState();

  const approve = async () => {
    setBusy(true);
    try {
      if (draft.kind === 'email') await openEmailDraft(draft);
      else await addCalendarEvent(draft);
      setStatus(draft.id, 'approved');
    } catch (error: any) {
      setStatus(draft.id, 'failed', error?.message ?? String(error));
    } finally {
      setBusy(false);
    }
  };

  const pending = draft.status === 'pending' || draft.status === 'failed';
  return (
    <View style={[styles.group, styles.draftCard]} testID={`fork-draft-${draft.id}`}>
      <View style={styles.row}>
        <Icon name={draft.kind === 'email' ? 'mail' : 'calendar'} size={18} color={colors.textSecondary} />
        <View style={styles.rowText}>
          {draft.kind === 'email' ? (
            <>
              <Text style={styles.rowSubtitle}>To {draft.to.join(', ')}{draft.cc.length ? ` · Cc ${draft.cc.join(', ')}` : ''}</Text>
              {pending ? (
                <TextInput style={styles.rowTitle} value={draft.subject} onChangeText={subject => update(draft.id, { subject })} accessibilityLabel="Subject" />
              ) : (
                <Text style={styles.rowTitle}>{draft.subject || '(no subject)'}</Text>
              )}
            </>
          ) : (
            <>
              <Text style={styles.rowTitle}>{draft.title}</Text>
              <Text style={styles.rowSubtitle}>{when(draft)}{draft.location ? ` · ${draft.location}` : ''}</Text>
            </>
          )}
        </View>
      </View>
      {draft.kind === 'email' ? (
        <View style={[styles.row, styles.rowDivided]}>
          {pending ? (
            <TextInput
              style={[styles.rowTitle, styles.rowText]}
              value={draft.body}
              onChangeText={body => update(draft.id, { body })}
              multiline
              accessibilityLabel="Email body"
            />
          ) : (
            <Text style={[styles.rowSubtitle, styles.rowText]} numberOfLines={4}>{draft.body}</Text>
          )}
        </View>
      ) : draft.notes ? (
        <View style={[styles.row, styles.rowDivided]}>
          <Text style={[styles.rowSubtitle, styles.rowText]}>{draft.notes}</Text>
        </View>
      ) : null}
      <View style={[styles.row, styles.rowDivided]}>
        {pending ? (
          busy ? (
            <ActivityIndicator color={colors.textSecondary} />
          ) : (
            <>
              <Button
                title={draft.kind === 'email' ? 'Open in Mail' : 'Add to calendar'}
                onPress={approve}
                size="small"
                testID={`fork-draft-approve-${draft.id}`}
              />
              <Button title="Discard" onPress={() => setStatus(draft.id, 'discarded')} size="small" variant="ghost" />
            </>
          )
        ) : null}
        {draft.status !== 'pending' ? (
          <Text style={[styles.rowSubtitle, styles.rowText]}>
            {STATUS_TEXT[draft.status][draft.kind]}{draft.error ? `: ${draft.error}` : ''}
          </Text>
        ) : null}
      </View>
    </View>
  );
};
