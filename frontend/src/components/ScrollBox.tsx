"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * A box of code or program output that keeps its lines whole. When it is wider than the screen it scrolls
 * sideways, and then the keyboard can reach it too: Tab stops at it and the arrow keys scroll it.
 * A box that fits is not a stop for the Tab key. "name" is what a screen reader says for the box, so that
 * two boxes on one page can be told apart; without it the box is named after its first line.
 */
export function ScrollBox({ children, name }: { children: ReactNode; name?: string }) {
  const box = useRef<HTMLPreElement>(null);
  const [scrolls, setScrolls] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const look = () => setScrolls(el.scrollWidth > el.clientWidth + 1);
    look();
    const watch = new ResizeObserver(look);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const firstLine = typeof children === "string" ? children.trim().split("\n")[0].replace(/\s+/g, " ").slice(0, 60) : "";
  const said = name ?? (firstLine ? `Code: ${firstLine}` : "Code");

  return (
    <pre
      ref={box}
      tabIndex={scrolls ? 0 : undefined}
      role={scrolls ? "region" : undefined}
      aria-label={scrolls ? `${said}. Scroll sideways to read all of it.` : undefined}
    >
      <code>{children}</code>
    </pre>
  );
}
