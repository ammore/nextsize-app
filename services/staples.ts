import { apiFetch } from '../lib/api';
import { ItemType, ItemTypeSizeTarget } from '../types';

export async function getHouseholdStaples(_householdId: string): Promise<ItemType[]> {
  const data = await apiFetch<{ staples: ItemType[] }>('/api/staples');
  return data.staples ?? [];
}

export async function getSystemStaples(): Promise<ItemType[]> {
  const data = await apiFetch<{ staples: ItemType[] }>('/api/staples/library');
  return data.staples ?? [];
}

export async function createStaple(label: string): Promise<ItemType> {
  const data = await apiFetch<{ staple: ItemType }>('/api/staples', {
    method: 'POST',
    body: JSON.stringify({ label }),
  });
  return data.staple;
}

export async function addStapleFromLibrary(
  systemItemTypeId: string,
  _householdId: string
): Promise<ItemType> {
  const data = await apiFetch<{ staple: ItemType }>('/api/staples/from-library', {
    method: 'POST',
    body: JSON.stringify({ systemItemTypeId }),
  });
  return data.staple;
}

export async function updateStaple(id: string, patch: Partial<ItemType>): Promise<ItemType> {
  const data = await apiFetch<{ staple: ItemType }>(`/api/staples/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return data.staple;
}

export async function deleteStaple(id: string): Promise<void> {
  await apiFetch(`/api/staples/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function getSizeTargets(itemTypeId: string): Promise<ItemTypeSizeTarget[]> {
  const data = await apiFetch<{ targets: ItemTypeSizeTarget[] }>(
    `/api/staples/${encodeURIComponent(itemTypeId)}/targets`
  );
  return data.targets ?? [];
}

export async function upsertSizeTarget(
  itemTypeId: string,
  sizeId: string,
  targetQty: number
): Promise<void> {
  await apiFetch(
    `/api/staples/${encodeURIComponent(itemTypeId)}/targets/${encodeURIComponent(sizeId)}`,
    {
      method: 'PUT',
      body: JSON.stringify({ target_qty: targetQty }),
    }
  );
}

export async function deleteSizeTarget(itemTypeId: string, sizeId: string): Promise<void> {
  await apiFetch(
    `/api/staples/${encodeURIComponent(itemTypeId)}/targets/${encodeURIComponent(sizeId)}`,
    { method: 'DELETE' }
  );
}
