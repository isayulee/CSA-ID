import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Adviser Desk", template: "%s | Adviser Desk" },
  description: "Adviser Desk is a workspace for peer advising, with Published Profiles, Teaching Kits, and a private Portal.",
  robots: { index: false, follow: false },
  other: {
    "page-type": "software",
    "site-kind": "software",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-type="software" data-radius="soft" data-buttons="solid">
      <body>{children}</body>
    </html>
  );
}
