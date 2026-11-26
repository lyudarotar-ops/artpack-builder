/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    serverComponentsExternalPackages: ['better-sqlite3', 'pdf-lib', '@pdf-lib/fontkit'],
  },
  eslint: { ignoreDuringBuilds: true },
};

module.exports = nextConfig;
