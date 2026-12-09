import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { FAQSection } from "@/components/marketing/FAQSection";
import { FeaturesSection } from "@/components/marketing/FeaturesSection";
import { FinalCTA } from "@/components/marketing/FinalCTA";
import { Hero } from "@/components/marketing/Hero";
import { PricingSection } from "@/components/marketing/PricingSection";
import { ProblemSection } from "@/components/marketing/ProblemSection";
import { ProofSection } from "@/components/marketing/ProofSection";
import { WorkflowSection } from "@/components/marketing/WorkflowSection";

export default function MarketingHomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <Navbar />
      <main className="flex-1">
        <Hero />
        <ProofSection />
        <ProblemSection />
        <WorkflowSection />
        <FeaturesSection />
        <PricingSection compact />
        <FAQSection />
        <FinalCTA />
      </main>
      <Footer />
    </div>
  );
}
