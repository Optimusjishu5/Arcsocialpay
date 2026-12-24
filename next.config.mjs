/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Load only the icons, motion helpers and wallet pieces a screen really uses.
  experimental: {
    optimizePackageImports: ['lucide-react', 'framer-motion', '@web3icons/react', 'viem', 'wagmi'],
  },
  // The app used to live under /app. Old links and bookmarks go to the new top-level addresses for good (308),
  // and any query string (?pay=..., ?c=...) is carried along.
  async redirects() {
    const screens = 'home|pay|swap|bridge|activity|messages|explore|alerts|profile|analytics|settings|ai'
    return [
      { source: '/app', destination: '/home', permanent: true },
      { source: '/app/send', destination: '/pay?mode=send', permanent: true },
      { source: '/app/receive', destination: '/pay?mode=receive', permanent: true },
      { source: `/app/:screen(${screens})`, destination: '/:screen', permanent: true },
      { source: '/app/:rest*', destination: '/home', permanent: true },
    ]
  },
  // Logos, chain and token icons rarely change: keep them in the browser for a day and refresh quietly after.
  async headers() {
    const cache = [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }]
    return [
      { source: '/:file(logo.*|logofull.*|icon-.*|apple-touch-icon.*)', headers: cache },
      { source: '/chains/:path*', headers: cache },
      { source: '/tokens/:path*', headers: cache },
      { source: '/routers/:path*', headers: cache },
    ]
  },
  // wagmi/viem/connectkit ship ESM — no extra transpilation needed on Next 15.
  // Turso client is server-only (lib/turso + app/api/*); never import it in client components.
  webpack: (config) => {
    // Optional native-only deps pulled in by wallet SDKs (MetaMask, WalletConnect).
    // Never executed in the browser; resolving them to `false` silences the
    // "Module not found" build warnings without adding dead dependencies.
    config.resolve.fallback = {
      ...config.resolve.fallback,
      '@react-native-async-storage/async-storage': false,
      'pino-pretty': false,
    };
    return config;
  },
};

export default nextConfig;
