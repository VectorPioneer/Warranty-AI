/** The "How this works / honest scope" disclosure panel (static). */
export default function HowItWorks() {
  return (
    <details className="how">
      <summary>
        <span className="cv">▶</span> How this works &nbsp;·&nbsp; architecture &amp; honest scope
      </summary>
      <div className="howbody">
        <div className="pipe">
          <span className="pstep">
            <span>1</span> Ingest manuals + warranty policy
          </span>
          <span className="parr">→</span>
          <span className="pstep">
            <span>2</span> Chunk &amp; index
          </span>
          <span className="parr">→</span>
          <span className="pstep">
            <span>3</span> Retrieve top matches
          </span>
          <span className="parr">→</span>
          <span className="pstep">
            <span>4</span> Ground the model
          </span>
          <span className="parr">→</span>
          <span className="pstep">
            <span>5</span> Classify · route · rule
          </span>
          <span className="parr">→</span>
          <span className="pstep">
            <span>6</span> Draft cited reply
          </span>
        </div>
        <p className="note">
          <b>What&apos;s real in this demo:</b> a working corpus of product-manual and warranty chunks
          across five products, genuine keyword (TF-IDF) retrieval, and a real model call —{" "}
          <b>made server-side</b>, with the API key never exposed to the browser — that is{" "}
          <b>grounded only on the retrieved sources</b> and produces its result via forced{" "}
          <b>tool-use</b> (not string parsing). It will not invent part numbers, warranty durations or
          policy. Every claim is cited back to a source you can read.
        </p>
        <div className="cols">
          <div>
            <h4>This PoC (today)</h4>
            <ul>
              <li>
                <b>Keyword/TF-IDF</b> retrieval over a small hand-built corpus, behind a swappable{" "}
                <b>Retriever</b> interface
              </li>
              <li>Server-only model calls; structured output via the submit_triage tool</li>
              <li>Single-message triage + drafted reply, agent-in-the-loop</li>
              <li>Tickets persisted to a local DB; spend tracked on a usage ledger</li>
            </ul>
          </div>
          <div>
            <h4>Production build (Phase 2)</h4>
            <ul>
              <li>
                <b>Vector embeddings</b> (pgvector) + hybrid search over your full manual / diagram /
                email archive — plugs into the same interface
              </li>
              <li>
                Live <b>warranty records</b> &amp; purchase dates → automated covered/not-covered with
                real dates
              </li>
              <li>
                Connectors to your <b>helpdesk</b> (Front/Zendesk) &amp; <b>Microsoft 365</b>; auto-route
                into real queues
              </li>
              <li>KPI dashboards + recurring-fault trend detection with spend caps from day one</li>
            </ul>
          </div>
        </div>
      </div>
    </details>
  );
}
