export type SocialProvider = "google" | "github";

const KNOWN: readonly SocialProvider[] = ["google", "github"];

// Social sign-in is off until the providers are configured on the API.
// Enable per provider at build time, e.g. NEXT_PUBLIC_SOCIAL_PROVIDERS=google,github
export const ENABLED_SOCIAL_PROVIDERS: readonly SocialProvider[] = (process.env.NEXT_PUBLIC_SOCIAL_PROVIDERS ?? "")
  .split(",")
  .map((p) => p.trim().toLowerCase())
  .filter((p): p is SocialProvider => (KNOWN as readonly string[]).includes(p));

export const isSocialEnabled = (provider: SocialProvider) => ENABLED_SOCIAL_PROVIDERS.includes(provider);
