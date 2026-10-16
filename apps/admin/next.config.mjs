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
};

export default nextConfig;
