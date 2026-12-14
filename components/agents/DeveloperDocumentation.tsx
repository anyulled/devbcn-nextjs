import Link from "next/link";

export default function DeveloperDocumentation() {
  return (
    <div className="blog-deatils-content heading2">
      <h2>Public conference information</h2>
      <p>
        DevBcn provides read-only information about conference editions, tickets, speakers, talks and sponsors. These interfaces are currently public and do not
        require an API key. They do not sell tickets or modify conference data. Read the <a href="/auth.md">authentication guidance</a> for details.
      </p>
      <h3>Conference API v1</h3>
      <p>
        Send a GET request to <code>/api/v1/conference</code>. Set <code>section</code> to <code>event</code>, <code>tickets</code>, <code>speakers</code>,{" "}
        <code>talks</code> or <code>sponsors</code>, and optionally set <code>year</code> to an available edition. The default is the current edition.
      </p>
      <p>
        For example,{" "}
        <Link href="/api/v1/conference?section=event&year=2027" prefetch={false}>
          request the 2027 event
        </Link>
        . The <a href="/openapi.json">OpenAPI description</a> lists the parameters and responses. The original <code>/api/conference</code> endpoint remains
        available.
      </p>
      <p>
        Speakers and talks that have not been announced are returned as unpublished. Current-edition data is eligible for refresh after 24 hours, and organizers
        can request an earlier refresh; archived editions are cached for longer. API responses set <code>Cache-Control: no-store</code>.
      </p>
      <p>Invalid requests and temporary data-source failures return problem details with an HTTP status, a code and a description.</p>
      <p>
        For speakers and talks, optional <code>limit</code> (1–100) and <code>offset</code> parameters return a page and a <code>pagination</code> object.
        Without either parameter, the full published list is returned. Since the programme can change, offsets may shift after an update.
      </p>
      <h3>Agent interfaces</h3>
      <ul>
        <li>
          <strong>MCP:</strong> connect to <code>/mcp</code> using Streamable HTTP. The{" "}
          <Link href="/mcp/server-card" prefetch={false}>
            server card
          </Link>{" "}
          describes the server.
        </li>
        <li>
          <strong>A2A:</strong> send JSON-RPC <code>message/send</code> requests to <code>/a2a</code>. The <a href="/.well-known/agent-card.json">agent card</a>{" "}
          describes the supported interaction.
        </li>
        <li>
          <strong>NLWeb:</strong> send a JSON POST to <code>/ask</code> with the question in <code>query.text</code>. Set <code>prefer.streaming</code> to true
          to request server-sent events.
        </li>
        <li>
          <strong>WebMCP:</strong> compatible browsers can discover the read-only conference information tool on the site.
        </li>
      </ul>
      <p>Questions are matched using keywords over public conference data; these interfaces do not use an external AI provider to generate answers.</p>
      <h3>Discovery and contact</h3>
      <p>
        Explore the{" "}
        <Link href="/.well-known/api-catalog" prefetch={false}>
          API catalog
        </Link>
        , <a href="/.well-known/ai-catalog.json">AI catalog</a> and <a href="/llms.txt">site index</a>. For questions,{" "}
        <a href="mailto:info@devbcn.com">contact the organizers</a>.
      </p>
    </div>
  );
}
