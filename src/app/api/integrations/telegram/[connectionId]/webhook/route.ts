import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { normalizeTelegramUpdate } from "@/lib/messaging/telegram-normalizer";
import { storeInboundMessage } from "@/lib/server/external-messaging-store";
import { verifyMessagingWebhookSecret } from "@/lib/server/messaging-webhook-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_WEBHOOK_BYTES = 256 * 1024;

type RouteContext = {
  params: Promise<{ connectionId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const { connectionId } = await context.params;
  const connection = await db.messagingConnection.findUnique({
    where: { id: connectionId },
    select: {
      id: true,
      companyId: true,
      channel: true,
      externalAccountId: true,
      webhookSecretHash: true,
      active: true,
    },
  });
  const suppliedSecret = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (
    !connection ||
    !connection.active ||
    connection.channel !== "TELEGRAM" ||
    !verifyMessagingWebhookSecret(suppliedSecret, connection.webhookSecretHash)
  ) {
    return NextResponse.json({ error: "Yetkisiz webhook istegi." }, { status: 401 });
  }

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_WEBHOOK_BYTES) {
    return NextResponse.json({ error: "Webhook verisi cok buyuk." }, { status: 413 });
  }

  let payload: unknown;
  try {
    const body = await request.text();
    if (Buffer.byteLength(body, "utf8") > MAX_WEBHOOK_BYTES) {
      return NextResponse.json({ error: "Webhook verisi cok buyuk." }, { status: 413 });
    }
    payload = JSON.parse(body) as unknown;
  } catch {
    return NextResponse.json({ error: "Webhook verisi gecersiz." }, { status: 400 });
  }

  const message = normalizeTelegramUpdate(payload, connection.externalAccountId);
  if (!message) return NextResponse.json({ ok: true, accepted: false });

  try {
    await storeInboundMessage(connection, message);
    return NextResponse.json({ ok: true, accepted: true });
  } catch (error) {
    console.error("Telegram webhook persistence failed", {
      connectionId,
      errorType: error instanceof Error ? error.name : "UnknownError",
    });
    return NextResponse.json({ error: "Webhook mesaji kaydedilemedi." }, { status: 503 });
  }
}
