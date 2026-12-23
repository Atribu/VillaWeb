import type {
  NormalizedInboundMessage,
  NormalizedJsonValue,
  NormalizedMessageType,
} from "@/lib/messaging/normalized-message";

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : null;
}

function asString(value: unknown, maxLength = 10_000) {
  return typeof value === "string" ? value.slice(0, maxLength) : undefined;
}

function asIdentifier(value: unknown) {
  if (typeof value === "string" && value) return value.slice(0, 200);
  if (typeof value === "number" && Number.isSafeInteger(value)) return String(value);
  return undefined;
}

function displayName(user: JsonRecord | null) {
  if (!user) return undefined;
  const parts = [asString(user.first_name, 100), asString(user.last_name, 100)].filter(Boolean);
  return parts.join(" ") || asString(user.username, 100);
}

function messageDate(value: unknown, fallback: Date) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) return fallback;
  const date = new Date(value * 1000);
  return Number.isNaN(date.getTime()) ? fallback : date;
}

function mediaMetadata(record: JsonRecord, type: NormalizedMessageType) {
  let media: JsonRecord | null = null;
  if (type === "IMAGE" && Array.isArray(record.photo)) {
    media = asRecord(record.photo.at(-1));
  } else {
    media = asRecord(record[type.toLowerCase()]);
  }
  if (!media) return undefined;
  const metadata: Record<string, NormalizedJsonValue> = {};
  const fileId = asString(media.file_id, 300);
  const fileUniqueId = asString(media.file_unique_id, 300);
  const mimeType = asString(media.mime_type, 200);
  const fileName = asString(media.file_name, 500);
  const fileSize = typeof media.file_size === "number" ? media.file_size : undefined;
  if (fileId) metadata.fileId = fileId;
  if (fileUniqueId) metadata.fileUniqueId = fileUniqueId;
  if (mimeType) metadata.mimeType = mimeType;
  if (fileName) metadata.fileName = fileName;
  if (fileSize !== undefined && Number.isSafeInteger(fileSize)) metadata.fileSize = fileSize;
  return Object.keys(metadata).length ? metadata : undefined;
}

function classifyMessage(record: JsonRecord) {
  if (typeof record.text === "string") return "TEXT" as const;
  if (record.location) return "LOCATION" as const;
  if (Array.isArray(record.photo) && record.photo.length) return "IMAGE" as const;
  if (record.voice) return "VOICE" as const;
  if (record.video) return "VIDEO" as const;
  if (record.document) return "DOCUMENT" as const;
  if (record.sticker) return "STICKER" as const;
  return "UNSUPPORTED" as const;
}

function messageMetadata(record: JsonRecord, type: NormalizedMessageType) {
  const metadata: Record<string, NormalizedJsonValue> = {};
  const chat = asRecord(record.chat);
  const chatType = asString(chat?.type, 50);
  const threadId = asIdentifier(record.message_thread_id);
  const caption = asString(record.caption);
  if (chatType) metadata.chatType = chatType;
  if (threadId) metadata.messageThreadId = threadId;
  if (caption) metadata.caption = caption;
  if (type === "LOCATION") {
    const location = asRecord(record.location);
    if (typeof location?.latitude === "number") metadata.latitude = location.latitude;
    if (typeof location?.longitude === "number") metadata.longitude = location.longitude;
  }
  const media = mediaMetadata(record, type);
  if (media) Object.assign(metadata, media);
  return Object.keys(metadata).length ? metadata : undefined;
}

function normalizeTelegramMessage(
  record: JsonRecord,
  externalAccountId: string,
  receivedAt: Date,
): NormalizedInboundMessage | null {
  const chat = asRecord(record.chat);
  const from = asRecord(record.from);
  const chatId = asIdentifier(chat?.id);
  const messageId = asIdentifier(record.message_id);
  if (!chatId || !messageId) return null;
  const type = classifyMessage(record);
  const chatType = asString(chat?.type, 50);
  const senderId = asIdentifier(from?.id);
  const senderName = displayName(from);
  const chatTitle = asString(chat?.title, 200);
  const reply = asRecord(record.reply_to_message);
  const replyId = asIdentifier(reply?.message_id);

  return {
    channel: "TELEGRAM",
    externalAccountId,
    externalChatId: chatId,
    externalMessageId: `message:${messageId}`,
    externalUserId: chatType === "private" ? senderId : undefined,
    conversationName: chatTitle ?? senderName,
    sender: { externalUserId: senderId, name: senderName },
    type,
    text: asString(record.text),
    replyToExternalId: replyId ? `message:${replyId}` : undefined,
    receivedAt: messageDate(record.date, receivedAt),
    metadata: messageMetadata(record, type),
  };
}

function normalizeTelegramCallback(
  callback: JsonRecord,
  externalAccountId: string,
  receivedAt: Date,
): NormalizedInboundMessage | null {
  const callbackId = asIdentifier(callback.id);
  const message = asRecord(callback.message);
  const chat = asRecord(message?.chat);
  const from = asRecord(callback.from);
  const chatId = asIdentifier(chat?.id);
  if (!callbackId || !chatId) return null;
  const senderId = asIdentifier(from?.id);
  const senderName = displayName(from);
  const chatType = asString(chat?.type, 50);
  const data = asString(callback.data, 4_000);
  const metadata: Record<string, NormalizedJsonValue> = {};
  const sourceMessageId = asIdentifier(message?.message_id);
  if (chatType) metadata.chatType = chatType;
  if (data) metadata.callbackData = data;
  if (sourceMessageId) metadata.sourceMessageId = `message:${sourceMessageId}`;

  return {
    channel: "TELEGRAM",
    externalAccountId,
    externalChatId: chatId,
    externalMessageId: `callback:${callbackId}`,
    externalUserId: chatType === "private" ? senderId : undefined,
    conversationName: asString(chat?.title, 200) ?? senderName,
    sender: { externalUserId: senderId, name: senderName },
    type: "BUTTON",
    text: data,
    replyToExternalId: sourceMessageId ? `message:${sourceMessageId}` : undefined,
    receivedAt,
    metadata: Object.keys(metadata).length ? metadata : undefined,
  };
}

export function normalizeTelegramUpdate(
  payload: unknown,
  externalAccountId: string,
  receivedAt = new Date(),
): NormalizedInboundMessage | null {
  if (!externalAccountId) return null;
  const update = asRecord(payload);
  if (!update || !asIdentifier(update.update_id)) return null;
  const message = asRecord(update.message);
  if (message) return normalizeTelegramMessage(message, externalAccountId, receivedAt);
  const callback = asRecord(update.callback_query);
  if (callback) return normalizeTelegramCallback(callback, externalAccountId, receivedAt);
  return null;
}
