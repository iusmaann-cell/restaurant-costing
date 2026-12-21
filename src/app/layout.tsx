import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Restaurant Costing", description: "Menu costing and pricing" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-stone-100 text-stone-900 antialiased">{children}</body>
    </html>
  );
}
