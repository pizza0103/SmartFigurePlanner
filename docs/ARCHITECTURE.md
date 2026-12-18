# Architecture proposal
Existing repository at kickoff: main f74f8cdb2e483c2e3e5a580d582ca20c3433d428. Existing Vite + JS + Three.js, node:test; preliminary camera/selection/drag, fixed cabinet/shelves, FigureLibrary class, skeleton panels. Run baseline to verify. Do not assume rewrite is essential.

## Proposed direction (validate in Phase 0)
Consider React + TypeScript + Vite, Three.js (React Three Fiber optional after spike), Zustand or equivalent minimal state store, Vitest/Playwright. Keep existing code usable until migration is justified. Split domain geometry/storage from renderer and UI; use standard controls if simpler than prior custom camera. Local-only MVP first, backend/API later (Node-compatible server or edge functions after deployment check), Supabase/Postgres optional for cloud accounts.
 
## Domain model
- Product(id, identity/name, manufacturer, category, modelCode/barcode, series/variant, sourceRefs)
- Collectible(id, optional productId, owner/project scope, label, category, lifecycle, qty, photoRef, dimensionSet, displayModes)
- DimensionSet: W/H/D independently nullable with valueMm, provenance, sourceRef, measuredAt, pose/baseIncluded and uncertainty. Distinguish packaging dimensions from object. User edits create new provenance, never overwrite official record silently.
- DisplayUnit/Surface: cabinet geometry, internal shelves, support plane, usable area, thickness, type (shelf first; hook later).
- Placement(id, collectibleUnitId, surfaceId, positionMm, rotationDeg, optional visual representation settings). One instance per owned unit per project; wishlist allowed as a distinct virtual instance.
- Project(id, schemaVersion, cabinet, placements, collection refs, timestamps). IDs stable; serialization pure, validated and migrations versioned.

Rendering uses one conversion from mm to world units (e.g. 1000 mm = 1 scene unit); Three.js Y up, X width, Z depth. Domain computations in millimeters. Collision proxy independent from visual mesh, use oriented 2D footprint SAT plus vertical extents for shelf-supported yaw; conservative bounding volume, do not claim exact physical contact. Add edge/support and tolerance checks. Use a computed support plane per selected shelf, not the old ground plane.

## AI and data path
Backend receives allowed image → validate, resize, strip EXIF as practical → OCR/barcode + model candidate hints → approved catalog search and official specs → structured candidate/evidence output → validate identity, provenance and dimensions → user review → persist confirmed object. Do not infer physical scale from single uncalibrated photo. Use model/provider adapter, cache verified lookup by product ID, timeouts and retries. No training required by default; choose model after cost/accuracy benchmark. MCP optional for read-only external lookup, not geometry, storage or routine CRUD; restrict allowed tools and guard untrusted retrieved text.

Data sources must be vetted for terms, programmatic access, rate limits, licensing and coverage before ingestion. No bulk scraping or hosting official images without permission. Never expose API keys client-side. Minimize photo retention and secure access.