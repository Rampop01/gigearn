"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AppHeader from "@/components/app/AppHeader";
import ShowMore, { usePaged } from "@/components/app/ShowMore";
import KindArt from "@/components/studio/KindArt";
import { api, fmtCkb } from "@/lib/client";
import { KIND_LABEL, type StudyKind, type StudyPrivate } from "@/lib/types";

export const KINDS: { kind: StudyKind; title: string; line: string; examples: string; accent: string }[] = [
  {
    kind: "survey",
    title: "Build a survey here",
    line: "Write questions on GigEarn. Speed, attention and effort are checked automatically.",
    examples: "Opinion polls · market research · product feedback",
    accent: "#22a565",
  },
  {
    kind: "external",
    title: "Use your own survey link",
    line: "Google Forms, Typeform, Qualtrics… Participants come back with your completion code.",
    examples: "Academic studies · existing questionnaires",
    accent: "#f5b700",
  },
  {
    kind: "job",
    title: "Post a task",
    line: "Describe the work and what proof you need. Approve it, and the worker is paid instantly.",
    examples: "App testing · reviews · data labelling · content",
    accent: "#e0492f",
  },
];

/** Researcher dashboard: their projects, or the three ways to start one. */
export default function StudioHome() {
  const [studies, setStudies] = useState<StudyPrivate[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    api<{ studies: StudyPrivate[] }>("/api/mine")
      .then((r) => setStudies(r.studies))
      .catch((e: Error) => setErr(e.message));
  }, []);

  const page = usePaged(studies ?? [], 9);
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-24 pt-4 sm:px-6 lg:px-10 lg:pt-6">
      <AppHeader />

      <section className="rise mt-10 flex flex-wrap items-end justify-between gap-4 lg:mt-14">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-gold">Research studio</p>
          <h1 className="mt-2 font-display text-4xl font-extrabold leading-[0.95] tracking-tight [font-stretch:85%] sm:text-6xl">
            {studies?.length ? "Your projects" : "What do you need done?"}
          </h1>
        </div>
        {!!studies?.length && (
          <Link href="/studio/new" className="rounded-full bg-gold px-6 py-3.5 font-bold text-ink">
            + New project
          </Link>
        )}
      </section>

      {err && <p className="mt-6 text-madder">{err}</p>}

      {studies && studies.length === 0 && (
        <section className="mt-10 grid gap-4 md:grid-cols-3">
          {KINDS.map((k, i) => (
            <Link
              key={k.kind}
              href={`/studio/new?kind=${k.kind}`}
              className="rise group panel woven flex flex-col rounded-[28px] p-6 transition hover:-translate-y-1 sm:p-8"
              style={{ animationDelay: `${0.1 + i * 0.08}s` }}
            >
              <KindArt kind={k.kind} className="h-24 w-32" />
              <h2 className="mt-6 font-display text-2xl font-extrabold leading-tight">{k.title}</h2>
              <p className="mt-2 text-cream/70">{k.line}</p>
              <p className="mt-4 font-mono text-[11px] uppercase tracking-wider" style={{ color: k.accent }}>
                {k.examples}
              </p>
              <span className="mt-auto pt-8 font-semibold transition group-hover:translate-x-1" style={{ color: k.accent }}>
                Start →
              </span>
            </Link>
          ))}
        </section>
      )}

      {!!studies?.length && (
        <section className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {page.shown.map((s, i) => {
            const pct = Math.min(100, (s.filled / s.places) * 100);
            return (
              <Link
                key={s.id}
                href={`/studio/${s.id}`}
                className="rise group panel woven rounded-[26px] p-6 transition hover:-translate-y-0.5"
                style={{ animationDelay: `${i * 0.05}s` }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-lg bg-cream/8 px-2.5 py-1 font-mono text-xs tracking-wider">{s.id}</span>
                  <StatusPill status={s.status} />
                </div>
                <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.22em]" style={{ color: s.dye }}>
                  {KIND_LABEL[s.kind]}
                </p>
                <h3 className="mt-1 font-display text-xl font-bold leading-snug">{s.title}</h3>
                {/* progress as a woven strip */}
                <div className="mt-6 h-3 overflow-hidden rounded-full bg-cream/8">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(2, pct)}%`,
                      background: `repeating-linear-gradient(90deg, ${s.dye} 0 9px, rgba(5,5,6,.5) 9px 11px)`,
                    }}
                  />
                </div>
                <div className="mt-3 flex justify-between text-sm text-cream-dim">
                  <span>
                    <b className="text-cream">{s.filled}</b> / {s.places} places
                  </span>
                  <span>
                    <b className="text-cream">{fmtCkb(s.reward)}</b> CKB each
                  </span>
                </div>
              </Link>
            );
          })}
        </section>
      )}
      {!!studies?.length && <ShowMore rest={page.rest} size={9} more={page.more} less={page.less} noun="more projects" />}
    </main>
  );
}

export function StatusPill({ status }: { status: StudyPrivate["status"] }) {
  const map = {
    live: ["Live", "#22a565"],
    draft: ["Draft · not funded", "#f5b700"],
    closed: ["Closed", "#b9b09c"],
  } as const;
  const [label, c] = map[status];
  return (
    <span className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: `${c}1f`, color: c }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />
      {label}
    </span>
  );
}
