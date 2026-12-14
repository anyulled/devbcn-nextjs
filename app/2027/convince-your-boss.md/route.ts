export function GET(): Response {
  return new Response(
    "# Convince Your Boss — DevBcn 2027\n\nUse the [interactive letter template](https://www.devbcn.com/2027/convince-your-boss) to prepare a request for your employer to support your attendance. The template describes networking, training, career growth and breakout sessions as reasons to attend.\n\n[View ticket prices](https://www.devbcn.com/2027/pricing-plan) and the [conference overview](https://www.devbcn.com/2027).\n",
    { headers: { "Content-Type": "text/markdown; charset=utf-8" } }
  );
}
