import { getArchivedEditions, getEditionConfig } from "@/config/editions";
import ConvinceYourBossForm from "@/components/sections/convince-your-boss/ConvinceYourBossForm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

interface PageProps {
  params: Promise<{
    year: string;
  }>;
}

// The current edition has a dedicated convince-your-boss route, so only archived editions are pre-rendered here.
export async function generateStaticParams() {
  const years = getArchivedEditions();
  return years.map((year) => ({ year }));
}

export async function generateMetadata({ params }: Readonly<PageProps>): Promise<Metadata> {
  const { year } = await params;
  try {
    getEditionConfig(year);
    return {
      title: `Convince Your Boss - DevBcn ${year}`,
      alternates: { types: { "text/markdown": `https://www.devbcn.com/${year}/convince-your-boss.md` } },
      description: `Generate a letter to help you request approval to attend DevBcn ${year}.`,
    };
  } catch {
    return {
      title: "Not Found",
    };
  }
}

export default async function Page({ params }: Readonly<PageProps>) {
  const { year } = await params;

  try {
    const config = getEditionConfig(year);
    return (
      <main className="main-content">
        <ConvinceYourBossForm config={config} year={year} />
      </main>
    );
  } catch {
    notFound();
  }
}
