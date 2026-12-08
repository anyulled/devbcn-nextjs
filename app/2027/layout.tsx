import "@/styles/home-2027-entry.scss";
import DynamicHeaderWrapper from "@/components/layout/DynamicHeaderWrapper";
import { getStaticEditionNavigation } from "@/lib/server/navigation";
import { Suspense } from "react";

export default function Layout({ children, modal }: Readonly<{ children: React.ReactNode; modal: React.ReactNode }>) {
  const navigation = getStaticEditionNavigation("2027");

  return (
    <div className="edition-2027">
      <Suspense fallback={null}>
        <DynamicHeaderWrapper navigation={navigation} />
      </Suspense>
      {children}
      <Suspense fallback={null}>{modal}</Suspense>
    </div>
  );
}
