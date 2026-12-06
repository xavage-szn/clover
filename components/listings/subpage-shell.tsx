import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/** The frame around a feature page of an opportunity: a way back, the project name, and the feature. */
export function SubpageShell({
  listingId,
  projectTitle,
  title,
  description,
  children,
}: {
  listingId: string;
  projectTitle: string;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <Link
        href={`/listings/${listingId}`}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        <span className="max-w-[16rem] truncate">{projectTitle}</span>
      </Link>
      <header className="mt-4">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </header>
      <div className="mt-6 space-y-6">{children}</div>
    </div>
  );
}
