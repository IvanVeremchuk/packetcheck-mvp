"use client";

import { useEffect, useRef, type ReactNode } from "react";

// Marks a block as "pending" until it scrolls into view, once. Only the sorting bar uses it, to show
// the sorting happen. Without JavaScript, or with reduced motion, nothing is ever hidden or held back.
export default function Reveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.9) return;
    el.classList.add("is-pending");
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.classList.remove("is-pending");
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} className={`pc-reveal ${className}`}>
      {children}
    </div>
  );
}
