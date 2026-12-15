import "@/landing/sections/effects.css";
import {
  MarketingBackground,
  MarketingNavigation,
  Hero,
  ProductDemoSection,
  ArchitectureEngineSection,
  ReadinessScoreSection,
  UseCasesSection,
  DevelopersSection,
  MarketingFooter,
} from "@/landing/sections";

export default function Home() {
  return (
    <div className="mkt-landing min-h-dvh bg-background text-foreground">
      <MarketingBackground />
      <MarketingNavigation />
      <main>
        <Hero />
        <ProductDemoSection />
        <ArchitectureEngineSection />
        <ReadinessScoreSection />
        <UseCasesSection />
        <DevelopersSection />
      </main>
      <MarketingFooter />
    </div>
  );
}
