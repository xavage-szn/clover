"use client";

import * as React from "react";

/** Keeps the newest message in view. Put it as the last child of the scrolling list. */
export function ScrollAnchor({ trigger }: { trigger: number }) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const parent = ref.current?.parentElement;
    if (parent) parent.scrollTop = parent.scrollHeight;
  }, [trigger]);
  return <div ref={ref} aria-hidden />;
}
