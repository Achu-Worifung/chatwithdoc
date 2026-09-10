-- Explicit, one-level conversation linking (Phase 3).
--
-- Conversation.summary / summary_updated_at: a rolling ≤150-word recap that
-- chat.service.ts refreshes every ~6 messages and prepends to the prompt of any
-- conversation linking to this one.
ALTER TABLE "conversations"
  ADD COLUMN "summary"            TEXT,
  ADD COLUMN "summary_updated_at" TIMESTAMP(3);

-- conversation_links: A links B => B's documents + summary become available to A.
-- One level only (not traversed transitively) — enforced in application code.
-- Both FKs CASCADE so deleting either conversation removes the link row (Prisma's
-- diff won't emit these ON DELETE clauses itself — keep them here by hand).
CREATE TABLE "conversation_links" (
  "conversation_id"        TEXT NOT NULL,
  "linked_conversation_id" TEXT NOT NULL,
  CONSTRAINT "conversation_links_pkey" PRIMARY KEY ("conversation_id", "linked_conversation_id")
);

CREATE INDEX "conversation_links_linked_conversation_id_idx"
  ON "conversation_links" ("linked_conversation_id");

ALTER TABLE "conversation_links"
  ADD CONSTRAINT "conversation_links_conversation_id_fkey"
  FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "conversation_links"
  ADD CONSTRAINT "conversation_links_linked_conversation_id_fkey"
  FOREIGN KEY ("linked_conversation_id") REFERENCES "conversations"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
