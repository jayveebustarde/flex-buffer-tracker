"use client";

import { approveClaim, rejectClaim } from "./actions";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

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

export type AdminClaimRow = {
  id: string;
  consultantName: string;
  amountCents: number;
  category: string;
  note: string | null;
  status: string;
  fileUrl: string | null;
};

export function AdminClaimsTable({ rows }: { rows: AdminClaimRow[] }) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function run(
    claimId: string,
    action: typeof approveClaim | typeof rejectClaim,
  ) {
    setError(null);
    setPending(claimId);
    startTransition(async () => {
      const result = await action(claimId);
      setPending(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      {error && (
        <p
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
          role="alert"
        >
          {error}
        </p>
      )}
      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm">
        <table className="w-full min-w-[56rem] text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-200 bg-zinc-50/80 text-xs font-medium uppercase tracking-wide text-zinc-500">
              <th className="px-4 py-3">Consultant</th>
              <th className="px-4 py-3">Amount</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Note</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">File</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {rows.map((row) => {
              const busy = isPending && pending === row.id;
              const canAct = row.status === "pending";
              return (
                <tr key={row.id} className="align-top">
                  <td className="px-4 py-3 font-medium text-zinc-900">
                    {row.consultantName}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-zinc-800">
                    ${(row.amountCents / 100).toFixed(2)}
                  </td>
                  <td className="px-4 py-3 capitalize text-zinc-800">
                    {row.category}
                  </td>
                  <td className="max-w-[14rem] px-4 py-3 text-zinc-600">
                    {row.note ? (
                      <span className="line-clamp-3">{row.note}</span>
                    ) : (
                      <span className="text-zinc-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={row.status} />
                  </td>
                  <td className="px-4 py-3">
                    {row.fileUrl ? (
                      <a
                        href={row.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-zinc-900 underline underline-offset-2 hover:text-zinc-700"
                      >
                        View file
                      </a>
                    ) : (
                      <span className="text-zinc-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        disabled={!canAct || busy}
                        onClick={() => run(row.id, approveClaim)}
                        className="inline-flex rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {busy ? "…" : "Approve"}
                      </button>
                      <button
                        type="button"
                        disabled={!canAct || busy}
                        onClick={() => run(row.id, rejectClaim)}
                        className="inline-flex rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
