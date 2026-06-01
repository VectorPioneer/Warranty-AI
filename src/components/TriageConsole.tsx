"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SAMPLES } from "@/lib/corpus";
import type { Priority, TriageResponse, WarrantyStatus } from "@/lib/triage-types";

type Status = "idle" | "loading" | "done" | "error";

const WARRANTY_CLASS: Record<WarrantyStatus, string> = {
  "Likely covered": "w-covered",
  "Likely not covered": "w-not",
  "Needs review": "w-review",
  "Not applicable": "w-na",
};

const LOADING_LABELS = [
  "Classifying & routing the ticket…",
  "Checking the warranty policy…",
  "Drafting a grounded reply…",
];

/** Render reply/reason text, turning [n] markers into clickable citation chips. */
function withCitations(text: string, onCite: (n: number) => void) {
  const parts = text.split(/(\[\d+\])/g);
  return parts.map((part, i) => {
    const m = part.match(/^\[(\d+)\]$/);
    if (m) {
      const n = Number(m[1]);
      return (
        <button
          key={i}
          type="button"
          className="cite"
          onClick={() => onCite(n)}
          aria-label={`Jump to source ${n}`}
        >
          {n}
        </button>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export default function TriageConsole() {
  const [message, setMessage] = useState("");
  const [selectedSample, setSelectedSample] = useState<number | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [result, setResult] = useState<TriageResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingLabel, setLoadingLabel] = useState(LOADING_LABELS[0]!);
  const [copied, setCopied] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (status !== "loading") return;
    let i = 0;
    const id = setInterval(() => {
      i = (i + 1) % LOADING_LABELS.length;
      setLoadingLabel(LOADING_LABELS[i]!);
    }, 1100);
    return () => clearInterval(id);
  }, [status]);

  useEffect(() => () => {
    if (highlightTimer.current) clearTimeout(highlightTimer.current);
  }, []);

  const pickSample = (i: number) => {
    setSelectedSample(i);
    setMessage(SAMPLES[i]!.text);
    textareaRef.current?.focus();
  };

  const highlightSource = useCallback((n: number) => {
    const el = document.getElementById(`src-${n}`);
    if (!el) return;
    document.querySelectorAll(".src.hl").forEach((s) => s.classList.remove("hl"));
    el.classList.add("hl");
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    if (highlightTimer.current) clearTimeout(highlightTimer.current);
    highlightTimer.current = setTimeout(() => el.classList.remove("hl"), 2200);
  }, []);

  const run = useCallback(async () => {
    const text = message.trim();
    if (!text) {
      const ta = textareaRef.current;
      ta?.focus();
      ta?.classList.add("invalid");
      setTimeout(() => ta?.classList.remove("invalid"), 900);
      return;
    }
    if (status === "loading") return;

    setStatus("loading");
    setLoadingLabel(LOADING_LABELS[0]!);
    setError(null);
    setResult(null);

    try {
      const res = await fetch("/api/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? `Request failed (${res.status}).`);
        setStatus("error");
        return;
      }
      setResult(data as TriageResponse);
      setStatus("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error.");
      setStatus("error");
    }
  }, [message, status]);

  const copyReply = () => {
    if (!result) return;
    const plain = result.reply.replace(/\s*\[\d+\]/g, "");
    navigator.clipboard
      ?.writeText(plain)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      })
      .catch(() => setCopied(false));
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") run();
  };

  return (
    <div className="grid">
      {/* LEFT — incoming */}
      <section className="panel">
        <div className="phead">
          <span className="ix">✉</span>
          <h2>Inbox</h2>
        </div>
        <div className="pbody">
          <div className="slabel">Customer inbox — pick a message to triage</div>
          <div className="samples inbox">
            {SAMPLES.map((s, i) => (
              <button
                key={s.tag}
                type="button"
                className={`sample inrow${selectedSample === i ? " sel" : ""}`}
                onClick={() => pickSample(i)}
                aria-label={`Open email from ${s.from}: ${s.subject}`}
              >
                <span className="in-main">
                  <span className="in-top">
                    <span className="in-from">{s.from}</span>
                    <span className="tg">{s.tag}</span>
                  </span>
                  <span className="in-subj">{s.subject}</span>
                  <span className="in-snip">{s.text}</span>
                </span>
              </button>
            ))}
          </div>

          <div className="slabel" style={{ marginTop: 6 }}>
            …or paste a different email / question
          </div>
          <textarea
            ref={textareaRef}
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              setSelectedSample(null);
            }}
            onKeyDown={onKeyDown}
            placeholder="Paste a customer email or support question here. e.g. 'My Drovers 4B won't light, I've had it 14 months…'"
          />
          <div className="runrow">
            <button className="run" type="button" onClick={run} disabled={status === "loading"}>
              {status === "loading" ? "Working…" : "Run triage & draft reply"}
            </button>
            <span className="hint">grounded retrieval · reply takes a few seconds</span>
          </div>
        </div>
      </section>

      {/* RIGHT — workspace */}
      <section className="panel b">
        <div className="phead">
          <span className="ix">02</span>
          <h2>Triage &amp; Grounded Response</h2>
        </div>
        <div className="pbody" style={{ padding: 0 }}>
          {status === "idle" && <EmptyState />}
          {status === "loading" && <LoadingStage label={loadingLabel} />}
          {status === "error" && <ErrorState message={error} onRetry={run} />}
          {status === "done" && result && (
            <Results result={result} copied={copied} onCopy={copyReply} onCite={highlightSource} />
          )}
        </div>
      </section>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="empty">
      <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 4h16v12H7l-3 3V4z" />
        <path d="M8 9h8M8 12h5" />
      </svg>
      <div className="big">Nothing in the queue yet</div>
      <div className="sm">
        Pick a sample on the left or paste a customer message, then run it. You&apos;ll see what the
        assistant retrieved, how it triaged the ticket, and the reply it drafted.
      </div>
    </div>
  );
}

function LoadingStage({ label }: { label: string }) {
  return (
    <div className="stage">
      <div className="stepline done">
        <span className="sdot">
          <svg className="chk" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </span>
        Retrieving the top matches from the knowledge base
      </div>
      <div className="stepline active">
        <span className="sdot">
          <span className="spin" />
        </span>
        <span>{label}</span>
      </div>
      <div className="stepline">
        <span className="sdot" />
        Drafting a grounded reply
      </div>
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string | null; onRetry: () => void }) {
  return (
    <div style={{ padding: 18 }}>
      <div className="err">
        <b>Couldn&apos;t complete the triage.</b> The request to the server failed — often a momentary
        network or rate-limit blip, or a missing API key. <i>{message}</i>
        <div className="retry">
          <button className="run" type="button" onClick={onRetry}>
            Retry
          </button>
        </div>
      </div>
    </div>
  );
}

function ConfidenceMeter({ value }: { value: number }) {
  const pct = Math.round(value * 100);
  const cls = value < 0.6 ? "lo" : value < 0.8 ? "mid" : "hi";
  return (
    <div className="conf">
      <span className="conf-k">Model confidence</span>
      <span className="conf-track">
        <i className={`conf-fill ${cls}`} style={{ width: `${pct}%` }} />
      </span>
      <span className={`conf-v ${cls}`}>{pct}%</span>
    </div>
  );
}

function Results({
  result,
  copied,
  onCopy,
  onCite,
}: {
  result: TriageResponse;
  copied: boolean;
  onCopy: () => void;
  onCite: (n: number) => void;
}) {
  const prio = (["Urgent", "High", "Normal", "Low"] as Priority[]).includes(result.priority)
    ? result.priority
    : "Normal";
  const wcls = WARRANTY_CLASS[result.warranty.status] ?? "w-na";
  const cl = result.warranty.consumerLawConsideration;
  const usd = result.usage.costUsd;

  return (
    <div className="res">
      {/* Triage */}
      <div className="card">
        <div className="ch">▣ Ticket triage</div>
        <div className="cb">
          {result.escalation.escalated && (
            <div className="escbanner">
              <span className="escicon">⤴</span>
              <div>
                <div className="esctitle">Escalated to a human manager</div>
                <div className="escreasons">{result.escalation.reasons.join(" · ")}</div>
              </div>
            </div>
          )}
          <div className="tags">
            <span className="tag cat">
              <span className="k">Category</span>
              <span className="v">{result.category}</span>
            </span>
            <span className="tag">
              <span className="k">Component</span>
              <span className="v">{result.component}</span>
            </span>
            <span className={`tag prio-${prio}`}>
              <span className="k">Priority</span>
              <span className="v">{prio}</span>
            </span>
            <span className="tag">
              <span className="k">Route to</span>
              <span className="v">{result.queue}</span>
            </span>
          </div>
          <div className="summary">{result.summary}</div>
          <ConfidenceMeter value={result.confidence} />
        </div>
      </div>

      {/* Warranty */}
      <div className="card">
        <div className="ch">⚖ Warranty determination · stated policy</div>
        <div className="cb">
          <div className="warr">
            <span className={`wbadge ${wcls}`}>{result.warranty.status}</span>
            <span className="wreason">{withCitations(result.warranty.reason, onCite)}</span>
          </div>
          {cl.flag && (
            <div className="clcallout">
              <div className="cltitle">⚑ Consumer-guarantee consideration — human/legal review</div>
              <div className="cltext">{withCitations(cl.note, onCite)}</div>
              <div className="clfoot">Decision support only · not a legal determination.</div>
            </div>
          )}
        </div>
      </div>

      {/* Reply */}
      <div className="card">
        <div className="ch">✎ Drafted reply</div>
        <div className="cb">
          <div className="reply">{withCitations(result.reply, onCite)}</div>
          <div className="replyfoot">
            <span className="review-note">● agent review before sending</span>
            <button className="copy" type="button" onClick={onCopy}>
              {copied ? "Copied ✓" : "Copy reply"}
            </button>
          </div>
        </div>
      </div>

      {/* Sources */}
      <div className="card">
        <div className="ch">📚 Knowledge sources consulted</div>
        <div className="cb">
          {result.sources.map((s) => (
            <div className="src" id={`src-${s.number}`} key={s.number}>
              <div className="srctop">
                <span className="srcn">{s.number}</span>
                <span className="srcmeta">
                  <span className="prod">{s.product}</span> · <span className="typ">{s.type}</span> · p.
                  {s.page}
                </span>
              </div>
              <div className="srctitle">{s.title}</div>
              <div className="srctext">{s.text}</div>
              <div className="relbar">
                <i style={{ width: `${s.relevance}%` }} />
              </div>
              <div className="relpct">retrieval match {s.relevance}%</div>
            </div>
          ))}
        </div>
      </div>

      {/* Usage / spend */}
      <div className="card">
        <div className="ch">◷ Model usage &amp; spend</div>
        <div className="cb">
          <div className="tags" style={{ marginBottom: 0 }}>
            <span className="tag">
              <span className="k">Model</span>
              <span className="v">{result.usage.model}</span>
            </span>
            <span className="tag">
              <span className="k">Input tok</span>
              <span className="v">{result.usage.inputTokens.toLocaleString()}</span>
            </span>
            <span className="tag">
              <span className="k">Output tok</span>
              <span className="v">{result.usage.outputTokens.toLocaleString()}</span>
            </span>
            <span className="tag">
              <span className="k">Cost</span>
              <span className="v">${usd < 0.01 ? usd.toFixed(5) : usd.toFixed(4)}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
