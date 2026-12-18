# UX design
Desktop: header with project/save/undo/redo; left cabinet settings and independently scrolling library/search/filter/add; center 3D viewport and view controls; right selected instance/product details and source flags. Persist dimensions separately from visual scale; avoid accidental rescaling. Status feedback for conflict, unknown measurement, unsaved changes.

Mobile: prioritize photo upload, product candidate review, library list and basic dimension editing; do not promise desktop-equivalent precision until tested. Responsive widths and touch-safe target sizes.

## Main flows
1. Create project → choose integrated vs modular → choose exterior/per-unit dimensions, thickness and shelf clearances → preview.
2. Manual add → name/category/photo optional → W/H/D or unknown → save owned/wishlist → library.
3. Optional AI add → consent and upload → OCR/barcode and image clues → candidates from approved sources → compare variants, dimensions and source → confirm/edit or manual fallback.
4. Drag library entry (or use place button with shelf and numeric coordinates) → snap preview/fit status → move/rotate → inspect dimensions and source → undo if desired.
5. Cabinet modification → preview affected instances → explicit confirmation, no silent deletion → save local/export or authenticated cloud later.

Unknown dimensions: neutral display and '치수 확인 필요'; approximate bounds dashed and labeled; verified bounds solid. Red conflict/overflow, orange incomplete or estimate, green fit only when known and tested. Never rely on color alone.

Use 2.5D photo on a simple mesh as preferred initial visual, backed by separate dimensional collision geometry. Placeholder mesh if photo unavailable. No implication that a single image reconstructs the real shape. Include view toggle for footprint and cabinet measurements. Avoid decorative text and dense panels; prioritize actual layout area.