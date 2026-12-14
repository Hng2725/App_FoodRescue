export const PUSH_NOTIFICATION_PORT = "PUSH_NOTIFICATION_PORT";
export interface PushMessage { title: string; body: string; data?: Record<string, string>; collapseKey?: string; }
export interface PushNotificationPort { send(tokens: string[], message: PushMessage): Promise<{ invalidTokens?: string[] }>; }
export class NoopPushNotificationAdapter implements PushNotificationPort { async send(): Promise<{ invalidTokens: string[] }> { return { invalidTokens: [] }; } }
