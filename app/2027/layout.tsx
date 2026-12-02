import DynamicHeaderWrapper from "@/components/layout/DynamicHeaderWrapper";
import { getStaticEditionNavigation } from "@/lib/server/navigation";
import { Bricolage_Grotesque, JetBrains_Mono } from "next/font/google";
import { Suspense } from "react";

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

export default function Layout({ children, modal }: Readonly<{ children: React.ReactNode; modal: React.ReactNode }>) {
  const navigation = getStaticEditionNavigation("2027");

  return (
    <div className={`edition-2027 ${display.variable} ${mono.variable}`}>
      <Suspense fallback={null}>
        <DynamicHeaderWrapper navigation={navigation} />
      </Suspense>
      {children}
      <Suspense fallback={null}>{modal}</Suspense>
    </div>
  );
}
