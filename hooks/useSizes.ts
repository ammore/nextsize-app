import { useState, useEffect } from 'react';
import { Size } from '../types';
import { supabase } from '../lib/supabase';

export function useSizes() {
  const [sizes, setSizes] = useState<Size[]>([]);

  useEffect(() => {
    supabase
      .from('size')
      .select('*')
      .in('unit', ['months', 'T', 'kids'])
      .order('sort_order')
      .then(({ data }) => { if (data) setSizes(data); });
  }, []);

  const labelFor = (id: string) => sizes.find((s) => s.id === id)?.label ?? id;

  return { sizes, labelFor };
}
