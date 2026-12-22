import Link from "next/link";
import "../landing.css";
import PricingTable from "@/components/landing/PricingTable";
import { AccountLink, Footer, Mark } from "@/components/landing/Chrome";
import { pageMeta } from "@/lib/meta";

export const metadata = pageMeta({
  path: "/pricing",
  title: "Pricing",
  description: "Free scanner and browser check. 3 free AI checks a month, then $3 for 10 more or $5 a month for 150.",
});

export default function PricingPage() {
  return (
    <div className="pc">
      <header className="pc-bar">
        <Mark />
        <nav aria-label="Main">
          <Link href="/#scan">Scanner</Link>
          <Link href="/docs">Docs</Link>
          <AccountLink />
        </nav>
      </header>
      <main>
        <div style={{ marginTop: "-6vw" }}>
          <PricingTable headingLevel={1} />
        </div>
      </main>
      <Footer />
    </div>
  );
}
