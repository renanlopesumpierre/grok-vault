import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Grok Vault",
  description:
    "Ask questions about an Obsidian vault. Grok answers from your notes, with a citation back to the note and section.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
