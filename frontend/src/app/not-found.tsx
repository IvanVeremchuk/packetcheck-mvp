import Link from "next/link";
import "./landing.css";
import { Footer, Mark } from "@/components/landing/Chrome";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Page not found · PacketCheck",
  description: "This page does not exist.",
};

export default function NotFound() {
  return (
    <div className="pc pc-app">
      <header className="pc-bar">
        <Mark />
      </header>
      <main className="pc-docs">
        <div className="pc-docs__intro">
          <h1 className="pc-h2">This page does not exist</h1>
          <p>
            The address may be mistyped. Go to the <Link href="/">home page</Link> to run the free scan, or
            read the <Link href="/guides">guides</Link>.
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
