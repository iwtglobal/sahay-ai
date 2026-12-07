"use client";

import { ArrowUpRight } from "@phosphor-icons/react";
import { EligibleScheme, SchemeDocument } from "@/types";
import { trackActivity } from "@/lib/api";

function isHttpUrl(url?: string) {
  return Boolean(url && /^https?:\/\//i.test(url));
}

export function EligibilityResults({
  results,
  onClear,
}: {
  results: EligibleScheme[];
  onClear?: () => void;
}) {
  return (
    <div className="mt-10 max-w-xl space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{results.length} ranked matches</h2>
        {onClear ? (
          <button type="button" onClick={onClear} className="text-sm text-[var(--ink-2)]">
            Clear
          </button>
        ) : null}
      </div>
      {results.length === 0 && (
        <div className="glass p-8 text-center text-[var(--ink-2)]">
          No strong matches. Add occupation or income and try again.
        </div>
      )}
      {results.map((item) => {
        const documents = item.scheme.documents_required || [];
        const extraDocs = Math.max(0, documents.length - 8);
        const applyUrl = isHttpUrl(item.scheme.apply_url) ? item.scheme.apply_url : undefined;
        return (
          <article key={item.scheme.id} className="glass p-5">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-semibold">{item.scheme.name}</h3>
              <span className="scheme-chip match-chip">{Math.round(item.match_score * 100)}%</span>
            </div>
            <p className="mt-2 text-sm text-[var(--ink-2)]">{item.scheme.category}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {item.matched_criteria.map((criterion) => (
                <span key={criterion} className="glass-thin rounded-full px-3 py-1 text-xs">
                  {criterion}
                </span>
              ))}
            </div>
            <div className="mt-4">
              <p className="kicker">Documents required</p>
              {documents.length === 0 ? (
                <p className="mt-2 text-sm text-[var(--ink-2)]">
                  Documents not listed. Check the official portal.
                </p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {documents.slice(0, 8).map((doc: SchemeDocument) => (
                    <li key={doc.name} className="text-sm">
                      <span className="font-medium">{doc.name}</span>
                      {doc.is_mandatory === false && (
                        <span className="ml-2 text-xs text-[var(--ink-2)]">Optional</span>
                      )}
                      {doc.description ? (
                        <p className="text-[var(--ink-2)]">{doc.description}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
              {extraDocs > 0 && (
                <p className="mt-2 text-xs text-[var(--ink-2)]">+{extraDocs} more on the official page</p>
              )}
            </div>
                {applyUrl ? (
                  <a
                    href={applyUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-gold mt-5 w-full justify-between"
                    onClick={() =>
                      void trackActivity({
                        kind: "application",
                        title: item.scheme.name,
                        detail: item.scheme.category,
                        ref: applyUrl,
                      })
                    }
                  >
                Open official page
                <span className="btn-icon">
                  <ArrowUpRight size={16} />
                </span>
              </a>
            ) : (
              <p className="mt-5 text-sm text-[var(--ink-2)]">Official apply link not listed.</p>
            )}
          </article>
        );
      })}
    </div>
  );
}
