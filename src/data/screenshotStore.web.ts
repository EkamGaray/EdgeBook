// The web version of screenshotStore.ts (for testing in a browser): each image
// is kept as base64 in the browser's local storage.
import * as ImagePicker from 'expo-image-picker';

import { SCREENSHOT_QUALITY, isScreenshotId, newScreenshotId } from './screenshots';

// Keeps the app's earlier name, like STORAGE_KEY, so saved images stay found.
const PREFIX = 'trading-coach/screenshot/';

export async function pickScreenshots(limit: number): Promise<string[]> {
  if (limit <= 0) return [];
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: limit > 1,
    selectionLimit: limit,
    quality: SCREENSHOT_QUALITY,
    base64: true,
  });
  if (result.canceled) return [];
  const ids: string[] = [];
  for (const asset of result.assets.slice(0, limit)) {
    const base64 = asset.base64 ?? asset.uri.split(',')[1] ?? '';
    if (!base64) continue;
    const id = newScreenshotId(Date.now(), Math.random());
    await writeScreenshot(id, base64);
    ids.push(id);
  }
  return ids;
}

export function screenshotUri(id: string): string | null {
  const base64 = localStorage.getItem(PREFIX + id);
  return base64 ? `data:image/jpeg;base64,${base64}` : null;
}

export async function listScreenshots(): Promise<string[]> {
  return Object.keys(localStorage)
    .filter((key) => key.startsWith(PREFIX))
    .map((key) => key.slice(PREFIX.length))
    .filter(isScreenshotId);
}

export async function removeScreenshot(id: string): Promise<void> {
  localStorage.removeItem(PREFIX + id);
}

export async function readScreenshot(id: string): Promise<string | null> {
  return localStorage.getItem(PREFIX + id);
}

export async function writeScreenshot(id: string, base64: string): Promise<void> {
  localStorage.setItem(PREFIX + id, base64);
}
