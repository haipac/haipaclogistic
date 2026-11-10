import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.HAIPAC_PUBLIC_URL ?? "https://www.haipaclogistics.com"),
  title: {
    default: "HAIPAC Logistics — le suivi de vos colis",
    template: "%s | HAIPAC Logistics",
  },
  description:
    "Consultez les étapes de vos colis HAIPAC et accédez à votre espace client.",
  applicationName: "HAIPAC Logistics",
  openGraph: {
    type: "website",
    locale: "fr_HT",
    siteName: "HAIPAC Logistics",
    title: "HAIPAC Logistics — le suivi de vos colis",
    description: "Un suivi clair, des étapes visibles et une remise confirmée.",
  },
  robots: {
    index: process.env.VERCEL_ENV === "production" && process.env.LEGAL_CONTENT_APPROVED === "true" && process.env.OPERATIONS_READY === "true",
    follow: process.env.VERCEL_ENV === "production" && process.env.LEGAL_CONTENT_APPROVED === "true" && process.env.OPERATIONS_READY === "true",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="fr"
    className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
