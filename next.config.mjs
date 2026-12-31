const assets = [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }];
const security = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
];
export default {
  poweredByHeader: false,
  reactStrictMode: false, // la partita disegna il DOM fuori da React: va avviata una volta sola
  images: { unoptimized: true }, // chiude /_next/image: non la usiamo e farebbe lavorare la CPU anche senza login
  // il gioco è tutto in public/ (pagina statica e moduli): Next serve quello, /admin e le API
  async rewrites() { return { beforeFiles: [{ source: '/', destination: '/index.html' }] }; },
  async headers() {
    return [
      { source: '/:path*', headers: security },
      ...['/img/:f*', '/suoni/:f*', '/ui/:f*'].map(source => ({ source, headers: assets })),
    ];
  },
};
