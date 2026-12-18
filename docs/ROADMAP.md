# Roadmap and phase gates
Phase 0 — baseline and discovery (start here): inventory files, latest commit and dependencies; install/build/tests; browser reproduction of core prototype if available; log current gaps; compare reuse vs incremental migration. Interview/survey actual collectors only with permission; identify alternatives and pain without assuming product demand. Deliver BASELINE.md and scope confirmation.

Phase 1 — bounded technical feasibility: 30+ distinct items, including figure/gashapon/acrylic and keyring samples, mix box and unboxed photos with known exact SKU; validate source access and dimensions; compare image-only and OCR/barcode+catalog; compare proxy + 2.5D; establish manual fallback and actual marginal cost. Use only authorized test media; no paid calls without owner approval. Document test data manifest, per-item results, failures, latency and cost. If recognition/data coverage poor, ship manual-first and limit AI to supported brands or barcode. Do not halt all development.

Phase 2 — local planner alpha: domain schema, parametric integrated/modular cabinet, support surfaces, manual register/place/edit, collision/bounds, undo, local save and JSON import/export. Implement vertical slices, then regression. Gate: P0 workflow passes unit + browser tests; no hardcoded demonstration masquerading as functional app.

Phase 3 — closed beta: collection UX, keyring mechanism if stable, AI registration behind feature flag, optional accounts/cloud with RLS, mobile upload, opt-in tester feedback. Gate: consent, source review, usage limits, deletion and export checks, measured results, approved data sources and costs. Target small tester cohort; no promises before validation.

Phase 4 — public free beta: approved hosting and quotas; privacy/terms, licensed assets, support/feedback, error recovery, public accessibility, release version and rollback. Gate: owner approval, production smoke test, budget caps and feature disable switch, backup/export. No payment feature first.

Phase 5 — improvements using real feedback; evaluate automated layout, advanced formats, 3D model creation, sharing and monetization separately.

Development order can change only with written reason; maintain scope and acceptance evidence. Each phase is a gate, not a fixed calendar commitment.