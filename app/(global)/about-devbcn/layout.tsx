import { Bricolage_Grotesque, JetBrains_Mono } from "next/font/google";

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["wdth", "opsz"],
  variable: "--display-2027",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "600"],
  variable: "--mono-2027",
  display: "swap",
  preload: false,
});

export default function AboutDevbcnLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className={`edition-2027 about-devbcn ${display.variable} ${mono.variable}`}>{children}</div>;
}
