"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "./AuthProvider";
import { haptic } from "@/lib/api";

const ITEMS = [
  { href: "/", label: "Bosh sahifa", icon: "🏠", match: (p) => p === "/" },
  { href: "/#qidiruv", label: "Qidiruv", icon: "🔎", match: (p) => p === "/" },
  { href: "/favorites", label: "Sevimlilar", icon: "❤️", match: (p) => p.startsWith("/favorites") },
  { href: "/history", label: "Tarix", icon: "🕘", match: (p) => p.startsWith("/history") },
  { href: "/profile", label: "Profil", icon: "👤", match: (p) => p.startsWith("/profile") || p.startsWith("/admin") },
];

export default function BottomNav() {
  const pathname = usePathname() || "/";
  const { isAdmin } = useAuth();
  const items = isAdmin
    ? [...ITEMS.slice(0, 4), { href: "/admin", label: "Admin", icon: "🛠", match: (p) => p.startsWith("/admin") }]
    : ITEMS;

  return (
    <nav className="bottom-nav" aria-label="Asosiy navigatsiya">
      {items.map((item) => (
        <Link
          key={item.label}
          href={item.href}
          onClick={() => haptic("light")}
          className="bottom-nav__item"
          aria-current={item.match(pathname) ? "page" : undefined}
          data-active={item.match(pathname) ? "true" : undefined}
        >
          <span className="bottom-nav__icon" aria-hidden="true">{item.icon}</span>
          <span>{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}
