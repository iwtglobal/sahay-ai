"use client";

import { usePathname } from "next/navigation";

export function BodyFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return <div className={pathname === "/chat" ? "page-chat" : undefined}>{children}</div>;
}
