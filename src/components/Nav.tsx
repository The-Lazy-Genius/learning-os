"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Users, BookOpenCheck, Settings, LogIn } from "lucide-react";
import { StatusPill } from "./StatusPill";
import { BRAND } from "@/lib/brand";

const items = [
  { href: "/", label: "Lab results", icon: LayoutDashboard },
  { href: "/learners", label: "Learners", icon: Users },
  { href: "/questions", label: "Questions", icon: BookOpenCheck },
  { href: "/login", label: "Learner sign-in", icon: LogIn },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Nav() {
  const path = usePathname();
  if (path.startsWith("/learn/") || path === "/login" || path === "/me") return null; // learner screens: no admin chrome
  return (
    <aside className="hidden md:flex w-60 shrink-0 flex-col border-r border-line px-4 py-6 sticky top-0 h-screen">
      <Link href="/" className="px-2 mb-8 block">
        <div className="font-brand text-[1.35rem] leading-none tracking-tight">
          {BRAND.wordmark[0]} <span className="hl text-ember">{BRAND.wordmark[1]}</span>
        </div>
        <div className="label mt-2">by {BRAND.owner}</div>
      </Link>
      <nav className="flex flex-col gap-1">
        {items.map(({ href, label, icon: Icon }) => {
          const on = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all ${on ? "bg-surface-2 text-fg shadow-[inset_0_0_0_1px_var(--line-strong)]" : "text-fg-dim hover:text-fg hover:bg-surface"}`}
            >
              <Icon size={16} className={on ? "text-ember" : ""} />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto space-y-3">
        <StatusPill />
        <p className="px-2 text-[11px] leading-relaxed text-fg-muted">{BRAND.tagline}</p>
      </div>
    </aside>
  );
}
