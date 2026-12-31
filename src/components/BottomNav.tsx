"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { clearAppBadge, markMessagesRead, unreadMessages } from "@/lib/unread";
import type { Access } from "@/lib/types";
import { useFamily } from "./FamilyProvider";

const items: {
  href: string;
  label: string;
  icon: ReactNode;
  access: Access[];
  multi?: boolean;
  /** Pestaña del círculo que estás viendo: lleva su nombre */
  circle?: boolean;
  /** Solo para abuelos */
  grand?: boolean;
}[] = [
  {
    href: "/",
    label: "Inicio",
    access: ["full", "care", "calendar", "pets"],
    icon: (
      <>
        <circle cx="12" cy="12" r="3" />
        <circle cx="12" cy="12" r="9" strokeDasharray="3 3" />
        <circle cx="12" cy="3" r="1.6" fill="currentColor" />
        <circle cx="20" cy="15" r="1.6" fill="currentColor" />
        <circle cx="4" cy="15" r="1.6" fill="currentColor" />
      </>
    ),
  },
  {
    href: "/hoy",
    label: "Hoy",
    access: ["full", "care", "calendar"],
    circle: true,
    icon: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
      </>
    ),
  },
  {
    href: "/todas",
    label: "Nietos",
    access: ["full", "care", "calendar", "pets"],
    grand: true,
    icon: (
      <>
        <circle cx="8" cy="9" r="3" />
        <circle cx="16" cy="9" r="3" />
        <path d="M2.5 20v-1a4 4 0 0 1 4-4h3a4 4 0 0 1 4 4v1M13.5 15.5a4 4 0 0 1 1-.5h3a4 4 0 0 1 4 4v1" />
      </>
    ),
  },
  {
    href: "/calendario",
    label: "Calendario",
    access: ["full", "care", "calendar"],
    icon: (
      <>
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </>
    ),
  },
  {
    href: "/gastos",
    label: "Gastos",
    access: ["full"],
    icon: (
      <>
        <rect x="2" y="6" width="20" height="14" rx="2" />
        <path d="M2 10h20M6 15h4" />
      </>
    ),
  },
  {
    href: "/mensajes",
    label: "Mensajes",
    access: ["full"],
    icon: (
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    ),
  },
];

export function BottomNav() {
  const pathname = usePathname();
  const { access, families, family, userId, isGrandparent , selfCare } = useFamily();
  const [unread, setUnread] = useState(0);

  // Mensajes sin leer y numerito del icono
  useEffect(() => {
    let alive = true;
    async function check() {
      if (document.visibilityState !== "visible") return;
      clearAppBadge();
      if (access !== "full") return;
      if (pathname.startsWith("/mensajes")) {
        markMessagesRead(family.id);
        if (alive) setUnread(0);
        return;
      }
      const n = await unreadMessages(family.id, userId);
      if (alive) setUnread(n);
    }
    check();
    const id = setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      alive = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
      if (pathname.startsWith("/mensajes")) markMessagesRead(family.id);
    };
  }, [pathname, family.id, userId, access]);

  const circleName = selfCare ? "Mi cuidado" : (family.name.split(" y ")[0] ?? family.name).replace(/^Cuidado de /, "");
  const visible = items
    .filter((i) => i.access.includes(access) && (!i.multi || families.length > 1) && (!i.grand || isGrandparent))
    .map((i) => (i.circle ? { ...i, label: circleName.length > 10 ? `${circleName.slice(0, 9)}…` : circleName } : i));
  if (visible.length < 2) return null;
  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-10 border-t print:hidden border-line bg-white pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto flex max-w-md justify-around pt-2.5 pb-2">
        {visible.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 min-w-12 flex-col items-center gap-0.5 text-[11px] ${
                active ? "font-extrabold text-mama" : "font-semibold text-muted"
              }`}
            >
              <span className="relative">
                {item.href === "/mensajes" && unread > 0 && (
                  <span
                    className="absolute -top-1.5 -right-2.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#E5484D] px-1 text-[10px] font-extrabold text-white"
                    aria-label={`${unread} sin leer`}
                  >
                    {unread > 9 ? "9+" : unread}
                  </span>
                )}
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  {item.icon}
                </svg>
              </span>
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
