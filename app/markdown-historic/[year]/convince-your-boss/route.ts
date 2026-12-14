import { getArchivedEditions, isValidEditionYear } from "@/config/editions";

export async function GET(_request: Request, { params }: { params: Promise<{ year: string }> }): Promise<Response> {
  const { year } = await params;
  if (!isValidEditionYear(year) || !getArchivedEditions().includes(year)) return new Response("Not found", { status: 404 });
  return new Response(
    `# Convince Your Boss — DevBcn ${year}\n\nTickets are not currently available for this past edition.\n\n[Explore DevBcn ${year}](https://www.devbcn.com/${year}.md)\n`,
    { headers: { "Content-Type": "text/markdown; charset=utf-8" } }
  );
}
