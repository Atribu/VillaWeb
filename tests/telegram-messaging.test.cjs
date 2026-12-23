const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTs, loadTsWithMocks } = require('./load-ts.cjs');

const { normalizeTelegramUpdate } = loadTs('src/lib/messaging/telegram-normalizer.ts');
const { hashMessagingWebhookSecret, verifyMessagingWebhookSecret } = loadTsWithMocks(
  'src/lib/server/messaging-webhook-auth.ts',
  { 'server-only': {} },
);

test('Telegram text messages normalize into the channel-independent shape', () => {
  const receivedAt = new Date('2027-01-01T00:00:00.000Z');
  const message = normalizeTelegramUpdate({
    update_id: 42,
    message: {
      message_id: 18,
      date: 1798761600,
      from: { id: 99, first_name: 'Ada', last_name: 'Yilmaz', username: 'ada' },
      chat: { id: 99, type: 'private' },
      text: 'Kalkan icin villa ariyorum',
      reply_to_message: { message_id: 17 },
    },
  }, 'telegram-bot-1', receivedAt);

  assert.equal(message.channel, 'TELEGRAM');
  assert.equal(message.externalAccountId, 'telegram-bot-1');
  assert.equal(message.externalChatId, '99');
  assert.equal(message.externalMessageId, 'message:18');
  assert.equal(message.externalUserId, '99');
  assert.equal(message.sender.name, 'Ada Yilmaz');
  assert.equal(message.type, 'TEXT');
  assert.equal(message.text, 'Kalkan icin villa ariyorum');
  assert.equal(message.replyToExternalId, 'message:17');
  assert.equal(message.metadata.chatType, 'private');
});

test('Telegram callbacks and media keep only required metadata', () => {
  const callback = normalizeTelegramUpdate({
    update_id: 43,
    callback_query: {
      id: 'callback-1',
      from: { id: 99, first_name: 'Ada' },
      data: 'villa:select:123',
      message: { message_id: 20, chat: { id: 99, type: 'private' } },
    },
  }, 'telegram-bot-1');
  assert.equal(callback.type, 'BUTTON');
  assert.equal(callback.externalMessageId, 'callback:callback-1');
  assert.equal(callback.replyToExternalId, 'message:20');
  assert.equal(callback.metadata.callbackData, 'villa:select:123');

  const image = normalizeTelegramUpdate({
    update_id: 44,
    message: {
      message_id: 21,
      date: 1798761600,
      from: { id: 99, first_name: 'Ada' },
      chat: { id: 99, type: 'private' },
      caption: 'Ornek villa',
      photo: [
        { file_id: 'small', file_unique_id: 'same', file_size: 100 },
        { file_id: 'large', file_unique_id: 'same', file_size: 1000 },
      ],
      arbitrary_private_field: 'must-not-be-stored',
    },
  }, 'telegram-bot-1');
  assert.equal(image.type, 'IMAGE');
  assert.deepEqual(image.metadata, {
    chatType: 'private',
    caption: 'Ornek villa',
    fileId: 'large',
    fileUniqueId: 'same',
    fileSize: 1000,
  });
});

test('Telegram normalizer safely ignores updates without a usable conversation', () => {
  assert.equal(normalizeTelegramUpdate({}, 'telegram-bot-1'), null);
  assert.equal(normalizeTelegramUpdate({ update_id: 1, edited_message: {} }, 'telegram-bot-1'), null);
  assert.equal(normalizeTelegramUpdate({ update_id: 1, message: { message_id: 2 } }, 'telegram-bot-1'), null);
});

test('Webhook secrets are hashed and compared without storing plaintext', () => {
  const secret = 'telegram-webhook-secret-that-is-long-enough';
  const hash = hashMessagingWebhookSecret(secret);
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.equal(hash.includes(secret), false);
  assert.equal(verifyMessagingWebhookSecret(secret, hash), true);
  assert.equal(verifyMessagingWebhookSecret(`${secret}-wrong`, hash), false);
  assert.equal(verifyMessagingWebhookSecret('short', hash), false);
  assert.throws(() => hashMessagingWebhookSecret('short'), /32/);
});
