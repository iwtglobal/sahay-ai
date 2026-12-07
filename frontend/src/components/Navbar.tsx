"use client";

import { ArrowUpRight, List, X } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ThemeToggle } from "./ThemeToggle";
import { BrandMark } from "./BrandMark";
import { BRAND_ASK } from "@/lib/brand";
import { LanguageSelector } from "./LanguageSelector";
import { useLanguage } from "./LanguageProvider";

const navLinks = [
  { href: "/", label: "Home" },
  { href: "/schemes", label: "Schemes" },
  { href: "/eligibility", label: "Eligibility" },
  { href: "/chat", label: "Chat" },
  { href: "/dashboard", label: "Activity" },
  { href: "/signup", label: "Sign in" },
];

export function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const { language, setLanguage } = useLanguage();

  useEffect(() => {
    setSignedIn(Boolean(localStorage.getItem("sahay_token")));
  }, [pathname]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      <header className="island-nav glass-thin">
        <Link href="/" className="wordmark">
          <BrandMark />
        </Link>
        <nav className="nav-links" aria-label="Primary">
          {navLinks.map((link) => {
            const href = link.href === "/signup" && signedIn ? "/account" : link.href;
            return (
            <Link
              key={link.href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
            >
              {link.href === "/signup" && signedIn ? "Account" : link.label}
            </Link>
            );
          })}
        </nav>
        <div className="flex items-center gap-2">
          <LanguageSelector value={language} onChange={setLanguage} compact />
          <ThemeToggle />
          <Link href="/chat" className="btn btn-primary nav-cta">
            {BRAND_ASK}
            <span className="btn-icon">
              <ArrowUpRight size={16} />
            </span>
          </Link>
          <button
            type="button"
            className="icon-btn nav-toggle"
            onClick={() => setOpen((value) => !value)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
          >
            {open ? <X size={18} /> : <List size={18} />}
          </button>
        </div>
      </header>
      {open && (
        <div
          className="sheet-overlay md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          onClick={() => setOpen(false)}
        >
          <div className="sheet-panel glass" onClick={(event) => event.stopPropagation()}>
            <div className="sheet-handle" />
            <nav className="flex flex-col gap-1 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              {navLinks.map((link) => {
                const href = link.href === "/signup" && signedIn ? "/account" : link.href;
                return (
                <Link
                  key={link.href}
                  href={href}
                  className="rounded-2xl px-4 py-3 text-[var(--ink)]"
                  style={{ minHeight: 48 }}
                  aria-current={pathname === href ? "page" : undefined}
                >
                  {link.href === "/signup" && signedIn ? "Account" : link.label}
                </Link>
                );
              })}
              <Link href="/chat" className="btn btn-primary mt-3 w-full justify-between">
                {BRAND_ASK}
                <span className="btn-icon">
                  <ArrowUpRight size={16} />
                </span>
              </Link>
            </nav>
          </div>
        </div>
      )}
    </>
  );
}
