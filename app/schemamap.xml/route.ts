export function GET(): Response {
  return new Response(
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:sf="http://schema.org/schemas/schemafeed/0.1"><url><loc>https://www.devbcn.com/feeds/conference.jsonl</loc><sf:contentType>structuredData/schema.org</sf:contentType></url></urlset>',
    {
      headers: { "Content-Type": "application/xml; charset=utf-8" },
    }
  );
}
