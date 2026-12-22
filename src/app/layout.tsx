import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Costing", description: "Menu costing and pricing" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-stone-100 text-ink antialiased">{children}</body>
    </html>
  );
}
