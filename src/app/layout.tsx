import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import ToastProvider from "./components/ToastProvider";
import BrowserNotifier from "./components/BrowserNotifier";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL || "https://batchit-ehsy.onrender.com";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Batchit — Your Neighborhood Board",
    template: "%s | Batchit",
  },
  description:
    "Batchit is a calm, friendly neighborhood social board to share posts and short videos, connect with mutual friends, send voice messages, and start real-time voice or video calls.",
  keywords: [
    "Batchit",
    "neighborhood board",
    "community social network",
    "local friends",
    "group messaging",
    "voice calls",
    "video calls",
    "voice messages",
  ],
  applicationName: "Batchit",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/batchit-icon.png", type: "image/png", sizes: "256x256" },
    ],
    apple: "/apple-icon.png",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "Batchit",
    title: "Batchit — Your Neighborhood Board",
    description:
      "Share updates, connect with mutual friends, and stay in the loop with your neighborhood on Batchit.",
    images: [{ url: "/batchit-logo.png", alt: "Batchit logo" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Batchit — Your Neighborhood Board",
    description:
      "Share updates, connect with mutual friends, and stay in the loop with your neighborhood on Batchit.",
    images: ["/batchit-logo.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ToastProvider/>
        <BrowserNotifier/>
        {children}
        </body>
    </html>
  );
}
