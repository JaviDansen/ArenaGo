import { Text, View } from 'react-native';
import { HistoryHeading, historyStyles as hs } from './AdminHistoryUI';
import { liveColors as c } from './AdminLiveUI';

const reasons = { NO_HISTORY: 'Indisponível por falta de histórico adequado.', INSUFFICIENT_SAMPLE: 'Amostra insuficiente para divulgação.',
  INCOMPATIBLE_VERSION: 'Versões de questionário incompatíveis.' };
export default function AdminAudience({ audience, games = true }) {
  return <View style={hs.panel}>
    <HistoryHeading icon="users">Perfil do público</HistoryHeading>
    {[['age', 'Faixa etária'], ['gender', 'Gênero'], ...(games ? [['games', 'Jogos selecionados']] : [])].map(([key, title]) =>
      <View key={key} style={{ marginTop: 10, gap: 5 }}>
        <Text style={hs.title}>{title}</Text>
        {audience[key].available ? audience[key].items.map(row => <View key={row.category} style={{ gap: 4 }}>
          <Text style={hs.copy}>{key === 'games' ? 'Selecionaram ' : ''}{row.label}: {row.count} · {row.percent.toFixed(1)}%</Text>
          <View style={{ height: 7, borderRadius: 4, backgroundColor: '#31233e', overflow: 'hidden' }}>
            <View style={{ width: `${row.percent}%`, height: '100%', backgroundColor: c.accent }} />
          </View>
        </View>) : <Text style={hs.copy}>{reasons[audience[key].reason]}</Text>}
      </View>)}
  </View>;
}
