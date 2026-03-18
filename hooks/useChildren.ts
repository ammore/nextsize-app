import { useState, useEffect, useCallback } from 'react';
import { Child } from '../types';
import { getChildren } from '../services/children';

export function useChildren(householdId: string | null) {
  const [children, setChildren] = useState<Child[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!householdId) return;
    setLoading(true);
    try {
      const data = await getChildren(householdId);
      setChildren(data);
    } finally {
      setLoading(false);
    }
  }, [householdId]);

  useEffect(() => {
    load();
  }, [load]);

  return { children, loading, refresh: load };
}
