import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { redirect } from "next/navigation";

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    pending: "bg-amber-50 text-amber-900 ring-amber-200/80",
    approved: "bg-emerald-50 text-emerald-900 ring-emerald-200/80",
    rejected: "bg-red-50 text-red-900 ring-red-200/80",
  };
  const className =
    map[status] ?? "bg-zinc-100 text-zinc-800 ring-zinc-200";
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium capitalize ring-1 ring-inset ${className}`}
    >
      {status}
    </span>
  );
}

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: profile }, { data: consultant }] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name, role")
      .eq("id", user.id)
      .single(),
    supabase
      .from("consultants")
      .select("id, display_name, balances(current_balance_cents)")
      .eq("profile_id", user.id)
      .maybeSingle(),
  ]);

  const displayName =
    consultant?.display_name?.trim() ||
    profile?.full_name?.trim() ||
    "there";

  const balanceRow = consultant?.balances;
  let balanceCents: number | undefined;
  if (Array.isArray(balanceRow)) {
    balanceCents = balanceRow[0]?.current_balance_cents;
  } else if (
    balanceRow &&
    typeof balanceRow === "object" &&
    "current_balance_cents" in balanceRow
  ) {
    balanceCents = (balanceRow as { current_balance_cents: number })
      .current_balance_cents;
  }

  const balanceDisplay =
    balanceCents != null ? (balanceCents / 100).toFixed(2) : "—";

  const { data: recentClaims } = consultant
    ? await supabase
        .from("claims")
        .select("id, amount_cents, category, status, created_at")
        .eq("consultant_id", consultant.id)
        .order("created_at", { ascending: false })
        .limit(8)
    : { data: null };

  const isConsultant = profile?.role === "consultant";

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
          Hi, {displayName}
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          {isConsultant ? "Consultant" : "Admin"} dashboard
        </p>
      </div>

      <section className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h2 className="text-sm font-medium text-zinc-500">Current balance</h2>
        <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-zinc-900">
          ${balanceDisplay}
        </p>
        {isConsultant && (
          <Link
            href="/claims/new"
            className="mt-5 inline-flex rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800"
          >
            Submit a new claim
          </Link>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-sm font-medium text-zinc-900">Recent claims</h2>
          {isConsultant && (
            <Link
              href="/claims"
              className="text-sm font-medium text-zinc-600 hover:text-zinc-900"
            >
              View all
            </Link>
          )}
        </div>

        {!consultant ? (
          <p className="rounded-lg border border-dashed border-zinc-200 bg-zinc-50/80 px-4 py-8 text-center text-sm text-zinc-500">
            No consultant profile linked to this account.
          </p>
        ) : !recentClaims?.length ? (
          <p className="rounded-lg border border-zinc-200 bg-white px-4 py-8 text-center text-sm text-zinc-500">
            No claims yet.
            {isConsultant && (
              <>
                {" "}
                <Link
                  href="/claims/new"
                  className="font-medium text-zinc-900 underline underline-offset-2"
                >
                  Submit your first claim
                </Link>
                .
              </>
            )}
          </p>
        ) : (
          <ul className="divide-y divide-zinc-100 overflow-hidden rounded-xl border border-zinc-200 bg-white">
            {recentClaims.map((c) => (
              <li
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-zinc-900">{c.category}</p>
                  <p className="text-xs text-zinc-400">
                    {new Date(c.created_at).toLocaleString(undefined, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="tabular-nums font-medium text-zinc-800">
                    ${(c.amount_cents / 100).toFixed(2)}
                  </span>
                  <StatusBadge status={c.status} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
