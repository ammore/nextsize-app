import { apiFetch } from '../lib/api';
import { Size } from '../types';

export interface LookupData {
  brands: { id: string; label: string }[];
  sources: { id: string; label: string }[];
  itemTypes: { id: string; label: string }[];
  sizes: { id: string; label: string; sort_order: number }[];
}

export async function getLookups(): Promise<LookupData> {
  return apiFetch<LookupData>('/api/lookups');
}

export async function getClothingSizes(): Promise<Size[]> {
  const data = await apiFetch<{ sizes: Size[] }>('/api/sizes');
  return data.sizes ?? [];
}
