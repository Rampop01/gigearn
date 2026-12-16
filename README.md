# GigEarn

Students, researchers and teams post surveys and paid tasks. People anywhere answer them, every answer is checked, and the ones that pass get paid in CKB over Fiber within seconds.

Built for the CKBoost "Show Me the Use Case" Fiber hackathon. **Testnet only.**

## Why

For workers:

- **Many paid survey and task platforms won't take you.** A lot of them only accept people from a short list of countries, or can't pay out to much of Africa, South Asia and Latin America. Even where sign-up works, the payout methods often don't.
- **You wait to get paid.** Payouts are often held until you reach a $10 minimum, then sent 30 days later, minus fees. Small rewards like 0.50 are not worth paying out one at a time with cards or bank transfers.

For the people asking:

- **Students and researchers struggle to get responses.** A final-year project or thesis survey gets shared in group chats and gets a handful of replies. Paid panels exist but are expensive, and many don't reach the people the study is about.
- **Bad answers cost money.** Researchers pay for answers from bots and people who click through without reading.
- **Small jobs have no simple place.** Testing an app, writing a review or labelling some data is too small for a freelance site, but someone still has to do it and get paid.

GigEarn checks each submission when it comes in and pays for the ones that pass. Anyone with a browser can take part, wherever they are. Fiber makes a single 8 CKB payment cheap and instant, so there is no minimum and no waiting.

## What you can do

**As a researcher (Research tab)** you create a project. Each project gets an ID like `GE-QK7KQ` and a share link. There are three kinds:

- **Survey built here.** Questions are written in GigEarn, and you can add an attention check with a known correct answer.
- **Your own survey link** (Google Forms, Typeform, ...). Workers open your link with `?gigearn_id=W-XXXXXX` added so you can match responses. You put the completion code GigEarn gives you on the last page of your survey. Workers paste it back to get paid.
- **A paid task or small job.** For example, testing an app, writing a review, or labelling data. You write a brief and say what proof you want, either text or a link. You approve or reject each submission yourself, and approval pays the worker.

The project page shows submissions with the result of each check. You can approve, reject with a reason, or export a CSV.

**As a worker (Earn tab)** you pick a project or open one by its ID, do it, and watch the checks run. If it passes, you are paid. Each payout adds a band to your "cloth" on the Earn page.

## How a submission is checked

Code is in `src/lib/server/verify.ts`. There are four checks:

1. **Rules.** Was it finished too fast? This means under 30% of the expected time. Were the answers all the same (straight-lining)? For tasks, is the proof there?
2. **Gold / code.** The survey's attention check, or the completion code for an external survey.
3. **AI.** A language model (on Groq) reads each written answer next to its question, or a task's proof next to its brief, and says whether it is genuine, on-topic effort. Gibberish, off-topic text, filler and boilerplate get flagged; short or informal answers in any language pass. It can only flag a submission for review, never reject it. Without `GROQ_API_KEY`, or if the model doesn't answer within 8 seconds, it falls back to a simple effort score. Code: `src/lib/server/ai-review.ts`.
4. **Trust.** New workers start untrusted. They become trusted after 3 approved submissions. A worker reported by 2 or more researchers is flagged.

A failed check doesn't reject the work on its own. By default the payment is put **on hold**: the researcher sees which check failed and why, then releases the payment or rejects it with a reason. A researcher can choose "reject automatically" for a project instead. A flag also puts the payment on hold, and task projects are always reviewed by the researcher. In every case the worker sees the reason.

**Reporting.** A researcher can report the worker behind any submission (looks automated, copied answers, fake proof or code, abusive, or other). If the submission is on hold, reporting also rejects it. The rules are kept soft on purpose, so one unfair researcher can't hurt an honest worker everywhere:

- A reported worker can't take that researcher's projects again.
- Once 2 different researchers have reported them, their work on every project is held for review.
- After reports from 3 different researchers, they can't start new projects for 14 days.
- A report stops counting once the worker has 5 approved submissions after it.
- A payment already sent over Fiber can't be pulled back, and the report screen says so.

**Keeping researchers fair.** Rejecting needs a reason, and the worker sees it. A rejected submission frees its place for the next worker, so its budget stays in the project and rejecting good work saves the researcher nothing. Once a researcher has decided 5 submissions, workers see their approval rate on each project ("Researcher approves 96% of work").

## How a project is paid for and refunded

The researcher pays once, up front: the reward for every place plus the 10% fee. The payment is an ordinary on-chain CKB transaction to the GigEarn treasury, made with JoyID (passkey sign-in) or any other CKB wallet.

The server doesn't take the browser's word that it was paid. It reads the transaction from the chain and checks that:

- it is in a block,
- it pays the treasury the project's exact amount,
- it wasn't sent by the treasury itself,
- it hasn't already funded another project.

Only then does the project go live. Each project's exact amount is its budget plus a tag of less than 0.001 CKB, worked out from the project ID (for example 88.0005255 CKB). The tag ties a payment to one project, so nobody can claim someone else's transaction for their own project.

Why on-chain and not Fiber for this side? A researcher pays once per project, so a one-off on-chain payment is simpler for them than opening a Fiber channel first. Fiber is used where it matters: the many small, instant payouts to workers.

**Refunds.** When the researcher closes a funded project, the reward and fee for every place nobody was paid for go back to the address that paid, from the treasury. Submissions on hold have to be decided first, because they may still need the budget. The refund is claimed in the database before it is sent, so closing twice can't pay it twice; if sending fails, closing again retries it. A refund under 61 CKB can't be sent as a CKB output, and the project page says so.

Code: `src/lib/server/funding.ts`, `closeAndRefund` in `src/lib/server/studies.ts`, and `src/components/studio/FundPanel.tsx`.

## How Fiber is used

- **Hub:** we run our own `fnn` v0.10.1 node on testnet. It holds the payout funds.
- **Worker node:** each worker's browser runs a Fiber node using `@nervosnetwork/fiber-js` (WASM). It connects to the hub over WebSocket.
- **Payout path:**
  - The hub opens a **one-way** channel to the worker (`open_channel` with `one_way: true`), so money only flows hub → worker.
  - Payouts are `send_payment` with `keysend: true`.
  - `get_payment` confirms each payout and times it.
- **Channel reserve:** the worker's side of a channel needs about 100 CKB, which is refundable when the channel closes. A treasury key sends new workers that reserve on-chain first. The treasury uses `@ckb-ccc/core`.

What happens for a worker:

1. They open the Earn tab. Their browser starts its own Fiber node and connects to the hub. Only one tab runs it at a time.
2. The first time, setup runs on its own. The treasury sends the node its starter CKB, then the hub opens a one-way channel to it with 500 CKB of payout room. This takes a minute or two and shows as "Setting up your wallet" on the Earn page.
3. When a submission passes, or a researcher approves one, the hub sends the reward over that channel. The receipt shows the payment hash and how long it took.
4. If the worker's browser is closed at that moment, the payout waits in a queue and is sent the next time they open GigEarn. A payout is never sent twice: once the hub gives it a payment hash, we only check on that payment, and only a payment the hub reports as failed goes back in the queue.
5. **Cash out.** The "Your wallet" card shows what's in the channel. From 62 CKB, the worker can move it to any CKB address (their JoyID address by default). Their browser node closes the channel, so everything in it lands in the node's own on-chain wallet, then sends the earnings from there to the address. The 100 CKB channel deposit stays behind, so the next channel opens without another grant from the treasury. The minimum is there because a CKB output can't hold less than 61 CKB.

Hub RPC code is in `src/lib/fiber/hub.ts`. Wallet setup is in `src/lib/server/wallet.ts`, the payout queue in `src/lib/server/payouts.ts`, cash-out in `src/lib/server/cashout.ts`, and the browser node (including `cashOut`) in `src/lib/wallet/WalletProvider.tsx`.

## Accounts

You can use GigEarn without signing in: a random ID in your browser keeps your projects and earnings. **Sign in with JoyID** (a passkey: face, fingerprint or screen lock) to keep them on any device. The browser signs a short message with JoyID; the server checks the signature, then asks JoyID's API that the signing key belongs to that address, so every passkey on one JoyID account reaches the same GigEarn account. What you did before signing in on that browser moves to the account. Code: `src/lib/server/auth.ts`.

The Fiber node itself stays in the browser that made it. Signing in on a second device gives that device its own node and channel.

## Status

| | Status |
|---|---|
| Projects, IDs, share links, completion codes, submissions, checks, approve/reject, CSV | Working, stored in Postgres |
| Hub node on testnet, browser node connecting to it | Working |
| Worker wallet setup: starter CKB, one-way channel | Working on testnet |
| Paying workers when a submission passes or is approved | Working on testnet: keysend from the hub to the worker's browser node, with a queue for workers who are offline |
| Researcher funding a project | Working on testnet: on-chain payment with JoyID or any CKB wallet, checked on-chain before the project goes live |
| Refunding unused budget when a project closes | Working on testnet: on-chain refund from the treasury to the address that paid |
| Workers cashing out | Working on testnet: channel close, then an on-chain transfer to the worker's address |
| AI check | Working: a model on Groq, with the effort score as a fallback |
| Accounts | Optional sign-in with JoyID; anonymous use still works |

## Run it

Needs Node 22+. Data goes in Postgres. Leave `DATABASE_URL` unset and it runs an embedded Postgres (PGlite) in `./data/pg`, so there is nothing to install. Set `DATABASE_URL` to use a real server; the hosted version uses Neon's free tier.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. Four example projects are created on first run. Projects, submissions and checks work without a Fiber node. Payouts need the hub and the treasury (below); until those are running, approved payouts wait in the queue.

The browser needs `crossOriginIsolated` for the WASM node. `next.config.ts` sends the COOP/COEP headers for this.

### Hosting

The live version runs on Netlify (Netlify Server) with Neon Postgres, at https://gigearn.netlify.app.

- `netlify/build.sh` builds the standalone Next.js app and downloads `fnn` v0.10.1 with pinned checksums.
- `netlify/server/index.mjs` writes the hub's keys from env vars, starts `fnn` and the app, sends pages and API calls to Next.js, and passes WebSocket upgrades to `fnn`. A worker's browser wallet reaches the hub over `wss://` on the app's own domain.
- The instance's disk is wiped whenever it stops (after 5 idle minutes, and at least every 8 hours). On shutdown the hub's channel store is saved to Postgres, and it is restored on the next start, so channels survive restarts. The saved copy is deleted as soon as it's restored: after a crash the hub starts empty instead of from an out-of-date copy of its channels.

Set `HUB_WS_ADDR` to `/dns4/<your domain>/tcp/443/wss/p2p/<hub peer id>`.

The `Dockerfile` (with `deploy/start.sh` and `server.mjs`) runs the same app and hub as one container on any Docker host. It doesn't save the channel store, so there the hub forgets its channels when the container restarts.

### Running the Fiber part

1. Download `fnn` v0.10.1 from the Fiber releases.
2. Start it with the testnet `config.yml` from that release. Keep RPC on `127.0.0.1:8227`.
3. fnn listens on `/tcp/8228` and `/tcp/8228/ws`. The browser node dials the `/ws` address.
4. Fund the node's address with testnet CKB from https://faucet.nervos.org.
5. In `.env.local`, set `HUB_PEER_ID` to the node's peer ID, and set `TREASURY_PRIVATE_KEY` to a testnet key that holds a few hundred CKB.
6. Open http://localhost:3000/work. The wallet sets itself up; when the chip says "Fiber wallet ready", do a project and you'll be paid over Fiber.

There is also a step-by-step test page at `/lab` (on in `npm run dev`, off in production unless `LAB_ENABLED=1`).

When the app is hosted, browsers need `wss://`, so put the hub's WebSocket port behind a TLS proxy and set `HUB_WS_ADDR`.

## Business model

The researcher pays the rewards up front, plus a 10% platform fee. Unused budget goes back to them. Workers keep 100% of the reward.

## Known limitations

- Researcher funds land in the treasury and payouts come from the hub. When the hub gets too low to open the next channel, the treasury tops it up with 3,000 CKB (at most once every few minutes). Nothing moves money back the other way yet.
- Cashing out needs at least 62 CKB in the channel (the CKB minimum output is 61 CKB).
- The Fiber node lives in one browser. Clearing site data loses the node's keys and whatever is in its channel, so cash out before clearing. Signing in keeps your history, not the node.
- Signing in is optional, so a reported worker who doesn't sign in can still start over in a fresh browser.
- One hub node. Each new worker costs about 170 CKB from the treasury (mostly the node's refundable reserve) plus the hub's 600 CKB in their channel, until it closes. Starter grants are capped at 40 an hour.
- Testnet only.

## Code map

```
src/app/                pages and API routes (/work, /studio, /lab, /api/*)
src/components/work/    worker screens and the payout moment
src/components/studio/  researcher screens
src/components/loom/    the weave graphics (hero, cloth, checks)
src/lib/server/         Postgres, verification, project logic
src/lib/fiber/          hub RPC, treasury, testnet config for the WASM node
src/lib/wallet/         the worker's browser Fiber node, cash-out
netlify/                Netlify build and server entry (hub + app)
deploy/, Dockerfile     the same as one Docker container
```
