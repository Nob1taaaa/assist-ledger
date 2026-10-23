# Assist Ledger

Build Assist Ledger: a high-polish, dark-mode engineering telemetry and benchmarking platform comparing AI-assisted vs human development outcomes (Linear/Vercel aesthetic).

Do not enable Lovable Cloud. Use interactive local state and a demo simulator so the full app is testable right away, structured cleanly to connect to Supabase later.

Core Views & Features:
1. Telemetry Cockpit (The Pulse):
   - Comparative KPI strip: Time to Merge, CI Pass Rate, Defect Leakage / Rollbacks, and Cost per PR with AI vs. Human benchmarks and sparkline indicators.
   - Ingested PR Event Stream: Monospace tags, author attribution (Human, Copilot, Claude 3.5 Sonnet, GPT-4o), line deltas (+/-), CI status, and review state.
   - Slide-out PR Inspector: Quality scorecards, token latency, prompt/completion breakdown, estimated cost, and review notes.

2. Benchmark Arena:
   - Deep comparative analytics across AI models vs. Human baseline.
   - Interactive charts: Cycle-time distribution across complexity levels (L1 Trivial to L4 Architectural), defect density vs. PR size, and approval turnaround times.

3. Interactive Simulation Controls:
   - Top control bar with replay speed, manual event triggers, and difficulty filters (L1-L4) that recalculate metrics dynamically.

4. Developer Hub & Ingestion Specs:
   - Webhook setup documentation with sample GitHub webhook payload schemas and curl snippets.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/485c3991-5395-4bc2-854b-487a9aa12024).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
