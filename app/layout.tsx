import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Titration guard: intake checks for dose-titration injectables",
  description:
    "An intake check for an online pharmacy: reads a titration prescription, builds the label-conformant dispense plan, prices it, and routes anything it cannot prove to a pharmacist.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
