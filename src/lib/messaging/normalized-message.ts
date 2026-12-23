export type MessagingChannelName = "WHATSAPP" | "TELEGRAM";

export type NormalizedMessageType =
  | "TEXT"
  | "BUTTON"
  | "LOCATION"
  | "IMAGE"
  | "VOICE"
  | "VIDEO"
  | "DOCUMENT"
  | "STICKER"
  | "UNSUPPORTED";

export type NormalizedJsonValue =
  | string
  | number
  | boolean
  | null
  | NormalizedJsonValue[]
  | { [key: string]: NormalizedJsonValue };

export type NormalizedInboundMessage = {
  channel: MessagingChannelName;
  externalAccountId: string;
  externalChatId: string;
  externalMessageId: string;
  externalUserId?: string;
  conversationName?: string;
  sender: {
    externalUserId?: string;
    name?: string;
    phone?: string;
  };
  type: NormalizedMessageType;
  text?: string;
  replyToExternalId?: string;
  receivedAt: Date;
  metadata?: Record<string, NormalizedJsonValue>;
};
