-- Daily newspaper editions: one row per paper per day holding the brief (snapshot, exam traps, Mains practice, quick recall).
-- Also makes sure the two newspapers exist as sources so a daily import never fails with "Unknown source".
CREATE TABLE "DailyEdition" (
    "id" UUID NOT NULL,
    "sourceId" UUID NOT NULL,
    "editionDate" DATE NOT NULL,
    "editionLabel" TEXT,
    "brief" JSONB NOT NULL,
    "aiDrafted" BOOLEAN NOT NULL DEFAULT true,
    "publicationStatus" "PublicationStatus" NOT NULL DEFAULT 'DRAFT',
    "importBatchId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DailyEdition_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DailyEdition_sourceId_editionDate_key" ON "DailyEdition"("sourceId", "editionDate");
CREATE INDEX "DailyEdition_editionDate_idx" ON "DailyEdition"("editionDate");

ALTER TABLE "DailyEdition" ADD CONSTRAINT "DailyEdition_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Source"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "Source" ("id", "name", "kind", "homepageUrl", "language", "displayPolicy", "active", "createdAt", "updatedAt")
SELECT gen_random_uuid(), 'The Hindu', 'NEWSPAPER_EDITORIAL', 'https://www.thehindu.com/', 'EN', 'SUMMARY_WITH_LINK', true, now(), now()
WHERE NOT EXISTS (SELECT 1 FROM "Source" WHERE lower("name") = 'the hindu');

INSERT INTO "Source" ("id", "name", "kind", "homepageUrl", "language", "displayPolicy", "active", "createdAt", "updatedAt")
SELECT gen_random_uuid(), 'The Indian Express', 'NEWSPAPER_EDITORIAL', 'https://indianexpress.com/', 'EN', 'SUMMARY_WITH_LINK', true, now(), now()
WHERE NOT EXISTS (SELECT 1 FROM "Source" WHERE lower("name") = 'the indian express');
