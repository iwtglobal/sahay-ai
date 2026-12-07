import Link from "next/link";
import { BrandMark } from "./BrandMark";
import { BRAND, BRAND_ASK } from "@/lib/brand";

export function Footer() {
  return (
    <footer className="footer">
      <div className="shell grid gap-10 md:grid-cols-[1.4fr_0.8fr_0.8fr]">
        <div>
          <p className="wordmark text-xl">
            <BrandMark />
          </p>
          <p className="mt-4 max-w-[36ch] text-sm leading-7 text-[var(--ink-2)]">
            A public-interest guide to central welfare schemes. We point you to official
            portals. We do not submit applications for you.
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold">Product</p>
          <ul className="mt-4 space-y-3 text-sm text-[var(--ink-2)]">
            <li>
              <Link href="/schemes">Browse schemes</Link>
            </li>
            <li>
              <Link href="/eligibility">Check eligibility</Link>
            </li>
            <li>
              <Link href="/signup">Create account</Link>
            </li>
            <li>
              <Link href="/chat">{BRAND_ASK}</Link>
            </li>
            <li>
              <Link href="/about">About</Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold">Official sources</p>
          <ul className="mt-4 space-y-3 text-sm text-[var(--ink-2)]">
            <li>
              <a href="https://www.myscheme.gov.in/" target="_blank" rel="noreferrer">
                myScheme
              </a>
            </li>
            <li>
              <a href="https://pmkisan.gov.in/" target="_blank" rel="noreferrer">
                PM-KISAN
              </a>
            </li>
            <li>
              <a href="https://www.pmjay.gov.in/" target="_blank" rel="noreferrer">
                Ayushman Bharat
              </a>
            </li>
          </ul>
        </div>
      </div>
      <div className="shell mt-10 flex flex-col gap-2 border-t border-[var(--line)] pt-5 text-xs text-[var(--ink-3)] md:flex-row md:justify-between">
        <p>
          © 2026 {BRAND}. Informational guidance only.{" "}
          <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link>
        </p>
        <p>Confirm amounts and eligibility on the ministry website before you apply.</p>
      </div>
    </footer>
  );
}
