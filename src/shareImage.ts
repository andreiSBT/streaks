// Web and desktop: capture a view as a PNG and download it.
import { captureRef } from 'react-native-view-shot';

export async function shareViewImage(view: Parameters<typeof captureRef>[0], name: string): Promise<'shared' | 'unavailable'> {
  const uri = await captureRef(view, { format: 'png', quality: 1, result: 'data-uri' });
  const a = document.createElement('a');
  a.href = uri;
  a.download = `${name}.png`;
  a.click();
  return 'shared';
}

/** The share sheet where the browser has one, otherwise the clipboard. */
export async function shareText(text: string): Promise<'shared' | 'copied'> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'shared';
    }
  }
  await navigator.clipboard.writeText(text);
  return 'copied';
}

export const imageActionLabel = 'Save image';
