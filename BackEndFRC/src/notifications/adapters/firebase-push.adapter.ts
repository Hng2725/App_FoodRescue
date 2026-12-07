import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";
import type { PushMessage, PushNotificationPort } from "../ports/push-notification.port";

export class FirebasePushAdapter implements PushNotificationPort {
  constructor(serviceAccountJson?: string) {
    if (getApps().length === 0) initializeApp({ credential: serviceAccountJson === undefined ? applicationDefault() : cert(JSON.parse(serviceAccountJson) as object) });
  }
  async send(tokens: string[], message: PushMessage) {
    if (tokens.length === 0) return { invalidTokens: [] };
    const result = await getMessaging().sendEachForMulticast({ tokens, notification: { title: message.title, body: message.body }, data: message.data });
    const invalidTokens = result.responses.flatMap((response, index) => !response.success && ["messaging/invalid-registration-token", "messaging/registration-token-not-registered"].includes(response.error?.code ?? "") ? [tokens[index]!] : []);
    return { invalidTokens };
  }
}
