// Where screenshot images live on a phone: one file each in the app's own
// documents folder (kept until the app is removed). The web version is
// screenshotStore.web.ts; Metro picks the right one per platform.
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

import { SCREENSHOT_QUALITY, isScreenshotId, newScreenshotId } from './screenshots';

function folder(): Directory {
  const dir = new Directory(Paths.document, 'screenshots');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

function fileOf(id: string): File {
  return new File(folder(), id);
}

// Opens the photo library (up to `limit` images) and keeps copies of the
// chosen images. Returns their ids; [] when cancelled.
export async function pickScreenshots(limit: number): Promise<string[]> {
  if (limit <= 0) return [];
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: limit > 1,
    selectionLimit: limit,
    quality: SCREENSHOT_QUALITY,
  });
  if (result.canceled) return [];
  const ids: string[] = [];
  for (const asset of result.assets.slice(0, limit)) {
    const id = newScreenshotId(Date.now(), Math.random());
    await new File(asset.uri).copy(fileOf(id));
    ids.push(id);
  }
  return ids;
}

// What an <Image> shows; null when the file is missing.
export function screenshotUri(id: string): string | null {
  const file = fileOf(id);
  return file.exists ? file.uri : null;
}

export async function listScreenshots(): Promise<string[]> {
  return folder()
    .list()
    .map((item) => item.name)
    .filter(isScreenshotId);
}

export async function removeScreenshot(id: string): Promise<void> {
  const file = fileOf(id);
  if (file.exists) file.delete();
}

export async function readScreenshot(id: string): Promise<string | null> {
  const file = fileOf(id);
  return file.exists ? file.base64() : null;
}

export async function writeScreenshot(id: string, base64: string): Promise<void> {
  const file = fileOf(id);
  if (!file.exists) file.create({ overwrite: true });
  await file.write(base64, { encoding: 'base64' });
}
