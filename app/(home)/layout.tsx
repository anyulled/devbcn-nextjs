import DynamicHeaderWrapper from "@/components/layout/DynamicHeaderWrapper";
import { CURRENT_EDITION } from "@/config/editions";
import { getStaticEditionNavigation } from "@/lib/server/navigation";
import { Suspense } from "react";
import { edition2027FontClasses } from "../2027/fonts";

export default function HomeLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const navigation = getStaticEditionNavigation(CURRENT_EDITION);

  return (
    <div className={`edition-2027 ${edition2027FontClasses}`}>
      <Suspense fallback={null}>
        <DynamicHeaderWrapper navigation={navigation} />
      </Suspense>
      {children}
    </div>
  );
}
