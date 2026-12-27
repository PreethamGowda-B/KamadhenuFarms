import type { Metadata, Viewport } from 'next';
import { Inter, Playfair_Display } from 'next/font/google';
import { Analytics } from '@vercel/analytics/react';
import { Suspense } from 'react';
import StoreAnalytics from '@/components/StoreAnalytics';
import './globals.css';
import { FESTIVE_SEASON } from '@/lib/festive-season';
import { selectStorefrontTheme } from '@/lib/holiday-storefront';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

const playfair = Playfair_Display({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-playfair',
  display: 'swap',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
};

export const metadata: Metadata = {
  ...(process.env.VERCEL_ENV === 'preview' ? { robots: { index: false, follow: false } } : {}),
  metadataBase: new URL('https://www.kamadhenuhoneyfarms.in'),
  title: 'Kamadhenu Honey Farms | Pure Raw Honey Bangalore',
  description: 'Buy Pure Raw Honey in Bangalore direct from beekeepers at Kamadhenu Honey Farms. Try our flagship Pure Raw Honey and Dry Fruits Honey.',
  keywords: ['Pure Honey Bangalore', 'Raw Honey Bangalore', 'Natural Honey Bangalore', 'Kamadhenu Honey Farms', 'Magadi Road Honey'],
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-48x48.png', sizes: '48x48', type: 'image/png' },
    ],
    shortcut: '/favicon.ico',
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  openGraph: {
    title: 'Kamadhenu Honey Farms | Pure Raw Honey Bangalore',
    description: 'Buy Pure & Natural Raw Honey direct from beekeepers in Thavarekere, Bangalore. Raw, unheated honey with no added sugar.',
    url: 'https://www.kamadhenuhoneyfarms.in',
    siteName: 'Kamadhenu Honey Farms',
    images: [
      {
        url: '/assets/hero_honey.jpg',
        width: 1200,
        height: 630,
        alt: 'Kamadhenu Honey Farms Pure Raw Honey',
      },
    ],
    locale: 'en_IN',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Kamadhenu Honey Farms | Pure Raw Honey Bangalore',
    description: 'Buy Pure & Natural Raw Honey direct from beekeepers in Thavarekere, Bangalore. Fast home delivery across Bangalore & India.',
    images: ['/assets/hero_honey.jpg'],
  },
  manifest: '/site.webmanifest',
  verification: {
    google: [
      'EUr9nOMEsVb7sliv8BWpeWMpxsTXRJe6LROz7JKX43w',
      'wCuhEEcedVsIl2tiFOcRqFM5TqkQQU3wgAn5-GE4MZQ',
    ],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-festive-start={FESTIVE_SEASON.startsAt} data-festive-end={FESTIVE_SEASON.endsAt} data-festive-code={FESTIVE_SEASON.enabled ? FESTIVE_SEASON.code : undefined} data-festive-percent={FESTIVE_SEASON.percent} className={`scroll-smooth ${inter.variable} ${playfair.variable}`} suppressHydrationWarning>
      <head>
        <script id="storefront-theme" dangerouslySetInnerHTML={{ __html: selectStorefrontTheme }} />
        <link rel="stylesheet" href="/festive-season.css?v=9" />
      </head>
      <body className="min-h-screen flex flex-col antialiased selection:bg-gold-500 selection:text-white" suppressHydrationWarning>
        <script src="/festive-season.js?v=9" defer />
        {children}
        {process.env.VERCEL_ENV !== 'preview' && <Analytics />}
        <Suspense fallback={null}><StoreAnalytics preview={process.env.VERCEL_ENV === 'preview'} /></Suspense>
      </body>
    </html>
  );
}
