export function GET(): Response {
  return new Response(
    [
      "# Authentication for public conference information",
      "",
      "The read-only conference API, MCP server, A2A agent and NLWeb endpoint are currently public. No account, API key or access token is required.",
      "",
      "The public interfaces provide only announced conference information and do not modify data. They do not provide access to the organizer's administrative or cache-management endpoints.",
      "",
      "See [developer documentation](https://www.devbcn.com/developers.md) for endpoints and request formats.",
      "",
    ].join("\n"),
    { headers: { "Content-Type": "text/markdown; charset=utf-8" } }
  );
}
