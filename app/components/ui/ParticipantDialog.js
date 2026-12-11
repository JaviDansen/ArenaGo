import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Button from './Button';
import Card from './Card';
import LineIcon from './LineIcon';
import { colors, spacing, typography } from '../../theme';
import participantColors from '../../theme/participantColors';

export default function ParticipantDialog({ title, message, detail, icon, tint = participantColors.destructive,
  action, onConfirm, onCancel, cancelLabel = 'Cancelar', testID }) {
  return (
    <Modal transparent animationType="fade" visible onRequestClose={() => onCancel?.()}>
      <SafeAreaView style={styles.backdrop}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Card variant="elevated" style={styles.card} testID={testID}>
            <View accessibilityViewIsModal style={styles.body}>
              <LineIcon name={icon} color={tint} size={28} />
              <Text accessibilityRole="header" style={styles.title}>{title}</Text>
              <Text style={styles.message}>{message}</Text>
              {detail ? <Text style={styles.detail}>{detail}</Text> : null}
              {onCancel ? <Button palette={participantColors} title={cancelLabel}
                variant="secondary" onPress={onCancel} /> : null}
              <Button palette={participantColors} title={action} onPress={onConfirm}
                variant={onCancel ? 'dangerOutline' : 'primary'}
                style={onCancel ? styles.destructive : undefined} textStyle={onCancel ? styles.destructiveText : undefined} />
            </View>
          </Card>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)' },
  content: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl },
  card: { alignSelf: 'center', width: '100%', maxWidth: 440, borderColor: colors.border.subtle },
  body: { gap: spacing.md },
  title: { ...typography.titleMedium, color: colors.text.primary },
  message: { ...typography.body, color: colors.text.primary },
  detail: { ...typography.bodySmall, color: colors.text.secondary },
  destructive: { borderColor: participantColors.destructiveBorder, backgroundColor: 'transparent' },
  destructiveText: { color: participantColors.destructive },
});
