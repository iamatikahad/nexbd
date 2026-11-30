'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * /deals is deprecated — Deals functionality now lives inside Market.
 * Redirects to /market?tab=deals for backward compatibility.
 */
export default function DealsRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace('/market?tab=deals'); }, [router]);
  return null;
}
