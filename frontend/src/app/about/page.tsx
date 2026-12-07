import Link from "next/link";
import Image from "next/image";

export const metadata = {
  title: "About RAJSAARTHI AI",
  description: "Why RAJSAARTHI AI exists and how the scheme catalog is built.",
};

export default function AboutPage() {
  return (
    <div className="shell max-w-[720px] py-12 md:py-16">
      <h1 className="page-title">Built to cut through scheme noise</h1>
      <p className="lede mt-4">
        Most people do not fail eligibility. They never find the right portal. RAJSAARTHI AI is a retrieval
        layer over official records, not a replacement for government websites.
      </p>

      <div className="bezel mt-10">
        <div className="bezel-inner relative h-[240px] md:h-[320px]">
          <Image
            src="/images/sahay-about-csc.jpg"
            alt="A Common Service Centre kiosk in a market lane, with an operator helping a visitor"
            fill
            className="photo"
            sizes="(min-width: 768px) 720px, 100vw"
          />
        </div>
      </div>
      <p className="mt-3 text-[13px] text-[var(--ink-2)]">
        Common Service Centres remain the last mile for many applications. RAJSAARTHI AI only points the way.
      </p>

      <div className="mt-12 grid gap-6">
        <section className="glass p-8">
          <h2 className="text-2xl font-semibold">How answers are produced</h2>
          <p className="mt-4 leading-7 text-[var(--ink-2)]">
            Each scheme is stored as a structured record: benefits, eligibility rules, documents, and the
            official URL. Search is lexical (BM25 plus aliases). The language model may only speak from
            those records.
          </p>
        </section>
        <section className="glass p-8">
          <h2 className="text-2xl font-semibold">What we will not do</h2>
          <ul className="mt-5 space-y-3 text-sm leading-7 text-[var(--ink-2)]">
            <li>Invent benefit amounts or deadlines</li>
            <li>Submit applications on your behalf</li>
            <li>Replace Aadhaar, bank, or ministry verification</li>
          </ul>
        </section>
      </div>

      <Link href="/chat" className="btn btn-primary mt-10">
        Ask RAJSAARTHI AI
      </Link>
    </div>
  );
}
