export const DELIVERY_PRESENCE_PORT = "DELIVERY_PRESENCE_PORT";
export interface DeliveryPresencePort { isOnline(userId: string): Promise<boolean>; }
export class OfflinePresenceAdapter implements DeliveryPresencePort { async isOnline(): Promise<boolean> { return false; } }
