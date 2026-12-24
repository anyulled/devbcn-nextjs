import { describe, expect, it, jest } from "@jest/globals";
import type { NextRequest } from "next/server";

import { proxy } from "@/proxy";

const createRequest = (url: string, cookies: Array<{ name: string; value: string }> = []) =>
  ({
    nextUrl: new URL(url),
    url,
    headers: new Headers(),
    cookies: {
      getAll: () => cookies,
    },
  }) as unknown as NextRequest;

describe("middleware", () => {
  it("serves a cleanup script for legacy registerSW.js requests", async () => {
    const response = await proxy(createRequest("https://www.devbcn.com/registerSW.js"));
    const body = await response.text();

    expect(response.headers.get("content-type")).toBe("application/javascript; charset=utf-8");
    expect(response.headers.get("cache-control")).toBe("no-cache, no-store, must-revalidate");
    expect(body).toContain("devbcn-sw-cleanup");
    expect(body).toContain("Legacy service worker cleanup failed");
  });

  it("serves a legacy manifest for manifest.json requests", async () => {
    const response = await proxy(createRequest("https://www.devbcn.com/manifest.json"));
    const body = await response.text();
    const manifest = JSON.parse(body) as {
      background_color: string;
      display: string;
      icons: Array<{ purpose?: string; src: string; type: string }>;
      name: string;
      short_name: string;
      start_url: string;
      theme_color: string;
    };

    expect(response.headers.get("content-type")).toBe("application/manifest+json; charset=utf-8");
    expect(manifest.name).toBe("DevBcn Conference");
    expect(manifest.short_name).toBe("DevBcn");
    expect(manifest.start_url).toBe(".");
    expect(manifest.display).toBe("standalone");
    expect(manifest.background_color).toBe("#ffffff");
    expect(manifest.theme_color).toBe("#000000");
    expect(manifest.icons).toEqual([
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
        purpose: "maskable",
        src: "/assets/img/icons/maskable_icon_x192.png",
        sizes: "192x192",
        type: "image/png",
      },
    ]);
  });

  it("serves a self-removing worker for legacy service-worker.js requests", async () => {
    const response = await proxy(createRequest("https://www.devbcn.com/service-worker.js"));
    const body = await response.text();

    expect(response.headers.get("content-type")).toBe("application/javascript; charset=utf-8");
    expect(response.headers.get("cache-control")).toBe("no-cache, no-store, must-revalidate");
    expect(body).toContain("self.registration.unregister()");
    expect(body).toContain("caches.delete(cacheName)");
    expect(body).not.toContain('importScripts("/workbox-');
  });
});

describe("unknown top-level routes", () => {
  it("passes allowed top-level files through to Next.js", async () => {
    const request = createRequest("https://www.devbcn.com/llms.txt");
    const response = await proxy(request);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("returns 404 for unknown dotted bot probes at the edge", async () => {
    for (const path of ["/archive.tar.gz", "/sitemap_index.xml", "/products.json", "/apple-touch-icon.png"]) {
      const request = createRequest(`https://www.devbcn.com${path}`);
      const response = await proxy(request);
      expect(response.status).toBe(404);
    }
  });

  it("skips Supabase auth.getUser when no sb- auth cookie is present", async () => {
    const fetchSpy = jest.spyOn(globalThis, "fetch");
    const request = createRequest("https://www.devbcn.com/admin/login");
    const response = await proxy(request);
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("returns a real markdown 404 for an invalid edition path", async () => {
    const request = {
      nextUrl: new URL("https://www.devbcn.com/not-an-edition"),
      url: "https://www.devbcn.com/not-an-edition",
      headers: new Headers({ accept: "text/markdown" }),
    } as unknown as NextRequest;
    const response = await proxy(request);
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toContain("text/markdown");
    expect(await response.text()).toContain("# Page not found");
  });
});

describe("speaker and talk existence checks", () => {
  it("returns 404 when a lookup reports that a talk does not exist", async () => {
    const fetchSpy = jest.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(JSON.stringify({ ids: [] }), { status: 200 }));
    const request = {
      nextUrl: new URL("https://www.devbcn.com/2026/talks/missing"),
      url: "https://www.devbcn.com/2026/talks/missing",
      headers: new Headers({ accept: "text/markdown" }),
    } as unknown as NextRequest;
    const response = await proxy(request);
    expect(response.status).toBe(404);
    expect(await response.text()).toContain("# Page not found");
    fetchSpy.mockRestore();
  });

  it("allows an existing speaker without returning a 404", async () => {
    const fetchSpy = jest.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(JSON.stringify({ ids: ["present"] }), { status: 200 }));
    const request = {
      nextUrl: new URL("https://www.devbcn.com/2026/speakers/present"),
      url: "https://www.devbcn.com/2026/speakers/present",
      headers: new Headers(),
    } as unknown as NextRequest;
    const response = await proxy(request);
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
    fetchSpy.mockRestore();
  });

  it("does not report a missing page when the lookup fails", async () => {
    const fetchSpy = jest.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 503 }));
    const request = {
      nextUrl: new URL("https://www.devbcn.com/2026/speakers/example"),
      url: "https://www.devbcn.com/2026/speakers/example",
      headers: new Headers(),
    } as unknown as NextRequest;
    const response = await proxy(request);
    expect(response.status).toBe(503);
    fetchSpy.mockRestore();
  });
});
