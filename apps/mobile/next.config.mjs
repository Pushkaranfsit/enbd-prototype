import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The shared engine/UI package is TypeScript source inside the monorepo.
  transpilePackages: ['@wallet/core'],
  // Monorepo: trace files from the repository root (needed for Vercel builds).
  outputFileTracingRoot: path.join(here, '../../'),
  poweredByHeader: false,
  // The dev-only Next.js indicator floats over the phone's bottom navigation at phone widths.
  devIndicators: false,
  async redirects() {
    return [
      { source: '/viban', destination: '/add-money/bank', permanent: false },
      { source: '/transfer', destination: '/send/bank', permanent: false },
      { source: '/p2p', destination: '/send/wallet', permanent: false },
      { source: '/cards', destination: '/card', permanent: false },
      { source: '/pay', destination: '/card', permanent: false },
      { source: '/refund', destination: '/activity', permanent: false },
    ];
  },
};

export default nextConfig;
