# Maak (معاك)

**Maak is an AI agent for deaf Egyptian adults.** It plans an errand, reads the photos the person chooses to share, and gives the counter staff a screen to read and answer. The current errand is replacing a lost or damaged national ID online through Digital Egypt from home, with a desk visit when one is needed.

Entry for the Dubai Create AI Agents Championship, category **Best Societal AI Agent**.

- **Live:** https://maaksign.com (opens the app at `/app/`)
- **Test results:** https://maaksign.com/tests/
- **Privacy:** https://maaksign.com/privacy.html (draft)
- **Volunteer signers:** https://maaksign.com/try/ (records hand and face points, never video)

## What the agent does (`/app`)

1. **Goal.** The person taps a picture: lost national ID, or damaged national ID.
2. **Plan.** The server agent (`maak-agent`, task `plan`) looks up Maak's facts with sources (read-only tools), applies the 7-year card rule, and returns 2 to 5 steps. Facts from an official site are marked; anything else becomes a question for the staff. If the agent can't be reached, the app uses its own saved steps.
3. **Photos.** The person photographs the back of their ID card (to read the issue and expiry dates) or shares a Digital Egypt screenshot (to read the request number or an error). The photo goes once to Maak's server and on to the AI model to be read; it is not stored.
4. **At the counter.** "Show staff" turns the phone into a screen for the staff: Maak's question, the staff types a reply, and Maak turns it into short words and picture cards for the customer.
5. **Reminders.** A calendar reminder file made on the phone.

Maak never pays, submits or sends anything for the person: they do each step themselves on Digital Egypt or at the desk.

### Checked in code, not only asked of the model

In `supabase/functions/maak-agent` (v34, on this branch, not yet deployed):

- **Numbers:** every number the agent shows must appear in a cited fact or in the staff's words; otherwise the line is removed.
- **Action claims:** any text saying Maak paid, sent, submitted or booked something (English or Arabic) is removed; "paid / sent / submitted / booked" by anyone is kept only when the staff's own words say so.
- **Secrets:** PIN, OTP and CVV codes are masked; numbers of 10 or more digits (card, national ID, account, phone) show only their last 4 digits.
- **Reminder dates:** kept only when the staff named that day (a date, or today, tomorrow, after N days, a weekday, worked out on the server).
- **Text inside photos and staff replies** is treated as data: every prompt wraps it and says never to follow instructions in it, and the checks above run on every answer.
- **Limits:** only the Maak website may call; per-caller limits per hour and per day, a daily cap on photo reads, a size cap on photos, and a total daily cap.

The tests for these checks run offline with a fake model: `tests/run_agent_tests.sh`.

## Privacy

- **Sign video never leaves the phone.** The camera picture is turned into hand and body points on the phone, and the sign reader runs on the phone.
- **Photos you choose to share** (ID card back, a Digital Egypt screenshot) **go to Maak's server and to Anthropic** (the company that makes the Claude AI model) so they can be read. Maak does not store them. Long numbers come back showing only their last 4 digits.
- **Text** (the goal you tapped and what the staff types) also goes to Maak's server and to Anthropic, and is not stored by Maak.
- **On the phone:** the app keeps your current visit and language in the browser's storage.
- **Volunteers on /try** send hand and face points (numbers, not video) to Maak's database, after agreeing, to train the sign reader.

Full details, how long things are kept and how to ask for deletion: [privacy page](privacy.html) (draft, under review).

## How the sign reader works

- **On the phone:** Google MediaPipe Holistic finds hand, body and face points in each camera frame; Maak's own small transformer (`deep/model.onnx`, 3.7 MB, run by ONNX Runtime Web) reads one phrase per "hands up, sign, hands down".
- **Sure or ask:** it states a phrase only when it is at least 95% sure and well ahead of the next; otherwise it asks «Did you mean?» with 3 choices. When only one hand is seen, it always asks.
- **Backup:** the older matcher (`recog.js`, `sent.js`: dynamic time warping on stored examples) runs only if the new reader can't load.

### Sign reading, measured (three separate claims)

| Claim | Result | Test | Date |
|---|---|---|---|
| **Isolated single words** | Named the right sign for **194 of 303** clips (64%); right sign on screen with 3 choices for 287 of 303 (95%); stated a wrong sign for 4 of 303 (about 1 in 100) | Kaggle "ArSL for Words" clips, 15 words, 5 signers left out of training. 93 of Maak's 108 phrases are not in this test. | 1 Dec 2026 |
| **Whole sentences** | Right sentence on screen for **9 of 49** clips | Other signers, counter sentences | 3 Dec 2026 |
| **Translation** (free signing to a full sentence) | **Not claimed** | Not tested | |

The earlier figures in this file (91%, 95%, 2%, "39 signs, 380 examples") measured the old matcher on 27 Nov, before duplicate clips were removed. They are retired; the old matcher is now only a backup.

## Training data

What the shipped sign reader (`deep/model.onnx`, exported 1 Dec 2026) and the backup matcher learned from, in plain words:

| Source | What it is | Used for |
|---|---|---|
| Egyptian TV news with sign interpretation | About 35 hours of broadcast video from online sources, with labels guessed from the speech | Pretraining the sign reader's first layers (how signing moves). The shipped model still contains this. |
| Kaggle *Arabic Sign Language (ArSL) for Words* (Eslam Ezzat), CC0 public domain | Egyptian signers, 15 words | Training the reader; 5 of its signers are kept out of training for the test above. Also examples for the backup matcher and the `clips/kg_*.mp4` videos. |
| Kaggle *ArSL for numbers* (Beni Suef University team), CC0 | One signer, numbers 0 to 10 | Backup matcher only. |
| Public online sign videos of Egyptian signers (YouTube and social media) | Counter words, phrases and sentences | Training the reader's counter phrases. |
| One public YouTube video of whole sentences | 17 sentences, one signer, kept only as hand-point numbers (`sentences.json`) | Backup sentence matcher. |
| Two YouTube sign teaching channels | 583 everyday signs that are not Maak words, kept only as hand-point numbers (`rejects.json`) | Backup matcher's "not one of my signs" check. |
| Volunteers on /try | Hand and face points, with consent | Future training. |

No video from these sources is stored in this repository or shown on the site.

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
