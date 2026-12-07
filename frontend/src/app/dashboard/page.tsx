"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChatText, MagnifyingGlass, IdentificationCard } from "@phosphor-icons/react";
import { getDashboard, setAuthToken } from "@/lib/api";
import { ActivityEvent, CitizenUser } from "@/types";
import { useLanguage } from "@/components/LanguageProvider";

function group(activity: ActivityEvent[], kind: ActivityEvent["kind"]) {
  return activity.filter((item) => item.kind === kind);
}

export default function DashboardPage() {
  const { language } = useLanguage();
  const [user, setUser] = useState<CitizenUser | null>(null);
  const [counts, setCounts] = useState({ search: 0, chat: 0, application: 0, wizard: 0 });
  const [activity, setActivity] = useState<ActivityEvent[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    getDashboard()
      .then((data) => {
        setUser(data.user);
        setCounts(data.counts);
        setActivity(data.activity);
      })
      .catch(() => setError("Sign in to see your activity."));
  }, []);

  if (error) {
    return (
      <div className="shell py-10 md:py-14">
        <h1 className="page-title">Activity</h1>
        <p className="lede mt-3">{error}</p>
        <Link href="/signup" className="btn btn-primary mt-6">
          Sign in
        </Link>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="shell py-10 md:py-14">
        <p className="text-[var(--ink-2)]">Loading activity…</p>
      </div>
    );
  }

  const searches = group(activity, "search");
  const chats = group(activity, "chat");
  const applications = group(activity, "application");

  return (
    <div className="shell py-10 md:py-14">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="page-title">{language === "hi" ? "आपकी गतिविधि" : "Your activity"}</h1>
          <p className="lede mt-3">
            {user.full_name || user.mobile} · {language === "hi" ? "खोज, बातचीत, आवेदन" : "Searches, chats, applications"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/chat" className="btn btn-primary">
            <ChatText size={16} />
            {language === "hi" ? "चैट" : "Chat"}
          </Link>
          <Link href="/signup" className="btn btn-ghost">
            {language === "hi" ? "खाता संपादित करें" : "Edit account"}
          </Link>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setAuthToken(null);
              window.location.href = "/signup";
            }}
          >
            {language === "hi" ? "साइन आउट" : "Sign out"}
          </button>
        </div>
      </div>

      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: language === "hi" ? "खोज" : "Searches", value: counts.search, icon: MagnifyingGlass },
          { label: language === "hi" ? "चैट" : "Chats", value: counts.chat, icon: ChatText },
          { label: language === "hi" ? "आवेदन" : "Applications", value: counts.application, icon: IdentificationCard },
          { label: language === "hi" ? "चरण" : "Wizard saves", value: counts.wizard, icon: IdentificationCard },
        ].map((card) => (
          <article key={card.label} className="glass p-5">
            <p className="kicker">{card.label}</p>
            <p className="mt-2 text-3xl font-semibold">{card.value}</p>
          </article>
        ))}
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-3">
        <ActivityColumn title={language === "hi" ? "पिछली खोज" : "Previous searches"} items={searches} empty="No searches yet." />
        <ActivityColumn title={language === "hi" ? "बातचीत" : "Communication"} items={chats} empty="No chats yet. Open Ask RAJSAARTHI AI." />
        <ActivityColumn title={language === "hi" ? "आवेदन" : "Applications"} items={applications} empty="No official apply clicks yet." />
      </div>
    </div>
  );
}

function ActivityColumn({
  title,
  items,
  empty,
}: {
  title: string;
  items: ActivityEvent[];
  empty: string;
}) {
  return (
    <section className="glass p-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      <ul className="mt-4 space-y-3 text-sm">
        {items.length === 0 && <li className="text-[var(--ink-2)]">{empty}</li>}
        {items.map((item) => (
          <li key={item.id}>
            <p className="font-medium">{item.title}</p>
            {item.detail ? <p className="text-[var(--ink-2)]">{item.detail}</p> : null}
            <p className="mt-1 text-xs text-[var(--ink-3)]">
              {new Date(item.created_at).toLocaleString()}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
