"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, X } from "@phosphor-icons/react";
import Image from "next/image";
import { getCategories, getSchemeDetails, getSchemes } from "@/lib/api";
import { Scheme, SchemeListItem } from "@/types";

function formatCategoryLabel(category: string) {
  return category.split(",")[0]?.replace(/\s+/g, " ").trim() || "General";
}

export default function SchemesPage() {
  const [schemes, setSchemes] = useState<SchemeListItem[]>([]);
  const [categories, setCategories] = useState<string[]>(["All"]);
  const [activeCategory, setActiveCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [selectedScheme, setSelectedScheme] = useState<Scheme | null>(null);
  const [isDetailsLoading, setIsDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");

  useEffect(() => {
    getCategories()
      .then((data) => {
        const payload = data as { categories: string[] };
        setCategories(["All", ...payload.categories]);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const timer = setTimeout(async () => {
      setIsLoading(true);
      try {
        const data = (await getSchemes(
          page,
          12,
          activeCategory === "All" ? undefined : activeCategory,
          undefined,
          search || undefined,
        )) as { schemes: SchemeListItem[]; total_pages: number; total: number };
        setSchemes(data.schemes);
        setTotalPages(data.total_pages);
        setTotal(data.total);
      } catch (error) {
        console.error(error);
      } finally {
        setIsLoading(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [page, activeCategory, search]);

  const closeDetails = () => {
    setSelectedScheme(null);
    setDetailsError("");
    setIsDetailsLoading(false);
  };

  const openSchemeDetails = async (schemeId: string) => {
    setIsDetailsLoading(true);
    setDetailsError("");
    try {
      setSelectedScheme((await getSchemeDetails(schemeId)) as Scheme);
    } catch {
      setDetailsError("Could not load this scheme. Try again.");
    } finally {
      setIsDetailsLoading(false);
    }
  };

  return (
    <div className="shell py-10 md:py-14">
      <h1 className="page-title">Scheme catalog</h1>
      <p className="lede mt-3">
        {total ? `${total} curated central schemes.` : "Flagship central schemes with official apply links."}
      </p>

      <div className="field mt-8">
        <label htmlFor="scheme-search">Search schemes</label>
        <input
          id="scheme-search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          placeholder="Name, benefit, or keyword"
        />
      </div>

      <div className="chip-scroll mt-5 pb-2">
        {categories.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => {
              setActiveCategory(category);
              setPage(1);
            }}
            className={`whitespace-nowrap rounded-full px-4 py-2 text-sm ${
              activeCategory === category
                ? "bg-[var(--cta)] text-[var(--cta-fg)]"
                : "glass-thin"
            }`}
            style={{ minHeight: 44 }}
          >
            {formatCategoryLabel(category)}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((item) => (
            <div key={item} className="skeleton h-40" />
          ))}
        </div>
      ) : schemes.length > 0 ? (
        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {schemes.map((scheme) => (
            <button
              key={scheme.id}
              type="button"
              onClick={() => openSchemeDetails(scheme.id)}
              className="glass p-6 text-left"
            >
              <p className="scheme-chip">{formatCategoryLabel(scheme.category)}</p>
              <h2 className="mt-4 text-xl font-semibold leading-snug">{scheme.name}</h2>
              <p className="mt-3 text-sm leading-6 text-[var(--ink-2)]">
                {scheme.eligibility_summary || "Open for full details"}
              </p>
              {scheme.benefit_summary && (
                <p className="mt-4 text-sm font-medium">{scheme.benefit_summary}</p>
              )}
            </button>
          ))}
        </div>
      ) : (
        <div className="glass mx-auto mt-10 max-w-md p-10 text-center">
          <div className="relative mx-auto mb-5 h-40 w-40 overflow-hidden rounded-[1.25rem]">
            <Image
              src="/images/sahay-empty-schemes.jpg"
              alt="An empty wooden filing drawer in a quiet office"
              fill
              className="photo"
            />
          </div>
          <p className="font-semibold">No schemes matched that search</p>
          <p className="mt-2 text-sm text-[var(--ink-2)]">Try a scheme name or clear the category filter.</p>
          <button
            type="button"
            className="btn btn-ghost mt-5"
            onClick={() => {
              setSearch("");
              setActiveCategory("All");
            }}
          >
            Clear filters
          </button>
        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-10 flex items-center justify-center gap-6 text-sm">
          <button type="button" disabled={page === 1} onClick={() => setPage((value) => value - 1)}>
            Previous
          </button>
          <span className="text-[var(--ink-3)]">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page === totalPages}
            onClick={() => setPage((value) => value + 1)}
          >
            Next
          </button>
        </div>
      )}

      {(isDetailsLoading || selectedScheme || detailsError) && (
        <div
          className="sheet-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Scheme details"
          onClick={closeDetails}
        >
          <div className="sheet-panel glass" onClick={(event) => event.stopPropagation()}>
            <div className="sheet-handle md:hidden" />
            <div className="p-6">
              <div className="flex items-start justify-between gap-4">
                <h2 className="text-xl font-semibold">Scheme details</h2>
                <button type="button" className="icon-btn" aria-label="Close details" onClick={closeDetails}>
                  <X size={16} />
                </button>
              </div>
              {isDetailsLoading && <p className="mt-6 text-sm text-[var(--ink-2)]">Loading details...</p>}
              {detailsError && (
                <p className="mt-6 text-sm" style={{ color: "var(--err)" }}>
                  {detailsError}
                </p>
              )}
              {selectedScheme && !isDetailsLoading && (
                <div className="mt-5 space-y-5">
                  <p className="scheme-chip">{formatCategoryLabel(selectedScheme.category)}</p>
                  <h3 className="text-2xl font-semibold">{selectedScheme.name}</h3>
                  <p className="text-sm leading-7 text-[var(--ink-2)]">{selectedScheme.description}</p>
                  <div className="grid gap-3">
                    <div className="glass-thin rounded-2xl p-4">
                      <p className="kicker">Benefit</p>
                      <p className="mt-2 text-sm">
                        {selectedScheme.benefit_amount || selectedScheme.benefits || "See official page"}
                      </p>
                    </div>
                    <div className="glass-thin rounded-2xl p-4">
                      <p className="kicker">Eligibility</p>
                      <p className="mt-2 text-sm">{selectedScheme.eligibility_summary}</p>
                    </div>
                    <div className="glass-thin rounded-2xl p-4">
                      <p className="kicker">How to apply</p>
                      <p className="mt-2 text-sm leading-7">{selectedScheme.application_process}</p>
                    </div>
                  </div>
                  {selectedScheme.apply_url && (
                    <a
                      href={selectedScheme.apply_url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-gold w-full justify-between"
                    >
                      Open official page
                      <span className="btn-icon">
                        <ArrowUpRight size={16} />
                      </span>
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
