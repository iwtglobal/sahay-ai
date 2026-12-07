import Link from "next/link";
import Image from "next/image";

export default function NotFound() {
  return (
    <div className="shell py-24 text-center">
      <p className="kicker">404</p>
      <div className="relative mx-auto mt-6 h-60 w-60 overflow-hidden rounded-[1.5rem]">
        <Image
          src="/images/sahay-404.jpg"
          alt="A village crossroads signpost at dusk"
          fill
          className="photo"
        />
      </div>
      <h1 className="page-title mt-6">This page is not in the catalog</h1>
      <p className="mx-auto mt-3 max-w-md text-[var(--ink-2)]">
        The link may be old. Head home or ask RAJSAARTHI AI for a scheme by name.
      </p>
      <div className="mt-8 flex justify-center gap-3">
        <Link href="/" className="btn btn-ghost">
          Home
        </Link>
        <Link href="/chat" className="btn btn-primary">
          Ask RAJSAARTHI AI
        </Link>
      </div>
    </div>
  );
}
