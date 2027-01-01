import { apiFetch } from '../lib/api';
import { Child } from '../types';

export async function getChildren(_householdId: string): Promise<Child[]> {
  const data = await apiFetch<{ children: Child[] }>('/api/children');
  return data.children ?? [];
}

export async function addChild(child: Omit<Child, 'id'>): Promise<Child> {
  const data = await apiFetch<{ child: Child }>('/api/children', {
    method: 'POST',
    body: JSON.stringify(child),
  });
  return data.child;
}

export async function updateChild(id: string, patch: Partial<Child>): Promise<Child> {
  const data = await apiFetch<{ child: Child }>(`/api/children/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return data.child;
}

export async function deleteChild(id: string): Promise<void> {
  await apiFetch(`/api/children/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
