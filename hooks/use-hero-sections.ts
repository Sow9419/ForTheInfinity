import { useState, useEffect } from 'react';
import { HeroSlide } from '@/types';
import { getProductImageUrl } from '@/lib/supabase';

export function useHeroSections() {
  const [heroSlides, setHeroSlides] = useState<HeroSlide[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchHeroSlides() {
      try {
        const res = await fetch('/api/hero-sections', { cache: 'no-store' });
        const json = await res.json();
        if (!res.ok || json.error) throw new Error(json.error?.message || 'Erreur de chargement');

        const mapped = (json.data || []).map((record: any) => ({
          id: record.id,
          image: getProductImageUrl(record.image),
          title: record.title,
          description: record.description,
          position: record.position || '50% 50%',
        }));

        setHeroSlides(mapped);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }

    fetchHeroSlides();
  }, []);

  return { heroSlides, loading, error };
}
