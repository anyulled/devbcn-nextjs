import { CURRENT_EDITION } from "@/config/editions";
import { redirect } from "next/navigation";

export function GET(): never {
  redirect(`/${CURRENT_EDITION}/pricing-plan`);
}
