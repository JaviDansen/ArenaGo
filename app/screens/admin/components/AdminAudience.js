import { Text, View } from 'react-native';
import { HistoryHeading, historyStyles as hs } from './AdminHistoryUI';
import { liveColors as c } from './AdminBrandUI';

const reasons = { NO_HISTORY: 'Indisponível por falta de histórico adequado.', INSUFFICIENT_SAMPLE: 'Amostra insuficiente para divulgação.',
  INCOMPATIBLE_VERSION: 'Versões de questionário incompatíveis.' };
const number = new Intl.NumberFormat('pt-BR');
const previewDimensions = [['age', 'Faixa etária'], ['gender', 'Gênero']];
const fullDimensions = [...previewDimensions, ['education', 'Escolaridade'], ['games', 'Jogos contemplados pelo questionário'],
  ['marketKnowledge', 'Conhecimento do mercado de jogos'], ['marketInterest', 'Interesse no mercado de jogos']];

export default function AdminAudience({ audience, games = true, complete = false, headerAction, children }) {
  const dimensions = complete ? fullDimensions : [...previewDimensions, ...(games ? [['games', 'Jogos selecionados']] : [])];
  return <View style={hs.panel}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
      <HistoryHeading icon="users">Perfil do público</HistoryHeading>{headerAction}
    </View>
    {dimensions.map(([key, title]) =>
      <View key={key} style={{ marginTop: 10, gap: 5 }}>
        <Text style={hs.title}>{title}</Text>
        {complete && audience[key].available &&
          <Text style={hs.copy}>Base: {number.format(audience[key].denominator)} pessoas com respostas válidas.</Text>}
        {audience[key].available ? audience[key].items.map(row => <View key={row.category} style={{ gap: 4 }}>
          <Text style={hs.copy}>{key === 'games' ? 'Selecionaram ' : ''}{row.label}: {row.count} · {row.percent.toFixed(1)}%</Text>
          <View style={{ height: 7, borderRadius: 4, backgroundColor: '#31233e', overflow: 'hidden' }}>
            <View style={{ width: `${row.percent}%`, height: '100%', backgroundColor: c.accent }} />
          </View>
        </View>) : <Text style={hs.copy}>{complete && audience[key].reason === 'NO_HISTORY'
          ? 'Sem respostas com histórico válido.' : reasons[audience[key].reason]}</Text>}
      </View>)}
    {children}
  </View>;
}
