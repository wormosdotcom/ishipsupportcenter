import Link from "next/link";
import { ArrowRight, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { Button, GlassCard, Input, Pill } from "@wormos/ui";

export default function LoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-16">
      <div className="grid w-full max-w-4xl gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <GlassCard className="relative overflow-hidden">
          <div className="flex items-center gap-3 text-xs uppercase tracking-[0.3em] text-slate-500">
            <Sparkles className="h-4 w-4" />
            <span>iShip Support Center</span>
          </div>
          <h1 className="mt-3 text-3xl font-semibold text-slate-900">
            Welcome to iShip Support
          </h1>
          <p className="mt-2 max-w-xl text-sm text-slate-500">
            Secure sign-in for support operators. Keep email and WhatsApp conversations synchronized while you triage, assign, and resolve tickets in one clear surface.
          </p>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-white/80 p-4 shadow-inner shadow-slate-200/70">
              <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Shift SLA</p>
              <p className="mt-1 text-xl font-semibold text-slate-900">8h closure target</p>
            </div>
            <div className="rounded-2xl bg-white/80 p-4 shadow-inner shadow-slate-200/70">
              <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Channels</p>
              <p className="mt-1 text-xl font-semibold text-slate-900">Email + WhatsApp</p>
            </div>
          </div>

          <div className="mt-6 flex items-center gap-2 text-sm text-slate-600">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            SSO-ready and audited event trails for admin review.
          </div>
        </GlassCard>

        <GlassCard className="relative">
          <div className="mb-6 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.26em] text-slate-400">Secure login</p>
              <p className="text-lg font-semibold text-slate-900">Agent workspace</p>
            </div>
            <Pill tone="emerald">Status: Ok</Pill>
          </div>
          <form className="space-y-4">
            <div>
              <label className="text-xs uppercase tracking-[0.2em] text-slate-500">
                Email
              </label>
              <Input className="mt-2" placeholder="agent@iship.com" type="email" required />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs uppercase tracking-[0.2em] text-slate-500">
                  Password
                </label>
                <Link href="#" className="text-xs text-slate-500 hover:text-slate-800">
                  Forgot?
                </Link>
              </div>
              <Input className="mt-2" placeholder="••••••••" type="password" required />
            </div>
            <Button className="w-full" type="submit">
              Enter workspace <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </form>

          <div className="mt-6 flex items-center justify-between rounded-2xl border border-white/60 bg-white/70 px-4 py-3 text-xs text-slate-600 shadow-inner shadow-slate-200/70">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4" />
              <span>MFA enforced • Audit logging active</span>
            </div>
            <Link href="/dashboard" className="font-semibold text-slate-900 hover:text-slate-700">
              Preview UI
            </Link>
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
