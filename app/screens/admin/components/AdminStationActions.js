import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AdminIcon, liveColors as c } from './AdminBrandUI';

export default function AdminStationActions({ label, canRemove, disabled, onEdit, onRemove }) {
  return <View style={styles.row}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Editar estação ${label}`} accessibilityState={{ disabled }} disabled={disabled} onPress={onEdit} style={styles.button}><AdminIcon name="edit" size={20} /></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={`Remover estação ${label}`} accessibilityHint={!canRemove ? 'Remoção indisponível para esta estação.' : undefined} accessibilityState={{ disabled: disabled || !canRemove }} disabled={disabled || !canRemove} onPress={onRemove} style={[styles.button, !canRemove && styles.disabled]}><View accessible={false} style={styles.bin}><View style={styles.lid} /></View></Pressable>
  </View>;
}
export function StationRemovalHint() { return <Text style={styles.hint}>Remoção indisponível: verifique entradas na Arena, encerramento e histórico da estação.</Text>; }
const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: 6 }, button: { width: 44, height: 44, borderWidth: 1, borderColor: c.border, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, disabled: { opacity: 0.45 }, bin: { width: 14, height: 15, borderWidth: 1.5, borderColor: c.accent, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 }, lid: { position: 'absolute', top: -4, left: -3, width: 17, borderTopWidth: 1.5, borderColor: c.accent }, hint: { color: c.muted, fontSize: 12, marginTop: 4 } });
