'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * /studio is deprecated — Creator Studio now lives inside Moments.
 * Redirects to /moments?tab=studio for backward compatibility.
 */
export default function StudioRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace('/moments?tab=studio'); }, [router]);
  return null;
}
