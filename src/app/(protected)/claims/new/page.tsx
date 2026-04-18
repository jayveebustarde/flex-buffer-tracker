import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { ClaimForm } from "./claim-form";

export default async function NewClaimPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "consultant") {
    redirect("/dashboard");
  }

  const { data: consultant } = await supabase
    .from("consultants")
    .select("id")
    .eq("profile_id", user.id)
    .maybeSingle();

  if (!consultant) {
    redirect("/dashboard");
  }

  return <ClaimForm consultantId={consultant.id} />;
}
