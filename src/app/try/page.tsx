import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import ThemeToggle from "@/components/app/ThemeToggle";

export const metadata: Metadata = {
  title: "Try it · GigEarn",
  description: "A screen-by-screen guide to testing GigEarn on CKB testnet, as a worker and as a researcher.",
};

type Screen = { img: string; title: string; body: React.ReactNode; fiber?: boolean; standIn?: boolean };
type Part = { id: string; side: "Worker" | "Researcher"; title: string; intro: React.ReactNode; screens: Screen[] };

const A = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className="text-gold underline underline-offset-4">
    {children}
  </a>
);
const L = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="text-gold underline underline-offset-4">
    {children}
  </Link>
);

const parts: Part[] = [
  {
    id: "start",
    side: "Worker",
    title: "Get a wallet, with no sign-up",
    intro: "Workers need nothing to start. GigEarn gives the browser its own Fiber wallet.",
    screens: [
      {
        img: "home",
        title: "Open GigEarn",
        body: (
          <p>
            On the home page, press <b>Start earning</b> (or open <L href="/work">Earn</L> from the top bar).
          </p>
        ),
      },
      {
        img: "earn-opening",
        title: "Your Fiber wallet opens",
        fiber: true,
        body: (
          <p>
            The first time, GigEarn starts a Fiber node inside this browser and opens a payment channel to it from the GigEarn hub. It takes 1 to 3 minutes. Keep the
            tab open; you can already look around.
          </p>
        ),
      },
      {
        img: "earn-ready",
        title: "Wallet ready",
        fiber: true,
        body: (
          <>
            <p>
              The chip under the balance turns to <b>Fiber wallet ready</b>. From now on every payment lands here in about a second.
            </p>
            <p>
              <b>Ready for you</b> lists open projects, one of each kind. Got an ID from a researcher? Paste it in <b>Have a project ID?</b>
            </p>
          </>
        ),
      },
    ],
  },
  {
    id: "survey",
    side: "Worker",
    title: "Kind 1: a survey on GigEarn, paid automatically",
    intro: "Questions are answered on GigEarn, so GigEarn can check them itself and pay the moment they pass.",
    screens: [
      { img: "s-intro", title: "Read what you'll do and earn", body: <p>Open “Social media and study habits”. You see the reward (10 CKB), the time it takes and how you get paid.</p> },
      { img: "s-q1", title: "Multiple choice", body: <p>Pick an answer and press <b>Next</b>. The bar on top shows how far you are.</p> },
      { img: "s-q2", title: "Scale", body: <p>Choose a number from 1 to 5.</p> },
      { img: "s-q3", title: "Written answer", body: <p>Write a real sentence. An AI check reads written answers for effort, so a word or two gets flagged.</p> },
      {
        img: "s-q4",
        title: "Attention check",
        body: (
          <p>
            The researcher can add a question with a right answer, here “choose Rarely”, to catch people clicking at random. Take about a minute in total: finishing in
            under 30% of the estimated time is flagged as rushing.
          </p>
        ),
      },
      {
        img: "s-checking",
        title: "Four checks",
        body: (
          <p>
            After <b>Submit &amp; get paid</b>: <b>Rules</b> (time taken, no same answer everywhere), <b>Check</b> (the attention check; for an outside survey the code,
            for a task the brief), <b>AI</b> (effort in written answers) and <b>Trust</b> (the worker&apos;s history and reports).
          </p>
        ),
      },
      {
        img: "s-paid",
        title: "Paid in under a second",
        fiber: true,
        body: <p>All four pass, so the hub sends 10 CKB over your Fiber channel at once. The screen shows how long the payment took.</p>,
      },
      { img: "s-cloth", title: "Your cloth", body: <p>Back on Earn, the balance shows 10 CKB and the payout is woven into your cloth as a new stripe.</p> },
      {
        img: "s-receipt",
        title: "Receipt",
        fiber: true,
        body: <p>Tap a stripe or a payout for its receipt: amount, project, time and the Fiber payment hash.</p>,
      },
      { img: "s-bell", title: "Notifications", body: <p>The bell lists every payment and every decision a researcher makes about your work.</p> },
      { img: "s-payouts", title: "Recent payouts", body: <p>Further down Earn: what&apos;s on hold, and every payout with how fast it arrived.</p> },
    ],
  },
  {
    id: "outside",
    side: "Worker",
    title: "Kind 2: a survey on another site",
    intro: "Many researchers already have a Google Form or similar. GigEarn sends you there and checks a completion code when you come back.",
    screens: [
      { img: "o-intro", title: "Three steps", body: <p>Open “Phone habits and screen time”. It explains the steps: open the survey, finish it, paste the completion code.</p> },
      {
        img: "o-form",
        title: "The survey opens in a new tab",
        standIn: true,
        body: <p>Here a sample form plays the part of the researcher&apos;s own form, just to show the flow. Your GigEarn worker ID is passed along so answers can be matched.</p>,
      },
      { img: "o-code", title: "Completion code", body: <p>The form&apos;s last page shows the code the researcher set up on GigEarn.</p> },
      { img: "o-paste", title: "Paste it back", body: <p>Return to the GigEarn tab, paste the code and press <b>Submit code &amp; get paid</b>.</p> },
      { img: "o-paid", title: "+15 CKB", fiber: true, body: <p>Right code and a believable time, so the payment goes straight out over Fiber.</p> },
    ],
  },
  {
    id: "task",
    side: "Worker",
    title: "Kind 3: a task the researcher reviews",
    intro: "Some work can only be judged by a person, like a bug report. The money waits until the researcher approves it.",
    screens: [
      { img: "t-intro", title: "Read the brief", body: <p>Open “Test our sign-up flow and report one bug”. The brief lists the steps and what makes an answer acceptable.</p> },
      { img: "t-write", title: "Do the task, then report", body: <p>Write what went wrong and where, and press <b>Submit for review</b>.</p> },
      { img: "t-held", title: "Held for review", body: <p>The automatic checks pass, but this project pays after the researcher approves. You&apos;re told so, right away.</p> },
      { img: "t-onhold", title: "On hold", body: <p>On Earn, the task sits under <b>On hold</b> with the amount, so you always know what&apos;s waiting.</p> },
      {
        img: "ap-cloth",
        title: "Approved, then paid",
        fiber: true,
        body: <p>When the researcher approves, 40 CKB arrives over Fiber in seconds and the bell says who approved what.</p>,
      },
      { img: "ap-receipt", title: "Receipt for the task", fiber: true, body: <p>Same receipt as before, with its own Fiber payment hash.</p> },
    ],
  },
  {
    id: "rejected",
    side: "Worker",
    title: "When an answer is not approved",
    intro: "Nobody is rejected without a reason, and every rejection can be questioned.",
    screens: [
      {
        img: "rj-rejected",
        title: "You see why",
        body: (
          <p>
            A rushed survey with a three-word answer is rejected, with the researcher&apos;s reason and which checks failed. <b>Think this is wrong? Ask the researcher to look again.</b>
          </p>
        ),
      },
      { img: "rj-sent", title: "Ask for a second look", body: <p>Write a short message. The researcher gets it on their project page and can still approve and pay.</p> },
    ],
  },
  {
    id: "cashout",
    side: "Worker",
    title: "Cash out",
    intro: "Earnings stay in your Fiber channel until you move them. A CKB transfer can't be smaller than about 61 CKB, so cash-out starts at 62 CKB.",
    screens: [
      { img: "co-open", title: "Choose where to", body: <p>Press <b>Cash out</b> and enter a CKB testnet address.</p> },
      {
        img: "co-naira",
        title: "Bank account in naira",
        standIn: true,
        body: <p>Coming soon. You can join the list for it; it doesn&apos;t send money.</p>,
      },
      {
        img: "co-started",
        title: "Your channel closes on chain",
        fiber: true,
        body: <p>GigEarn closes your Fiber channel, waits for it to confirm on CKB and sends your earnings to your address. Each step is ticked off.</p>,
      },
      { img: "co-done", title: "Done", body: <p>Both transactions are linked: the channel closing and the transfer to you.</p> },
      { img: "co-explorer", title: "On the CKB explorer", body: <p>The transfer of 65 CKB to the worker&apos;s own address, on CKB testnet.</p> },
    ],
  },
  {
    id: "post",
    side: "Researcher",
    title: "Post a survey and fund it",
    intro: (
      <>
        You need a little testnet CKB: use the <A href="https://faucet.nervos.org/">CKB testnet faucet</A> with any CKB testnet wallet, or pay with{" "}
        <A href="https://testnet.joyid.dev/">JoyID</A>. A project needs at least 62 CKB in total.
      </>
    ),
    screens: [
      {
        img: "r-chooser",
        title: "Choose a kind of project",
        body: (
          <p>
            Open <L href="/studio">Research</L>. <b>Build a survey here</b> (checked and paid automatically), <b>Use your own survey link</b> (checked by completion
            code) or <b>Post a task</b> (you review each one).
          </p>
        ),
      },
      { img: "r-picked", title: "Describe your study", body: <p>Title, who you are and a one-line summary. This is what workers see in their list.</p> },
      {
        img: "r-questions",
        title: "Write the questions",
        body: <p>Multiple choice, checkboxes, dropdown, short answer, paragraph and linear scale.</p>,
      },
      {
        img: "r-attention",
        title: "Add an attention check",
        body: <p>Press <b>+ Attention check</b> and tick the right answer. Workers who miss it are caught automatically.</p>,
      },
      {
        img: "r-checks",
        title: "People and pay",
        body: (
          <p>
            Pay per person, number of places and estimated minutes. Then choose: <b>Pay instantly</b> when every check passes, or <b>I review each one</b>. And if a check
            fails: <b>Hold the payment for me</b> or <b>Reject automatically</b>.
          </p>
        ),
      },
      {
        img: "r-fund",
        title: "Fund it",
        body: (
          <p>
            7 places × 10 CKB plus the 10% platform fee is 77 CKB. Pay with JoyID, or from any CKB wallet: send the exact amount shown to the address shown.
          </p>
        ),
      },
      { img: "r-paste", title: "Paste the transaction hash", body: <p>If you paid from another wallet, paste its transaction ID and press <b>Check</b>.</p> },
      { img: "r-checking", title: "Waiting for a block", body: <p>GigEarn finds the payment and waits for it to be confirmed on chain, about a minute.</p> },
      {
        img: "r-live",
        title: "Live",
        body: <p>Your project gets an ID (GE-…) and a link to share. Workers can find it in their list or open it directly.</p>,
      },
    ],
  },
  {
    id: "other-kinds",
    side: "Researcher",
    title: "The other two kinds",
    intro: "Same steps, with a few differences.",
    screens: [
      {
        img: "x-link",
        title: "Own survey link: your form, a code from GigEarn",
        body: <p>Paste the link to your own form: Google Forms, Typeform or any survey tool. No form handy? Paste <b className="font-mono text-sm">https://gigearn.netlify.app/sample-survey</b> to see the flow; it shows your project&apos;s own code. GigEarn makes a completion code for it; workers enter it to prove they finished.</p>,
      },
      {
        img: "x-message",
        title: "Put the code on your form's last page",
        body: <p>Copy the ready-made closing message into your form&apos;s confirmation page. The steps underneath show how it all fits.</p>,
      },
      {
        img: "k-brief",
        title: "Task: the brief and what counts",
        body: <p>Write the steps, choose the proof (a written answer or a link), and say what makes an answer acceptable. Workers see all of it.</p>,
      },
      { img: "k-hold", title: "Task: you decide", body: <p>Tasks are reviewed by you, so the payment is held until you approve.</p> },
    ],
  },
  {
    id: "run",
    side: "Researcher",
    title: "Run your project",
    intro: (
      <>
        To see both sides yourself, open <L href="/work">Earn</L> in a second browser or a private window and enter your project ID under <b>Have a project ID?</b>
      </>
    ),
    screens: [
      {
        img: "p-read",
        title: "Review a held answer",
        body: <p>Each submission shows its four checks and the answer. Press <b>Release</b> to pay, or <b>Reject</b> with a reason the worker will read.</p>,
      },
      {
        img: "p-released",
        title: "Released",
        fiber: true,
        body: <p>The worker is paid over Fiber straight away. Approved &amp; paid and Paid out update.</p>,
      },
      {
        img: "p-request",
        title: "A worker asks you to look again",
        body: <p>Their message shows on the rejected submission. <b>Approve and pay</b>, or <b>Keep rejected</b> with a reply.</p>,
      },
      { img: "p-csv", title: "Export your results", body: <p><b>Export CSV</b> downloads every answer with its worker ID, status and time.</p> },
      {
        img: "p-refunded",
        title: "Close and get the rest back",
        body: <p><b>Close and refund unused budget</b>. The money for empty places goes back to the address you paid from, and the refund is linked.</p>,
      },
      { img: "p-explorer", title: "Refund on the CKB explorer", body: <p>The refund transaction on CKB testnet.</p> },
    ],
  },
];

function Tag({ kind }: { kind: "fiber" | "standIn" }) {
  return kind === "fiber" ? (
    <span className="rounded-full border border-emerald-400/40 bg-emerald-400/10 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.2em] text-emerald-300">Fiber</span>
  ) : (
    <span className="rounded-full border border-gold/40 bg-gold/10 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.2em] text-gold">Stand-in</span>
  );
}

export default function TryPage() {
  const first = parts.map((_, i) => parts.slice(0, i).reduce((t, q) => t + q.screens.length, 0));
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-5 pb-24 pt-5 sm:px-8">
      <header className="flex items-center justify-between">
        <Link href="/" aria-label="GigEarn home">
          <Logo />
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/work" className="rounded-full bg-gold px-4 py-2 text-sm font-semibold text-ink">
            Start earning
          </Link>
        </div>
      </header>

      <section className="mt-14 max-w-3xl">
        <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-gold">Try it · CKB testnet</p>
        <h1 className="mt-3 font-display text-5xl font-extrabold tracking-tight [font-stretch:88%] sm:text-6xl">GigEarn, screen by screen</h1>
        <p className="mt-5 text-lg leading-relaxed text-cream/80">
          Every screen a worker and a researcher see, in order, with what to do on each. Everything runs on CKB testnet with real Fiber payments. Use desktop Chrome or
          Edge. The worker side needs nothing and takes about 10 minutes; the researcher side needs a little testnet CKB.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-cream/70">
          <span className="flex items-center gap-2">
            <Tag kind="fiber" /> a Fiber payment or channel is involved
          </span>
          <span className="flex items-center gap-2">
            <Tag kind="standIn" /> stands in for something real
          </span>
        </div>
      </section>

      <div className="mt-12 lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10">
        <nav aria-label="Sections" className="hidden lg:block">
          <ol className="sticky top-6 space-y-1 text-sm">
            {parts.map((p, i) => (
              <li key={p.id}>
                {(i === 0 || parts[i - 1].side !== p.side) && (
                  <p className="mb-1 mt-4 font-mono text-[10px] uppercase tracking-[0.3em] text-cream-dim first:mt-0">As a {p.side.toLowerCase()}</p>
                )}
                <a href={`#${p.id}`} className="block rounded-lg px-2 py-1 text-cream/75 hover:bg-cream/5 hover:text-cream">
                  {p.title.replace(/^Kind \d: (.)/, (_, c: string) => c.toUpperCase())}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="space-y-8">
          {parts.map((p, i) => (
            <section key={p.id} id={p.id} className="panel woven scroll-mt-6 rounded-[28px] p-6 sm:p-10">
              <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-cream-dim">
                {i + 1} · As a {p.side.toLowerCase()}
              </p>
              <h2 className="mt-2 font-display text-3xl font-extrabold">{p.title}</h2>
              <p className="mt-3 max-w-3xl leading-relaxed text-cream/80">{p.intro}</p>
              <ol className="mt-8 space-y-12">
                {p.screens.map((s, j) => {
                  const n = first[i] + j + 1;
                  return (
                    <li key={s.img} className="grid gap-5 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.6fr)] xl:items-start">
                      <div className="flex gap-4">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gold font-mono text-sm font-bold text-ink">{n}</span>
                        <div>
                          <h3 className="font-display text-xl font-bold">{s.title}</h3>
                          {(s.fiber || s.standIn) && (
                            <div className="mt-2 flex gap-2">
                              {s.fiber && <Tag kind="fiber" />}
                              {s.standIn && <Tag kind="standIn" />}
                            </div>
                          )}
                          <div className="mt-2 space-y-2 leading-relaxed text-cream/80">{s.body}</div>
                        </div>
                      </div>
                      <a href={`/try/${s.img}.jpg`} target="_blank" rel="noreferrer" title="Open full size">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`/try/${s.img}.jpg`}
                          alt={s.title}
                          loading="lazy"
                          width={1440}
                          height={810}
                          className="h-auto w-full rounded-2xl border border-cream/10 shadow-2xl"
                        />
                      </a>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}

          <section className="grid gap-6 md:grid-cols-2">
            <div className="panel rounded-[28px] p-6 sm:p-8">
              <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-gold">Stand-ins</p>
              <ul className="mt-4 space-y-3 leading-relaxed text-cream/80">
                <li>
                  The <b>sample form</b> is only there to show the flow. If you have your own Google Form or other survey, use its link instead and put GigEarn&apos;s completion code on its last page (screens 42 and 43).
                </li>
                <li>
                  <b>Cash-out to a Nigerian bank in naira</b> is coming soon. You can join the list; it doesn&apos;t send money.
                </li>
              </ul>
            </div>
            <div className="panel rounded-[28px] p-6 sm:p-8">
              <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-cream-dim">Good to know</p>
              <ul className="mt-4 space-y-3 leading-relaxed text-cream/80">
                <li>Your Fiber wallet lives in the browser that opened it. Cash out before clearing its data.</li>
                <li>One sample project won&apos;t reach the 62 CKB cash-out minimum on its own; screens 28 to 32 show a full cash-out.</li>
                <li>Signing in with JoyID is optional. It carries your history and projects to another browser, not the wallet.</li>
                <li>Testnet only: nothing here has real value.</li>
              </ul>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
