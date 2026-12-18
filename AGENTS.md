# Smart Figure Planner V3 — Agent instructions

Read docs/PROJECT_VISION.md, docs/PRD.md, docs/UX_DESIGN.md, docs/ARCHITECTURE.md, docs/ROADMAP.md, docs/TEST_PLAN.md and docs/DEPLOYMENT.md before work. They are the current plan, not claims of implemented functionality.

## Authority and workflow
- User freedom first: The User Designs. AI Assists. The owner approves significant scope changes and releases.
- Work on v3-kickoff or a feature branch; never overwrite main, destructively reset, force push, or remove existing code without explicit approval.
- Start with Phase 0 baseline audit: inspect repository, package/lockfiles, existing tests and interactions, run install/build/tests if environment allows, record exact versions/results and reproduction commands in docs/BASELINE.md. Distinguish observed behavior from assumptions.
- Next design and run Phase 1 recognition/dimension/representation feasibility experiments; do not gate all manual planner development on AI success. Report findings before choosing migration path or incurring API cost.
- For each slice: plan, write test, implement, run unit/build/browser checks, fix, document evidence and commit. No claiming pass when commands could not run. Avoid large rewrites without evidence.
- Maintain a short progress log with phase, next task, blockers, test results, and commit. Prefer standard libraries and small changes over custom generic infrastructure.
- No live deploy, paid account, API key purchase, external upload of private photos, destructive DB migration, or distribution of copyrighted assets without owner approval.
- Never commit secrets. Server-only AI credentials, scoped permissions, validate external inputs, rate limit, strip image metadata as practical, and log no raw private photos.
- Before adding MCPs: verify official source, license, required permissions and need; prefer existing tools, install only when needed and with approved scope. Report unavailable tools and alternatives.
- Use Korean for owner-facing reports. Code identifiers and commits should be English. User may choose otherwise.

## First task for Codex
Read all docs, inspect the existing code and run baseline checks. Produce docs/BASELINE.md containing architecture map, test/build evidence, issues, viable reuse/migration alternatives and a bounded Phase 1 proposal. Do not independently replace the project structure or deploy. Then ask for review before proceeding.