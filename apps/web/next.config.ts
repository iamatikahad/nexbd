import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api',
  },
  experimental: {
    // Rewrite barrel imports to per-icon imports — smaller client bundles.
    optimizePackageImports: ['lucide-react'],
  },
};

export default nextConfig;
