import SiteHeader from "@/components/SiteHeader";
import ServiceConsole from "@/components/ServiceConsole";
import HowItWorks from "@/components/HowItWorks";
import { BRAND, DEMO_DISCLAIMER } from "@/lib/brand";

export default function Home() {
  return (
    <div className="wrap">
      <SiteHeader active="console" />

      <p className="lede">
        One incoming customer message in &rarr; the assistant <b>retrieves</b> from the product
        manuals &amp; warranty policy, then <b>classifies, routes, rules on warranty, and drafts a
        cited reply</b> an agent can send. The same intelligence layer across barbecues, outdoor
        kitchens, camping and accessories.
      </p>

      <ServiceConsole />

      <HowItWorks />

      <footer className="site">
        {BRAND.isDemo && (
          <div>
            <b>Demonstration build.</b> {DEMO_DISCLAIMER}
          </div>
        )}
        <div>Grounded retrieval-augmented triage · server-side, tool-use, every claim cited.</div>
      </footer>
    </div>
  );
}
