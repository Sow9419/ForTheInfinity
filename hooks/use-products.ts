import { useState, useEffect } from 'react';
import { Product } from '@/types';
import { mapProductRecord } from '@/lib/product-mapping';

export function useProducts() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchProducts() {
      try {
        const res = await fetch('/api/products', { cache: 'no-store' });
        const json = await res.json();
        if (!res.ok || json.error) throw new Error(json.error?.message || 'Impossible de charger les produits');
        const data: any[] = json.data;

        setProducts((data || []).map((record: any) => mapProductRecord(record, record.product_sizes)));
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }

    fetchProducts();
  }, []);

  return { products, loading, error };
}
