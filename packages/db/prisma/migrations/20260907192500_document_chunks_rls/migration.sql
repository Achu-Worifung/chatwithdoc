-- Row-Level Security on document_chunks, the one table where a raw SQL
-- retrieval bug (chat.service.ts's resolveSources) previously had zero
-- app-layer tenant filter. Scoped to this table only — see PLAN.md's
-- Phase 4 notes for why a full RLS rollout across every table isn't done
-- here (Prisma's shared connection pool makes SET LOCAL-per-request
-- impractical without restructuring ~35 non-transactional call sites; the
-- other tables already have consistent app-layer ownership checks).
--
-- FORCE (not just ENABLE) is required because the migrating role owns this
-- table, and table owners bypass RLS by default.
ALTER TABLE "document_chunks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "document_chunks" FORCE ROW LEVEL SECURITY;

-- A single ALL-commands policy: current_setting('app.user_id', true) is set
-- via SELECT set_config(...) at the start of every transaction that reads
-- or writes this table (see chat.service.ts and persist-chunks.ts). The
-- `true` (missing_ok) argument on current_setting makes an unset value
-- resolve to NULL rather than erroring, which then fails every row's
-- comparison — default-deny when no context has been set, rather than an
-- exception that could be caught and ignored.
CREATE POLICY "document_chunks_tenant_isolation" ON "document_chunks"
  USING ("user_id" = current_setting('app.user_id', true))
  WITH CHECK ("user_id" = current_setting('app.user_id', true));
