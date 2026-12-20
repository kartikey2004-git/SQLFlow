"use client";

import { useCallback, useEffect, useState } from "react";
import { Github, KeyRound, Mail } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { isSocialEnabled } from "@/lib/social-providers";
import { Button } from "@sql-learn/ui/components/button";
import { Alert, AlertDescription } from "@sql-learn/ui/components/alert";
import { Badge } from "@sql-learn/ui/components/badge";
import { Skeleton } from "@/components/skeletons";
import { InlineConfirm, SettingsSection } from "@/components/settings/settings-ui";

interface LinkedAccount {
  id: string;
  providerId: string;
  createdAt: Date;
}

const PROVIDERS = [
  { id: "credential", label: "Email and password", description: "Sign in with your email address.", icon: KeyRound },
  { id: "google", label: "Google", description: "One-click sign in with your Google account.", icon: Mail },
  { id: "github", label: "GitHub", description: "One-click sign in with your GitHub account.", icon: Github },
] as const;

const VISIBLE_PROVIDERS = PROVIDERS.filter((p) => p.id === "credential" || isSocialEnabled(p.id));

const hasSocial = VISIBLE_PROVIDERS.some((p) => p.id !== "credential");

const dateFormatter = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });

export default function ConnectionsSettingsPage() {
  const [accounts, setAccounts] = useState<LinkedAccount[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyProviderId, setBusyProviderId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const { data, error: listError } = await authClient.listAccounts();

      if (listError) {
        setError(listError.message ?? "Failed to load sign-in methods");
        setAccounts((prev) => prev ?? []);

        return;
      }

      setAccounts(data ?? []);
    } catch {
      setError("Failed to load sign-in methods");
      setAccounts((prev) => prev ?? []);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  const handleUnlink = async (accountId: string, providerId: string) => {
    setError(null);
    setBusyProviderId(providerId);

    try {
      const { error: unlinkError } = await authClient.unlinkAccount({ accountId });

      if (unlinkError) {
        setError(unlinkError.message ?? "Failed to disconnect");

        return;
      }

      await load();
    } finally {
      setBusyProviderId(null);
    }
  };

  const handleLink = async (provider: "google" | "github") => {
    setError(null);
    setBusyProviderId(provider);

    try {
      const { error: linkError } = await authClient.linkSocial({
        provider,
        callbackURL: `${window.location.origin}/settings/connections`,
      });

      if (linkError) setError(linkError.message ?? "Failed to connect account");
    } catch {
      setError("Failed to connect account");
    } finally {
      setBusyProviderId(null);
    }
  };

  const byProvider = new Map((accounts ?? []).map((a) => [a.providerId, a]));
  const isLastMethod = (accounts?.length ?? 0) <= 1;

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <SettingsSection
        title="Sign-in methods"
        description={
          hasSocial
            ? "Connect more than one so you can always get back in to your saved queries and progress."
            : "How you sign in to your saved queries and progress."
        }
        footer={
          accounts !== null && isLastMethod && hasSocial ? (
            <span className="text-sm text-neutral-500">
              Your only sign-in method can&apos;t be removed. Connect another one first.
            </span>
          ) : null
        }
      >
        {accounts === null ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : (
          <ul className="flex flex-col divide-y divide-neutral-100">
            {VISIBLE_PROVIDERS.map((provider) => {
              const account = byProvider.get(provider.id);
              const Icon = provider.icon;
              const social = provider.id !== "credential";

              return (
                <li key={provider.id} className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center bg-neutral-100 text-neutral-600">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-neutral-900">{provider.label}</span>
                        {account && <Badge variant="secondary">Connected</Badge>}
                      </div>
                      <span className="text-xs text-neutral-500">
                        {account
                          ? `Added ${dateFormatter.format(new Date(account.createdAt))}`
                          : provider.description}
                      </span>
                    </div>
                  </div>

                  {social &&
                    (account ? (
                      <InlineConfirm
                        label="Disconnect"
                        prompt={`Disconnect ${provider.label}?`}
                        confirmLabel="Yes, disconnect"
                        disabled={isLastMethod}
                        busy={busyProviderId === provider.id}
                        onConfirm={() => handleUnlink(account.id, provider.id)}
                      />
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyProviderId === provider.id}
                        onClick={() => handleLink(provider.id as "google" | "github")}
                      >
                        Connect
                      </Button>
                    ))}
                </li>
              );
            })}
          </ul>
        )}
      </SettingsSection>
    </div>
  );
}
