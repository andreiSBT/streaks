// Moving habits to another device without an account (see api/_lib/transfer.ts).
// The backup is encrypted here with AES-256-GCM; the key is the SHA-256 of
// the code's secret, so the server only ever holds ciphertext.

import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto';
import { Platform } from 'react-native';

import { t } from './i18n';
import { formatCode, parseCode, SECRET_LENGTH, secretFrom, transferLink } from './transferCode';

const PRODUCTION = (Constants.expoConfig?.extra?.apiBase as string | undefined) ?? 'https://streaks-liart-five.vercel.app';

/** Where the transfer API lives: this site when it is the deployed website, otherwise production. */
export const apiBase: string =
  process.env.EXPO_PUBLIC_API_BASE ??
  (Platform.OS === 'web' && typeof location !== 'undefined' && location.origin === PRODUCTION ? '' : PRODUCTION);

/** The base for links in QR codes: always the public website. */
export const siteBase = PRODUCTION;

async function keyFor(secret: string): Promise<AESEncryptionKey> {
  const hash = await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, new TextEncoder().encode(`streaks-transfer:${secret}`));
  return AESEncryptionKey.import(new Uint8Array(hash));
}

async function request(path: string, init?: RequestInit): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(`${apiBase}/api/transfer${path}`, init);
  } catch {
    throw new Error(t("Couldn't reach the transfer service. Check your connection and try again."));
  }
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(typeof body.error === 'string' ? t(body.error) : t('Something went wrong. Try again.'));
  return body;
}

export type Sent = { id: string; code: string; link: string; expiresAt: number };

/** Encrypts and uploads a backup. The returned code (and link) is all the other device needs. */
export async function sendBackup(json: string): Promise<Sent> {
  const secret = secretFrom(Crypto.getRandomBytes(SECRET_LENGTH));
  const sealed = await aesEncryptAsync(new TextEncoder().encode(json), await keyFor(secret));
  const data = await sealed.combined('base64');
  const body = await request('', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data }) });
  const id = String(body.id);
  return { id, code: formatCode(id, secret), link: transferLink(siteBase, id, secret), expiresAt: Date.now() + Number(body.expiresIn) * 1000 };
}

/** Whether the upload is still waiting to be picked up. */
export async function stillWaiting(id: string): Promise<boolean> {
  return (await request(`?id=${id}&peek=1`)).waiting === true;
}

/** Downloads (once) and decrypts the backup for a code. Resolves with the backup's JSON text. */
export async function receiveBackup(input: string): Promise<string> {
  const parsed = parseCode(input);
  if (!parsed) throw new Error(t('That code isn’t complete. It has 16 letters and numbers.'));
  const body = await request(`?id=${parsed.id}`);
  try {
    const sealed = AESSealedData.fromCombined(String(body.data));
    const bytes = await aesDecryptAsync(sealed, await keyFor(parsed.secret));
    return new TextDecoder().decode(bytes);
  } catch {
    throw new Error(t('That code doesn’t match. Check it and try again.'));
  }
}
