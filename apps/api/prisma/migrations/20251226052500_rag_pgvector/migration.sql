-- Enable pgvector
CREATE EXTENSION IF NOT EXISTS "vector";

-- Add knowledge status enum
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'KnowledgeFileStatus') THEN
    CREATE TYPE "KnowledgeFileStatus" AS ENUM ('UPLOADED', 'PROCESSING', 'READY', 'FAILED');
  END IF;
END$$;

-- Alter KnowledgeBaseFile for new fields
ALTER TABLE "KnowledgeBaseFile"
ADD COLUMN IF NOT EXISTS "fileName" TEXT,
ADD COLUMN IF NOT EXISTS "originalName" TEXT,
ADD COLUMN IF NOT EXISTS "fileSize" INTEGER,
ADD COLUMN IF NOT EXISTS "storagePath" TEXT,
ADD COLUMN IF NOT EXISTS "status" "KnowledgeFileStatus" DEFAULT 'UPLOADED',
ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP (3) DEFAULT CURRENT_TIMESTAMP;

-- Backfill fileName from filename if needed
UPDATE "KnowledgeBaseFile" SET "fileName" = COALESCE("fileName", "filename"), "originalName" = COALESCE("originalName", "filename") WHERE "fileName" IS NULL;

-- Alter KBChunk to add RAG fields and embedding vector
ALTER TABLE "KBChunk"
ADD COLUMN IF NOT EXISTS "chunkIndex" INTEGER,
ADD COLUMN IF NOT EXISTS "contentText" TEXT,
ADD COLUMN IF NOT EXISTS "tokenCount" INTEGER,
ADD COLUMN IF NOT EXISTS "sourceLabel" TEXT,
ADD COLUMN IF NOT EXISTS "pageNumber" INTEGER,
ADD COLUMN IF NOT EXISTS "metaJson" JSONB,
ADD COLUMN IF NOT EXISTS "embedding" vector,
ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMP (3) DEFAULT CURRENT_TIMESTAMP;

-- Indexes
CREATE INDEX IF NOT EXISTS "KBChunk_orgId_idx" ON "KBChunk"("orgId");
CREATE INDEX IF NOT EXISTS "KBChunk_fileId_idx" ON "KBChunk"("fileId");

-- Vector index (requires rows inserted before building ideally)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'kbchunk_embedding_ivfflat_idx') THEN
    EXECUTE 'CREATE INDEX kbchunk_embedding_ivfflat_idx ON "KBChunk" USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);';
  END IF;
END$$;
