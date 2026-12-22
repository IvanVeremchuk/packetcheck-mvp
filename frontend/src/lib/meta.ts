import type { Metadata } from "next";

// Title, description, canonical and link preview for one page. A page's openGraph block replaces the
// layout's whole block, so the site name, type and picture are repeated here.
export function pageMeta({ path, title, description }: { path: string; title: string; description: string }): Metadata {
  const full = `${title} · PacketCheck`;
  const images = [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: "PacketCheck: is anyone else on your computer?" }];
  return {
    title: full,
    description,
    alternates: { canonical: path },
    openGraph: { siteName: "PacketCheck", type: "website", url: path, title: full, description, images },
    twitter: { card: "summary_large_image", title: full, description, images },
  };
}
