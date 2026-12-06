import { Quote } from "lucide-react";

const TESTIMONIALS = [
  {
    quote:
      "I used to chase investors one by one. On Clover I list once and negotiate terms with people who actually want to back my farm.",
    name: "Ada Okafor",
    role: "Farmer · Kaduna",
    initials: "AO",
  },
  {
    quote:
      "Being able to counter an offer with a message changes everything. I can agree on terms I'm comfortable with before committing capital.",
    name: "Tunde Adeyemi",
    role: "Investor · Lagos",
    initials: "TA",
  },
  {
    quote:
      "When I rejected an offer the funds went straight back to my available balance. That control is why I trust the platform.",
    name: "Ngozi Eze",
    role: "Investor · Abuja",
    initials: "NE",
  },
  {
    quote:
      "My poultry expansion was funded in weeks, and every change to the terms was written down in the same thread.",
    name: "Bola Adewale",
    role: "Farmer · Ibadan",
    initials: "BA",
  },
  {
    quote:
      "I like seeing the farmer's ask as a starting point. I changed the equity and duration and we met in the middle.",
    name: "Chidi Nwosu",
    role: "Investor · Port Harcourt",
    initials: "CN",
  },
  {
    quote:
      "Escrow means I never wonder where my money is while we talk. It only moves when we both say yes.",
    name: "Halima Yusuf",
    role: "Investor · Kano",
    initials: "HY",
  },
];

function Testimonial({ item }: { item: (typeof TESTIMONIALS)[number] }) {
  return (
    <figure className="flex w-[22rem] shrink-0 flex-col border-l border-black/15 pl-8 pr-4 sm:w-[26rem]">
      <Quote className="size-6 text-emerald-700" />
      <blockquote className="mt-5 flex-1 text-sm leading-relaxed">“{item.quote}”</blockquote>
      <figcaption className="mt-6 flex items-center gap-3">
        <span className="flex size-9 items-center justify-center rounded-full bg-black text-xs font-semibold text-white">
          {item.initials}
        </span>
        <div>
          <p className="text-sm font-semibold">{item.name}</p>
          <p className="text-xs text-muted-foreground">{item.role}</p>
        </div>
      </figcaption>
    </figure>
  );
}

/**
 * Endless marquee that scrolls to the left. The list is rendered twice and the
 * track slides by exactly half its width, so the loop never visibly jumps.
 */
export function TestimonialMarquee() {
  return (
    <div className="marquee-viewport group overflow-hidden motion-reduce:overflow-x-auto">
      <div className="marquee-track flex w-max group-hover:[animation-play-state:paused]">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex shrink-0 gap-8 pr-8" aria-hidden={copy === 1}>
            {TESTIMONIALS.map((item) => (
              <Testimonial key={`${copy}-${item.name}`} item={item} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
