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
}[] = [
  {
    href: "/",
    label: "Hoy",
    access: ["full", "care", "calendar"],
    icon: (
      <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />
    ),
  },
  {
    href: "/todas",
    label: "Todas",
    access: ["full", "care", "calendar", "pets"],
    multi: true,
    icon: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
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
    href: "/familia",
    label: "Familia",
    access: ["full", "care", "calendar", "pets"],
    icon: (
      <>
        <circle cx="9" cy="7" r="4" />
        <path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2M16 3.13a4 4 0 0 1 0 7.75M22 21v-2a4 4 0 0 0-3-3.87" />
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
  const { access, families, family, userId } = useFamily();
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

  const grandparent =
    families.length > 0 && families.every((f) => f.role === "otro");
  const visible = items
    .filter(
      (i) =>
        i.access.includes(access) &&
        (!i.multi || families.length > 1 || grandparent),
    )
    .map((i) => (i.multi && grandparent ? { ...i, label: "Nietos" } : i));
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
