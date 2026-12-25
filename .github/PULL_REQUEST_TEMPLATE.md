## Summary
<!-- Briefly describe what this PR implements or fixes -->

## Phase / Microphase
- Phase: `Phase X.Y`
- Type: `feat` / `fix` / `chore` / `docs` / `release`

## Checklist
- [ ] Follows Clean Architecture layer boundaries (`domain` has zero framework/DB imports)
- [ ] Works for Dual-Target deployment (Vercel Serverless + VM/Docker)
- [ ] Supabase schema isolation respected (`identity.*`, `projects.*`, `docs.*`)
- [ ] `cargo fmt --all -- --check` passed
- [ ] `cargo clippy --workspace --all-targets -- -D warnings` passed
- [ ] `cargo test --workspace` passed
- [ ] Frontend `pnpm typecheck && pnpm build` passed (if applicable)
