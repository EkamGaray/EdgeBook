// Moving a backup file in and out of the app (PRODUCT.md decision 28). On a
// phone the file is written to the app's cache and handed to the share sheet
// (save to Files / iCloud Drive, AirDrop, mail it to yourself); on the web it
// downloads. Reading uses the document picker. The contents are built and
// checked in backup.ts.
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

const JSON_TYPE = 'application/json';

// Hands the backup to the share sheet (or downloads it on the web).
// Resolves when the sheet closes; the phone does not say where it was saved.
export async function shareBackupFile(fileName: string, contents: string): Promise<void> {
  if (Platform.OS === 'web') {
    downloadOnWeb(fileName, contents);
    return;
  }
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing files is not available on this device.');
  }
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  await file.write(contents);
  await Sharing.shareAsync(file.uri, {
    mimeType: JSON_TYPE,
    UTI: 'public.json',
    dialogTitle: 'Save your Edgebook backup',
  });
}

// The text of a file the trader picks, or null when they cancel.
export async function pickBackupFile(): Promise<string | null> {
  const picked = await DocumentPicker.getDocumentAsync({
    type: [JSON_TYPE, 'public.json', '*/*'],
    copyToCacheDirectory: true,
  });
  if (picked.canceled) return null;
  const asset = picked.assets[0];
  return asset.file ? asset.file.text() : (await fetch(asset.uri)).text();
}

function downloadOnWeb(fileName: string, contents: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: JSON_TYPE }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
