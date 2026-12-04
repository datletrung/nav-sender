
import type { Metadata, Viewport } from "next";
import PWA from "@/components/header";
import { config } from "@fortawesome/fontawesome-svg-core";
import "@fortawesome/fontawesome-svg-core/styles.css";
config.autoAddCss = false;
import "./globals.css";

export const metadata: Metadata = {
  applicationName: "Nav Sender",
  title: {
    default: "Nav Sender",
    template: "%s · Nav Sender",
  },
  description: "Find a destination and send it straight to your car.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Nav Sender",
  },
  icons: {
    apple: "/icons/apple-icon.png",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#173B32",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <PWA />
      <body className="min-h-[100dvh] bg-stone-50 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] font-sans text-slate-800 antialiased">
        {children}
      </body>
    </html>
  );
}
