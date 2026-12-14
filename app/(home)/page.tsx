import { buildHome2027Metadata } from "@/config/home/home2027";
import type { Metadata } from "next";

export { default } from "../2027/page";

export const metadata: Metadata = {
  ...buildHome2027Metadata("https://www.devbcn.com"),
  alternates: { canonical: "https://www.devbcn.com", types: { "text/markdown": "/index.md" } },
};
