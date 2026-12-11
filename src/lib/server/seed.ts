import "server-only";
import type { Db } from "./db";
import type { Question } from "@/lib/types";

/** Example projects so a fresh install has something to explore. Owned by "demo". */
export async function seedIfEmpty(d: Db) {
  const row = await d.get<{ n: number }>("SELECT COUNT(*) AS n FROM studies");
  if (row && row.n > 0) return;
  const ins = (...v: unknown[]) =>
    d.run(
      `INSERT INTO studies
    (id, owner, kind, title, org, summary, tag, dye, reward, places, minutes, questions, external_url, completion_code,
     brief, deliverable, criteria, review_mode, status, funded, created_at)
    VALUES (?, 'demo', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'live', 1, ?)`,
      ...v,
    );

  const q1: Question[] = [
    { id: "q1", type: "single", text: "Have you earned money online in the last 6 months?", options: ["Yes, regularly", "Yes, once or twice", "No, but I tried", "No"] },
    { id: "q2", type: "single", text: "How did you receive your last online payment?", options: ["Bank transfer", "Mobile money / fintech app", "Crypto", "Gift card / airtime", "I haven't been paid yet"] },
    { id: "q3", type: "scale", text: "How long did you wait to receive that money?", min: "Instantly", max: "Over a month" },
    { id: "q4", type: "text", text: "What is the most frustrating thing about getting paid for online work?", placeholder: "Tell us in your own words…" },
  ];
  const q2: Question[] = [
    { id: "q1", type: "single", text: "How do you usually commute?", options: ["Bus / minibus", "Motorbike taxi", "Ride-hailing", "Own car", "Train / metro", "Walk / bike"] },
    { id: "q2", type: "single", text: "To show you're reading carefully, choose “Rarely”.", options: ["Always", "Often", "Rarely", "Never"], gold: "Rarely" },
    { id: "q3", type: "scale", text: "How stressful is your commute?", min: "Not at all", max: "Very" },
    { id: "q4", type: "text", text: "What one change would make your commute better?" },
  ];
  const now = Date.now();
  await ins("GE-EARN1", "survey", "How do people earn money online?", "GigEarn Research",
    "Four quick questions about online work and getting paid.", "Work & money", "#f5b700", 12, 40, 4,
    JSON.stringify(q1), null, null, null, null, null, "auto", now - 3000);
  await ins("GE-CMUTE", "survey", "Your daily commute", "Urban Mobility Lab",
    "How you get around and what would make it better.", "City life", "#22a565", 8, 120, 3,
    JSON.stringify(q2), null, null, null, null, null, "auto", now - 2000);
  await ins("GE-FORM7", "external", "Phone habits and screen time", "Handset Insights",
    "A 6-minute Google Form about how you use your phone.", "Tech", "#e0492f", 15, 30, 6,
    null, "/sample-survey", "7K3Q-9FXA", null, null, null, "auto", now - 1000);
  await ins("GE-TEST3", "job", "Test our sign-up flow and report one bug", "Kora Wallet",
    "Create an account in our test app and tell us the first thing that confused you.", "App testing", "#f5b700", 25, 15, 10,
    null, null, null,
    "1. Open https://example.com/kora-test (test build).\n2. Create an account with any email.\n3. Try to send a test payment.\n4. Describe the first thing that confused you, with the screen name.",
    "text", "Mentions a specific screen and a concrete problem. At least 2 sentences.", "manual", now);
}
