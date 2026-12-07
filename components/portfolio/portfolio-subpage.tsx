import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/** The frame around a portfolio feature page: a way back to the portfolio, the title, and the content. */
export function PortfolioSubpage({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <Link
        href="/portfolio"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Portfolio
      </Link>
      <header className="mt-4">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </header>
      <div className="mt-6 space-y-8">{children}</div>
    </div>
  );
}
