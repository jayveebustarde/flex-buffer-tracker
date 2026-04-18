"use client";

import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

const BUCKET = "invoices";

const CATEGORIES = [
  { value: "", label: "Select a category" },
  { value: "travel", label: "Travel" },
  { value: "meals", label: "Meals" },
  { value: "supplies", label: "Supplies" },
  { value: "software", label: "Software" },
  { value: "other", label: "Other" },
] as const;

const MAX_FILE_BYTES = 10 * 1024 * 1024;

function safeFileName(name: string) {
  const base = name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
  return base || "receipt";
}

function dollarsToCents(raw: string): number | null {
  const n = Number.parseFloat(raw.replace(/,/g, "").trim());
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100);
}

type FieldErrors = {
  amount?: string;
  category?: string;
  file?: string;
  root?: string;
};

export function ClaimForm({ consultantId }: { consultantId: string }) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  function validate(): boolean {
    const next: FieldErrors = {};

    const cents = dollarsToCents(amount);
    if (!amount.trim()) {
      next.amount = "Enter an amount.";
    } else if (cents == null) {
      next.amount = "Enter a valid amount greater than zero.";
    }

    if (!category) {
      next.category = "Choose a category.";
    }

    if (!file) {
      next.file = "Attach an invoice or receipt.";
    } else if (file.size > MAX_FILE_BYTES) {
      next.file = "File must be 10 MB or smaller.";
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    const cents = dollarsToCents(amount)!;
    setSubmitting(true);
    setErrors({});

    const supabase = createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      setErrors({ root: "You are not signed in. Refresh and try again." });
      setSubmitting(false);
      return;
    }

    const objectPath = `${user.id}/${crypto.randomUUID()}-${safeFileName(file!.name)}`;

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(objectPath, file!, {
        cacheControl: "3600",
        upsert: false,
        contentType: file!.type || "application/octet-stream",
      });

    if (uploadError) {
      setErrors({
        root:
          uploadError.message ||
          "Upload failed. Check that the storage bucket exists and policies are applied.",
      });
      setSubmitting(false);
      return;
    }

    const { error: insertError } = await supabase.from("claims").insert({
      consultant_id: consultantId,
      amount_cents: cents,
      category,
      note: note.trim() || null,
      file_path: objectPath,
      status: "pending",
    });

    if (insertError) {
      await supabase.storage.from(BUCKET).remove([objectPath]);
      setErrors({
        root:
          insertError.message ||
          "Could not save the claim. Please try again.",
      });
      setSubmitting(false);
      return;
    }

    router.push("/claims");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
          New claim
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Submit an expense for review. Amounts are in dollars (USD).
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-5 max-w-lg">
        {errors.root && (
          <p
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
            role="alert"
          >
            {errors.root}
          </p>
        )}

        <div className="space-y-1.5">
          <label htmlFor="amount" className="text-sm font-medium text-zinc-800">
            Amount <span className="text-red-600">*</span>
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500">
              $
            </span>
            <input
              id="amount"
              name="amount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-invalid={!!errors.amount}
              className="w-full rounded-lg border border-zinc-200 bg-white py-2 pl-7 pr-3 text-sm text-zinc-900 shadow-sm outline-none ring-zinc-900/10 focus:border-zinc-400 focus:ring-2 focus:ring-zinc-900/10"
            />
          </div>
          {errors.amount && (
            <p className="text-sm text-red-600" role="alert">
              {errors.amount}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="category"
            className="text-sm font-medium text-zinc-800"
          >
            Category <span className="text-red-600">*</span>
          </label>
          <select
            id="category"
            name="category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-invalid={!!errors.category}
            className="w-full rounded-lg border border-zinc-200 bg-white py-2 px-3 text-sm text-zinc-900 shadow-sm outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-900/10"
          >
            {CATEGORIES.map((c) => (
              <option key={c.value || "empty"} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          {errors.category && (
            <p className="text-sm text-red-600" role="alert">
              {errors.category}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="note" className="text-sm font-medium text-zinc-800">
            Note
          </label>
          <textarea
            id="note"
            name="note"
            rows={4}
            placeholder="Optional details for reviewers"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full resize-y rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-900/10"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="file" className="text-sm font-medium text-zinc-800">
            Invoice or receipt <span className="text-red-600">*</span>
          </label>
          <input
            id="file"
            name="file"
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp,image/*,application/pdf"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            aria-invalid={!!errors.file}
            className="block w-full text-sm text-zinc-600 file:mr-3 file:rounded-md file:border-0 file:bg-zinc-100 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-zinc-900 hover:file:bg-zinc-200"
          />
          <p className="text-xs text-zinc-500">PDF or image, up to 10 MB.</p>
          {errors.file && (
            <p className="text-sm text-red-600" role="alert">
              {errors.file}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Submitting…" : "Submit claim"}
          </button>
          <Link
            href="/dashboard"
            className="text-sm font-medium text-zinc-600 hover:text-zinc-900"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
