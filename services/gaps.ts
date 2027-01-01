import { apiFetch } from '../lib/api';
import { GapRow } from '../types';
import { computeGaps } from '../lib/gapLogic';

export async function getGaps(
  _householdId: string,
  childId?: string
): Promise<GapRow[]> {
  const qs = childId ? `?childId=${encodeURIComponent(childId)}` : '';
  const data = await apiFetch<{
    children: any[];
    sizes: any[];
    staples: any[];
    sizeTargets: any[];
    items: any[];
  }>(`/api/gaps-data${qs}`);

  if (!data.children?.length || !data.staples?.length) return [];
  return computeGaps(
    data.children,
    data.sizes ?? [],
    data.staples,
    data.sizeTargets ?? [],
    data.items ?? [],
    childId
  );
}

export { getShoppingList } from '../lib/gapLogic';
