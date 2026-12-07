export const REALTIME_PUBLISHER_PORT = "REALTIME_PUBLISHER_PORT";
export interface RealtimePublisherPort { publishToUser(userId: string, event: string, payload: unknown): Promise<void>; publishToStore(storeId: string, event: string, payload: unknown): Promise<void>; }
export class NoopRealtimePublisher implements RealtimePublisherPort { async publishToUser(): Promise<void> {} async publishToStore(): Promise<void> {} }
