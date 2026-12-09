# Maak working tools (not part of the site)
- `qa/` — Playwright UI tests for the retired bank-agent page (`home_test.js` and `staff_test.js` target screens that no longer exist and time out; kept for history) and feature extraction (`kgfull.js`, `compfeat.js`) that runs the app's own recognizer on video files. Paths inside point to the session scratchpad; adjust before running.
- `eval/` — recognition tests: `evalfull.js` (old DTW reader, backup only: leave-one-signer-out 91%/95% on 27 Nov, retired after duplicate clips were found), `onehand3.js` (one-handed signing), `rej_eval5.js` + `build_rej.js` (not-one-of-my-signs), `apptest_*.js` (app code = tested formula).
- `figma/prelude.js` — helper prelude for use_figma scripts on the "Maak Screens" file.
- Feature data (landmark JSON, ~43 MB) is kept privately in the Dubai folder: `_work/maak_eval_data/`.
- Server tests that run offline (fake model, no keys): `tests/run_agent_tests.sh`.
