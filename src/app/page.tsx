import SiteHeader from "@/components/SiteHeader";
import ServiceConsole from "@/components/ServiceConsole";
import HowItWorks from "@/components/HowItWorks";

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
        <div>
          <b>Demonstration build.</b> Ironbark Outdoor Co. is a fictional brand; products, part
          numbers and warranty terms are illustrative.
        </div>
        <div>Grounded retrieval-augmented triage · server-side, tool-use, every claim cited.</div>
      </footer>
    </div>
  );
}
