import type { Metadata } from "next";

import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { FeaturesSection } from "@/components/marketing/FeaturesSection";
import { FinalCTA } from "@/components/marketing/FinalCTA";
import { ProblemSection } from "@/components/marketing/ProblemSection";

export const metadata: Metadata = {
  title: "Why GEO matters — OpticGEO",
  description:
    "How AI assistants build buyer shortlists, why ranking on Google no longer guarantees being recommended, and what OpticGEO checks and fixes.",
};

export default function WhyGeoPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <Navbar />
      <main className="flex-1">
        <ProblemSection headingAs="h1" />
        <FeaturesSection />
        <FinalCTA />
      </main>
      <Footer />
    </div>
  );
}
