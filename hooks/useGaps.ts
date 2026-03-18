import { useState, useEffect, useCallback } from 'react';
import { GapRow } from '../types';
import { getGaps } from '../services/gaps';

export function useGaps(householdId: string | null, childId?: string) {
  const [gaps, setGaps] = useState<GapRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!householdId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getGaps(householdId, childId);
      setGaps(data);
    } catch (e: any) {
      setError(e.message ?? 'Failed to load gaps');
    } finally {
      setLoading(false);
    }
  }, [householdId, childId]);

  useEffect(() => {
    load();
  }, [load]);

  return { gaps, loading, error, refresh: load };
}
