import Link from "next/link";
import "./landing.css";
import { Footer, SiteHeader } from "@/components/landing/Chrome";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Page not found · PacketCheck",
  description: "This page does not exist.",
};

export default function NotFound() {
  return (
    <div className="pc">
      <SiteHeader />
      <main id="main" className="pc-wrap pc-lost">
        <h1>This page does not exist</h1>
        <p>
          The address may be mistyped. Go to the <Link href="/">home page</Link> to run the free scan, or
          read the <Link href="/guides">guides</Link>.
        </p>
        <div className="pc-lost__go">
          <Link href="/" className="pc-btn">Go to the home page</Link>
          <Link href="/guides" className="pc-btn pc-btn--quiet">Read the guides</Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
