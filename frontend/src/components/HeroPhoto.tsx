"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";

export function HeroPhoto() {
  const frameRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const onScroll = () => {
      const offset = Math.min(window.scrollY * 0.12, 48);
      frame.style.transform = `translateY(${offset}px)`;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="bezel h-[min(420px,52dvh)] lg:h-[min(520px,62dvh)]">
      <div ref={frameRef} className="bezel-inner relative h-full will-change-transform">
        <Image
          src="/images/sahay-hero-desk.jpg"
          alt="A citizen speaking with a help-desk officer in a small-town office"
          fill
          priority
          className="photo"
          sizes="(min-width: 1024px) 48vw, 100vw"
        />
      </div>
    </div>
  );
}
