-- AlterTable
ALTER TABLE "Page" ADD COLUMN     "customTemplateId" TEXT;

-- CreateTable
CREATE TABLE "CustomTemplate" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "customHtml" TEXT NOT NULL,
    "customCss" TEXT NOT NULL,
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CustomTemplate_key_key" ON "CustomTemplate"("key");

-- CreateIndex
CREATE INDEX "Page_customTemplateId_idx" ON "Page"("customTemplateId");

-- AddForeignKey
ALTER TABLE "Page" ADD CONSTRAINT "Page_customTemplateId_fkey" FOREIGN KEY ("customTemplateId") REFERENCES "CustomTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
