import { StyleSheet } from 'react-native';
import { SPACING, TYPOGRAPHY } from '../../constants';
import type { ThemeColors, ThemeShadows } from '../../theme';
import { cardSurface } from '../../theme/surface';

/** One style sheet for the fork's screens, on the same tokens as Tools → Web search. */
export const createForkStyles = (colors: ThemeColors, _shadows: ThemeShadows) => ({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: SPACING.xl, paddingBottom: SPACING.xxl },
  intro: { ...TYPOGRAPHY.bodySmall, color: colors.textMuted, marginBottom: SPACING.md },
  group: { ...cardSurface(colors), overflow: 'hidden' as const },
  row: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    minHeight: 44,
  },
  rowDivided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderLight },
  rowText: { flex: 1 },
  rowTitle: { ...TYPOGRAPHY.body, color: colors.text },
  rowSubtitle: { ...TYPOGRAPHY.bodySmall, color: colors.textMuted },
  label: {
    ...TYPOGRAPHY.label,
    textTransform: 'uppercase' as const,
    color: colors.textMuted,
    marginTop: SPACING.xl,
    marginBottom: SPACING.sm,
  },
  input: {
    ...TYPOGRAPHY.body,
    color: colors.text,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
  },
  section: { marginBottom: SPACING.lg },
  labelFirst: { marginTop: 0 },
  inputSpaced: { marginTop: SPACING.sm },
  draftCard: { marginTop: SPACING.sm },
  inputMultiline: { minHeight: 88, textAlignVertical: 'top' as const },
  actions: { flexDirection: 'row' as const, gap: SPACING.md, marginTop: SPACING.lg, flexWrap: 'wrap' as const },
  hint: { ...TYPOGRAPHY.bodySmall, color: colors.textMuted, marginTop: SPACING.md },
  error: { ...TYPOGRAPHY.bodySmall, color: colors.error, marginTop: SPACING.sm },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: SPACING.sm },
  chip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.surfaceLight, borderColor: colors.primary },
  chipText: { ...TYPOGRAPHY.bodySmall, color: colors.text },
  empty: { ...TYPOGRAPHY.bodySmall, color: colors.textMuted, padding: SPACING.lg },
});
