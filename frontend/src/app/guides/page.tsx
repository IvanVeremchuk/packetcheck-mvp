import Link from "next/link";
import "../landing.css";
import { Footer, SiteHeader } from "@/components/landing/Chrome";
import { GUIDES } from "@/lib/guides";
import { pageMeta } from "@/lib/meta";

export const metadata = pageMeta({
  path: "/guides",
  title: "Guides",
  description: "Plain-language guides for checking a computer after a remote-access scam.",
});

export default function GuidesPage() {
  return (
    <div className="pc">
      <SiteHeader current="guides" />

      <main id="main" className="pc-wrap pc-docs">
        <div className="pc-docs__intro">
          <h1>Guides</h1>
          <p>What to do after a remote-access scam, and how to check a computer by hand. Every step works without PacketCheck.</p>
        </div>
        <ul className="pc-guides">
          {GUIDES.map((g) => (
            <li key={g.slug}>
              <Link href={`/guides/${g.slug}`}>
                <span className="pc-guides__short">{g.short}</span>
                <span className="pc-guides__title">{g.title}</span>
                <span className="pc-guides__desc">{g.description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </main>

      <Footer />
    </div>
  );
}
