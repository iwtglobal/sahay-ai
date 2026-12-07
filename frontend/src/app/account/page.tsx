"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getCurrentUser, setAuthToken } from "@/lib/api";
import { CitizenDocument, CitizenUser, KycRecord } from "@/types";

export default function AccountPage() {
  const [user, setUser] = useState<CitizenUser | null>(null);
  const [kyc, setKyc] = useState<KycRecord[]>([]);
  const [documents, setDocuments] = useState<CitizenDocument[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    getCurrentUser()
      .then((data) => {
        setUser(data.user);
        setKyc(data.kyc);
        setDocuments(data.documents);
      })
      .catch(() => setError("Sign in to view your account."));
  }, []);

  if (error) {
    return (
      <div className="shell py-10 md:py-14">
        <h1 className="page-title">Account</h1>
        <p className="lede mt-3">{error}</p>
        <Link href="/signup" className="btn btn-primary mt-6">
          Sign in with mobile
        </Link>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="shell py-10 md:py-14">
        <p className="text-[var(--ink-2)]">Loading account…</p>
      </div>
    );
  }

  return (
    <div className="shell py-10 md:py-14">
      <h1 className="page-title">{user.full_name || "Citizen account"}</h1>
      <p className="lede mt-3">
        {user.mobile}
        {user.district || user.state
          ? ` · ${[user.district, user.state].filter(Boolean).join(", ")}`
          : ""}
      </p>

      <div className="mt-8 grid max-w-3xl gap-4 md:grid-cols-2">
        <article className="glass p-5">
          <p className="kicker">KYC</p>
          <p className="mt-2 text-sm text-[var(--ink-2)]">Onboarding: {user.onboarding_step}</p>
          <ul className="mt-3 space-y-2 text-sm">
            {kyc.length === 0 && <li className="text-[var(--ink-2)]">No identity lookups yet.</li>}
            {kyc.map((item) => (
              <li key={`${item.provider}-${item.id}`}>
                {item.provider} · {item.status}
                {item.masked_id ? ` · ${item.masked_id}` : ""}
              </li>
            ))}
          </ul>
        </article>
        <article className="glass p-5">
          <p className="kicker">Documents</p>
          <ul className="mt-3 space-y-2 text-sm">
            {documents.length === 0 && <li className="text-[var(--ink-2)]">No uploads yet.</li>}
            {documents.map((doc) => (
              <li key={doc.id}>
                {doc.doc_type}: {doc.original_name}
              </li>
            ))}
          </ul>
        </article>
      </div>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/signup" className="btn btn-ghost">
          Edit onboarding
        </Link>
        <Link href="/chat" className="btn btn-primary">
          Chat
        </Link>
        <Link href="/dashboard" className="btn btn-ghost">
          Activity
        </Link>
        <Link href="/eligibility" className="btn btn-ghost">
          Public eligibility check
        </Link>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            setAuthToken(null);
            window.location.href = "/signup";
          }}
        >
          Sign out
        </button>
      </div>
    </div>
  );
}
