import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../../theme';

export function participationRating(participation) {
  const evaluation = participation?.evaluation;
  const rating = evaluation?.rating;
  return participation?.status === 'finished' && evaluation?.submitted === true
    && evaluation.pending === false && Number.isInteger(rating) && rating >= 1 && rating <= 5
    ? rating : null;
}

export default function ReadOnlyRating({ rating }) {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return null;
  return (
    <View style={styles.row} accessible accessibilityRole="text"
      accessibilityLabel={`Avaliação: ${rating} de 5 estrelas`}>
      {[1, 2, 3, 4, 5].map(value => (
        <Text key={value} accessible={false} accessibilityElementsHidden importantForAccessibility="no"
          style={[styles.star, value <= rating && styles.filled]}>{value <= rating ? '★' : '☆'}</Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs },
  star: { color: colors.text.muted, fontSize: 18 },
  filled: { color: colors.semantic.warning },
});
