import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../../theme';

export default function StarRating({ rating, onChange, disabled = false }) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Nota da avaliação">
      {[1, 2, 3, 4, 5].map(value => (
        <Pressable key={value} style={styles.button} disabled={disabled}
          onPress={() => onChange(value)} accessibilityRole="radio"
          accessibilityLabel={`${value} ${value === 1 ? 'estrela' : 'estrelas'}`}
          accessibilityState={{ selected: rating === value, disabled }}>
          <Text style={[styles.star, value <= rating && styles.selected]}>{value <= rating ? '★' : '☆'}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.md },
  button: { alignItems: 'center', justifyContent: 'center', minHeight: 48, minWidth: 48, flexShrink: 1 },
  star: { color: colors.text.muted, fontSize: 36 },
  selected: { color: colors.semantic.warning },
});
