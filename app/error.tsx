"use client";

import Link from "next/link";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-5 px-5 py-16">
      <h1 className="text-2xl font-semibold tracking-[-0.03em] text-slate-900">Something broke in this tab</h1>
      <p className="text-sm leading-relaxed text-slate-600">
        Your saved briefs stay in this browser. Try again, and if it keeps happening start from the beginning. Nothing was sent anywhere.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex items-center justify-center rounded-full bg-[#e2733f] px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-[#ee8556] focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 focus-visible:ring-offset-2 focus-visible:ring-offset-[#1b1917]"
        >
          Try again
        </button>
        <Link
          href="/"
          className="inline-flex items-center justify-center rounded-full border border-orange-600/40 bg-orange-600/[0.06] px-5 py-2.5 text-sm font-semibold text-orange-700 transition hover:bg-orange-600/15"
        >
          Back to the start
        </Link>
      </div>
    </main>
  );
}
