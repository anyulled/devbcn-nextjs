export function GET(): Response {
  return new Response(
    "User-agent: *\nAllow: /\nAllow: /api/conference\nAllow: /api/v1/conference\nDisallow: /api/\nDisallow: /_next/\n\nSitemap: https://www.devbcn.com/sitemap.xml\nschemamap: https://www.devbcn.com/schemamap.xml\n",
    { headers: { "Content-Type": "text/plain; charset=utf-8" } }
  );
}
