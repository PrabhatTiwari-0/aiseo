"use client";

import { useState } from "react";
import { ArrowUpRight, ScanLine, Search, Accessibility, Smartphone, Share2 } from "lucide-react";
import { Container } from "@/components/layout/Container";

const checks = [
  { title: "AI readiness", icon: ScanLine, question: "Can a crawler read your offer?", note: "Compare crawler permissions, raw HTML, structured data, answer quality and your llms.txt guide. These five areas make up the readiness score.", finding: "The page mentions a price, but the section heading is vague.", fix: "Replace “Our plans” with “How much does Kova cost?” and follow it with the monthly price." },
  { title: "Search", icon: Search, question: "Does the page tell searchers what to expect?", note: "Check the title, search description and main heading in the source. Search engines may choose a different snippet.", finding: "The pricing page has no search description.", fix: "Summarize its plans, audience and starting price in a page-specific description." },
  { title: "Accessibility", icon: Accessibility, question: "Can visitors understand the page without seeing it?", note: "Review language declarations, image alternatives and common field labels. A full accessibility review also needs manual testing.", finding: "The email field relies on a disappearing placeholder.", fix: "Add a visible “Work email” label and associate it with the field using a matching ID." },
  { title: "Mobile", icon: Smartphone, question: "Will the layout fit a small screen?", note: "Inspect the viewport, zoom settings and image dimensions. These are source-level clues. Actual layout stability requires browser testing.", finding: "A large product screenshot has no declared dimensions.", fix: "Reserve its aspect ratio in CSS or set width and height so the text below stays in place as it loads." },
  { title: "Sharing", icon: Share2, question: "What travels with a shared link?", note: "Check the Open Graph title, description and image address. Each social platform decides how to render a link.", finding: "The preview image uses a relative path.", fix: "Use a complete public image URL, then test the link in the channel where customers share it." },
];

export function CheckGuide() {
  const [index, setIndex] = useState(0);
  const current = checks[index];
  return (
    <section id="checks" className="check-guide">
      <Container>
        <p className="eyebrow">Inside the free check</p>
        <h2>One page, <em>five perspectives.</em></h2>
        <div className="guide-layout">
          <div role="group" aria-label="Explore website checks">
            {checks.map(({title, icon: Icon}, i) => (
              <button type="button" key={title} aria-pressed={i === index} aria-controls="guide-example" onClick={() => setIndex(i)}>
                <Icon size={19} aria-hidden/>{title}<span>0{i+1}</span>
              </button>
            ))}
          </div>
          <div id="guide-example" aria-live="polite">
            <div key={index} className="guide-content">
              <h3>{current.question}</h3>
              <p className="mt-3 text-ink-2">{current.note}</p>
              <p className="eyebrow mt-7">Example finding</p>
              <p className="mt-2 font-medium">{current.finding}</p>
              <p className="mt-2 text-ink-2">{current.fix}</p>
            </div>
            <a href="#hero-url-input" className="mt-6 inline-flex items-center gap-1 font-medium text-accent-ink">Check my page <ArrowUpRight size={17} aria-hidden/></a>
          </div>
        </div>
      </Container>
    </section>
  );
}
