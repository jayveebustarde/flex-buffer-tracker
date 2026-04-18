import { createClient } from "@/lib/supabase/server";

export default async function ClaimsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: consultant } = await supabase
    .from("consultants")
    .select("id")
    .eq("profile_id", user!.id)
    .maybeSingle();

  let claims: {
    id: string;
    amount_cents: number;
    category: string;
    status: string;
    created_at: string;
  }[] | null = null;

  if (consultant) {
    const { data } = await supabase
      .from("claims")
      .select("id, amount_cents, category, status, created_at")
      .eq("consultant_id", consultant.id)
      .order("created_at", { ascending: false });
    claims = data;
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-zinc-900">My claims</h1>
      {!claims?.length ? (
        <p className="text-zinc-600">No claims yet.</p>
      ) : (
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
          {claims.map((c) => (
            <li
              key={c.id}
              className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 text-sm"
            >
              <span className="font-medium text-zinc-900">{c.category}</span>
              <span className="tabular-nums text-zinc-700">
                ${(c.amount_cents / 100).toFixed(2)}
              </span>
              <span className="text-zinc-500 capitalize">{c.status}</span>
              <span className="text-zinc-400 text-xs w-full">
                {new Date(c.created_at).toLocaleString()}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
