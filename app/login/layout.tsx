import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign In to Your Library Workspace",
  description:
    "Sign in to your KaroPadhai study library dashboard as Owner or Desk Staff to manage seats, admissions, fee collections, and due reminders.",
  robots: { index: false, follow: true },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
