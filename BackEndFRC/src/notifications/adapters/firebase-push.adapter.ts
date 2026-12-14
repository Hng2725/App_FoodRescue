import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";
import type { PushMessage, PushNotificationPort } from "../ports/push-notification.port";

export class FirebasePushAdapter implements PushNotificationPort {
  constructor(serviceAccountJson?: string) {
    if (getApps().length === 0) initializeApp({ credential: serviceAccountJson === undefined ? applicationDefault() : cert(JSON.parse(serviceAccountJson) as object) });
  }
  async send(tokens: string[], message: PushMessage) {
    const invalidTokens: string[] = [];
    for (let offset = 0; offset < tokens.length; offset += 500) {
      const batch = tokens.slice(offset, offset + 500);
      const result = await getMessaging().sendEachForMulticast({
        tokens: batch,
        notification: { title: message.title, body: message.body },
        data: message.data,
        ...(message.collapseKey && {
          android: { notification: { tag: message.collapseKey } },
          apns: { headers: { "apns-collapse-id": message.collapseKey } },
        }),
      });
      for (const [index, response] of result.responses.entries()) {
        if (response.success) continue;
        const code = response.error?.code;
        if (code === "messaging/invalid-registration-token" || code === "messaging/registration-token-not-registered") {
          invalidTokens.push(batch[index]!);
        } else {
          throw new Error(`Firebase delivery failed (${code ?? "unknown"})`);
        }
      }
    }
    return { invalidTokens };
  }
}
