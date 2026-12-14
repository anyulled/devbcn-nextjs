import "@/styles/vendor/bootstrap.min.css";
import "@/styles/main.scss";
import ArchivePage, { generateMetadata as generateArchiveMetadata } from "@/app/[year]/schedule/page";

export async function generateMetadata() {
  const metadata = await generateArchiveMetadata({ params: Promise.resolve({ year: "2027" }) });
  return { ...metadata, alternates: { ...metadata.alternates, types: { "text/markdown": "/2027/schedule.md" } } };
}

export default function Page() {
  return ArchivePage({ params: Promise.resolve({ year: "2027" }) });
}
