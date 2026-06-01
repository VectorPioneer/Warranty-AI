import Link from "next/link";
import { BRAND } from "@/lib/brand";

/** Shared brand + nav header. `active` highlights the current page's nav pill. */
export default function SiteHeader({ active }: { active: "console" | "dashboard" }) {
  return (
    <header className="site">
      <div className="brand">
        <div className="mark" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 2c1.6 3 .4 4.6-.7 6.1C10 9.9 9.2 11.3 9.5 13c-1.2-.6-2-1.8-2.1-3.4C5.8 11 5 12.9 5 14.8 5 18.2 8 21 12 21s7-2.8 7-6.2c0-3.4-2.2-5.6-3.6-7.5C14 5.3 13.4 3.6 12 2z"
              fill="url(#emberglyph)"
            />
            <defs>
              <linearGradient id="emberglyph" x1="5" y1="2" x2="19" y2="21" gradientUnits="userSpaceOnUse">
                <stop stopColor="#ffb077" />
                <stop offset="1" stopColor="#ef7a3d" />
              </linearGradient>
            </defs>
          </svg>
        </div>
        <div>
          <h1 style={{ whiteSpace: "nowrap" }}>{BRAND.name}</h1>
          <div className="sub">{BRAND.tagline}</div>
        </div>
      </div>
      <nav className="hbadges">
        <span className="pill">{BRAND.company}</span>
        <Link className={`pill${active === "console" ? " active" : ""}`} href="/">
          Triage Console
        </Link>
        <Link className={`pill${active === "dashboard" ? " active" : ""}`} href="/dashboard">
          Dashboard
        </Link>
        <span className="pill live">
          <span className="dot" />
          Server-side
        </span>
      </nav>
    </header>
  );
}
