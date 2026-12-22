import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-5 px-5 py-16">
      <h1 className="text-2xl font-semibold tracking-[-0.03em] text-slate-900">This page does not exist</h1>
      <p className="text-sm leading-relaxed text-slate-600">
        The review lives on the first page. A client answer link opens on the questions page, and it only works while the whole link is intact.
      </p>
      <Link
        href="/"
        className="inline-flex w-fit items-center justify-center rounded-full bg-[#e2733f] px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-[#ee8556]"
      >
        Go to BriefReady
      </Link>
    </main>
  );
}
