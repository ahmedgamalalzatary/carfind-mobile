// The quiet answer to an admin's "where are the members" (contract 11): the phone keeps the hub
// `/hubs/member-location` (backend MemberLocationHub) connected while signed in; on
// `LocationRequested(requestId)` it takes one reading and calls `ReportLocation`, or
// `ReportUnavailable` when it has none. Nothing is tracked or kept.

/** The part of @microsoft/signalr's HubConnection the responder uses. */
export type LocationHub = {
  start(): Promise<void>;
  stop(): Promise<void>;
  invoke(method: string, ...args: unknown[]): Promise<unknown>;
  on(event: string, handler: (...args: never[]) => void): void;
  onclose(handler: (error?: Error) => void): void;
};

export type ResponderDeps = {
  createHub: () => LocationHub;
  /** One reading, quietly (no permission prompt); null when there is none. */
  locate: () => Promise<{ latitude: number; longitude: number } | null>;
};

/** How long to wait before connecting again after a failed start or a drop. */
export const RETRY_MS = 30_000;

export class MemberLocationResponder {
  private hub: LocationHub | null = null;
  private running = false;
  private retry: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly deps: ResponderDeps) {}

  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;
    await this.connect();
  }

  async stop(): Promise<void> {
    this.running = false;
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    const hub = this.hub;
    this.hub = null;
    await hub?.stop().catch(() => undefined);
  }

  private async connect(): Promise<void> {
    if (!this.running) return;
    const hub = this.deps.createHub();
    this.hub = hub;
    hub.on('LocationRequested', ((requestId: string) => void this.answer(hub, requestId)) as (...args: never[]) => void);
    hub.onclose(() => {
      if (this.hub === hub) this.later();
    });
    try {
      await hub.start();
    } catch {
      if (this.hub === hub) this.later();
    }
  }

  private later() {
    if (!this.running || this.retry) return;
    this.retry = setTimeout(() => {
      this.retry = null;
      void this.connect();
    }, RETRY_MS);
  }

  private async answer(hub: LocationHub, requestId: string): Promise<void> {
    const fix = await this.deps.locate().catch(() => null);
    try {
      if (fix) await hub.invoke('ReportLocation', requestId, fix.latitude, fix.longitude);
      else await hub.invoke('ReportUnavailable', requestId);
    } catch {
      // The admin's request times out on its own.
    }
  }
}
