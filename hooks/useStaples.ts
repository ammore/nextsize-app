import { useState, useEffect, useCallback } from 'react';
import { ItemType } from '../types';
import { getHouseholdStaples } from '../services/staples';

export function useStaples(householdId: string | null) {
  const [staples, setStaples] = useState<ItemType[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!householdId) return;
    setLoading(true);
    try {
      const data = await getHouseholdStaples(householdId);
      setStaples(data);
    } finally {
      setLoading(false);
    }
  }, [householdId]);

  useEffect(() => {
    load();
  }, [load]);

  return { staples, loading, refresh: load };
}
