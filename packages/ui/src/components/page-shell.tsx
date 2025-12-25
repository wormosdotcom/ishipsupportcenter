"use client";

import { Bell, ChevronRight, LucideIcon, Search, Sparkles } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { Button } from "./button";
import { GlassCard } from "./glass-card";
import { Input } from "./input";
import { Pill } from "./pill";
import { cn } from "../lib/utils";
import type * as React from "react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: string;
}

interface PageShellProps {
  title: string;
  description?: string;
  navItems: NavItem[];
  activePath?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export function PageShell({
  title,
  description,
  navItems,
  activePath,
  actions,
  children,
}: PageShellProps) {
  const pathname = usePathname();
  const currentPath = activePath ?? pathname;

  return (
    <div className="relative min-h-screen bg-gradient-to-br from-white via-slate-50 to-slate-100 px-4 py-8 text-slate-900 lg:px-10">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-20 top-10 h-64 w-64 rounded-full bg-white/70 blur-3xl" />
        <div className="absolute right-0 top-32 h-80 w-80 rounded-full bg-slate-200/60 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.8),transparent_45%),radial-gradient(circle_at_80%_0%,rgba(148,163,184,0.18),transparent_35%)]" />
      </div>

      <div className="relative grid gap-6 lg:grid-cols-[250px_1fr]">
        <aside className="space-y-4">
          <GlassCard className="p-5">
            <div className="mb-6 flex items-center gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-inner shadow-slate-500/30">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.22em] text-slate-500">iShip Support</p>
                <p className="text-lg font-semibold text-slate-900">Support Center</p>
              </div>
            </div>
            <nav className="space-y-1.5">
              {navItems.map((item) => {
                const active = currentPath?.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition",
                      active
                        ? "text-slate-900"
                        : "text-slate-500 hover:text-slate-900"
                    )}
                  >
                    <motion.span
                      layoutId="active-nav"
                      transition={{ type: "spring", stiffness: 300, damping: 30 }}
                      className={cn(
                        "absolute inset-0 rounded-xl",
                        active
                          ? "bg-white shadow-[0_14px_40px_-30px_rgba(15,23,42,0.65)]"
                          : "opacity-0"
                      )}
                    />
                    <item.icon className="relative h-4 w-4" />
                    <span className="relative">{item.label}</span>
                    <ChevronRight className="relative ml-auto h-3.5 w-3.5 text-slate-400" />
                    {item.badge ? (
                      <Pill tone="blue" className="relative ml-2">{item.badge}</Pill>
                    ) : null}
                  </Link>
                );
              })}
            </nav>
          </GlassCard>

          <GlassCard className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">Live queue</p>
                <p className="text-xs text-slate-500">Auto-assign via shift slots</p>
              </div>
              <Pill tone="emerald">Online</Pill>
            </div>
            <div className="mt-4 space-y-3 text-xs text-slate-600">
              <div className="flex items-center justify-between rounded-xl bg-white/70 px-3 py-2">
                <span>Open tickets</span>
                <span className="font-semibold text-slate-900">18</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-white/70 px-3 py-2">
                <span>Awaiting email</span>
                <span className="font-semibold text-slate-900">5</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-white/70 px-3 py-2">
                <span>WhatsApp threads</span>
                <span className="font-semibold text-slate-900">7</span>
              </div>
            </div>
          </GlassCard>
        </aside>

        <div className="space-y-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs uppercase tracking-[0.26em] text-slate-500">
                <span>Omni</span>
                <span className="h-px w-8 bg-slate-300" />
                <span>Desk</span>
              </div>
              <h1 className="text-3xl font-semibold text-slate-900">{title}</h1>
              {description ? (
                <p className="mt-1 text-sm text-slate-500">{description}</p>
              ) : null}
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3 rounded-2xl border border-white/70 bg-white/70 px-3 py-2 shadow-sm">
                <Search className="h-4 w-4 text-slate-400" />
                <Input placeholder="Quick search" className="w-48 border-none bg-transparent px-0" />
                <Pill tone="slate" className="hidden sm:inline-flex">⌘ K</Pill>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="subtle" size="sm" className="px-3">
                  <Bell className="mr-2 h-4 w-4" /> Alerts
                </Button>
                {actions}
              </div>
            </div>
          </div>

          <GlassCard className="p-2">
            <div className="grid gap-3 md:grid-cols-3">
              {["Response time", "Closure", "Sentiment"].map((label, idx) => (
                <div
                  key={label}
                  className="rounded-xl bg-white/80 px-4 py-3 shadow-inner shadow-slate-200/70"
                >
                  <p className="text-xs uppercase tracking-[0.24em] text-slate-400">{label}</p>
                  <p className="mt-1 text-xl font-semibold text-slate-900">
                    {idx === 0 && "4m 12s"}
                    {idx === 1 && "92% within SLA"}
                    {idx === 2 && "71% calm/neutral"}
                  </p>
                </div>
              ))}
            </div>
          </GlassCard>

          {children}
        </div>
      </div>
    </div>
  );
}
