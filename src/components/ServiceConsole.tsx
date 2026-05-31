"use client";

import { useState } from "react";
import TriageConsole from "./TriageConsole";
import PartsFinder from "./PartsFinder";

type Tab = "triage" | "parts";

/** The service console with two tabs: Triage & grounded reply, and Parts finder. */
export default function ServiceConsole() {
  const [tab, setTab] = useState<Tab>("triage");
  return (
    <>
      <div className="tabs" role="tablist" aria-label="Service console">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "triage"}
          className={`tab${tab === "triage" ? " on" : ""}`}
          onClick={() => setTab("triage")}
        >
          Triage &amp; reply
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "parts"}
          className={`tab${tab === "parts" ? " on" : ""}`}
          onClick={() => setTab("parts")}
        >
          Parts finder
        </button>
      </div>
      {tab === "triage" ? <TriageConsole /> : <PartsFinder />}
    </>
  );
}
