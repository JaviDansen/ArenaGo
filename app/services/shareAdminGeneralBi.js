import { Directory, File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { randomUUID } from 'expo-crypto';

export async function shareAdminGeneralBi(report, isCurrent) {
  if (!await isAvailableAsync()) throw new Error('Compartilhamento indisponível neste aparelho.');
  if (!isCurrent()) return;
  const directory = new Directory(Paths.cache, 'arenago-bi-' + randomUUID());
  directory.create();
  try {
    const file = new File(directory, report.filename);
    file.create();
    await file.write(report.content, { encoding: 'base64' });
    if (isCurrent()) await shareAsync(file.uri, {
      mimeType: report.mimeType,
      UTI: report.mimeType === 'application/pdf' ? 'com.adobe.pdf' : 'public.comma-separated-values-text',
      dialogTitle: 'Compartilhar relatório ArenaGO',
    });
  } finally {
    if (directory.exists) directory.delete();
  }
}
