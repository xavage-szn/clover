"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton() {
  const router = useRouter();

  async function signOut() {
    await createClient().auth.signOut();
    router.push("/signin");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={() => void signOut()}
      className="group flex flex-col items-center gap-3 px-2 py-8 text-center text-sm font-medium text-red-600"
    >
      <LogOut className="size-8 transition-transform duration-300 group-hover:-translate-y-1" strokeWidth={1.6} />
      Sign out
    </button>
  );
}
