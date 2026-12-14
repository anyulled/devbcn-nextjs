export function GET(): Response {
  return Response.json(
    {
      $schema: "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
      name: "com.devbcn/conference",
      version: "1.0.0",
      description: "Public DevBcn conference information.",
      title: "DevBcn conference",
      websiteUrl: "https://www.devbcn.com",
      remotes: [{ type: "streamable-http", url: "https://www.devbcn.com/mcp" }],
    },
    { headers: { "Access-Control-Allow-Origin": "*", "Content-Type": "application/mcp-server-card+json" } }
  );
}
