'use client';

import { useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

export function VisitorTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    const trackVisit = async () => {
      // Don't track admin or auth pages
      if (pathname.startsWith('/admin') || pathname.startsWith('/authentification')) {
        return;
      }

      try {
        await fetch('/api/visit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            page_path: pathname + (searchParams.toString() ? `?${searchParams.toString()}` : ''),
            user_agent: window.navigator.userAgent,
          }),
          keepalive: true,
        });
      } catch (error) {
        console.error('Failed to track visit:', error);
      }
    };

    trackVisit();
  }, [pathname, searchParams]);

  return null;
}
