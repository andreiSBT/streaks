// Phones: Face ID, Touch ID, fingerprint, or the device passcode.
import * as LocalAuthentication from 'expo-local-authentication';
import { t } from './i18n';

/** Whether the device has a biometric or passcode set up to unlock with. */
export async function lockAvailable(): Promise<boolean> {
  try {
    return (await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE;
  } catch {
    return false;
  }
}

/** Shows the system unlock prompt. Resolves true once the person is verified. */
export async function unlock(): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({ promptMessage: t('Unlock Streaks'), cancelLabel: t('Cancel') });
    return result.success;
  } catch {
    return false;
  }
}
