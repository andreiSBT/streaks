import type { Theme } from '../theme';

/** On the web, a phone's own camera app opens the QR code's link instead. */
export const scannerAvailable = false;

export function Scanner(_props: { onScan: (data: string) => void; onCancel: () => void; theme: Theme }) {
  return null;
}
