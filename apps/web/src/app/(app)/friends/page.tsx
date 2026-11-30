'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * /friends is deprecated — Contacts now lives inside Chat.
 * Redirects to /chat?view=people for backward compatibility.
 */
export default function FriendsRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace('/chat?view=people'); }, [router]);
  return null;
}
