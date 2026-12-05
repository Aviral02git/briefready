import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "BriefReady: turn a vague project request into a clear brief",
  description:
    "Paste a project request. See what is confirmed, what is unclear and what is missing, then edit and copy the brief, checklist and client questions.",
  openGraph: {
    title: "BriefReady: turn a vague project request into a clear brief",
    description:
      "Paste a project request. See what is confirmed, unclear and missing, with the client's own words quoted. Edit and copy the brief, checklist and client questions.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
