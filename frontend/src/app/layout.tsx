import type { Metadata, Viewport } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import PostHogClientProvider from "@/providers/PostHogProvider";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";

// One face for the whole site, made for readers with low vision (Braille Institute, SIL Open Font
// Licence). next/font stores it with the site at build time, so no visitor's browser asks a font host.
const face = Atkinson_Hyperlegible_Next({
  variable: "--font-pc",
  subsets: ["latin"],
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f3f2ee",
  colorScheme: "light",
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "https://packetcheck.net"),
  title: "PacketCheck: is anyone else on your computer?",
  description:
    "A free 30-second, read-only scan for Remote Desktop, remote-control apps and backdoors. Paste your report or netstat output for an instant check.",
  openGraph: {
    siteName: "PacketCheck",
    type: "website",
    title: "Is anyone else on your computer?",
    description: "A 30-second, read-only check for remote access. Free, and nothing is uploaded.",
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${face.variable} antialiased`}
      >
        <ClerkProvider>
          <Suspense fallback={null}>
            <PostHogClientProvider>{children}</PostHogClientProvider>
          </Suspense>
        </ClerkProvider>
      </body>
    </html>
  );
}
