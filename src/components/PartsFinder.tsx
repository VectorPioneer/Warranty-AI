"use client";

import { useRef, useState } from "react";
import type { PartsResponse } from "@/lib/triage-types";

type Status = "idle" | "loading" | "done" | "error";

const SAMPLES = [
  {
    tag: "Coalfield",
    description: "I need the heat deflector stone and the lid gasket for my Coalfield kamado.",
    product: "Coalfield Kamado",
  },
  {
    tag: "Drovers",
    description: "Replacement burner tube and a flame tamer for the Drovers 4B, please.",
    product: "Drovers 4B Gas BBQ",
  },
  {
    tag: "Vague",
    description: "The round stone thing that sits inside my charcoal cooker is cracked — what is it?",
    product: "",
  },
];

export default function PartsFinder() {
  const [description, setDescription] = useState("");
  const [product, setProduct] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [result, setResult] = useState<PartsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const descRef = useRef<HTMLTextAreaElement>(null);

  const pickSample = (i: number) => {
    setDescription(SAMPLES[i]!.description);
    setProduct(SAMPLES[i]!.product);
    descRef.current?.focus();
  };

  const run = async () => {
    const desc = description.trim();
    if (!desc) {
      descRef.current?.focus();
      descRef.current?.classList.add("invalid");
      setTimeout(() => descRef.current?.classList.remove("invalid"), 900);
      return;
    }
    if (status === "loading") return;
    setStatus("loading");
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/parts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: desc, product: product.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? `Request failed (${res.status}).`);
        setStatus("error");
        return;
      }
      setResult(data as PartsResponse);
      setStatus("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error.");
      setStatus("error");
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") run();
  };

  return (
    <div className="grid">
      {/* LEFT — describe the part */}
      <section className="panel">
        <div className="phead">
          <span className="ix">01</span>
          <h2>Describe the part</h2>
        </div>
        <div className="pbody">
          <div className="slabel">Try a sample request</div>
          <div className="samples">
            {SAMPLES.map((s, i) => (
              <button key={s.tag} type="button" className="sample" onClick={() => pickSample(i)}>
                <span className="tg">{s.tag}</span>
                <span className="tx">{s.description}</span>
              </button>
            ))}
          </div>

          <div className="slabel" style={{ marginTop: 6 }}>
            Product (optional)
          </div>
          <input
            className="pinput"
            value={product}
            onChange={(e) => setProduct(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="e.g. Coalfield Kamado"
          />

          <div className="slabel" style={{ marginTop: 12 }}>
            What part do they need?
          </div>
          <textarea
            ref={descRef}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Describe the part in the customer's words. e.g. 'the felt seal around the kamado lid'"
          />
          <div className="runrow">
            <button className="run" type="button" onClick={run} disabled={status === "loading"}>
              {status === "loading" ? "Searching…" : "Find the part"}
            </button>
            <span className="hint">grounded on the parts catalogue · never guesses a SKU</span>
          </div>
        </div>
      </section>

      {/* RIGHT — candidates */}
      <section className="panel b">
        <div className="phead">
          <span className="ix">02</span>
          <h2>Candidate parts</h2>
        </div>
        <div className="pbody" style={{ padding: 0 }}>
          {status === "idle" && (
            <div className="empty">
              <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="7" />
                <path d="M21 21l-4.3-4.3" />
              </svg>
              <div className="big">No lookup yet</div>
              <div className="sm">
                Describe the part on the left. The assistant matches it to SKUs in the exploded-diagram
                catalogue — and asks for a photo if it can&apos;t be sure.
              </div>
            </div>
          )}
          {status === "loading" && (
            <div className="stage">
              <div className="stepline done">
                <span className="sdot">
                  <svg className="chk" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                </span>
                Searching the parts catalogue
              </div>
              <div className="stepline active">
                <span className="sdot">
                  <span className="spin" />
                </span>
                Matching SKUs to the description…
              </div>
            </div>
          )}
          {status === "error" && (
            <div style={{ padding: 18 }}>
              <div className="err">
                <b>Couldn&apos;t complete the lookup.</b> <i>{error}</i>
                <div className="retry">
                  <button className="run" type="button" onClick={run}>
                    Retry
                  </button>
                </div>
              </div>
            </div>
          )}
          {status === "done" && result && <PartsResults result={result} />}
        </div>
      </section>
    </div>
  );
}

function PartsResults({ result }: { result: PartsResponse }) {
  return (
    <div className="res">
      {result.needPhoto && (
        <div className="photoask">
          <span className="photoicon">📷</span>
          <div>
            <div className="photo-title">Ask the customer for a photo</div>
            <div className="photo-sub">
              {result.candidates.length === 0
                ? "No confident match in the catalogue — request a photo of the part or the exploded diagram to identify it."
                : "Showing the closest matches, but confidence is low — a photo of the part or exploded diagram would confirm the SKU."}
            </div>
          </div>
        </div>
      )}

      {result.candidates.length > 0 && (
        <div className="card">
          <div className="ch">⬡ Matching parts</div>
          <div className="cb">
            {result.candidates.map((c, i) => {
              const pct = Math.round(c.confidence * 100);
              const cls = c.confidence < 0.6 ? "lo" : c.confidence < 0.8 ? "mid" : "hi";
              return (
                <div className="partrow" key={`${c.partNumber}-${i}`}>
                  <span className="partsku">{c.partNumber}</span>
                  <div className="partmid">
                    <div className="partname">{c.name}</div>
                    <div className="partmeta">
                      {c.product} · p.{c.page}
                      {c.note ? ` · ${c.note}` : ""}
                    </div>
                  </div>
                  <span className={`partconf ${cls}`}>{pct}%</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {result.sources.length > 0 && (
        <div className="card">
          <div className="ch">📚 Catalogue sources consulted</div>
          <div className="cb">
            {result.sources.map((s) => (
              <div className="src" key={s.number}>
                <div className="srctop">
                  <span className="srcn">{s.number}</span>
                  <span className="srcmeta">
                    <span className="prod">{s.product}</span> · <span className="typ">{s.type}</span> · p.
                    {s.page}
                  </span>
                </div>
                <div className="srctitle">{s.title}</div>
                <div className="srctext">{s.text}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        <div className="ch">◷ Model usage &amp; spend</div>
        <div className="cb">
          <div className="tags" style={{ marginBottom: 0 }}>
            <span className="tag">
              <span className="k">Model</span>
              <span className="v">{result.usage.model}</span>
            </span>
            <span className="tag">
              <span className="k">Cost</span>
              <span className="v">
                ${result.usage.costUsd < 0.01 ? result.usage.costUsd.toFixed(5) : result.usage.costUsd.toFixed(4)}
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
