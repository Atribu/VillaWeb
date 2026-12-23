-- CreateEnum
CREATE TYPE "MessagingChannel" AS ENUM ('WHATSAPP', 'TELEGRAM');

-- CreateEnum
CREATE TYPE "ExternalMessageDirection" AS ENUM ('INBOUND', 'OUTBOUND');

-- CreateEnum
CREATE TYPE "ExternalMessageStatus" AS ENUM ('RECEIVED', 'QUEUED', 'PROCESSING', 'PROCESSED', 'UNSUPPORTED', 'FAILED', 'SENT', 'DELIVERED', 'READ');

-- CreateEnum
CREATE TYPE "ExternalMessageType" AS ENUM ('TEXT', 'BUTTON', 'LOCATION', 'IMAGE', 'VOICE', 'VIDEO', 'DOCUMENT', 'STICKER', 'UNSUPPORTED');

-- CreateTable
CREATE TABLE "MessagingConnection" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "channel" "MessagingChannel" NOT NULL,
    "externalAccountId" TEXT NOT NULL,
    "displayName" TEXT,
    "webhookSecretHash" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MessagingConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExternalConversation" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "externalChatId" TEXT NOT NULL,
    "externalUserId" TEXT,
    "customerName" TEXT,
    "customerPhone" TEXT,
    "lastMessageAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExternalConversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExternalMessage" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "externalMessageId" TEXT NOT NULL,
    "direction" "ExternalMessageDirection" NOT NULL,
    "status" "ExternalMessageStatus" NOT NULL DEFAULT 'RECEIVED',
    "messageType" "ExternalMessageType" NOT NULL,
    "text" TEXT,
    "senderExternalId" TEXT,
    "senderName" TEXT,
    "replyToExternalId" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "processedAt" TIMESTAMP(3),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExternalMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MessagingConnection_channel_externalAccountId_key" ON "MessagingConnection"("channel", "externalAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "MessagingConnection_id_companyId_key" ON "MessagingConnection"("id", "companyId");

-- CreateIndex
CREATE INDEX "MessagingConnection_companyId_active_idx" ON "MessagingConnection"("companyId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "ExternalConversation_connectionId_externalChatId_key" ON "ExternalConversation"("connectionId", "externalChatId");

-- CreateIndex
CREATE UNIQUE INDEX "ExternalConversation_id_companyId_key" ON "ExternalConversation"("id", "companyId");

-- CreateIndex
CREATE INDEX "ExternalConversation_companyId_lastMessageAt_idx" ON "ExternalConversation"("companyId", "lastMessageAt");

-- CreateIndex
CREATE UNIQUE INDEX "ExternalMessage_conversationId_externalMessageId_key" ON "ExternalMessage"("conversationId", "externalMessageId");

-- CreateIndex
CREATE INDEX "ExternalMessage_companyId_status_receivedAt_idx" ON "ExternalMessage"("companyId", "status", "receivedAt");

-- AddForeignKey
ALTER TABLE "MessagingConnection" ADD CONSTRAINT "MessagingConnection_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExternalConversation" ADD CONSTRAINT "ExternalConversation_connectionId_companyId_fkey" FOREIGN KEY ("connectionId", "companyId") REFERENCES "MessagingConnection"("id", "companyId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExternalMessage" ADD CONSTRAINT "ExternalMessage_conversationId_companyId_fkey" FOREIGN KEY ("conversationId", "companyId") REFERENCES "ExternalConversation"("id", "companyId") ON DELETE CASCADE ON UPDATE CASCADE;
