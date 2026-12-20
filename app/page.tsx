import type { Metadata } from "next";
import HomeLandingClient from "@/components/HomeLandingClient";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

export default function HomePage() {
  return <HomeLandingClient />;
}
