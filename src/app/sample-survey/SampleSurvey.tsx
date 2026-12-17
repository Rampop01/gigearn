"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/*
  A neutral stand-in for an external survey tool (Google Forms, Typeform, Qualtrics…), used by the
  example "external survey" project. It shows the participant ID it received and, at the end, the
  project's completion code, exactly as a researcher would configure their own form.
*/
export default function SampleSurvey() {
  const params = useSearchParams();
  const gid = params.get("gigearn_id") ?? "(none)";
  const project = params.get("gigearn_project");
  const [done, setDone] = useState(false);
  // the project that sent this worker: its title and code, as its researcher would have set them up
  const [info, setInfo] = useState({ title: "Phone habits and screen time", code: "7K3Q-9FXA" });
  useEffect(() => {
    if (!project) return;
    void fetch(`/api/sample-code?project=${encodeURIComponent(project)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { title: string; code: string } | null) => j && setInfo(j))
      .catch(() => {});
  }, [project]);
  return (
    <main className="min-h-screen flex-1 bg-[#f3f1ec] px-4 py-10 text-[#1f1f1f]">
      <div className="mx-auto max-w-xl">
        <div className="rounded-xl border-t-8 border-[#5b6b8c] bg-white p-6 shadow-sm">
          <p className="text-xs uppercase tracking-widest text-[#5b6b8c]">Sample external survey</p>
          <h1 className="mt-2 text-2xl font-semibold">{info.title}</h1>
          <p className="mt-2 text-sm text-[#555]">
            Stands in for a researcher&apos;s own form. Participant ID received: <code className="font-mono">{gid}</code>
          </p>
        </div>
        {!done ? (
          <form
            className="mt-4 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              setDone(true);
            }}
          >
            {["How many hours a day do you use your phone?", "Which app do you open first in the morning?", "What would you like to spend less time on?"].map((q) => (
              <label key={q} className="block rounded-xl bg-white p-6 shadow-sm">
                <span className="font-medium">{q}</span>
                <input required className="mt-3 w-full border-b border-[#ccc] py-2 outline-none focus:border-[#5b6b8c]" placeholder="Your answer" />
              </label>
            ))}
            <button className="rounded-md bg-[#5b6b8c] px-6 py-2.5 font-medium text-white">Submit</button>
          </form>
        ) : (
          <div className="mt-4 rounded-xl bg-white p-6 shadow-sm">
            <p className="font-medium">Thanks! Your response has been recorded.</p>
            <p className="mt-4 text-sm text-[#555]">Your completion code:</p>
            <p className="mt-1 font-mono text-3xl font-bold tracking-[0.2em]">{info.code}</p>
            <p className="mt-4 text-sm text-[#555]">Go back to GigEarn and paste this code to get paid.</p>
          </div>
        )}
      </div>
    </main>
  );
}
