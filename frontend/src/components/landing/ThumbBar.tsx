"use client";

import { useEffect, useState } from "react";

/**
 * Phone only (the style hides it on wide screens): once the first screen is scrolled away, the main action
 * stays at the bottom, where the thumb is. It steps aside wherever the page already offers that action or
 * the visitor is busy: at the scanner, at the checker, at the closing block and at the footer.
 */
export default function ThumbBar() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const parts = [".pc-hero__actions", "#scan", "#check", ".pc-band", ".pc-foot"]
      .map((q) => document.querySelector(q))
      .filter((el): el is Element => el !== null);
    const inView = new Map<Element, boolean>();
    const watch = new IntersectionObserver((entries) => {
      for (const entry of entries) inView.set(entry.target, entry.isIntersecting);
      setOn(window.scrollY > 200 && ![...inView.values()].some(Boolean));
    });
    for (const part of parts) watch.observe(part);
    return () => watch.disconnect();
  }, []);
  return (
    <div className={`pc-thumb${on ? " is-on" : ""}`} inert={!on}>
      <a href="#scan" className="pc-btn">Run the free scan</a>
    </div>
  );
}
