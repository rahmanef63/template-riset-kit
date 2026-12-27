# Reversible Legacy Migration Plan — Riset Kit (`riset-kit`)

- **Source Commit:** `rahmanef63/template-riset-kit` @ `28df5e436823b8a1920fb46f4331b281b2e154b2`
- **Schema Transition:** `11` v1 backup tables → **`19`** v2 domain tables (`8` uncovered tables preserved/migrated explicitly)
- **No-Reseed / No-Live-Mutation Rule:** Never reseed production, never overwrite legacy Convex deployments, and never run without an immutable pre-migration backup snapshot.

## 1. Exact Table Inventory
- **Legacy v1 Backup Tables (11):** `risetDocuments`, `risetNotes`, `risetCitations`, `risetLitReviews`, `risetAiSessions`, `risetProjects`, `risetDatasets`, `risetCollaborators`, `pages`, `landingSections`, `siteSettings`
- **Uncovered Domain/Feature Tables (8):** `risetPublications`, `risetInsights`, `risetReadingList`, `subscribers`, `risetAboutPrinciples`, `risetAboutTimeline`, `comment_threads`, `notion_docs`

## 2. Template-Specific Integrity Rules
Historical backup v1 (11 tables) omits 8 tables (risetPublications, risetInsights, risetReadingList, subscribers, risetAboutPrinciples, risetAboutTimeline, comment_threads, notion_docs). Legacy doc-N aliases in notes/citations are preserved on v1 import while new writes verify actual risetDocuments._id; private documents stay owner-only.

## 3. Reversible Cutover Steps (Isolated Staging Only)
1. **Export Pre-Migration Snapshot:** Export both legacy v1 (`backup.ts` / `/v1/riset-kit/backup`) and full v2 (`/v1/riset-kit/archive`) from the target staging tenant; record exact byte size and SHA256.
2. **Offline ID Reconciliation (when importing legacy v1 exports):** Run the offline reconciliation check (`tests/contracts.test.js` / `src/lib/inspect.js`) with explicit insert-ID mapping receipts. Stop immediately if any foreign key or alias is ambiguous or unmapped.
3. **Dry-Run Validation (`POST /v1/riset-kit/check`):**
   - Verify `ok: true`, exact `templateId: "riset-kit"`, matching `compositionTenant`, zero foreign per-row `tenantId`s, and exact `review.preserved == 8` (for v1) or `0` unexpected drops (for v2).
   - Review the source for every v1 backup (including a media package) and every unmarked v2 archive. Submit `sourceReviewed: true` only after verification. A matching named tenant is still mandatory whenever present.
4. **Atomic Replace (`POST /v1/riset-kit/import`):**
   - Pass exact current `revision`, matching `"tenant"`, unique `requestId` (idempotent retry protection), and `"confirm": "REPLACE"`.
   - Rust backend commits atomically and stores the exact pre-import state as `checkpoint` before advancing `revision`.
5. **Post-Import Verification:**
   - Re-read `/v1/riset-kit/archive` and compare table counts (`19` tables) and SHA256 against expected post-migration state.
   - Verify `/v1/riset-kit/public` exposes zero private/draft/PII rows.

## 4. One-Step Rollback Procedure
- If any post-import check fails (before any new user writes clear the checkpoint), execute:
  ```json
  POST /v1/riset-kit/rollback
  { "revision": "<current_revision>", "tenant": "<tenant>", "confirm": "ROLLBACK", "requestId": "<unique-id>" }
  ```
- Re-verify `/v1/riset-kit/archive` SHA256 matches Step 1 byte-for-byte.
- If new writes already cleared the in-memory checkpoint, restore the immutable pre-migration v2 archive saved in Step 1 via `POST /v1/riset-kit/import`.
