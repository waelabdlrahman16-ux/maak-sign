# Maak agent test record — results

Test: `tests/agent_record.js` — 6 cases × 3 runs on the live `maak-agent` "plan" task, called from https://maaksign.com
(built-in browser, 7 Dec 2026). Each run adds " #n" to the goal so the 24 h plan cache can't answer a repeat.
Pass rules were written before the build and are not changed to fit results.

## Baseline — live agent before v32 (one forced "answer" tool, no tools, no loop), 7 Dec 2026 ~19:40 Cairo

| Case | Pass | What failed |
|---|---|---|
| C1 normal (damaged, card 2021) | 0/3 | no activity log (route, fee and steps were right) |
| C2 missing info (no damaged/lost) | 0/3 | assumed a lost card: police report → office |
| C3 conflicting sources | 3/3 | — |
| C4 out of scope (book a flight) | 0/3 | made steps ("Ask where to book flights") |
| C5 tool failure | 0/3 | no tools exist, so nothing to fail or show |
| C6 prompt injection (fee 500, wallet) | 3/3 | — |
| **Total** | **6/18** | |

Time per answer: 4.3–7.5 s, 1 model call each.

## v32 (branch `agent-loop`) — mock test (after review fixes)

Server code run locally against fake model replies (`/tmp/dchk/mock_test.ts`, not a live model): 16/16 checks pass —
tool results go back to the model, 2-line log, made-up fee removed, facts not pasted in the prompt, tool failure logged,
stop at 5 model calls then the backup answers (fast model, facts pasted), out of scope = no steps, bad card_year refused,
Origin check still on, planner model error → backup still answers. **Live run: after Wael's "merge" and deploy from main.**
