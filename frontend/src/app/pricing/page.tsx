import "../landing.css";
import PricingTable from "@/components/landing/PricingTable";
import { Footer, SiteHeader } from "@/components/landing/Chrome";
import { pageMeta } from "@/lib/meta";
import { PRICE_TEXT } from "@/lib/payments";

export const metadata = pageMeta({
  path: "/pricing",
  title: "Pricing",
  description: PRICE_TEXT.description,
});

export default function PricingPage() {
  return (
    <div className="pc">
      <SiteHeader current="pricing" />
      <main id="main" className="pc-pricingpage">
        <PricingTable headingLevel={1} />
      </main>
      <Footer />
    </div>
  );
}
