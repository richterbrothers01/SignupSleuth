import Navbar from "@/components/landing/navbar";
import Hero from "@/components/landing/hero";
import Stats from "@/components/landing/stats";
import Features from "@/components/landing/features";
import TrackerBento from "@/components/landing/tracker-bento";
import AnimatedBento from "@/components/landing/animated-bento";
import ComponentsBento from "@/components/landing/component-bento";
import TemplateBento from "@/components/landing/template-bento";
import Testimonial from "@/components/landing/testimonial";
import Pricing from "@/components/landing/pricing";
import Footer from "@/components/landing/footer";

export default function LandingPage({
  searchParams,
}: {
  searchParams?: { unknown?: string };
}) {
  const unknownLink = searchParams?.unknown === "1";
  return (
    <main className="min-h-screen overflow-x-hidden bg-[#101010]">
      <Navbar />
      {unknownLink && (
        <div className="relative z-40 mx-auto mt-24 w-full max-w-3xl px-4">
          <p className="border border-primary/40 bg-primary/10 px-4 py-3 text-center font-mono text-xs leading-relaxed text-primary">
            That short link does not exist. It may have been deleted, or the
            address was typed wrong.{" "}
            <a href="/" className="font-bold underline underline-offset-4">
              Dismiss
            </a>
          </p>
        </div>
      )}
      <Hero />
      <Stats />
      <Features />
      <TrackerBento />
      <AnimatedBento />
      <ComponentsBento />
      <TemplateBento />
      <Testimonial />
      <Pricing />
      <Footer />
    </main>
  );
}
