/**
 * Where the backend lives. EXPO_PUBLIC_API_URL is the server's origin (for example
 * `https://api.example.com`), baked into the app at build time: CI sets it from the repository
 * variable, a local run from `.env`. It is never written in the code.
 */
export type ServerConfig = {
  /** `https://host[:port]` */
  origin: string;
  /** REST endpoints: `<origin>/api` */
  apiBaseUrl: string;
  /** SignalR hubs: `<origin>/hubs` */
  hubsBaseUrl: string;
};

export function parseServerUrl(raw: string | undefined | null): ServerConfig {
  const value = (raw ?? '').trim();
  if (!value) throw new Error('EXPO_PUBLIC_API_URL is not set: the app does not know its server');

  // The host stops at a path, query or fragment; none of those belong in the origin.
  const match = /^(https?):\/\/([^/?#\s]+)([/?#].*)?$/i.exec(value);
  if (!match) throw new Error(`EXPO_PUBLIC_API_URL must be an http(s) address like https://api.example.com, not "${value}"`);

  const origin = `${match[1]!.toLowerCase()}://${match[2]}`;
  return { origin, apiBaseUrl: `${origin}/api`, hubsBaseUrl: `${origin}/hubs` };
}

let cached: ServerConfig | null = null;

/** The server config of this build; throws (shown as a setup error screen) when it is missing. */
export function serverConfig(): ServerConfig {
  // Must be read with dot notation: Expo inlines EXPO_PUBLIC_* at build time.
  cached ??= parseServerUrl(process.env.EXPO_PUBLIC_API_URL);
  return cached;
}
