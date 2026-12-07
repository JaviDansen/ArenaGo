import participantColors from '../../theme/participantColors';
import { StatusBar } from 'expo-status-bar';
import { useContext } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AuthBackground, Badge, Button, Card, LineIcon } from '../../components/ui';
import ReadOnlyRating, { participationRating } from '../../components/ui/ReadOnlyRating';
import { AuthContext } from '../../context/AuthContext';
import { colors, radii, spacing, typography } from '../../theme';
import { describePendingEvaluation, describeRecentParticipation } from '../../utils/homeOverview';
import { EVALUATION_SITUATIONS, getEvaluationSituation } from '../../utils/evaluation';

const TUTORIAL_STEPS = [
  { icon: 'qr', title: 'Acesse o evento', text: 'Escaneie o QR Code ou digite o código.' },
  { icon: 'gamepad', title: 'Participe das experiências', text: 'Entre nas filas e aguarde sua vez.' },
  { icon: 'star', title: 'Avalie a sua experiência', text: 'Ao final, conte como foi participar.' },
];

export default function HomeScreen({ navigation, returnState, overview, mode = 'ready', message, onRetry }) {
  const auth = useContext(AuthContext);
  const hasPendingQuestionnaire =
    auth?.user != null && auth.user.hasCompletedQuestionnaire === false;
  const rawName = typeof auth?.user?.name === 'string' ? auth.user.name.trim() : '';
  const firstName = rawName ? rawName.split(/\s+/)[0] : '';

  return (
    <AuthBackground solid testID="home-background">
      <StatusBar style="light" />
      {mode === 'loading' || mode === 'error' ? (
        <View style={styles.stateScreen}>
          <Brand />
          <Card palette={participantColors} variant="elevated" style={styles.stateCard}>
            {mode === 'loading' ? (
              <>
                <ActivityIndicator size="small" color={participantColors.accent} />
                <Text style={styles.stateTitle}>Carregando sua participação</Text>
                <Text style={styles.stateText}>Estamos consultando o servidor do evento.</Text>
              </>
            ) : (
              <>
                <Badge palette={participantColors} label="ATENÇÃO" variant="danger" />
                <Text style={styles.stateTitle}>Não foi possível atualizar</Text>
                <Text style={styles.stateText}>{message}</Text>
                <Button palette={participantColors} title="Tentar novamente" variant="secondary" onPress={onRetry} style={styles.stateAction} />
              </>
            )}
          </Card>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.topBar}>
            <Brand />
          </View>

          <View style={styles.greetingSection}>
            <Text style={styles.welcome} numberOfLines={2} accessibilityRole="header">
              {firstName ? `Olá, ${firstName}!` : 'Olá!'}
            </Text>
            <Text style={styles.description}>
              Acompanhe suas experiências e gerencie sua participação nos eventos presenciais.
            </Text>
          </View>

          {hasPendingQuestionnaire ? (
            <Card palette={participantColors} variant="elevated" style={styles.noticeCard} testID="home-pending-questionnaire-banner">
              <Badge palette={participantColors} label="PERFIL INCOMPLETO" variant="warning" />
              <Text style={styles.noticeTitle}>Seu questionário de perfil ainda está pendente.</Text>
              <Text style={styles.noticeText}>
                Conclua o questionário para personalizar sua experiência na Arena.
              </Text>
              <Button palette={participantColors}
                title="Completar questionário de perfil"
                variant="secondary"
                onPress={() => navigation.navigate('ProfileQuestionnaire', { user: auth.user })}
                style={styles.noticeAction}
              />
            </Card>
          ) : null}

          <Card palette={participantColors} variant="highlight" style={styles.heroCard} testID="home-event-entry-card">
            <Badge palette={participantColors} label="ACESSO À ARENA" variant="brand" />
            <Text style={styles.heroTitle}>Pronto para jogar?</Text>
            <Text style={styles.heroDescription}>
              Escaneie o QR Code ou digite o código de acesso disponibilizado pela equipe do evento para iniciar sua participação.
            </Text>
            <Button palette={participantColors}
              title="Entrar em um evento"
              variant="primary"
              onPress={() => navigation.navigate('EventEntry')}
              style={styles.eventButton}
            />
          </Card>

          <PendingEvaluationCard overview={overview} navigation={navigation} />
          <OverviewSection overview={overview} navigation={navigation} />
        </ScrollView>
      )}
    </AuthBackground>
  );
}

function Brand() {
  return (
    <Image source={require('../../assets/images/logo-arenago.png')} style={styles.brandLogo}
      resizeMode="contain" accessible accessibilityRole="image" accessibilityLabel="ArenaGO" />
  );
}

function PendingEvaluationCard({ overview, navigation }) {
  if (!overview || overview.status === 'empty') return null;
  const pending = describePendingEvaluation(overview.pending, overview.recent);
  if (!pending) return null;
  const icon = (
    <View style={styles.pendingIcon}>
      <LineIcon name="star" color={participantColors.accent} size={22} />
    </View>
  );
  if (!pending.actionable) {
    // Verificação em andamento ou falha: nenhuma ação de avaliação sem confirmação do servidor.
    return (
      <View style={[styles.pendingCard, styles.pendingCardMuted]} testID={`home-pending-evaluation-${pending.kind}`}
        accessibilityRole={pending.kind === 'error' ? 'alert' : undefined}>
        {icon}
        <View style={styles.pendingDivider} />
        <View style={styles.flexText}>
          <Text style={styles.pendingTitle}>Avaliação pendente</Text>
          <Text style={styles.pendingText}>{pending.text}</Text>
          {pending.kind === 'checking' ? (
            <ActivityIndicator size="small" color={participantColors.accent} style={styles.pendingSpinner} />
          ) : (
            <Button palette={participantColors} title="Tentar novamente" variant="secondary" size="sm" onPress={overview.retryPending}
              style={styles.pendingRetry} testID="home-pending-evaluation-retry" />
          )}
        </View>
      </View>
    );
  }
  const open = pending.kind === 'single'
    ? () => navigation.navigate('RealEvaluation', {
      participationId: pending.item.participationId, historyItem: pending.item,
    })
    : () => navigation.navigate('Eventos');
  return (
    <Pressable
      onPress={open}
      style={({ pressed }) => [styles.pendingCard, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`Avaliação pendente. ${pending.text}`}
      accessibilityHint={pending.kind === 'single' ? 'Abre a avaliação desta participação' : 'Abre a aba Eventos'}
      testID="home-pending-evaluation-card"
    >
      {icon}
      <View style={styles.pendingDivider} />
      <View style={styles.flexText}>
        <Text style={styles.pendingTitle}>Avaliação pendente</Text>
        <Text style={styles.pendingText}>{pending.text}</Text>
      </View>
      <Text style={styles.chevron} importantForAccessibility="no">›</Text>
    </Pressable>
  );
}

function OverviewSection({ overview, navigation }) {
  if (!overview) return null;

  if (overview.status === 'loading') {
    return (
      <Card palette={participantColors} variant="default" style={styles.overviewStateCard} testID="home-overview-loading">
        <ActivityIndicator size="small" color={participantColors.accent} />
        <Text style={styles.stateText}>Carregando suas participações...</Text>
      </Card>
    );
  }

  if (overview.status === 'error') {
    return (
      <Card palette={participantColors} variant="default" style={styles.overviewStateCard} testID="home-overview-error">
        <Badge palette={participantColors} label="HISTÓRICO INDISPONÍVEL" variant="danger" />
        <Text style={styles.stateText}>
          {overview.error === 'network'
            ? 'Não foi possível conectar ao servidor para consultar suas participações.'
            : overview.error === 'authorization'
              ? 'Não foi possível autorizar a consulta das suas participações.'
              : 'Não foi possível consultar suas participações agora.'}
        </Text>
        <Button palette={participantColors} title="Tentar novamente" variant="secondary" onPress={overview.retry} style={styles.stateAction} />
      </Card>
    );
  }

  if (overview.status === 'empty') {
    return (
      <View testID="home-first-access">
        <Text style={styles.sectionTitle} accessibilityRole="header">Como funciona?</Text>
        <Text style={styles.sectionSubtitle}>Veja o passo a passo para participar de um evento:</Text>
        <Card palette={participantColors} variant="default" style={styles.tutorialCard}>
          {TUTORIAL_STEPS.map((step, index) => (
            <View
              key={step.title}
              style={[styles.stepRow, index > 0 && styles.stepDivider]}
              accessible
              accessibilityLabel={`Passo ${index + 1}: ${step.title}. ${step.text}`}
            >
              <View style={styles.stepIcon}><LineIcon name={step.icon} color={participantColors.accent} size={22} /></View>
              <View style={styles.flexText}>
                <Text style={styles.stepTitle}>{index + 1}. {step.title}</Text>
                <Text style={styles.stepText}>{step.text}</Text>
              </View>
            </View>
          ))}
        </Card>
        <View style={styles.emptyState} testID="home-empty-history">
          <LineIcon name="gamepad" color={colors.text.muted} size={34} style={styles.emptyIcon} />
          <Text style={styles.emptyTitle}>Você ainda não participou de nenhum evento.</Text>
          <Text style={styles.emptyText}>Quando participar, suas experiências aparecerão aqui.</Text>
        </View>
      </View>
    );
  }

  if (overview.status !== 'history') return null;
  const recent = describeRecentParticipation(overview.recent);
  const recentRating = participationRating(overview.recent);
  const evaluationSituation = getEvaluationSituation({ ...overview.recent, id: overview.recent.participationId });
  const recentStatusLabel = evaluationSituation === EVALUATION_SITUATIONS.PENDING
    ? 'Avaliação pendente'
    : evaluationSituation === EVALUATION_SITUATIONS.EXPIRED
      ? 'Prazo de avaliação encerrado'
      : evaluationSituation === EVALUATION_SITUATIONS.EVALUATED && recentRating !== null
        ? null
        : recent.statusLabel;
  const recentStatusVariant = evaluationSituation === EVALUATION_SITUATIONS.PENDING
    ? 'warning' : recent.statusVariant;
  return (
    <View testID="home-recent-section">
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleRow}>
          <Text style={styles.sectionTitle} accessibilityRole="header">Evento recente</Text>
          {overview.refreshing ? (
            <ActivityIndicator size="small" color={participantColors.accent} testID="home-recent-refreshing"
              accessibilityLabel="Atualizando participações" />
          ) : null}
        </View>
        <Pressable
          onPress={() => navigation.navigate('Eventos')}
          style={styles.seeAll}
          accessibilityRole="button"
          accessibilityLabel="Ver todos os eventos"
          testID="home-see-all-events"
        >
          <Text style={styles.seeAllText}>Ver todos</Text>
        </Pressable>
      </View>
      <Pressable
        onPress={() => navigation.navigate('ParticipationDetails', {
          participationId: overview.recent.participationId, historyItem: overview.recent,
        })}
        style={({ pressed }) => [styles.recentCard, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={[recent.eventName, recent.date, recentStatusLabel,
          recentRating ? `Avaliação: ${recentRating} de 5 estrelas` : null].filter(Boolean).join(', ')}
        accessibilityHint="Abre os detalhes desta participação"
        testID="home-recent-event-card"
      >
        <View style={styles.recentIcon}><LineIcon name="gamepad" color={participantColors.accent} size={24} /></View>
        <View style={styles.flexText}>
          <Text style={styles.recentName} numberOfLines={2}>{recent.eventName}</Text>
          {recent.date ? <Text style={styles.recentDate} testID="home-recent-participation-date">{recent.date}</Text> : null}
          <View style={styles.recentBadge}>
            {recentStatusLabel ? <Badge palette={participantColors} label={recentStatusLabel.toUpperCase()} variant={recentStatusVariant} /> : null}
            <ReadOnlyRating rating={recentRating} />
          </View>
        </View>
        <Text style={styles.chevron} importantForAccessibility="no">›</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  stateScreen: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.layout.screenPaddingHorizontal,
  },
  stateCard: {
    marginTop: spacing.xxl,
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  stateTitle: {
    ...typography.titleMedium,
    color: colors.text.primary,
    marginTop: spacing.sm,
  },
  stateText: {
    ...typography.body,
    color: colors.text.secondary,
  },
  stateAction: {
    alignSelf: 'stretch',
    marginTop: spacing.md,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.layout.screenPaddingHorizontal,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandLogo: { width: 124.8, height: 41.6 },
  greetingSection: {
    marginTop: spacing.xxxl,
    marginBottom: spacing.xxl,
  },
  welcome: {
    ...typography.hero,
    color: colors.text.primary,
  },
  description: {
    ...typography.bodyLarge,
    color: colors.text.secondary,
    marginTop: spacing.sm,
  },
  noticeCard: {
    marginBottom: spacing.lg,
  },
  noticeTitle: {
    ...typography.titleSmall,
    color: colors.text.primary,
    marginTop: spacing.md,
  },
  noticeText: {
    ...typography.body,
    color: colors.text.secondary,
    marginTop: spacing.sm,
  },
  noticeAction: {
    marginTop: spacing.md,
  },
  heroCard: {
    marginBottom: spacing.xl,
  },
  heroTitle: {
    ...typography.titleLarge,
    color: colors.text.primary,
    marginTop: spacing.lg,
  },
  heroDescription: {
    ...typography.body,
    color: colors.text.secondary,
    marginTop: spacing.sm,
  },
  eventButton: {
    marginTop: spacing.xl,
  },
  pressed: {
    opacity: 0.8,
  },
  pendingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 72,
    gap: spacing.md,
    padding: spacing.lg,
    marginBottom: spacing.xl,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: participantColors.primary,
    backgroundColor: participantColors.selected,
  },
  pendingCardMuted: {
    borderColor: colors.border.subtle,
    backgroundColor: colors.background.surface,
  },
  pendingIcon: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: participantColors.selected,
    borderWidth: 1,
    borderColor: participantColors.primary,
  },
  pendingDivider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: participantColors.primary,
    opacity: 0.5,
  },
  pendingSpinner: {
    alignSelf: 'flex-start',
    marginTop: spacing.sm,
  },
  pendingRetry: {
    alignSelf: 'flex-start',
    marginTop: spacing.sm,
  },
  pendingTitle: {
    ...typography.titleSmall,
    color: colors.text.primary,
  },
  pendingText: {
    ...typography.body,
    color: colors.text.secondary,
    marginTop: spacing.xxs,
  },
  flexText: {
    flex: 1,
    minWidth: 0,
  },
  chevron: {
    color: participantColors.accent,
    fontSize: 28,
    fontWeight: '600',
  },
  overviewStateCard: {
    alignItems: 'flex-start',
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.titleMedium,
    color: colors.text.primary,
  },
  sectionSubtitle: {
    ...typography.body,
    color: colors.text.secondary,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  seeAll: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  seeAllText: {
    ...typography.body,
    color: participantColors.accent,
    fontWeight: '700',
  },
  tutorialCard: {
    paddingVertical: spacing.sm,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  stepDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.border.subtle,
  },
  stepIcon: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: participantColors.selected,
    borderWidth: 1,
    borderColor: participantColors.primary,
  },
  stepTitle: {
    ...typography.titleSmall,
    color: colors.text.primary,
  },
  stepText: {
    ...typography.body,
    color: colors.text.secondary,
    marginTop: spacing.xxs,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.lg,
  },
  emptyIcon: {
    marginBottom: spacing.md,
  },
  emptyTitle: {
    ...typography.titleSmall,
    color: colors.text.primary,
    textAlign: 'center',
  },
  emptyText: {
    ...typography.body,
    color: colors.text.secondary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  recentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: colors.background.surface,
  },
  recentIcon: {
    width: 48,
    height: 48,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: participantColors.selected,
    borderWidth: 1,
    borderColor: participantColors.primary,
  },
  recentName: {
    ...typography.titleSmall,
    color: colors.text.primary,
  },
  recentDate: {
    ...typography.bodySmall,
    color: colors.text.secondary,
    marginTop: spacing.xs,
  },
  recentBadge: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});
