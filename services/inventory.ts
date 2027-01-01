import { apiFetch } from '../lib/api';
import { Item } from '../types';

export async function getItems(_householdId: string): Promise<Item[]> {
  const data = await apiFetch<{ items: Item[] }>('/api/items');
  return data.items ?? [];
}

export async function addItem(item: Omit<Item, 'id' | 'created_at'>): Promise<Item> {
  const data = await apiFetch<{ item: Item }>('/api/items', {
    method: 'POST',
    body: JSON.stringify(item),
  });
  return data.item;
}

export async function updateItem(id: string, patch: Partial<Item>): Promise<Item> {
  const data = await apiFetch<{ item: Item }>(`/api/items/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return data.item;
}

export async function deleteItem(id: string): Promise<void> {
  await apiFetch(`/api/items/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
