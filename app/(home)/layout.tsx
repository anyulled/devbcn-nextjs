import "@/styles/home-2027-entry.scss";
import DynamicHeaderWrapper from "@/components/layout/DynamicHeaderWrapper";
import { CURRENT_EDITION } from "@/config/editions";
import { getStaticEditionNavigation } from "@/lib/server/navigation";
import { Suspense } from "react";

export default function HomeLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const navigation = getStaticEditionNavigation(CURRENT_EDITION);

  return (
    <div className="edition-2027">
      <Suspense fallback={null}>
        <DynamicHeaderWrapper navigation={navigation} />
      </Suspense>
      {children}
    </div>
  );
}
