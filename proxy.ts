import { createServerClient } from "@supabase/ssr";
import { isValidEditionYear } from "@/config/editions/types";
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
  const hasSupabaseAuthCookie = request.cookies.getAll().some((cookie) => cookie.name.startsWith("sb-"));
  if (!hasSupabaseAuthCookie) {
    return NextResponse.next({ request });
  }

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

function notFoundResponse(request: NextRequest): NextResponse {
  const markdown = request.headers.get("accept")?.includes("text/markdown");
  const body = markdown
    ? "# Page not found\n\nThe requested page does not exist. See https://www.devbcn.com/sitemap.xml for available pages.\n"
    : '<!doctype html><html lang="en"><head><title>Page not found | DevBcn</title><meta name="robots" content="noindex"></head><body><main><h1>Page not found</h1><p>The requested page does not exist.</p><a href="/">Go to the DevBcn homepage</a></main></body></html>';
  return new NextResponse(body, {
    status: 404,
    headers: {
      "Content-Type": markdown ? "text/markdown; charset=utf-8" : "text/html; charset=utf-8",
      Vary: "Accept",
      "X-Robots-Tag": "noindex",
      "Cache-Control": "no-store",
    },
  });
}

const ALLOWED_ROOT_FILES = new Set([
  "robots.txt",
  "sitemap.xml",
  "schemamap.xml",
  "openapi.json",
  "favicon.ico",
  "manifest.json",
  "manifest.webmanifest",
  "llms.txt",
  "logo192.png",
  "logo512.png",
  "maskable_icon_x192.png",
  "sw.js",
  "registerSW.js",
  "service-worker.js",
]);

function isAllowedRootFile(segment: string): boolean {
  if (ALLOWED_ROOT_FILES.has(segment) || segment.endsWith(".md")) {
    return true;
  }
  return /^(workbox|swe-worker)-[A-Za-z0-9_-]+\.js$/.test(segment);
}

function handleTopLevelRoute(request: NextRequest, pathname: string): NextResponse | null {
  const segments = pathname.slice(1).split("/");
  const dot = segments[0].indexOf(".", 1);
  if (segments.length === 1 && dot > 0 && dot < segments[0].length - 1) {
    return isAllowedRootFile(segments[0]) ? NextResponse.next() : notFoundResponse(request);
  }

  if (/^\/[^/.]+\/?$/.test(pathname)) {
    const segment = pathname.split("/")[1];
    const publicPages = new Set([
      "about-devbcn",
      "about-us",
      "code-of-conduct",
      "contact-us",
      "conditions",
      "developers",
      "kcd",
      "sw-reset",
      "pricing",
      "privacy",
      "mcp",
      "a2a",
      "ask",
    ]);
    if (isValidEditionYear(segment) || publicPages.has(segment)) return NextResponse.next();
    if (segment !== "admin" && segment !== "sponsor" && segment !== "auth") {
      return notFoundResponse(request);
    }
  }
  return null;
}

function isAllowedContentHost(hostname: string): boolean {
  return hostname === "www.devbcn.com" || hostname === "devbcn.com" || hostname === "localhost" || hostname === "127.0.0.1" || hostname.endsWith(".vercel.app");
}

async function checkContentRoute(request: NextRequest, pathname: string): Promise<NextResponse | null> {
  const match = /^\/(\d{4})\/(speakers|talks)\/([^/]+)\/?$/.exec(pathname);
  if (!match) return null;
  if (match[3].endsWith(".md")) return NextResponse.next();
  if (!isValidEditionYear(match[1])) return notFoundResponse(request);
  const origin = new URL(request.url);
  if (!isAllowedContentHost(origin.hostname)) return new NextResponse("Invalid host", { status: 400 });
  const lookup = new URL("/api/content-index", origin);
  try {
    lookup.searchParams.set("year", match[1]);
    lookup.searchParams.set("kind", match[2]);
    const id = decodeURIComponent(match[3]);
    const response = await fetch(lookup, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) return new NextResponse("Conference information temporarily unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
    const body = (await response.json()) as { ids?: unknown };
    if (!Array.isArray(body.ids) || !body.ids.every((entry: unknown) => typeof entry === "string")) {
      return new NextResponse("Conference information temporarily unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    return body.ids.includes(id) ? NextResponse.next() : notFoundResponse(request);
  } catch (error) {
    console.error("Conference content check failed", error);
    return new NextResponse("Conference information temporarily unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

function handleBotHome(request: NextRequest): NextResponse {
  const accept = request.headers.get("accept") ?? "";
  if (!accept.includes("text/html") && accept.includes("*/*")) {
    return NextResponse.redirect(new URL("/index.md", request.url), {
      status: 307,
      headers: { "Cache-Control": "private, no-store", Vary: "Accept, User-Agent" },
    });
  }
  return NextResponse.next();
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  if (pathname === "/") return handleBotHome(request);

  const contentResponse = await checkContentRoute(request, pathname);
  if (contentResponse) return contentResponse;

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

  const topLevelResponse = handleTopLevelRoute(request, pathname);
  if (topLevelResponse) return topLevelResponse;
  return updateSupabaseSession(request);
}

export const config = {
  matcher: [
    "/:year/speakers/:id",
    "/:year/talks/:id",
    {
      source: "/",
      has: [
        { type: "header", key: "user-agent", value: ".*(Claude-User|Perplexity-User|ChatGPT-User).*" },
        { type: "header", key: "accept", value: ".*[*]/[*].*" },
      ],
    },
    "/((?!2023$|2024$|2025$|2026$|2027$|about-devbcn$|about-us$|code-of-conduct$|contact-us$|conditions$|developers$|kcd$|sw-reset$|pricing$|privacy$|mcp$|a2a$|ask$|admin$|sponsor$|auth$|scanner$)[^/.]+)",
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
