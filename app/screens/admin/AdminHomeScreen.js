import { liveColors as adminBrand } from './components/AdminLiveUI';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import AdminLiveScreen from './components/AdminLiveScreen';
import { AdminIcon, liveColors as c, liveStyles as s } from './components/AdminBrandUI';

function HomeIcon({ name }) {
  return <View style={styles.iconTile}><AdminIcon name={name} size={22} /></View>;
}

export default function AdminHomeScreen({ navigation }) {
  const openEvents = () => navigation.navigate('AdminEvents');
  return <AdminLiveScreen mode="tab" title="Painel Administrativo" subtitle="Gerencie sua plataforma em um só lugar.">
    <Pressable accessibilityRole="button" accessibilityLabel="Gerenciar eventos"
      onPress={openEvents} style={({ pressed }) => [s.card, styles.featured, pressed && styles.pressed]}>
      <View style={styles.featuredHeader}>
        <HomeIcon name="calendar" />
        <Text style={[s.title, s.grow]}>Gerenciar eventos</Text>
      </View>
      <Text style={s.body}>Acompanhe e gerencie seus eventos ativos.</Text>
      <View style={styles.featuredButton}>
        <Text style={styles.featuredButtonText}>Acessar eventos</Text>
        <AdminIcon name="chevron" color={c.text} size={16} />
      </View>
    </Pressable>

    <Text accessibilityRole="header" style={styles.sectionTitle}>Ações rápidas</Text>
    <View style={styles.quickRow}>
      <Pressable accessibilityRole="button" accessibilityLabel="Criar evento"
        onPress={() => navigation.navigate('AdminEventSetup', { origin: 'home' })}
        style={({ pressed }) => [styles.quickCard, pressed && styles.pressed]}>
        <View style={styles.calendarIcon}>
          <HomeIcon name="calendar" />
          <View style={styles.addBadge}><AdminIcon name="plus" color={c.text} size={12} /></View>
        </View>
        <Text style={styles.quickTitle}>Criar evento</Text>
        <Text style={s.body}>Novo evento</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Catálogo de experiências"
        onPress={() => navigation.navigate('AdminExperienceCatalog')}
        style={({ pressed }) => [styles.quickCard, pressed && styles.pressed]}>
        <HomeIcon name="folder" />
        <Text style={styles.quickTitle}>Catálogo</Text>
        <Text style={s.body}>Experiências</Text>
      </Pressable>
    </View>

    <Text accessibilityRole="header" style={styles.sectionTitle}>Configurações</Text>
    <Pressable style={({ pressed }) => [s.row, styles.settingsCard, pressed && styles.pressed]}
      accessibilityRole="button" accessibilityLabel="Usuários e permissões"
      onPress={() => navigation.navigate('AdminUsersPermissions')}>
      <HomeIcon name="users" />
      <View style={s.grow}>
        <Text style={styles.settingsTitle}>Usuários e permissões</Text>
        <Text style={s.body}>Gerencie acessos administrativos.</Text>
      </View>
      <AdminIcon name="chevron" color={c.muted} size={18} />
    </Pressable>
    <View style={styles.notice}>
      <AdminIcon name="shield" color={c.muted} size={16} />
      <Text style={styles.noticeText}>Acesso exclusivo a administradores.</Text>
    </View>
  </AdminLiveScreen>;
}
const styles = StyleSheet.create({
  featured: { marginTop: 8, backgroundColor: c.iconFill, borderColor: adminBrand.border, padding: 12 },
  featuredHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  featuredButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch',
    flexWrap: 'wrap', gap: 8, marginTop: 10, backgroundColor: c.accent, borderRadius: 12, minHeight: 44,
    maxWidth: '100%', paddingHorizontal: 16, paddingVertical: 10 },
  featuredButtonText: { color: c.text, fontSize: 15, lineHeight: 21, fontWeight: '700', flexShrink: 1 },
  iconTile: { width: 36, height: 36, borderRadius: 10, backgroundColor: c.iconFill, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { color: c.text, fontSize: 19, lineHeight: 26, fontWeight: '700', marginTop: 12, marginBottom: 8 },
  quickRow: { flexDirection: 'row', gap: 12, alignItems: 'stretch' },
  quickCard: { flex: 1, minWidth: 0, minHeight: 44, backgroundColor: c.surface, borderColor: adminBrand.border, borderWidth: 1, borderRadius: 16, padding: 10 },
  calendarIcon: { alignSelf: 'flex-start' },
  addBadge: { position: 'absolute', bottom: -2, right: -3, width: 18, height: 18, borderRadius: 9,
    backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' },
  quickTitle: { color: c.text, fontSize: 17, lineHeight: 23, fontWeight: '700', marginTop: 6 },
  settingsCard: { backgroundColor: c.surface, borderColor: adminBrand.border, borderWidth: 1, borderRadius: 16, padding: 10, minHeight: 44 },
  settingsTitle: { color: c.text, fontSize: 17, lineHeight: 23, fontWeight: '700' },
  notice: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 14 },
  noticeText: { color: c.muted, fontSize: 13, lineHeight: 19, flexShrink: 1, textAlign: 'center' },
  pressed: { opacity: 0.75 },
});
