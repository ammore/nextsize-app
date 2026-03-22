import { useState, useEffect, useCallback } from 'react';
import { Child } from '../types';
import { getChildren } from '../services/children';

export function useChildren(householdId: string | null) {
  const [children, setChildren] = useState<Child[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!householdId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getChildren(householdId);
      setChildren(data);
    } catch (e: any) {
      setError(e.message ?? 'Failed to load children');
    } finally {
      setLoading(false);
    }
  }, [householdId]);

  useEffect(() => {
    load();
  }, [load]);

  return { children, loading, error, refresh: load };
}
