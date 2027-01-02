/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  outputFileTracingExcludes: {
    '*': ['./public/videos/**/*', './public/assets/**/*'],
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'res.cloudinary.com' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
    ],
  },
  async headers() {
    const isProd = process.env.NODE_ENV === 'production';
    const cspDirectives = [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://sdk.cashfree.com https://www.gstatic.com https://va.vercel-scripts.com https://checkout.razorpay.com https://vercel.live https://www.googletagmanager.com https://connect.facebook.net",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://vercel.live",
      "font-src 'self' data: https://fonts.gstatic.com https://vercel.live",
      "img-src 'self' data: blob: https://res.cloudinary.com https://images.unsplash.com https://*.tile.openstreetmap.org https://maps.gstatic.com https://maps.googleapis.com https://vercel.live https://www.googletagmanager.com https://*.google-analytics.com https://www.facebook.com",
      "connect-src 'self' https://api.cashfree.com https://sandbox.cashfree.com https://sdk.cashfree.com https://payments.cashfree.com https://fcmregistrations.googleapis.com https://firebaseinstallations.googleapis.com https://*.googleapis.com https://www.gstatic.com https://vitals.vercel-insights.com https://va.vercel-scripts.com https://res.cloudinary.com https://vercel.live wss://ws-us3.pusher.com https://sockjs-us3.pusher.com https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://www.google.com/g/collect https://www.facebook.com https://connect.facebook.net",
      "frame-src 'self' https://www.google.com https://maps.google.com https://sdk.cashfree.com https://payments.cashfree.com https://sandbox.cashfree.com https://api.cashfree.com https://api.razorpay.com https://vercel.live",
      "form-action 'self' https://payments.cashfree.com https://sandbox.cashfree.com https://api.cashfree.com",
      ...(isProd ? ["upgrade-insecure-requests"] : []),
    ].join('; ');

    const securityHeaders = [
      { key: 'Content-Security-Policy', value: cspDirectives },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(self), payment=(self "https://sdk.cashfree.com" "https://payments.cashfree.com" "https://sandbox.cashfree.com" "https://api.cashfree.com" "https://checkout.razorpay.com")' },
      ...(isProd
        ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' }]
        : []),
    ];

    return [
      ...['/admin/:path*', '/sales/:path*', '/order-confirmation/:path*', '/track-order/:path*', '/product-reviews/:path*', '/shop-form/:path*'].map(source => ({
        source,
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      })),
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
      // Google Customer Reviews runs only on a confirmed receipt. Do not expand
      // the site's global script policy or send receipt URLs as referrers.
      {
        source: '/order-confirmation/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: cspDirectives
            .replace("script-src 'self'", "script-src 'self' https://apis.google.com")
            .replace("connect-src 'self'", "connect-src 'self' https://apis.google.com")
            .replace("frame-src 'self'", "frame-src 'self' https://apis.google.com") },
          { key: 'Referrer-Policy', value: 'no-referrer' },
        ],
      },
      {
        source: '/assets/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/videos/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/:all*(svg|jpg|jpeg|png|webp|ico|woff|woff2)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;

