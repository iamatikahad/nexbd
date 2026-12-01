'use client';

import { useEffect } from 'react';
import { installErrorReporting } from '@/lib/error-report';

export default function ErrorReporter() {
  useEffect(() => installErrorReporting(), []);
  return null;
}
