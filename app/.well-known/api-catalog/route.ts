export function GET(): Response {
  return Response.json(
    {
      linkset: [
        {
          anchor: "https://www.devbcn.com/.well-known/api-catalog",
          item: [{ href: "https://www.devbcn.com/api/v1/conference", title: "DevBcn conference API v1" }],
        },
        {
          anchor: "https://www.devbcn.com/api/v1/conference",
          "service-desc": [{ href: "https://www.devbcn.com/openapi.json", type: "application/vnd.oai.openapi+json" }],
        },
      ],
    },
    { headers: { "Content-Type": 'application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"', "Access-Control-Allow-Origin": "*" } }
  );
}
