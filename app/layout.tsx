
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nav Sender",
  description: "Send navigation destinations to your comma device.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
