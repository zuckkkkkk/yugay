export const metadata = {
  title: 'Duelli Teletubbylandia',
  description: 'Duelli online tra amici con i mazzi custom',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg', apple: '/icon.svg' },
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'Duelli TT' },
  other: { 'apple-mobile-web-app-capable': 'yes' }, // Next mette solo il nome nuovo, gli iPhone meno recenti leggono questo
  robots: { index: false, follow: false },
};
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', userScalable: false, themeColor: '#0d1330' };
export default function RootLayout({ children }) {
  return <html lang="it"><body>{children}</body></html>;
}
