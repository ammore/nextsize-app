import { useState, useEffect } from 'react';
import { Size } from '../types';
import { getClothingSizes } from '../services/lookups';

export function useSizes() {
  const [sizes, setSizes] = useState<Size[]>([]);

  useEffect(() => {
    getClothingSizes()
      .then(setSizes)
      .catch(() => {});
  }, []);

  const labelFor = (id: string) => sizes.find((s) => s.id === id)?.label ?? id;

  return { sizes, labelFor };
}
