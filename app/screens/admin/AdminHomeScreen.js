import { Pressable, StyleSheet, Text, View } from 'react-native';
import AdminLiveScreen from './components/AdminLiveScreen';
import { AdminIcon, AdminIconTile, AdminEventActions, liveColors as c, liveStyles as s } from './components/AdminLiveUI';

export default function AdminHomeScreen({ navigation }) {
  return <AdminLiveScreen mode="tab" title="Painel Administrativo" subtitle="Gerencie eventos, equipe e indicadores da plataforma.">
    <View style={[s.card, styles.firstCard]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Gerenciar eventos"
        onPress={() => navigation.navigate('AdminEvents')} style={({ pressed }) => [s.row, styles.mainLink, pressed && styles.pressed]}>
        <AdminIconTile name="calendar" />
        <View style={s.grow}><Text style={s.title}>Gerenciar eventos</Text><Text style={s.body}>Consulte e acompanhe os eventos ativos.</Text></View>
        <AdminIcon name="chevron" color={c.muted} size={18} />
      </Pressable>
      <AdminEventActions onCatalog={() => navigation.navigate('AdminExperienceCatalog')} onCreate={() => navigation.navigate('AdminEventSetup', { origin: 'home' })} />
    </View>
    <Pressable style={({ pressed }) => [s.card, s.row, pressed && styles.pressed]}
      accessibilityRole="button" accessibilityLabel="Usuários e permissões"
      onPress={() => navigation.navigate('AdminUsersPermissions')}>
      <AdminIconTile name="users" /><View style={s.grow}>
        <Text style={s.title}>Usuários e permissões</Text><Text style={s.body}>Administre acessos e papéis de administradores globais.</Text>
      </View>
      <AdminIcon name="chevron" color={c.muted} size={18} />
    </Pressable>
    <View style={[s.card, styles.notice]}><AdminIcon name="info" color={c.muted} />
      <View style={s.grow}><Text style={[s.title, { fontSize: 17 }]}>Acesso restrito</Text>
        <Text style={s.body}>Somente administradores autorizados podem alterar eventos, permissões e dados operacionais.</Text></View>
    </View>
  </AdminLiveScreen>;
}
const styles = StyleSheet.create({
  firstCard: { marginTop: 0 },
  mainLink: { minHeight: 64, paddingBottom: 14 }, pressed: { opacity: 0.75 },
  notice: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', borderColor: '#795395' },
});
