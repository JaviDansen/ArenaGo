import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radii, spacing, typography } from '../theme';
import { LineIcon } from './ui/LineIcon';
import participantColors from '../theme/participantColors';
import ReadOnlyRating, { participationRating } from './ui/ReadOnlyRating';
import { EVALUATION_SITUATIONS } from '../utils/evaluation';
import {
  formatParticipationDate,
  formatStayDuration,
  getStayDurationInMinutes,
} from '../utils/participation';

// Indicação exibida no card somente quando a situação da avaliação é conhecida.
const EVALUATION_LABELS = {
  [EVALUATION_SITUATIONS.PENDING]: 'Avaliação pendente',
  [EVALUATION_SITUATIONS.EVALUATED]: 'Avaliada',
  [EVALUATION_SITUATIONS.EXPIRED]: 'Prazo de avaliação encerrado',
  [EVALUATION_SITUATIONS.NOT_FINISHED]: 'Em andamento · avaliação indisponível',
};

const EVALUATION_COLORS = {
  [EVALUATION_SITUATIONS.PENDING]: { text: colors.semantic.warning, bg: colors.semantic.warningBg, border: colors.semantic.warning },
  [EVALUATION_SITUATIONS.EVALUATED]: { text: colors.semantic.success, bg: colors.semantic.successBg, border: colors.semantic.success },
  [EVALUATION_SITUATIONS.EXPIRED]: { text: colors.text.secondary, bg: colors.background.elevated, border: colors.border.subtle },
  [EVALUATION_SITUATIONS.NOT_FINISHED]: { text: colors.semantic.info, bg: colors.semantic.infoBg, border: colors.semantic.info },
};

/** Item visual da lista. Todas as informações vêm do histórico real do servidor. */
export default function ParticipationCard({ participation, onPress, evaluationSituation, participantVisual = false }) {
  if (!participation || !Object.prototype.hasOwnProperty.call(participation, 'id')
    || typeof participation.id !== 'string' || participation.id.trim() === '') {
    return null;
  }

  const date = formatParticipationDate(participation.enteredAt);
  const stayDuration = formatStayDuration(getStayDurationInMinutes(participation));
  const eventName = typeof participation.event?.name === 'string' && participation.event.name.trim() !== ''
    ? participation.event.name
    : 'Evento indisponível';
  const evaluationLabel = Object.prototype.hasOwnProperty.call(EVALUATION_LABELS, evaluationSituation)
    ? EVALUATION_LABELS[evaluationSituation]
    : null;
  const evaluationColor = EVALUATION_COLORS[evaluationSituation];
  const rating = participantVisual && evaluationSituation === EVALUATION_SITUATIONS.EVALUATED ? participationRating(participation) : null;
  const showParticipantEvaluationBadge = Boolean(evaluationLabel)
    && !(evaluationSituation === EVALUATION_SITUATIONS.EVALUATED && rating !== null);

  return (
    <Pressable
      style={({ pressed }) => [styles.card, participantVisual && styles.participantCard, pressed && onPress && styles.cardPressed]}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={participantVisual
        ? [eventName, date, stayDuration ? `Permanência: ${stayDuration}` : 'Permanência não registrada', evaluationLabel,
          rating ? `Avaliação: ${rating} de 5 estrelas` : null].filter(Boolean).join(', ')
        : `${eventName}${date ? `, ${date}` : ''}`}
      accessibilityState={{ disabled: !onPress }}
    >
      <View style={styles.cardRow}>
      <View style={styles.cardContent}>
      <View style={participantVisual ? styles.participantHeading : styles.headingRow}>
        <Text style={[styles.eventName, participantVisual && styles.participantEventName]}>{eventName}</Text>
        {!participantVisual && evaluationLabel ? (
          <View style={[styles.badge, { backgroundColor: evaluationColor.bg, borderColor: evaluationColor.border }]}>
            <Text style={[styles.badgeText, { color: evaluationColor.text }]}>{evaluationLabel}</Text>
          </View>
        ) : null}
      </View>
      {date ? <View style={styles.infoRow}>{participantVisual ? <LineIcon name="calendar" color={participantColors.accent} size={16} /> : null}<Text style={[styles.info, participantVisual && styles.participantDate]}>{date}</Text></View> : null}
      {stayDuration ? (
        <View style={styles.infoRow}>{participantVisual ? <LineIcon name="clock" color={participantColors.accent} size={16} /> : null}<Text style={styles.info}>Permanência: {stayDuration}</Text></View>
      ) : (
        // Sem saída registrada não há permanência válida: não estimamos um valor.
        <View style={styles.infoRow}>{participantVisual ? <LineIcon name="clock" color={participantColors.accent} size={16} /> : null}<Text style={styles.infoMuted}>Permanência não registrada</Text></View>
      )}
      {participantVisual && evaluationLabel ? (
        <View style={styles.evaluationRow}>
          {showParticipantEvaluationBadge ? (
            <View style={[styles.badge, styles.participantBadge, { backgroundColor: evaluationColor.bg }]}>
              <Text style={[styles.badgeText, { color: evaluationColor.text }]}>{evaluationLabel}</Text>
            </View>
          ) : null}
          <ReadOnlyRating rating={rating} />
        </View>
      ) : null}
      </View>
      {participantVisual && onPress ? <Text style={styles.chevron} accessibilityElementsHidden importantForAccessibility="no">›</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.background.surface,
    borderColor: colors.border.subtle,
    borderRadius: radii.xl,
    borderWidth: 1,
    marginTop: spacing.md,
    padding: spacing.layout.cardPadding,
  },
  cardPressed: {
    opacity: 0.82,
    borderColor: colors.brand.primaryLight,
  },
  participantCard: { backgroundColor: participantColors.surface, borderColor: colors.border.subtle, paddingVertical: spacing.lg },
  participantHeading: { marginBottom: spacing.xxs },
  participantEventName: { ...typography.titleMedium, flex: 0 },
  participantDate: { color: colors.text.primary, fontWeight: typography.weights.semiBold },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cardContent: { flex: 1, minWidth: 0 },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  eventName: {
    ...typography.titleSmall,
    color: colors.text.primary,
    flex: 1,
  },
  badge: {
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    maxWidth: '52%',
  },
  badgeText: {
    ...typography.micro,
    fontWeight: '700',
  },
  evaluationRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  participantBadge: { alignSelf: 'flex-start', maxWidth: '100%', borderWidth: 0 },
  info: {
    ...typography.bodySmall,
    color: colors.text.secondary,
    flexShrink: 1,
  },
  infoMuted: {
    ...typography.bodySmall,
    color: colors.text.muted,
    flexShrink: 1,
  },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.sm },
  chevron: { color: participantColors.accent, fontSize: 24, lineHeight: 28 },
});
