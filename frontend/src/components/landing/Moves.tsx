"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

// Pages a link may open with the browser's own view transition. Files, sign-in and jumps inside a page stay plain links.
const PAGES = /^\/(?:app|pricing|docs|legal|guides(?:\/[a-z0-9-]+)?)?$/;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
// The longest a page change may hold the screen. After it the page simply changes, without the movement.
const WAIT_MS = 400;

// Called when the next page is on the screen. Kept outside the component: every page has its own top bar, so the
// one that started the change is gone when the new page arrives.
let arrived: (() => void) | null = null;

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Lets a part of the page grow out of the thing that was pressed, so the eye sees where it came from. */
function growFrom(from: Element, to: HTMLElement) {
  const f = from.getBoundingClientRect();
  const t = to.getBoundingClientRect();
  if (!t.width || !t.height) return;
  const at = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 100);
  const origin = `${at((f.left + f.width / 2 - t.left) / t.width)}% ${at((f.top + f.height / 2 - t.top) / t.height)}%`;
  // Pressed again while it still moves: start over from the new place, never queue.
  for (const running of to.getAnimations()) if (running.id === "pc-grow") running.cancel();
  const move = to.animate(
    [
      { transformOrigin: origin, transform: "scale(0.94)", opacity: 0.35 },
      { transformOrigin: origin, transform: "none", opacity: 1 },
    ],
    { duration: 260, easing: EASE },
  );
  move.id = "pc-grow";
}

/**
 * Motion that shows where something comes from. It sits in the top bar, so every page has it.
 * - A link to a part of the same page: that part grows out of the link.
 * - A link to another page: the link turns into the title of that page (view transition), where the browser can.
 * - A tab: marks the page as "moved", so tab content slides in from its tab but nothing moves on the first load.
 * With reduced motion none of it runs.
 */
export default function Moves() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    arrived?.();
    arrived = null;
  }, [pathname]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (target?.closest?.('[role="tab"]')) document.documentElement.dataset.moved = "";
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target || link.hasAttribute("download") || calm()) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;

      if (url.pathname === window.location.pathname) {
        const part = url.hash ? document.getElementById(url.hash.slice(1)) : null;
        if (part) growFrom(link, part);
        return;
      }
      if (url.hash || url.search || !PAGES.test(url.pathname) || !document.startViewTransition) return;

      event.preventDefault();
      const root = document.documentElement;
      const end = () => {
        link.style.viewTransitionName = "";
        root.classList.remove("pc-going");
      };
      // The pressed link carries the name the next page's title has, so the browser moves one into the other.
      link.style.viewTransitionName = "pc-from";
      root.classList.add("pc-going");
      try {
        const change = document.startViewTransition(
          () =>
            new Promise<void>((done) => {
              const finish = () => {
                end();
                done();
              };
              arrived = finish;
              window.setTimeout(finish, WAIT_MS);
              router.push(url.pathname);
            }),
        );
        change.finished.finally(end).catch(() => {});
      } catch {
        end();
        router.push(url.pathname);
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [router]);

  return null;
}
