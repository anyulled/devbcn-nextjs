import "@/styles/vendor/bootstrap.min.css";
import "@/styles/main.scss";
import "@/styles/admin.scss";

export default function SponsorRootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
