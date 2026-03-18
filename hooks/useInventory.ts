import { useState, useEffect, useCallback } from 'react';
import { Item } from '../types';
import { getItems } from '../services/inventory';

export function useInventory(householdId: string | null) {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!householdId) return;
    setLoading(true);
    try {
      const data = await getItems(householdId);
      setItems(data);
    } finally {
      setLoading(false);
    }
  }, [householdId]);

  useEffect(() => {
    load();
  }, [load]);

  return { items, loading, refresh: load };
}
