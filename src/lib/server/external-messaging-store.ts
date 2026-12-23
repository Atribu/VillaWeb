import "server-only";
import { Prisma, type MessagingChannel } from "@prisma/client";
import { db } from "@/lib/db";
import type { NormalizedInboundMessage } from "@/lib/messaging/normalized-message";

type ConnectionContext = {
  id: string;
  companyId: string;
  channel: MessagingChannel;
  externalAccountId: string;
};

export async function storeInboundMessage(
  connection: ConnectionContext,
  message: NormalizedInboundMessage,
) {
  if (
    connection.channel !== message.channel ||
    connection.externalAccountId !== message.externalAccountId
  ) {
    throw new Error("Messaging connection does not match the normalized message.");
  }

  return db.$transaction(async (transaction) => {
    const conversation = await transaction.externalConversation.upsert({
      where: {
        connectionId_externalChatId: {
          connectionId: connection.id,
          externalChatId: message.externalChatId,
        },
      },
      update: {
        externalUserId: message.externalUserId,
        customerName: message.conversationName,
      },
      create: {
        companyId: connection.companyId,
        connectionId: connection.id,
        externalChatId: message.externalChatId,
        externalUserId: message.externalUserId,
        customerName: message.conversationName,
        customerPhone: message.sender.phone,
        lastMessageAt: message.receivedAt,
      },
      select: { id: true },
    });

    await transaction.externalConversation.updateMany({
      where: {
        id: conversation.id,
        companyId: connection.companyId,
        OR: [{ lastMessageAt: null }, { lastMessageAt: { lt: message.receivedAt } }],
      },
      data: { lastMessageAt: message.receivedAt },
    });

    const stored = await transaction.externalMessage.upsert({
      where: {
        conversationId_externalMessageId: {
          conversationId: conversation.id,
          externalMessageId: message.externalMessageId,
        },
      },
      update: {},
      create: {
        companyId: connection.companyId,
        conversationId: conversation.id,
        externalMessageId: message.externalMessageId,
        direction: "INBOUND",
        messageType: message.type,
        text: message.text,
        senderExternalId: message.sender.externalUserId,
        senderName: message.sender.name,
        replyToExternalId: message.replyToExternalId,
        receivedAt: message.receivedAt,
        metadata: message.metadata as Prisma.InputJsonValue | undefined,
      },
      select: { id: true, status: true },
    });

    return { conversationId: conversation.id, messageId: stored.id, status: stored.status };
  });
}
