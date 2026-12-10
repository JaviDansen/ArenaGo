import { StyleSheet, Text, View } from 'react-native';
import { formatAdminDate } from '../../../services/adminEventsService';
import { HistoryHeading, historyStyles as hs } from './AdminHistoryUI';

export default function AdminHistoryComments({ items, timezone, children }) {
  return <View style={hs.panel}>
    <HistoryHeading icon="comment">Comentários</HistoryHeading>
    {items.length === 0 ? <Text style={hs.copy}>Sem comentários.</Text> : items.map((row, index) =>
      <View key={index} style={[hs.tile, styles.comment]}>
        <Text style={hs.title}>{row.rating} / 5</Text>
        <Text style={hs.copy}>Primeiro envio: {formatAdminDate(row.submittedAt, timezone)}</Text>
        <Text selectable style={hs.copy}>{row.comment}</Text>
      </View>)}
    {children}
  </View>;
}

const styles = StyleSheet.create({
  comment: { marginTop: 8, padding: 12, gap: 6 },
});
