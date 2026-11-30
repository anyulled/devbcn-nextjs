import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { resolveScannerSessionSecret, SCANNER_COOKIE_NAME, verifyScannerSessionToken } from "@/lib/scanner/auth";

const SW_CLEANUP_QUERY_PARAM = "devbcn-sw-cleanup";

function buildLegacyRegisterSwScript(): string {
  return [
    "(function () {",
    "  async function cleanup() {",
    "    try {",
    "      var hadRegistrations = false;",
    "      var hadCaches = false;",
    "",
    '      if ("serviceWorker" in navigator) {',
    "        var registrations = await navigator.serviceWorker.getRegistrations();",
    "        hadRegistrations = registrations.length > 0;",
    "        await Promise.all(registrations.map(function (registration) {",
    "          return registration.unregister();",
    "        }));",
    "      }",
    "",
    '      if ("caches" in window) {',
    "        var cacheNames = await caches.keys();",
    "        hadCaches = cacheNames.length > 0;",
    "        await Promise.all(cacheNames.map(function (cacheName) {",
    "          return caches.delete(cacheName);",
    "        }));",
    "      }",
    "",
    "      if (hadRegistrations || hadCaches) {",
    "        var url = new URL(window.location.href);",
    '        if (url.searchParams.get("' + SW_CLEANUP_QUERY_PARAM + '") !== "1") {',
    '          url.searchParams.set("' + SW_CLEANUP_QUERY_PARAM + '", "1");',
    "          window.location.replace(url.toString());",
    "        }",
    "      }",
    "    } catch (error) {",
    '      console.error("[DevBcn] Legacy service worker cleanup failed:", error);',
    "    }",
    "  }",
    "",
    "  void cleanup();",
    "})();",
  ].join("\n");
}

function buildLegacyServiceWorkerScript(): string {
  return [
    'self.addEventListener("install", () => {',
    "  self.skipWaiting();",
    "});",
    "",
    'self.addEventListener("activate", (event) => {',
    "  event.waitUntil(",
    "    (async () => {",
    "      const cacheNames = await caches.keys();",
    "      await Promise.all(cacheNames.map((cacheName) => caches.delete(cacheName)));",
    "",
    "      await self.registration.unregister();",
    "",
    '      const clients = await self.clients.matchAll({ type: "window" });',
    "      clients.forEach((client) => client.navigate(client.url));",
    "    })()",
    "  );",
    "});",
  ].join("\n");
}

function buildLegacyManifest(): string {
  return JSON.stringify(
    {
      name: "DevBcn Conference",
      short_name: "DevBcn",
      description: "The biggest developer conference in Barcelona. Join hundreds of developers for cutting-edge talks, workshops, and networking.",
      start_url: ".",
      display: "standalone",
      background_color: "#ffffff",
      theme_color: "#000000",
      icons: [
        {
          src: "/favicon.ico",
          sizes: "64x64 32x32 24x24 16x16",
          type: "image/x-icon",
        },
        {
          src: "/assets/img/icons/logo192.png",
          sizes: "192x192",
          type: "image/png",
        },
        {
          src: "/assets/img/icons/logo512.png",
          sizes: "512x512",
          type: "image/png",
        },
        {
          src: "/assets/img/icons/maskable_icon_x192.png",
          sizes: "192x192",
          type: "image/png",
          purpose: "maskable",
        },
      ],
    },
    null,
    2
  );
}

async function updateSupabaseSession(request: NextRequest): Promise<NextResponse> {
  const response = NextResponse.next({
    request,
  });

  const supabase = createServerClient(process.env.NEXT_PUBLIC_STORAGE_SUPABASE_URL!, process.env.NEXT_PUBLIC_STORAGE_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          request.cookies.set(name, value);
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  await supabase.auth.getUser();

  return response;
}

async function handleScannerRoute(request: NextRequest, pathname: string): Promise<NextResponse> {
  if (pathname === "/api/scanner/auth") {
    return NextResponse.next();
  }

  const secret = resolveScannerSessionSecret();
  const sessionToken = request.cookies.get(SCANNER_COOKIE_NAME)?.value;
  const isAuthenticated = await verifyScannerSessionToken(sessionToken, secret);

  if (pathname.startsWith("/api/scanner/")) {
    if (!isAuthenticated) {
      return new NextResponse(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }
    return NextResponse.next();
  }

  if (pathname === "/scanner/login") {
    if (isAuthenticated) {
      return NextResponse.redirect(new URL("/scanner", request.url));
    }
    return NextResponse.next();
  }

  if (!isAuthenticated) {
    return NextResponse.redirect(new URL("/scanner/login", request.url));
  }

  return NextResponse.next();
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  if (pathname === "/scanner" || pathname.startsWith("/scanner/") || pathname.startsWith("/api/scanner/")) {
    return handleScannerRoute(request, pathname);
  }

  if (pathname.endsWith("/registerSW.js")) {
    return new NextResponse(buildLegacyRegisterSwScript(), {
      headers: {
        "Cache-Control": "no-cache, no-store, must-revalidate",
        "Clear-Site-Data": '"cache"',
        "Content-Type": "application/javascript; charset=utf-8",
      },
    });
  }

  if (pathname.endsWith("/service-worker.js")) {
    return new NextResponse(buildLegacyServiceWorkerScript(), {
      headers: {
        "Cache-Control": "no-cache, no-store, must-revalidate",
        "Content-Type": "application/javascript; charset=utf-8",
      },
    });
  }

  if (pathname.endsWith("/manifest.json")) {
    return new NextResponse(buildLegacyManifest(), {
      headers: {
        "Cache-Control": "no-cache, no-store, must-revalidate",
        "Content-Type": "application/manifest+json; charset=utf-8",
      },
    });
  }

  return updateSupabaseSession(request);
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/sponsor/:path*",
    "/auth/:path*",
    "/scanner",
    "/scanner/:path*",
    "/api/scanner/:path*",
    "/registerSW.js",
    "/service-worker.js",
    "/manifest.json",
  ],
};
