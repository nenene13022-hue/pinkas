"use client";

import { AppLink, useHashPath } from "@/lib/hash-router";
import { Suspense } from "react";
import { ChartColumn, CircleAlert, House } from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { useProgress } from "@/components/progress/progress-provider";
import { mistakeIds } from "@/lib/progress-logic";
import { cn } from "@/lib/utils";

const items = [
  {
    href: "/",
    label: "בית",
    icon: House,
    match: (pathname: string) => pathname === "/" || pathname.startsWith("/course"),
  },
  {
    href: "/progress",
    label: "התקדמות",
    icon: ChartColumn,
    match: (pathname: string) => pathname.startsWith("/progress"),
  },
  {
    href: "/review",
    label: "טעויות",
    icon: CircleAlert,
    match: (pathname: string) => pathname.startsWith("/review"),
  },
];

function NavLinks({ pathname }: { pathname: string }) {
  const { state } = useProgress();
  const mistakes = state ? mistakeIds(state).length : 0;

  return (
    <>
      {items.map((item) => {
        const active = pathname ? item.match(pathname) : false;
        const Icon = item.icon;
        return (
          <AppLink
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
              "max-md:flex-col max-md:gap-1 max-md:rounded-none max-md:px-2 max-md:py-2 max-md:text-[11px]",
              active && "bg-accent text-primary max-md:bg-transparent",
            )}
          >
            <span className="relative">
              <Icon className="size-5" aria-hidden />
              {item.href === "/review" && mistakes > 0 ? (
                <span className="absolute -top-1.5 -start-2 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-4 text-white">
                  {mistakes > 9 ? <bdi dir="ltr">9+</bdi> : mistakes}
                </span>
              ) : null}
            </span>
            {item.label}
          </AppLink>
        );
      })}
    </>
  );
}

function ActiveNav({ variant }: { variant: "side" | "bottom" }) {
  const pathname = useHashPath();
  if (variant === "side") {
    return (
      <nav className="mt-8 flex flex-col gap-1" aria-label="ראשי">
        <NavLinks pathname={pathname} />
      </nav>
    );
  }
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/90 backdrop-blur-md md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      aria-label="ראשי"
    >
      <div className="mx-auto grid max-w-lg grid-cols-3">
        <NavLinks pathname={pathname} />
      </div>
    </nav>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        דלג לתוכן
      </a>
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-64 flex-col border-e bg-sidebar/90 px-4 py-6 backdrop-blur-md md:flex">
        <AppLink href="/" className="rounded-2xl px-2 py-1">
          <p className="text-xs font-semibold text-primary">מסלול סוכן ביטוח רב-תחומי</p>
          <p className="text-2xl font-bold tracking-tight">פנקס</p>
        </AppLink>
        <Suspense fallback={<nav className="mt-8 h-36" aria-hidden />}>
          <ActiveNav variant="side" />
        </Suspense>
        <div className="mt-auto flex items-center justify-between px-2">
          <p className="text-xs text-muted-foreground">נשמר במכשיר</p>
          <ThemeToggle />
        </div>
      </aside>

      <div className="md:ps-64">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b bg-background/80 px-4 py-3 backdrop-blur-md md:hidden">
          <AppLink href="/" className="text-lg font-bold tracking-tight">
            פנקס
          </AppLink>
          <ThemeToggle />
        </header>
        <main id="content" className="mx-auto w-full max-w-lg px-4 pb-32 pt-5 md:max-w-3xl md:px-8 md:pb-16 md:pt-8">
          {children}
        </main>
        <Suspense fallback={null}>
          <ActiveNav variant="bottom" />
        </Suspense>
      </div>
    </div>
  );
}
