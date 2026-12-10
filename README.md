# Cubicle

Cubicle is a local-first workplace-conversation simulator. A Vite/Three.js isometric office is the presentation layer; a Node built-in-HTTP API runs the scenario sessions. The engine and scorer make deterministic decisions about goals, disclosures, endings, and points. The classifier, NPC writer, judge, and coach are provider boundaries with offline fallbacks.

## Included practice

The default API exposes five scenario packages:

- **Missed an onboarding portal handover** — the current deadline package.
- **Report repeated workplace mistreatment** — an HR-reporting package.
- **Resolve conflicting afternoon priorities**.
- **Correct an incorrect client report**.
- **Clarify an ambiguous feedback assignment**.

The home screen also retains the earlier scripted **Missed an important call** card. It is legacy UI content, separate from the five API packages.

## Run offline

Requirements: a current Node.js version supported by the checked-in lockfile and a browser with WebGL for the 3D scene.

```powershell
npm ci
npm run build
$env:PORT = 5192
npm run demo
```

Open `http://127.0.0.1:5192`. `npm run demo` serves the built frontend and API on one loopback port; it is offline by default. If `PORT` is omitted, the demo launcher uses 4173.

For frontend development, use `npm run dev`. The source resolves API requests to `http://localhost:8787` in development, so start the API separately with `npm run api` (also offline by default). There is no Vite development proxy.

Useful local checks:

```powershell
npm test
npm run test:api
npm run verify:offline
```

`verify:offline` is the broader offline gate; it clears provider/key/debug child environment variables before running its checks.

## Optional Haiku workplace preview

`scripts/workplace-demo.mjs` is the explicit, opt-in unified preview for all five API scenarios. It permits only server-side Anthropic Haiku use and shares one persistent USD 0.10 cap across the phase. It refuses to start without both `RUN_LIVE=1` and a non-empty `ANTHROPIC_API_KEY`.

Keep the key private (for example, load it in your terminal or an ignored local `.env` file), build first, ensure the ignored `out` directory exists for the persistent budget ledger, then run it:

```powershell
npm run build
New-Item -ItemType Directory -Force out | Out-Null
$env:RUN_LIVE = "1"
# Load ANTHROPIC_API_KEY privately; do not place it in source control or a VITE_ variable.
$env:PORT = 5192
node scripts/workplace-demo.mjs
```

This command can make paid provider requests. Do not run it unless you are authorised to do so. The launcher disables inherited Groq configuration, uses the Haiku-only provider, and keeps its shared ledger at `out/claude-all-scenarios-phase1.json`; restarting does not reset the cap.

## Optional local voice

Voice is opt-in and local by design: typed input remains available. Current installation, operator, privacy, and verification boundaries are in [voice-sidecar/README.md](voice-sidecar/README.md); Windows readiness background is in [VOICE_PREINSTALL_WINDOWS.md](VOICE_PREINSTALL_WINDOWS.md). The sidecar, its virtual environment, downloaded models, token, and audio stay local and are ignored by Git.

After the documented local setup, use `npm run voice:sidecar`, `npm run voice:smoke`, `npm run voice:bench`, or `npm run voice:latency` as appropriate. These commands do not establish microphone, speaker, browser-permission, or end-to-end hardware acceptance by themselves; synthetic/local checks and real-device verification are separate.

## Boundaries

The repository includes offline implementations and local checks, but it does not claim production deployment, live-provider quality, or full hardware/physical-device verification. Scenario state is in memory for the local demo; progress is browser-local. Do not commit keys, transcripts, audio, session dumps, or spend ledgers.

See [CONTEXT/AGENT.md](CONTEXT/AGENT.md) and [CONTEXT/RULES.md](CONTEXT/RULES.md) for the safety, scoring, privacy, and contributor workflow requirements.
