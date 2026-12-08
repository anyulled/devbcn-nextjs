import { Bricolage_Grotesque, JetBrains_Mono } from "next/font/google";

export const display2027 = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["wdth", "opsz"],
  variable: "--display-2027",
  display: "swap",
  preload: false,
});

export const mono2027 = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "600"],
  variable: "--mono-2027",
  display: "swap",
  preload: false,
});

export const edition2027FontClasses = `${display2027.variable} ${mono2027.variable}`;
