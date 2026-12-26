# Maak (معاك)

**Maak is an AI agent for deaf Egyptian adults.** It helps at a service counter: the person signs, Maak checks the rules with read-only tools, and after the person's OK it gives the counter staff a screen to read and answer. The current errand is opening a first savings account at a bank, with hospital reception as the second.

Entry for the Dubai Create AI Agents Championship, category **Best Societal AI Agent**.

- **Live:** https://maaksign.com (opens the app at `/app/`)
- **Test results:** https://maaksign.com/tests/
- **Privacy:** https://maaksign.com/privacy.html (draft)
- **Sign practice:** https://maaksign.com/try/ (device-only by default, separate sharing choices for invited adults)

## What the agent does (`/app`, app v2, 9 Dec 2026)

Built to the approved Figma design ("Maak 2", page "07 · Agent v2 (review)", frames 4.00–4.18). The default errand is opening a first savings account at a bank (no bank is named in the demo); the second is registering at hospital reception (`/app/?pack=hospital`).

1. **Sign.** At the counter the person signs one request to the phone. The reader runs on the phone and the screen shows only the hand dots, never the video. If the reader is not sure, Maak asks with 3 pictures and sends nothing.
2. **Maak checks.** The server agent (`maak-agent`, task `errand`) calls read-only tools (rules, papers, sign clips, interpreter options) and the app shows each check live, with its source. Stop cancels the request.
3. **Needs your OK.** A review card shows what the staff will see (Arabic, with English under it) and what Maak will also ask (for example the fee, when no source confirms it). Nothing reaches the staff screen before the person taps "Send to staff".
4. **Staff view.** The phone turns to the staff: one-tap replies, or the staff type or say an answer. The answer comes back as a picture, words, and a recorded sign video only where one exists (Maak never fakes signing).
5. **Help.** "Talk to a person" asks the agent for an interpreter; the request runs (task `act`) only after the person confirms, and today it is a demo labelled "Demo · simulated".
6. **Offline or a failed check.** Maak uses the rules saved on the phone and shows how sure it is as low, medium or high.

Also: a ready check before the visit, "What Maak did" (activity, with Stop), "My cards", the staff pointing on a photo of the hall (the photo stays on the phone), and a "Your turn" alert the staff can call. Maak never pays, submits or signs anything for the person.

### Checked in code, not only asked of the model

In `supabase/functions/maak-agent` (v34):

- **Numbers:** every number the agent shows must appear in a cited fact or in the staff's words; otherwise the line is removed.
- **Action claims:** any text saying Maak paid, sent, submitted or booked something (English or Arabic) is removed; "paid / sent / submitted / booked" by anyone is kept only when the staff's own words say so.
- **Secrets:** PIN, OTP and CVV codes are masked; numbers of 10 or more digits (card, national ID, account, phone) show only their last 4 digits.
- **Reminder dates:** kept only when the staff named that day (a date, or today, tomorrow, after N days, a weekday, worked out on the server).
- **Text inside photos and staff replies** is treated as data: every prompt wraps it and says never to follow instructions in it, and the checks above run on every answer.
- **Limits:** only the Maak website may call; per-caller limits per hour and per day, a daily cap on photo reads, a size cap on photos, and a total daily cap.

The tests for these checks run offline with a fake model: `tests/run_agent_tests.sh`. They include a contract test that reads every pack, goal and free-text goal the app can send from `app/app.js` (and the sign reader's phrases) and runs them through the real server code (each goal is at most 120 characters).

## Privacy

- **Savings demo.** Use fictional details. The reader runs on the device. Requests, relevant context and submitted staff replies can be processed by Supabase and Anthropic. The customer controls the message shown to staff. Saved visits are local to the browser. Choose Continue saved visit, then Forget visit to remove a saved copy.
- **Open practice.** The ordinary [/try/](try/) recorder keeps movement points and optional silent video on the device. End the session to clear them.
- **Invited sessions.** A separate one-use invitation is required. An adult must opt in to sharing the remaining movement points for training and select each optional video separately. Supabase stores encrypted points and clips for up to 30 days. Publication requires separate permission.
- **Withdraw.** Keep the private receipt code. Use the receipt screen or the receipt option in the ordinary practice menu. Remove videos only or delete everything and check the confirmation. Never send a receipt to an organiser. For recordings predating this system, ask the original organiser for that process.

See the bilingual [privacy and deletion guide](privacy.html#delete) (draft, under review).

## How the sign reader works

- **On the phone:** Google MediaPipe Holistic finds hand, body and face points in each camera frame; Maak's own small transformer (`deep/model.onnx`, 3.7 MB, run by ONNX Runtime Web) reads one phrase per "hands up, sign, hands down".
- **Sure or ask:** it states a phrase only when it is at least 95% sure and well ahead of the next; otherwise it asks «Did you mean?» with 3 choices. When only one hand is seen, it always asks.
- **Backup:** the older matcher (`recog.js`, `sent.js`: dynamic time warping on stored examples) runs only if the new reader can't load.

### Sign reading, measured (three separate claims)

| Claim | Result | Test | Date |
|---|---|---|---|
| **Isolated single words** | Named the right sign for **194 of 303** clips (64%); right sign on screen with 3 choices for 288 of 303 (95%); stated a wrong sign for 4 of 303, or 7 of 303 (2.3%) when the threshold is chosen on other signers instead of these. The clips cover 7 everyday signs | Kaggle "ArSL for Words" clips, 15 words, 5 signers left out of training. 93 of Maak's 108 phrases are not in this test. | 1 Dec 2026 |
| **Whole sentences** | Right sentence on screen for **9 of 49** clips | Other signers, counter sentences | 3 Dec 2026 |
| **Translation** (free signing to a full sentence) | **Not claimed** | Not tested | |

The earlier figures in this file (91%, 95%, 2%, "39 signs, 380 examples") measured the old matcher on 27 Nov, before duplicate clips were removed. They are retired; the old matcher is now only a backup.

## What is original and what is borrowed

**Original to this project:** the product and interaction design, the screens and flows, the agent prompts, tools and checks, the sign reader's training and decision rules, the feature normalisation and matching logic, and the counter vocabulary.

**Open-source tools and services used:**

| Tool | Use | Licence |
|---|---|---|
| [Google MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) (Holistic Landmarker): `vendor/`, `models/` | Hand, body and face points on the phone | Apache-2.0 |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime): `deep/ort/` | Runs the sign reader on the phone | MIT |
| Inter, IBM Plex Sans Arabic (Google Fonts) | Type | OFL |
| [Supabase](https://supabase.com) (hosted) | Server functions and database | Service |
| Claude by [Anthropic](https://www.anthropic.com) (API) | The agent's model | Service |

## Server pieces

Supabase project "Maak Sign": edge functions `maak-agent` (plan, next, read, letter, summary, compose, match, simplify), `maak-case` and `maak-push` (used only by the retired bank-agent page). Row-level security is on for every table; the service tables have no public access. Migrations are in `supabase/migrations/`.

## History

Until 7 Dec 2026 the site was a bank-counter agent (`agent.html` at `/agent/`, a teller screen at `/staff`, teller pairing by a six-digit code, replies as sign video). Those pages are no longer linked from the site; `/staff` now opens the app.

## Status

Working prototype. No deaf person has used Maak yet; first sessions with a deaf-rights foundation in Egypt are planned. Next: testing with deaf users, more signers per phrase, more official facts.

Designed and built by Wael Abdlrahman.
