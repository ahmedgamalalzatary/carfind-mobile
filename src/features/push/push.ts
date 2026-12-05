// Push notifications (contract 14): the FCM token goes to the server after sign-in
// (`POST /api/Notifications/device-token`) and is removed on logout or when the user turns push off
// (`POST .../device-token/remove`). A previous "off" is kept. Messages in the foreground show as a
// toast; in the background the system shows them. Nothing here ever blocks or throws at the user.

export type Messaging = {
  /** Whether this build has Firebase (its config files are given at build time). */
  available(): boolean;
  requestPermission(): Promise<boolean>;
  getToken(): Promise<string>;
  onTokenRefresh(cb: (token: string) => void): () => void;
  onMessage(cb: (message: { title?: string; body?: string }) => void): () => void;
};

export type PushDeps = {
  messaging: Messaging;
  register: (token: string) => Promise<unknown>;
  remove: (token: string) => Promise<unknown>;
  prefs: { enabled(): boolean; setEnabled(v: boolean): void; token(): string | null; setToken(t: string | null): void };
  notify: (title: string, body: string) => void;
};

export type EnableResult = 'on' | 'denied' | 'unavailable' | 'failed';

export class PushManager {
  private unsubscribe: (() => void)[] = [];

  constructor(private readonly deps: PushDeps) {}

  /** After sign-in: listen, and register again when push is on. */
  async start(): Promise<void> {
    const { messaging, prefs } = this.deps;
    if (!messaging.available()) return;
    this.stop();
    try {
      this.unsubscribe.push(
        messaging.onMessage((m) => {
          if (m.title || m.body) this.deps.notify(m.title ?? '', m.body ?? '');
        }),
        messaging.onTokenRefresh((token) => {
          if (prefs.enabled()) void this.send(token);
        }),
      );
    } catch {
      // Listening is a nicety; registration below still works.
    }
    if (prefs.enabled()) await this.enable();
  }

  stop(): void {
    this.unsubscribe.forEach((u) => u());
    this.unsubscribe = [];
  }

  async enable(): Promise<EnableResult> {
    const { messaging, prefs } = this.deps;
    if (!messaging.available()) return 'unavailable';
    try {
      if (!(await messaging.requestPermission())) return 'denied';
      await this.send(await messaging.getToken());
      prefs.setEnabled(true);
      return 'on';
    } catch {
      return 'failed';
    }
  }

  async disable(): Promise<void> {
    this.deps.prefs.setEnabled(false);
    await this.forget();
  }

  /** Before logout: the server stops pushing to this phone; the user's on/off choice stays. */
  async signOut(): Promise<void> {
    this.stop();
    await this.forget();
  }

  private async send(token: string) {
    await this.deps.register(token);
    this.deps.prefs.setToken(token);
  }

  private async forget() {
    const token = this.deps.prefs.token();
    this.deps.prefs.setToken(null);
    if (token) await this.deps.remove(token).catch(() => undefined);
  }
}
