# Product requirements
Status: proposed V3 baseline. P0 = local MVP; P1 = closed beta; P2 = future. All units stored as integer millimeters (positive), positions in cabinet-local coordinates; angle normalized in degrees. Unknown is null, not 0. Clear labels for width X, height Y, depth Z.

| ID | Priority | Requirement | Acceptance |
|---|---|---|---|
| R01 | P0 | New/open named project; cabinet integrated total-size or modular equal units 1–10 | validate dimensions, shelf thickness, internal clearance; integrated overall and modular per-unit shown; changes do not delete placements silently |
| R02 | P0 | Manual collectible CRUD | figure, gashapon, acrylic stand; name, category, images optional, actual W/H/D and provenance, base/extent; unknown values clearly marked |
| R03 | P0 | Library and instance placement | distinguish catalog product, owned item and placement; each owned unit placed once per layout; duplicate item explicitly creates copy/increases quantity |
| R04 | P0 | 3D editor | orbit/pan/zoom, selection, drag offset & correct shelf hit, rotation around vertical axis, position inputs, snap, drop preview, keyboard alternatives |
| R05 | P0 | Spatial check | floor/support contact, interior boundary, rotated footprints and overlaps, clearance; mark unknown geometry unverified; warning and explicit override policy, no lost items |
| R06 | P0 | Edit/undo/redo | undo moves, rotation, add/remove, cabinet change; UI and 3D sync, manual override retained |
| R07 | P0 | Local persistence | reload exact project after browser refresh; JSON export/import with schema and version validation; errors do not overwrite original |
| R08 | P0 | Collection states | owned, wishlist/planned; display vs storage derived from placements; planned objects visually distinguishable |
| R09 | P1 | AI photo/box recognition | user consent; photo/OCR/barcode/product candidate search; rank up to 3 with source/identity, review, reject/correct, no automatic overwrite |
| R10 | P1 | Dimensions | per-axis value and provenance (manufacturer, seller, measured, estimated, unknown), URL/time, base/pose scope; unknown axes require manual measurement or explicit estimate; no false fit verdict |
| R11 | P1 | Cloud accounts and projects | owner-only project/image access; private default; export/delete; no key in frontend; mobile photo registration |
| R12 | P1 | Keyring/hanging mode | hook anchor, support dimensions, hanging extent, pegboard geometry; test separately from shelf logic |
| R13 | P2 | optional auto layout, public sharing, 3D generation | preview and reject/undo, explicit sharing consent, no AI-generated dimensions trusted by default |

P0 release gates: core tests pass, browser test for create→register→place→edit→save→reload→export/import, accessible controls, no data loss, no secrets. P1 product matching tested on real photos before exposure. User-facing labels Korean initially. Visuals should use user-owned or permissioned images; no unlicensed product image redistribution by default.