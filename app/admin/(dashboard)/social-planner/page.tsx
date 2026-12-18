import { Suspense } from "react";

import { SocialPlannerShell } from "@/components/admin/social-planner/SocialPlannerShell";
import { CURRENT_EDITION } from "@/config/editions";
import { getSocialPlannerSnapshot } from "@/lib/social-planner/queries";
import { createClient } from "@/lib/supabase/server";
import "@/styles/admin-social-planner.scss";

export const maxDuration = 60;

async function SocialPlannerLoader() {
  const supabase = await createClient();
  const snapshot = await getSocialPlannerSnapshot(supabase, CURRENT_EDITION);
  return <SocialPlannerShell initialSnapshot={snapshot} />;
}

export default function SocialPlannerPage() {
  return (
    <Suspense fallback={<div className="social-planner-workspace" aria-busy="true" />}>
      <SocialPlannerLoader />
    </Suspense>
  );
}
