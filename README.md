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
3. **AI.** For now this is a simple effort score on written answers, not a model call. It can only flag a submission for review, never reject it.
4. **Trust.** New workers start untrusted. They become trusted after 3 approved submissions.

Any failed check rejects the submission, and the worker sees the reason. A flag sends it to the researcher for review. Task projects always go to review.

## How Fiber is used

- **Hub:** we run our own `fnn` v0.10.1 node on testnet. It holds the payout funds.
- **Worker node:** each worker's browser runs a Fiber node using `@nervosnetwork/fiber-js` (WASM). It connects to the hub over WebSocket.
- **Payout path:**
  - The hub opens a **one-way** channel to the worker (`open_channel` with `one_way: true`), so money only flows hub → worker.
  - Payouts are `send_payment` with `keysend: true`.
  - `get_payment` confirms each payout and times it.
- **Channel reserve:** the worker's side of a channel needs about 100 CKB, which is refundable when the channel closes. A treasury key sends new workers that reserve on-chain first. The treasury uses `@ckb-ccc/core`.

Hub RPC code is in `src/lib/fiber/hub.ts`, and the browser side is in `src/components/lab/FiberLab.tsx`.

## Status

| | Status |
|---|---|
| Projects, IDs, share links, completion codes, submissions, checks, approve/reject, CSV | Working, stored in SQLite |
| Hub node on testnet, browser node connecting to it | Working |
| Treasury grant, one-way channel, keysend payment (`/lab` page) | Built. First full run waits on testnet CKB for the treasury |
| Paying workers when a submission passes | **In progress.** Not connected to Fiber yet. For now an approval records a placeholder payout, labelled "Demo payout" in the app |
| Researcher funding a project ("Fund & publish") | **In progress.** No Fiber invoice yet |
| AI check | Heuristic only |
| Accounts | None. A random ID is kept in your browser's localStorage |

Next: approvals call the same keysend path the `/lab` page runs, and new workers get their channel set up on their first project.

## Run it

Needs Node 22.5+ (it uses the built-in `node:sqlite`).

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. The app runs without a Fiber node (payouts are placeholders until that part lands). Four example projects are created on first run.

The browser needs `crossOriginIsolated` for the WASM node. `next.config.ts` sends the COOP/COEP headers for this.

### Running the Fiber part (`/lab`)

1. Download `fnn` v0.10.1 from the Fiber releases.
2. Start it with the testnet `config.yml` from that release. Keep RPC on `127.0.0.1:8227`.
3. fnn listens on `/tcp/8228` and `/tcp/8228/ws`. The browser node dials the `/ws` address.
4. Fund the node's address with testnet CKB from https://faucet.nervos.org.
5. In `.env.local`, set `HUB_PEER_ID` to the node's peer ID, and set `TREASURY_PRIVATE_KEY` to a testnet key that holds a few hundred CKB.
6. With `npm run dev` running (`/lab` is off in production builds unless `LAB_ENABLED=1`), open http://localhost:3000/lab and run the four steps:
   1. Start your browser node.
   2. Get the starter CKB.
   3. The hub opens a channel.
   4. The hub pays 1 CKB.

When the app is hosted, browsers need `wss://`, so put the hub's WebSocket port behind a TLS proxy and set `HUB_WS_ADDR`.

## Business model

The researcher pays the rewards up front, plus a 10% platform fee. Unused budget goes back to them. Workers keep 100% of the reward.

## Known limitations

- Payouts and project funding are not on Fiber yet (see Status).
- There is no login. Your projects and earnings are tied to one browser.
- One hub node. Each new worker costs the treasury about 100 CKB of locked reserve until their channel closes.
- Testnet only.

## Code map

```
src/app/                pages and API routes (/work, /studio, /lab, /api/*)
src/components/work/    worker screens and the payout moment
src/components/studio/  researcher screens
src/components/loom/    the weave graphics (hero, cloth, checks)
src/lib/server/         SQLite, verification, project logic
src/lib/fiber/          hub RPC, treasury, testnet config for the WASM node
```
