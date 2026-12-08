import "@/styles/vendor/bootstrap.min.css";
import "@/styles/main.scss";
import ArchivePage, { generateMetadata as generateArchiveMetadata } from "@/app/[year]/schedule/page";

export function generateMetadata() {
  return generateArchiveMetadata({ params: Promise.resolve({ year: "2027" }) });
}

export default function Page() {
  return ArchivePage({ params: Promise.resolve({ year: "2027" }) });
}
