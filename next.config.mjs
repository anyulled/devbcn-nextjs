import withPWAInit from "@ducanh2912/next-pwa";

/** @type {import('next').NextConfig} */
const nextConfig = {
  cacheComponents: true,
  outputFileTracingIncludes: {
    "/api/cron/social-planner": ["./public/assets/img/all-images/venue/wtc.webp", "./public/assets/img/logo/logo.png"],
    "/admin/social-planner": ["./public/assets/img/all-images/venue/wtc.webp", "./public/assets/img/logo/logo.png"],
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/", destination: "/index.md", has: [{ type: "header", key: "accept", value: "(.*)text/markdown(.*)" }] },
        { source: "/:year/speakers.md", destination: "/markdown/:year/speakers" },
        { source: "/:year/talks.md", destination: "/markdown/:year/talks" },
        { source: "/:year/schedule.md", destination: "/markdown/:year/schedule" },
        { source: "/:year/pricing-plan.md", destination: "/markdown-pricing/:year" },
        { source: "/:year/job-offers.md", destination: "/markdown-jobs/:year" },
        { source: "/:year/job-offers/:company.md", destination: "/markdown-jobs/:year/:company" },
        { source: "/:year/speakers/:id.md", destination: "/markdown/:year/speakers/:id" },
        { source: "/:year/talks/:id.md", destination: "/markdown/:year/talks/:id" },
        { source: "/:year/tags/:tag.md", destination: "/markdown-tags/:year/:tag" },
      ],
      afterFiles: [
        { source: "/:year/diversity.md", destination: "/markdown-historic/:year/diversity" },
        { source: "/:year/travel.md", destination: "/markdown-historic/:year/travel" },
        { source: "/:year/cfp.md", destination: "/markdown-historic/:year/cfp" },
        { source: "/:year/sponsorship.md", destination: "/markdown-historic/:year/sponsorship" },
        { source: "/:year/convince-your-boss.md", destination: "/markdown-historic/:year/convince-your-boss" },
      ],
    };
  },
  async headers() {
    return [
      {
        source: "/",
        headers: [
          { key: "Vary", value: "Accept" },
          { key: "Link", value: '</sitemap.xml>; rel="sitemap", </index.md>; rel="alternate"; type="text/markdown"' },
        ],
      },
    ];
  },
  images: {
    dangerouslyAllowSVG: true,
    contentDispositionType: "inline",
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    unoptimized: false,
    qualities: [75, 85],
    minimumCacheTTL: 2678400,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "sessionize.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "cdn.sessionize.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "cache.sessionize.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "devbcn-nextjs.vercel.app",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "avatars.githubusercontent.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "www.devbcn.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "fukvfjejcwkjuxahpbxx.supabase.co",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "live.staticflickr.com",
        pathname: "/65535/**",
      },
      {
        protocol: "https",
        hostname: "i.ytimg.com",
        pathname: "/vi/**",
      },
    ],
  },
  turbopack: {},
  experimental: {
    inlineCss: true,
  },
  transpilePackages: ["swiper", "ssr-window", "dom7"],
};

const withPWA = withPWAInit({
  dest: "public",
  register: true,
  skipWaiting: true,
  disable: process.env.NODE_ENV === "development",
  cacheOnFrontendNav: false,
  workboxOptions: {
    cleanupOutdatedCaches: true,
    runtimeCaching: [
      {
        urlPattern: ({ url }) => url.pathname === "/scanner" || url.pathname.startsWith("/scanner/") || url.pathname.startsWith("/api/scanner/"),
        handler: "NetworkOnly",
      },
      {
        urlPattern: ({ request }) => request.mode === "navigate",
        handler: "NetworkFirst",
        options: {
          cacheName: "workbox-pages-cache",
          expiration: {
            maxEntries: 32,
            maxAgeSeconds: 24 * 60 * 60,
          },
          networkTimeoutSeconds: 10,
        },
      },
      {
        urlPattern: /\/_next\/image\?url=.*/i,
        handler: "CacheFirst",
        options: {
          cacheName: "workbox-next-image-cache",
          expiration: {
            maxEntries: 128,
            maxAgeSeconds: 7 * 24 * 60 * 60,
          },
        },
      },
      {
        urlPattern: /^https:\/\/sessionize\.com\/.*/i,
        handler: "CacheFirst",
        options: {
          cacheName: "workbox-sessionize-images",
          expiration: {
            maxEntries: 64,
            maxAgeSeconds: 30 * 24 * 60 * 60,
          },
        },
      },
      {
        urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp)$/i,
        handler: "CacheFirst",
        options: {
          cacheName: "workbox-static-images",
          expiration: {
            maxEntries: 64,
            maxAgeSeconds: 7 * 24 * 60 * 60,
          },
        },
      },
    ],
  },
});

export default withPWA(nextConfig);
