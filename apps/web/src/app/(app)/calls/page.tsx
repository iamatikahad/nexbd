'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * /calls is deprecated — Call history now lives inside Chat.
 * Redirects to /chat?view=calls for backward compatibility.
 */
export default function CallsRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace('/chat?view=calls'); }, [router]);
  return null;
}
