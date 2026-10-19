<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture rules
- PR data model, generator and KPI math live in `src/lib/sim/engine.ts` as pure functions — keeps metrics testable and lets a Supabase source replace the simulator without touching UI.
- `SimProvider` (`src/lib/sim/store.tsx`) is the only event source for views — swap its internals for Supabase queries/realtime later.
- Seed data uses a fixed seed and fixed base timestamp — avoids SSR hydration mismatches.
- App is dark-only; tokens (incl. per-author colors) live in `src/styles.css`.
