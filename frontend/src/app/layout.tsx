import type { Metadata } from "next";
import { Fraunces, IBM_Plex_Mono, IBM_Plex_Sans, Noto_Sans } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ThemeScript } from "@/components/ThemeScript";
import { BodyFrame } from "@/components/BodyFrame";
import { LanguageProvider } from "@/components/LanguageProvider";

const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-fraunces",
  display: "swap",
});

const plex = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex",
  display: "swap",
});

const noto = Noto_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-noto",
  display: "swap",
});

const ibmPlex = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-ibm",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("http://localhost:3000"),
  title: {
    default: "RAJSAARTHI AI — Find the government scheme that fits",
    template: "%s · RAJSAARTHI AI",
  },
  description:
    "RAJSAARTHI AI helps Indian citizens find central welfare schemes, understand likely eligibility, and reach the official apply page.",
  openGraph: {
    title: "RAJSAARTHI AI — Find the government scheme that fits",
    description:
      "Ask in plain language. Get scheme matches with benefits, documents, and official links.",
    images: [{ url: "/images/sahay-og.jpg", width: 1200, height: 630 }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body
        className={`${fraunces.variable} ${plex.variable} ${noto.variable} ${ibmPlex.variable} ${plex.className}`}
      >
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>
        <LanguageProvider>
          <BodyFrame>
            <Navbar />
            <main id="main-content">{children}</main>
            <Footer />
          </BodyFrame>
        </LanguageProvider>
      </body>
    </html>
  );
}
