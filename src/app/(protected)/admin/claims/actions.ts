"use server";

import { createClient } from "@/lib/supabase/server";
import type { User } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";

async function requireAdmin(): Promise<
  | { user: User; supabase: Awaited<ReturnType<typeof createClient>> }
  | { user: null; message: string }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { user: null, message: "Not signed in." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "admin") {
    return { user: null, message: "Forbidden." };
  }

  return { user, supabase };
}

export async function approveClaim(claimId: string) {
  const ctx = await requireAdmin();
  if (!ctx.user) {
    return { ok: false as const, error: ctx.message };
  }

  const { error: rpcError } = await ctx.supabase.rpc(
    "approve_claim_and_deduct",
    {
      p_claim_id: claimId,
    },
  );

  if (rpcError) {
    return { ok: false as const, error: rpcError.message };
  }

  revalidatePath("/admin/claims");
  return { ok: true as const };
}

export async function rejectClaim(claimId: string) {
  const ctx = await requireAdmin();
  if (!ctx.user) {
    return { ok: false as const, error: ctx.message };
  }

  const { data: updated, error: updateError } = await ctx.supabase
    .from("claims")
    .update({
      status: "rejected",
      reviewed_by: ctx.user.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", claimId)
    .eq("status", "pending")
    .select("id");

  if (updateError) {
    return { ok: false as const, error: updateError.message };
  }

  if (!updated?.length) {
    return {
      ok: false as const,
      error: "Claim is not pending or could not be updated.",
    };
  }

  revalidatePath("/admin/claims");
  return { ok: true as const };
}
