"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/dashboard", label: "Home", match: ["/", "/dashboard", "/manage"], d: "M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5" },
  { href: "/calendar", label: "Calendar", match: ["/calendar"], d: "M4 6h16v15H4zM4 10.5h16M8 3v4M16 3v4" },
  { href: "/generator", label: "Create", match: ["/generator", "/post", "/generate-video"], d: "M12 5v14M5 12h14" },
  { href: "/gallery", label: "Posts", match: ["/gallery"], d: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" },
  { href: "/media", label: "Photos", match: ["/media"], d: "M3 7h4l2-3h6l2 3h4v13H3zM12 17a4 4 0 100-8 4 4 0 000 8z" },
];

/** Phone navigation: every main screen is one tap away. */
export default function TabBar() {
  const path = usePathname() || "/";
  const active = TABS.find((t) => t.match.includes(path));
  if (!active) return null; // sign-in, plans, legal pages
  return (
    <nav className="tab-bar" aria-label="Main">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} aria-current={t === active ? "page" : undefined} className={t.label === "Create" ? "create" : undefined}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={t.d} /></svg>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
