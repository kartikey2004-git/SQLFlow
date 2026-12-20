"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { useHydrated } from "@/lib/use-hydrated";
import { AuthError, AuthField, AuthShell, PasswordInput } from "@/components/auth/auth-ui";
import { Button } from "@sql-learn/ui/components/button";

const MIN_PASSWORD_LENGTH = 8;

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const linkInvalid = !token || searchParams.get("error") !== null;
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const ready = useHydrated();

  const passwordError =
    password.length > 0 && password.length < MIN_PASSWORD_LENGTH
      ? `Use at least ${MIN_PASSWORD_LENGTH} characters.`
      : undefined;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || passwordError) return;
    setError(null);
    setSubmitting(true);

    try {
      const { error: resetError } = await authClient.resetPassword({ newPassword: password, token });

      if (resetError) {
        setError(resetError.message ?? "This reset link is invalid or has expired. Request a new one.");

        return;
      }

      setDone(true);
      setTimeout(() => router.push("/login"), 2000);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell mode="recovery" title="Choose a new password" subtitle="Pick something you haven't used before.">
      {linkInvalid ? (
        <div className="flex flex-col gap-4">
          <AuthError message="This reset link is invalid or has expired." />
          <Link href="/forgot-password" className="text-sm text-emerald-700 hover:underline">
            Request a new link
          </Link>
        </div>
      ) : done ? (
        <p className="text-sm text-neutral-600" role="status">
          Password updated. Taking you to log in...
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          {error && <AuthError message={error} />}

          <AuthField id="password" label="New password" error={passwordError} hint={`At least ${MIN_PASSWORD_LENGTH} characters`}>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="new-password"
              autoFocus
              required
              disabled={submitting}
              aria-invalid={passwordError ? true : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </AuthField>

          <Button type="submit" size="lg" disabled={submitting || !ready || !password} className="h-10 w-full">
            {submitting && <Loader2 className="animate-spin" />}
            {submitting ? "Saving..." : "Update password"}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
