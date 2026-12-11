import type { GeneralBiReport } from './admin-general-bi.dto';

type Cell = string | number | null;
type Row = [section: string, event: string, item: string, value: Cell, percent?: number];
const definitions: Row[] = [
  ['Método','','Participações','Entradas efetivas na Arena, incluindo reentradas.'],
  ['Método','','Atendimentos','Sessões concluídas.'],
  ['Método','','Avaliações','Nota vigente de cada avaliação. Média ponderada pela quantidade de avaliações.'],
  ['Método','','Duração A','Entrada efetiva até a última conclusão válida.'],
  ['Método','','Duração B','Entrada efetiva até a saída voluntária válida.'],
  ['Método','','Perfil','Primeira entrada efetiva por pessoa no conjunto. Denominadores independentes por dimensão.'],
  ['Método','','Jogos','Multisseleção, apenas jogos curados. Os percentuais podem somar mais de 100%.'],
  ['Método','','Ranking geral','Conclusões por modelo global ou experiência personalizada no evento de origem.'],
  ['Método','','Período','Data de início no fuso de cada evento. O intervalo inclui as datas inicial e final.'],
];

function reportRows(report: GeneralBiReport): Row[] {
  const period = report.period;
  const range = period.period === 'custom' ? period.from + ' a ' + period.to
    : { '30':'Últimos 30 dias', '90':'Últimos 90 dias', '12m':'Últimos 12 meses', all:'Todo o período' }[period.period];
  const rows: Row[] = [
    ['Relatório','','ArenaGO',report.mode === 'overview' ? 'Visão geral de BI' : 'Comparação de eventos'],
    ['Relatório','','Período',range],
    ['Relatório','','Gerado em (UTC)',report.observedAt],
    ['Relatório','','Eventos abrangidos',report.events.length],
    ...definitions,
  ];
  for (const event of report.events) {
    const label = event.name + ' (' + event.startDate + ' · ' + event.id + ')';
    rows.push(['Eventos',label,'Data local',event.startDate],
      ['Eventos',label,'Fuso',event.timezone],
      ['Eventos',label,'Participações efetivas',event.arenaEntries],
      ['Eventos',label,'Atendimentos concluídos',event.completed],
      ['Eventos',label,'Avaliações',event.ratings.count],
      ['Eventos',label,'Nota média',event.ratings.mean]);
    if (report.mode === 'comparison') for (const item of event.ranking)
      rows.push(['Top 3',label,item.name + ' (' + item.id + ')',item.completed,item.percent]);
  }
  if (report.mode === 'overview') {
    rows.push(['Resumo','','Participações efetivas',report.arenaEntries],
      ['Resumo','','Atendimentos concluídos',report.completed],
      ['Resumo','','Pessoas únicas',report.uniquePeople],
      ['Resumo','','Avaliações',report.ratings.count], ['Resumo','','Nota média',report.ratings.mean]);
    for (const [label, duration] of [['A',report.durationA],['B',report.durationB]] as const) {
      rows.push(['Duração','','Indicador ' + label + ' (segundos)',duration.meanSeconds],
        ['Duração','','População ' + label,duration.population]);
    }
    for (const rating of report.ratings.distribution)
      rows.push(['Avaliações','',rating.stars + ' de 5',rating.count,rating.percent]);
    for (const item of report.ranking)
      rows.push(['Ranking',item.eventName ?? '',item.name + ' (' + item.id + ')',item.completed,item.percent]);
    const dimensions = [['age','Faixa etária'],['gender','Gênero'],['games','Jogos'],
      ['education','Escolaridade'],['marketKnowledge','Conhecimento do mercado'],
      ['marketInterest','Interesse no mercado']] as const;
    for (const [key, label] of dimensions) {
      const detail = report.audienceDetails?.[key];
      const dimension = detail ?? (key === 'age' || key === 'gender' || key === 'games' ? report.audience[key] : undefined);
      if (!dimension) continue;
      if (dimension.available) {
        if (detail?.denominator != null) rows.push(['Perfil','',label + ' · Base válida',detail.denominator]);
        for (const item of dimension.items) rows.push(['Perfil','',label + ' · ' + item.label,item.count,item.percent]);
      }
      else rows.push(['Perfil','',label,dimension.reason === 'INCOMPATIBLE_VERSION'
        ? 'Versões incompatíveis' : 'Sem histórico disponível']);
    }
  }
  return rows;
}

const formulaPrefixes = new Set(['=', '+', '-', '@', '＝', '＋', '－', '＠']);
function ignoredCsvPrefix(char: string) {
  const code = char.codePointAt(0)!;
  return /\s/u.test(char) || code <= 0x1f || code === 0x7f
    || (code >= 0x200b && code <= 0x200f) || (code >= 0x202a && code <= 0x202e)
    || (code >= 0x2060 && code <= 0x206f) || code === 0xfeff;
}

function csvCell(value: Cell) {
  const raw = String(value ?? '');
  const firstSignificant = [...raw].find(char => !ignoredCsvPrefix(char));
  const initial = raw.codePointAt(0);
  const needsProtection = formulaPrefixes.has(firstSignificant ?? '')
    || initial === 0x09 || initial === 0x0a || initial === 0x0d;
  const safe = typeof value === 'string' && needsProtection ? "'" + raw : raw;
  return '"' + safe.replaceAll('"','""') + '"';
}

function csv(rows: Row[]) {
  const header = ['Seção','Evento','Indicador ou categoria','Valor','Percentual'];
  const cells: Cell[][] = [header, ...rows.map(row => [row[0],row[1],row[2],row[3],row[4] ?? null])];
  return Buffer.from('\ufeff' + cells
    .map(row => row.map(csvCell).join(';')).join('\r\n') + '\r\n','utf8');
}

// The standard Helvetica PDF font accepts WinAnsi. Encode strings as octal bytes so
// labels cannot introduce operators. Portuguese characters are represented natively.
function pdfText(input: string) {
  return [...input.normalize('NFC')].map(char => {
    const code = char.codePointAt(0)!;
    const special = { '–':150,'—':151,'‘':145,'’':146,'“':147,'”':148,'…':133,'€':128 };
    const byte = code >= 32 && code <= 255 && !(code >= 127 && code < 160)
      ? code : special[char as keyof typeof special] ?? 63;
    return '\\' + byte.toString(8).padStart(3,'0');
  }).join('');
}

function pdf(rows: Row[], title: string) {
  const lines = rows.flatMap(([section,event,item,value,percent]) => {
    const display = typeof value === 'number' ? new Intl.NumberFormat('pt-BR',{maximumFractionDigits: 3}).format(value) : value;
    const text = [section,event,item,display ?? 'Indisponível',
      percent === undefined ? '' : percent.toFixed(2).replace('.',',') + '%'].filter(Boolean).join(' · ');
    const parts: string[] = [];
    let remaining = text.replace(/\s+/gu,' ').trim();
    while (remaining.length > 48) {
      const cut = remaining.lastIndexOf(' ',48);
      const end = cut > 0 ? cut : 48;
      parts.push(remaining.slice(0,end));
      remaining = remaining.slice(end).trimStart();
    }
    return [...parts,remaining,''];
  });

  const objects = ['', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'];
  const pages: number[] = [];
  for (let offset=0; offset<lines.length; offset+=48) {
    const page = objects.length+1;
    pages.push(page);
    const pageLines = ['ArenaGO | ' + title + ' | ' + pages.length,'',...lines.slice(offset,offset+48)];
    const stream = 'BT /F1 10 Tf 14 TL 42 790 Td\n' +
      pageLines.map(line => '(' + pdfText(line) + ') Tj T*').join('\n') + '\nET\n';
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ' +
      (page+1) + ' 0 R >>', '<< /Length ' + stream.length + ' >>\nstream\n' + stream + 'endstream');
  }
  objects[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[1] = '<< /Type /Pages /Count ' + pages.length + ' /Kids [' + pages.map(page => page+' 0 R').join(' ') + '] >>';
  const segments = ['%PDF-1.4\n'];
  let length = segments[0].length;
  const xref = ['0000000000 65535 f \n'];
  objects.forEach((object,index) => {
    xref.push(String(length).padStart(10,'0') + ' 00000 n \n');
    const segment = (index+1)+' 0 obj\n'+object+'\nendobj\n';
    segments.push(segment);
    length += segment.length;
  });
  segments.push('xref\n0 '+xref.length+'\n'+xref.join('')+'trailer\n<< /Size '+xref.length+
    ' /Root 1 0 R >>\nstartxref\n'+length+'\n%%EOF\n');
  return Buffer.from(segments.join(''),'ascii');
}

export function exportGeneralBi(report: GeneralBiReport, format: 'pdf' | 'csv') {
  const rows = reportRows(report);
  const title = report.mode === 'overview' ? 'Visão geral de BI' : 'Comparação de eventos';
  return {
    filename: 'arenago-bi-' + report.mode + '-' + report.observedAt.slice(0,10) + '.' + format,
    mimeType: format === 'pdf' ? 'application/pdf' : 'text/csv',
    encoding: 'base64',
    content: (format === 'pdf' ? pdf(rows,title) : csv(rows)).toString('base64'),
  };
}
