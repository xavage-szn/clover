"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

type Sender = "investor" | "farmer";

const PEOPLE: Record<Sender, { name: string; initials: string; avatar: string }> = {
  investor: { name: "Tunde · Investor", initials: "TA", avatar: "bg-black text-white" },
  farmer: { name: "Ada · Farmer", initials: "AO", avatar: "bg-emerald-200 text-emerald-950" },
};

const SCRIPT: { from: Sender; text: string }[] = [
  { from: "investor", text: "Hi Ada, I like your maize expansion in Kaduna. Can I back it with ₦450,000?" },
  { from: "farmer", text: "Thank you, Tunde! I was hoping for ₦500,000 to cover all 40 hectares." },
  { from: "investor", text: "I can do ₦450k for 14% equity, if the first harvest is ring-fenced." },
  { from: "farmer", text: "Equity works for me. Could we keep the term at 18 months?" },
  { from: "investor", text: "18 months is fine. Sending the revised offer now." },
  { from: "farmer", text: "Got it, the terms look good on my side too." },
  { from: "investor", text: "Great. I accept. ₦450,000 is now in escrow." },
];

const TYPING_MS = 1100;
const READ_MS = 1500;
const HOLD_MS = 3600;

function Avatar({ sender }: { sender: Sender }) {
  const person = PEOPLE[sender];
  return (
    <span
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold shadow-sm",
        person.avatar
      )}
    >
      {person.initials}
    </span>
  );
}

function TypingDots() {
  return (
    <span className="flex items-center gap-1" aria-label="Typing">
      {[0, 1, 2].map((dot) => (
        <span
          key={dot}
          className="size-1.5 animate-bounce rounded-full bg-black/40"
          style={{ animationDelay: `${dot * 140}ms` }}
        />
      ))}
    </span>
  );
}

export function NegotiationChat() {
  // shown = messages already delivered; typing = sender currently typing the next one
  const [shown, setShown] = React.useState(0);
  const [typing, setTyping] = React.useState(false);
  const [fading, setFading] = React.useState(false);

  React.useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;

    const wait = (ms: number, next: () => void) => {
      timer = setTimeout(() => {
        if (!cancelled) next();
      }, ms);
    };

    function step(index: number) {
      if (index >= SCRIPT.length) {
        wait(HOLD_MS, () => {
          setFading(true);
          wait(700, () => {
            setShown(0);
            setFading(false);
            wait(500, () => step(0));
          });
        });
        return;
      }
      setTyping(true);
      wait(TYPING_MS, () => {
        setTyping(false);
        setShown(index + 1);
        wait(READ_MS, () => step(index + 1));
      });
    }

    wait(600, () => step(0));
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  const nextSender = SCRIPT[shown]?.from;
  const visible = SCRIPT.slice(0, shown);

  return (
    <div
      role="img"
      aria-label="Animated example of an investor and a farmer negotiating terms until the investor accepts"
      className="relative mx-auto h-[27rem] w-full max-w-md overflow-hidden [mask-image:linear-gradient(180deg,transparent_0%,#000_14%,#000_100%)]"
    >
      <div
        className={cn(
          "absolute inset-x-0 bottom-0 flex flex-col justify-end gap-4 px-1 pb-1 transition-opacity duration-500",
          fading ? "opacity-0" : "opacity-100"
        )}
      >
        {visible.map((message, index) => {
          const isInvestor = message.from === "investor";
          return (
            <div
              key={index}
              className={cn(
                "animate-fade-up flex items-end gap-2.5",
                isInvestor ? "flex-row-reverse" : "flex-row"
              )}
            >
              <Avatar sender={message.from} />
              <div className={cn("max-w-[78%]", isInvestor ? "items-end" : "items-start")}>
                <p
                  className={cn(
                    "mb-1 px-1 text-[10px] font-medium uppercase tracking-widest text-muted-foreground",
                    isInvestor ? "text-right" : "text-left"
                  )}
                >
                  {PEOPLE[message.from].name}
                </p>
                <p
                  className={cn(
                    "rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm",
                    isInvestor
                      ? "rounded-br-sm bg-black text-white"
                      : "rounded-bl-sm bg-white/80 text-foreground backdrop-blur-sm"
                  )}
                >
                  {message.text}
                </p>
              </div>
            </div>
          );
        })}

        {typing && nextSender ? (
          <div
            className={cn(
              "animate-fade-up flex items-end gap-2.5",
              nextSender === "investor" ? "flex-row-reverse" : "flex-row"
            )}
          >
            <Avatar sender={nextSender} />
            <span
              className={cn(
                "rounded-2xl px-4 py-3.5 shadow-sm",
                nextSender === "investor" ? "rounded-br-sm bg-black/10" : "rounded-bl-sm bg-white/80"
              )}
            >
              <TypingDots />
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
