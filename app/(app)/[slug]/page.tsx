import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Reveal } from "@/components/landing/reveal";
import { SiteFooter } from "@/components/layout/site-footer";
import { Button } from "@/components/ui/button";
import { SITE_PAGES, getSitePage } from "@/lib/site-pages";

export function generateStaticParams() {
  return SITE_PAGES.map((page) => ({ slug: page.slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const page = getSitePage(params.slug);
  return page ? { title: page.title, description: page.intro } : {};
}

export default function SitePageRoute({ params }: { params: { slug: string } }) {
  const page = getSitePage(params.slug);
  if (!page) notFound();

  return (
    <div className="min-h-dvh">
      <main className="mx-auto w-full max-w-4xl px-4 pt-10 sm:px-6 lg:pt-16">
        <Reveal>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-700">
            {page.eyebrow}
          </p>
          <h1 className="mt-4 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
            {page.title}
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground">{page.intro}</p>
        </Reveal>

        <div className="mt-14 space-y-12">
          {page.sections.map((section, index) => (
            <Reveal key={section.heading} delay={index * 60}>
              <section className="grid gap-4 border-t border-black/10 pt-8 md:grid-cols-[14rem_1fr] md:gap-10">
                <h2 className="text-sm font-semibold uppercase tracking-widest">{section.heading}</h2>
                <div className="space-y-4 text-[15px] leading-relaxed text-muted-foreground">
                  {section.body?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                  {section.list ? (
                    <ul className="space-y-3">
                      {section.list.map((item) => (
                        <li key={item} className="flex gap-3">
                          <span className="mt-2 size-1.5 shrink-0 rounded-full bg-emerald-600" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </section>
            </Reveal>
          ))}
        </div>

        {page.cta ? (
          <Reveal className="mt-14">
            <Button asChild size="lg">
              <Link href={page.cta.href}>
                {page.cta.label} <ArrowRight />
              </Link>
            </Button>
          </Reveal>
        ) : null}
      </main>

      <SiteFooter />
    </div>
  );
}
