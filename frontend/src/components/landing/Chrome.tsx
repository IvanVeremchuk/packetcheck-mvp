import Link from "next/link";
import { SignedIn, SignedOut, SignInButton, UserButton } from "@clerk/nextjs";
import Moves from "./Moves";

export function Mark() {
  return (
    <Link href="/" className="pc-mark" aria-label="PacketCheck home">
      <svg viewBox="0 0 28 28" aria-hidden>
        <rect width="28" height="28" rx="8" fill="#15181b" />
        <path d="M8 9h12v7a6 6 0 0 1-12 0z" fill="#f3f2ee" />
        <rect x="11" y="5" width="2.4" height="5" rx="1" fill="#f3f2ee" />
        <rect x="14.6" y="5" width="2.4" height="5" rx="1" fill="#f3f2ee" />
        <circle cx="14" cy="15.5" r="2.2" fill="#0f6b46" />
      </svg>
      <span className="pc-mark__name">PacketCheck</span>
    </Link>
  );
}

export function AccountLink() {
  return (
    <>
      <SignedOut>
        <SignInButton>
          <button type="button" className="pc-signin">
            Sign in
          </button>
        </SignInButton>
      </SignedOut>
      <SignedIn>
        <Link href="/app">Your checks</Link>
        <UserButton />
      </SignedIn>
    </>
  );
}

type Page = "guides" | "docs" | "pricing" | "app";

/** The same bar on every page. On a phone only Guides and Pricing stay in it; the footer has the rest. */
export function SiteHeader({ current, account = true }: { current?: Page; account?: boolean }) {
  const here = (page: Page) => (current === page ? ("page" as const) : undefined);
  return (
    <header className="pc-top">
      <Moves />
      <a className="pc-skip" href="#main">Skip to the content</a>
      <div className="pc-wrap pc-top__in">
        <Mark />
        <nav aria-label="Main">
          <Link href="/#scan" className="is-wide">{current === "app" ? "Download scanner" : "Scanner"}</Link>
          <Link href="/guides" aria-current={here("guides")}>Guides</Link>
          <Link href="/docs" className="is-wide" aria-current={here("docs")}>Docs</Link>
          <Link href="/pricing" className="is-mid" aria-current={here("pricing")}>Pricing</Link>
        </nav>
        {account ? (
          <div className="pc-top__account">{current === "app" ? <UserButton /> : <AccountLink />}</div>
        ) : null}
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="pc-foot">
      <div className="pc-wrap pc-foot__in">
        <p className="pc-foot__promise">PacketCheck · we will never call you</p>
        <nav aria-label="Footer">
          <Link href="/#scan">Scanner</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/guides">Guides</Link>
          <Link href="/docs">Docs</Link>
          <Link href="/legal">Legal</Link>
        </nav>
        <p className="pc-foot__right">
          <span>© {new Date().getFullYear()}</span>
          <Link href="/legal">Privacy</Link>
          <a href="mailto:hello@packetcheck.net">hello@packetcheck.net</a>
          <a href="https://commons.wikimedia.org/wiki/File:Switchboard_in_the_early_1900s.jpg">Photo: public domain</a>
        </p>
      </div>
    </footer>
  );
}
