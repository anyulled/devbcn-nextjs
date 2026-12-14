export function GET(): Response {
  return new Response(
    [
      "# About DevBcn",
      "",
      "Use these pages for information about the organizers, community standards and privacy.",
      "",
      "- [About us](https://www.devbcn.com/about-us)",
      "- [Code of conduct](https://www.devbcn.com/code-of-conduct)",
      "- [Privacy policy](https://www.devbcn.com/privacy)",
      "",
    ].join("\n"),
    { headers: { "Content-Type": "text/plain; charset=utf-8" } }
  );
}
