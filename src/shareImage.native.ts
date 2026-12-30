// Phones: capture a view as a PNG and open the share sheet with it.
import * as Sharing from 'expo-sharing';
import { Share } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { t } from './i18n';

export async function shareViewImage(view: Parameters<typeof captureRef>[0], name: string): Promise<'shared' | 'unavailable'> {
  if (!(await Sharing.isAvailableAsync())) return 'unavailable';
  const uri = await captureRef(view, { format: 'png', quality: 1, result: 'tmpfile', fileName: name });
  await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: t('Share your recap') });
  return 'shared';
}

export async function shareText(text: string): Promise<'shared' | 'copied'> {
  await Share.share({ message: text });
  return 'shared';
}

export const imageActionLabel = 'Share image';
