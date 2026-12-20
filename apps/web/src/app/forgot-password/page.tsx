"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { useHydrated } from "@/lib/use-hydrated";
import { PASSWORD_RESET_ENABLED } from "@/lib/social-providers";
import { AuthError, AuthField, AuthShell } from "@/components/auth/auth-ui";
import { Button } from "@sql-learn/ui/components/button";
import { Input } from "@sql-learn/ui/components/input";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const ready = useHydrated();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const { error: requestError } = await authClient.requestPasswordReset({
        email,
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (requestError) {
        setError(requestError.message ?? "Could not send the reset email. Please try again.");

        return;
      }

      setSent(true);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell mode="recovery" title="Reset your password" subtitle="We'll email you a link to choose a new one.">
      {!PASSWORD_RESET_ENABLED ? (
        <AuthError message="Password reset isn't available yet. Please contact the person who invited you." />
      ) : sent ? (
        <div className="flex flex-col gap-4 text-sm text-neutral-600" role="status">
          <p>
            If an account exists for <span className="font-medium text-neutral-900">{email}</span>, a reset link is on its
            way. It expires in an hour.
          </p>
          <Link href="/login" className="text-emerald-700 hover:underline">
            Back to log in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate={false}>
          {error && <AuthError message={error} />}

          <AuthField id="email" label="Email">
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              autoFocus
              required
              disabled={submitting}
              placeholder="you@example.com"
              className="h-10"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </AuthField>

          <Button type="submit" size="lg" disabled={submitting || !ready} className="h-10 w-full">
            {submitting && <Loader2 className="animate-spin" />}
            {submitting ? "Sending..." : "Send reset link"}
          </Button>

          <Link href="/login" className="text-center text-sm text-neutral-500 hover:text-neutral-900">
            Back to log in
          </Link>
        </form>
      )}
    </AuthShell>
  );
}
