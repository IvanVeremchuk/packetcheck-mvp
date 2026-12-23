// Schema.org data for search engines and AI answers. Keep every value true and in step with
// the pricing table (PricingTable.tsx) and the contact address in Chrome.tsx.
import { PAYMENTS_OPEN } from "@/lib/payments";

const SITE = "https://packetcheck.net";

const data = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE}/#org`,
      name: "PacketCheck",
      url: SITE,
      logo: `${SITE}/icon.png`,
      email: "hello@packetcheck.net",
      founder: { "@type": "Person", name: "Ivan Veremchuk", url: "https://ivanveremchuk.com" },
      foundingDate: "2026",
      sameAs: ["https://github.com/IvanVeremchuk/packetcheck-mvp"],
    },
    {
      "@type": "WebSite",
      "@id": `${SITE}/#site`,
      name: "PacketCheck",
      url: SITE,
      publisher: { "@id": `${SITE}/#org` },
    },
    {
      "@type": "SoftwareApplication",
      name: "PacketCheck",
      url: SITE,
      description:
        "A free, read-only scan for Remote Desktop, remote-control apps and backdoors on Windows, macOS and Linux. Paste the report for an instant check in your browser.",
      applicationCategory: "SecurityApplication",
      operatingSystem: "Windows, macOS, Linux",
      publisher: { "@id": `${SITE}/#org` },
      offers: [
        { "@type": "Offer", name: "Free (3 AI checks a month)", price: "0", priceCurrency: "USD" },
        ...(PAYMENTS_OPEN
          ? [
              { "@type": "Offer", name: "Check pack (10 AI checks)", price: "3", priceCurrency: "USD" },
              { "@type": "Offer", name: "Pro (150 AI checks a month)", price: "5", priceCurrency: "USD" },
            ]
          : []),
      ],
    },
  ],
};

export default function StructuredData() {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
