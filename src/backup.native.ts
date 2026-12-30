// Phones: backups are real .json files, shared through the system share sheet
// (save to Files, AirDrop, email…) and opened with the document picker.
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Share } from 'react-native';

import { todayKey } from './dates';
import { t } from './i18n';

export const fileBackups = true;

export async function shareBackup(json: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    await Share.share({ message: json, title: t('Streaks backup') });
    return;
  }
  const file = new File(Paths.cache, `streaks-backup-${todayKey()}.json`);
  file.create({ overwrite: true });
  file.write(json);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: t('Save your Streaks backup') });
}

/** Opens the document picker and resolves with the chosen file's text, or null if cancelled. */
export async function pickBackupFile(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
  if (result.canceled || !result.assets[0]) return null;
  return new File(result.assets[0].uri).text();
}
