import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { redirect } from "next/navigation";

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .single();

  return (
    <div className="min-h-full flex flex-col bg-zinc-50">
      <header className="border-b border-zinc-200 bg-white px-4 py-3 flex items-center justify-between gap-4">
        <span className="font-medium text-zinc-900">Flex / buffer tracker</span>
        <nav className="flex items-center gap-4 text-sm text-zinc-600">
          <Link className="hover:text-zinc-900" href="/dashboard">
            Dashboard
          </Link>
          <Link className="hover:text-zinc-900" href="/claims">
            My claims
          </Link>
          {profile?.role === "admin" && (
            <Link className="hover:text-zinc-900" href="/admin/claims">
              Admin
            </Link>
          )}
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="text-zinc-500 hover:text-zinc-900"
            >
              Sign out
            </button>
          </form>
        </nav>
      </header>
      <main className="flex-1 p-6 max-w-3xl w-full mx-auto">{children}</main>
    </div>
  );
}
