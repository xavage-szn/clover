import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { ADMIN_SECTIONS } from "@/components/admin/admin-nav";
import { requireAdminPage } from "@/lib/admin/guard";

export const dynamic = "force-dynamic";

/** Every section of the console, each on its own page. */
export default async function AdminMorePage() {
  await requireAdminPage();
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">More</h1>
      <p className="mt-1 text-sm text-muted-foreground">Everything in the console, one page each.</p>
      <ul className="mt-5 divide-y divide-black/10 border-y border-black/10">
        {ADMIN_SECTIONS.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link href={href} className="flex items-center gap-4 py-4 transition-colors hover:bg-white/30">
              <Icon className="size-5 text-emerald-700" strokeWidth={1.8} />
              <span className="flex-1 text-sm font-medium">{label}</span>
              <ChevronRight className="size-4 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
