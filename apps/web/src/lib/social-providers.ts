export type SocialProvider = "google" | "github";

const KNOWN: readonly SocialProvider[] = ["google", "github"];

// Social sign-in is off until the providers are configured on the API.
// Enable per provider at build time, e.g. NEXT_PUBLIC_SOCIAL_PROVIDERS=google,github
export const ENABLED_SOCIAL_PROVIDERS: readonly SocialProvider[] = (process.env.NEXT_PUBLIC_SOCIAL_PROVIDERS ?? "")
  .split(",")
  .map((p) => p.trim().toLowerCase())
  .filter((p): p is SocialProvider => (KNOWN as readonly string[]).includes(p));

// Show "Forgot password?" only once the API can send reset emails (RESEND_API_KEY set there).
export const PASSWORD_RESET_ENABLED = process.env.NEXT_PUBLIC_PASSWORD_RESET === "true";

export const isSocialEnabled = (provider: SocialProvider) => ENABLED_SOCIAL_PROVIDERS.includes(provider);
