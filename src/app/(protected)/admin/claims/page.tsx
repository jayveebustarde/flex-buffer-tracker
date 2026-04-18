import { createClient } from "@/lib/supabase/server";
import { AdminClaimsTable, type AdminClaimRow } from "./admin-claims-table";

const BUCKET = "invoices";

function first<T>(value: T | T[] | null | undefined): T | undefined {
  if (value == null) return undefined;
  return Array.isArray(value) ? value[0] : value;
}

type ProfileEmbed = { full_name: string | null } | null;
type ConsultantEmbed = {
  display_name: string | null;
  profiles: ProfileEmbed | ProfileEmbed[] | null;
} | null;

type ClaimQueryRow = {
  id: string;
  amount_cents: number;
  category: string;
  note: string | null;
  file_path: string | null;
  status: string;
  consultants: ConsultantEmbed | ConsultantEmbed[] | null;
};

export default async function AdminClaimsPage() {
  const supabase = await createClient();

  const { data: claims, error } = await supabase
    .from("claims")
    .select(
      `
      id,
      amount_cents,
      category,
      note,
      file_path,
      status,
      consultants!claims_consultant_id_fkey (
        display_name,
        profiles ( full_name )
      )
    `,
    )
    .order("created_at", { ascending: false });

  if (error) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-zinc-900">All claims</h1>
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          Could not load claims: {error.message}
        </p>
      </div>
    );
  }

  const claimRows = (claims ?? []) as ClaimQueryRow[];

  const rows: AdminClaimRow[] = await Promise.all(
    claimRows.map(async (c) => {
      const consultant = first(c.consultants);
      const profile = first(consultant?.profiles ?? null);
      const display = consultant?.display_name?.trim();
      const full = profile?.full_name?.trim();
      const consultantName = display || full || "Unknown consultant";

      let fileUrl: string | null = null;
      if (c.file_path) {
        const { data: signed } = await supabase.storage
          .from(BUCKET)
          .createSignedUrl(c.file_path, 3600);
        fileUrl = signed?.signedUrl ?? null;
      }

      return {
        id: c.id,
        consultantName,
        amountCents: c.amount_cents,
        category: c.category,
        note: c.note,
        status: c.status,
        fileUrl,
      };
    }),
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
          All claims
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Review submitted expenses. Approving deducts the amount from the
          consultant&apos;s current balance.
        </p>
      </div>

      {!rows.length ? (
        <p className="text-zinc-600">No claims yet.</p>
      ) : (
        <AdminClaimsTable rows={rows} />
      )}
    </div>
  );
}
