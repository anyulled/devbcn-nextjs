import { vercelAdapter } from "@flags-sdk/vercel";
import { flag } from "flags/next";

export const devbcnTicketEdition = flag<"devbcn-2025" | "devbcn-2027">({
  key: "devbcn-ticket-edition",
  description: "Active DevBcn ticket edition",
  defaultValue: "devbcn-2025",
  options: [
    { value: "devbcn-2025", label: "2025" },
    { value: "devbcn-2027", label: "2027" },
  ],
  adapter: vercelAdapter,
});
