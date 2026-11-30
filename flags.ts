import { vercelAdapter } from "@flags-sdk/vercel";
import { flag } from "flags/next";

export const devbcnTicketEdition = flag<string>({
  key: "devbcn-ticket-edition",
  description: "Active DevBcn ticket edition",
  defaultValue: "2025",
  options: [
    { value: "2025", label: "devbcn-2025" },
    { value: "2027", label: "devbcn-2027" },
  ],
  adapter: vercelAdapter,
});
