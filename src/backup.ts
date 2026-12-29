import { Platform, Share } from 'react-native';

import { todayKey } from './dates';

/** True where backups go through real files (web and the Electron desktop app). */
export const fileBackups = Platform.OS === 'web';

/** Web: downloads the backup as a .json file. Mobile: opens the share sheet with its text. */
export async function shareBackup(json: string): Promise<void> {
  if (fileBackups) {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `streaks-backup-${todayKey()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  await Share.share({ message: json, title: 'Streaks backup' });
}

/** Web only: opens a file picker and resolves with the chosen file's text, or null if cancelled. */
export function pickBackupFile(): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      file.text().then(resolve, () => resolve(null));
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}
