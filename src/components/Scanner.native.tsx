import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { t } from '../i18n';
import type { Theme } from '../theme';
import { Button } from './ui';

export const scannerAvailable = true;

/** Phones: the camera, reading QR codes. Calls onScan once with the first code it sees. */
export function Scanner({ onScan, onCancel, theme }: { onScan: (data: string) => void; onCancel: () => void; theme: Theme }) {
  const [permission, requestPermission] = useCameraPermissions();
  const done = useRef(false);

  if (!permission) return null;
  if (!permission.granted) {
    return (
      <View style={styles.ask}>
        <Text style={[styles.text, { color: theme.text }]}>
          {permission.canAskAgain ? t('Streaks needs the camera to scan the code.') : t('Camera access is off for Streaks. Turn it on in Settings, or type the code instead.')}
        </Text>
        <View style={styles.row}>
          <Button label={t('Cancel')} theme={theme} onPress={onCancel} style={styles.flex} />
          {permission.canAskAgain && <Button label={t('Allow camera')} tone="primary" theme={theme} onPress={requestPermission} style={styles.flex} />}
        </View>
      </View>
    );
  }
  return (
    <View style={styles.ask}>
      <CameraView
        style={styles.camera}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={({ data }) => {
          if (done.current) return;
          done.current = true;
          onScan(data);
        }}
      />
      <Button label={t('Cancel')} theme={theme} onPress={onCancel} />
    </View>
  );
}

const styles = StyleSheet.create({
  ask: { gap: 12 },
  text: { fontSize: 15, lineHeight: 21 },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  camera: { width: '100%', aspectRatio: 1, borderRadius: 14, overflow: 'hidden' },
});
