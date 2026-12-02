import Home2027Content from "@/components/sections/home8/Home2027Content";
import Section2027 from "@/components/sections/home8/section2027";
import { buildHome2027Metadata } from "@/config/home/home2027";
import type { Metadata } from "next";

export const metadata: Metadata = buildHome2027Metadata("https://www.devbcn.com/2027");

export default function Page() {
  return (
    <main className="home-2027">
      <Section2027 />
      <Home2027Content />
    </main>
  );
}
