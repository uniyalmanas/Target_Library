import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Launch Your Study Library — 21-Day Free Trial",
  description:
    "Create your isolated study library workspace on KaroPadhai in 60 seconds. Manage seats, shifts, 0% Soundbox UPI fees, WhatsApp receipts, and your own public website.",
  alternates: { canonical: "/signup" },
};

export default function SignupLayout({ children }: { children: React.ReactNode }) {
  return children;
}
