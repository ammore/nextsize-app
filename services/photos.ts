import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';
import { apiFetch } from '../lib/api';
import { updateItem } from './inventory';
import { Item } from '../types';

export interface PickedPhoto {
  id: string;
  uri: string;
  width?: number;
  height?: number;
}

export interface MatchCandidateItem {
  id: string;
  itemType: string;
  brand: string;
  size: string;
  condition: string;
  gender: string | null;
  notes: string | null;
  hasPhoto: boolean;
}

export interface PhotoMatchResult {
  photoId: string;
  itemId: string | null;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
}

let photoSeq = 0;
function nextPhotoId(): string {
  photoSeq += 1;
  return `photo_${Date.now()}_${photoSeq}`;
}

export async function pickPhotosFromLibrary(options?: {
  multiple?: boolean;
  selectionLimit?: number;
}): Promise<PickedPhoto[]> {
  if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      throw new Error('Photo library permission is required to choose photos.');
    }
  }

  const multiple = options?.multiple ?? false;
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: multiple,
    selectionLimit: multiple ? (options?.selectionLimit ?? 12) : 1,
    quality: 0.9,
  });

  if (result.canceled || !result.assets?.length) {
    return [];
  }

  return result.assets.map((asset) => ({
    id: nextPhotoId(),
    uri: asset.uri,
    width: asset.width,
    height: asset.height,
  }));
}

export async function takePhotoWithCamera(): Promise<PickedPhoto | null> {
  if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      throw new Error('Camera permission is required to take photos.');
    }
  }

  try {
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.9,
    });

    if (result.canceled || !result.assets?.length) {
      return null;
    }

    const asset = result.assets[0];
    return {
      id: nextPhotoId(),
      uri: asset.uri,
      width: asset.width,
      height: asset.height,
    };
  } catch (err: any) {
    const msg = String(err?.message ?? '');
    if (msg.toLowerCase().includes('simulator') || msg.toLowerCase().includes('not available')) {
      throw new Error('Camera is not available on the iOS Simulator — use Choose Photos instead.');
    }
    throw err;
  }
}

/**
 * Compresses a photo to ~1024px wide JPEG for fast, low-cost S3 storage.
 */
async function compressForUpload(uri: string): Promise<string> {
  const manipulated = await manipulateAsync(
    uri,
    [{ resize: { width: 1024 } }],
    { compress: 0.78, format: SaveFormat.JPEG }
  );
  return manipulated.uri;
}

/**
 * Creates a compact ~448px JPEG thumbnail as base64 (~25-40 KB) for Gemini multimodal matching.
 */
async function compressForAiMatch(uri: string): Promise<string> {
  const manipulated = await manipulateAsync(
    uri,
    [{ resize: { width: 448 } }],
    { compress: 0.65, format: SaveFormat.JPEG, base64: true }
  );
  if (!manipulated.base64) {
    throw new Error('Could not encode photo for AI matching');
  }
  return manipulated.base64;
}

/**
 * Uploads a local image to private S3 via presigned URL and links it to the item.
 */
export async function uploadItemPhoto(itemId: string, localUri: string): Promise<Item> {
  const compressedUri = await compressForUpload(localUri);

  const { path, uploadUrl } = await apiFetch<{ path: string; uploadUrl: string }>(
    '/api/photos/upload-url',
    {
      method: 'POST',
      body: JSON.stringify({ itemId, contentType: 'image/jpeg' }),
    }
  );

  const fileRes = await fetch(compressedUri);
  const blob = await fileRes.blob();

  const uploadRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'image/jpeg' },
    body: blob,
  });

  if (!uploadRes.ok) {
    throw new Error(`Photo upload failed (${uploadRes.status})`);
  }

  return updateItem(itemId, { photo_url: path });
}

/**
 * Removes an item's photo from Postgres (API cleans up S3 best-effort).
 */
export async function removeItemPhoto(itemId: string): Promise<Item> {
  return updateItem(itemId, { photo_url: null });
}

/**
 * Sends compact thumbnails to Gemini to match a batch of photos to candidate inventory items.
 */
export async function matchPhotosWithAI(
  photos: PickedPhoto[],
  options?: { itemIds?: string[]; includeWithPhotos?: boolean }
): Promise<{ matches: PhotoMatchResult[]; candidates: MatchCandidateItem[] }> {
  const encoded = await Promise.all(
    photos.map(async (p) => ({
      id: p.id,
      base64: await compressForAiMatch(p.uri),
      mimeType: 'image/jpeg',
    }))
  );

  return apiFetch<{ matches: PhotoMatchResult[]; candidates: MatchCandidateItem[] }>(
    '/api/match-photos',
    {
      method: 'POST',
      body: JSON.stringify({
        photos: encoded,
        itemIds: options?.itemIds,
        includeWithPhotos: options?.includeWithPhotos ?? false,
      }),
    }
  );
}
