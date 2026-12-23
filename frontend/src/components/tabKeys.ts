import type { KeyboardEvent } from "react";

/**
 * For a role="tablist": Left, Right, Home and End move to another tab and choose it, as people who use
 * a keyboard or a screen reader expect of tabs. The chosen tab is the only one the Tab key stops at
 * (tabIndex 0, the others -1). Up and Down are left alone: the tabs lie side by side, and those keys
 * scroll the page.
 */
export function tabKeys(event: KeyboardEvent<HTMLElement>) {
  const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'));
  const at = tabs.indexOf(document.activeElement as HTMLElement);
  if (at < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
  const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[event.key];
  if (to === undefined) return;
  event.preventDefault();
  const next = tabs[(to + tabs.length) % tabs.length];
  next.focus();
  next.click();
}
