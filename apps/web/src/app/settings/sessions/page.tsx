"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Monitor, Smartphone, Tablet } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Alert, AlertDescription } from "@sql-learn/ui/components/alert";
import { Badge } from "@sql-learn/ui/components/badge";
import { Skeleton } from "@/components/skeletons";
import { InlineConfirm, SettingsSection, relativeTime } from "@/components/settings/settings-ui";

interface SessionRow {
  id: string;
  token: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

type DeviceKind = "desktop" | "mobile" | "tablet";

const describeUserAgent = (userAgent?: string | null): { name: string; kind: DeviceKind } => {
  if (!userAgent) return { name: "Unknown device", kind: "desktop" };
  const browser = /Edg\//.test(userAgent)
    ? "Edge"
    : /OPR\//.test(userAgent)
      ? "Opera"
      : /Chrome\//.test(userAgent)
        ? "Chrome"
        : /Firefox\//.test(userAgent)
          ? "Firefox"
          : /Safari\//.test(userAgent)
            ? "Safari"
            : "Browser";

  const os = /Windows/.test(userAgent)
    ? "Windows"
    : /Android/.test(userAgent)
      ? "Android"
      : /iPhone|iPad|iPod/.test(userAgent)
        ? "iOS"
        : /Mac OS X|Macintosh/.test(userAgent)
          ? "macOS"
          : /Linux/.test(userAgent)
            ? "Linux"
            : null;

  const kind: DeviceKind = /iPad|Tablet/.test(userAgent)
    ? "tablet"
    : /iPhone|Android.*Mobile|Mobile/.test(userAgent)
      ? "mobile"
      : "desktop";

  return { name: os ? `${browser} on ${os}` : browser, kind };
};

const deviceIcons = { desktop: Monitor, mobile: Smartphone, tablet: Tablet } as const;

export default function SessionsSettingsPage() {
  const router = useRouter();
  const [sessions, setSessions] = useState<SessionRow[] | null>(null);
  const [currentToken, setCurrentToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyToken, setBusyToken] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);

  const load = useCallback(async () => {
    try {
      const [{ data: session }, { data: list, error: listError }] = await Promise.all([
        authClient.getSession(),
        authClient.listSessions(),
      ]);

      setCurrentToken(session?.session.token ?? null);

      if (listError) {
        if (listError.status === 401) {
          router.replace("/login?next=/settings/sessions");

          return;
        }

        setError(listError.message ?? "Failed to load sessions");
        setSessions((prev) => prev ?? []);

        return;
      }

      setSessions(list ?? []);
    } catch {
      setError("Failed to load sessions");
      setSessions((prev) => prev ?? []);
    }
  }, [router]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  const handleRevoke = async (token: string) => {
    setError(null);
    setBusyToken(token);

    try {
      const { error: revokeError } = await authClient.revokeSession({ token });

      if (revokeError) {
        setError(revokeError.message ?? "Failed to sign out that device");

        return;
      }

      await load();
    } finally {
      setBusyToken(null);
    }
  };

  const handleRevokeOthers = async () => {
    setError(null);
    setRevokingOthers(true);

    try {
      const { error: revokeError } = await authClient.revokeOtherSessions();

      if (revokeError) {
        setError(revokeError.message ?? "Failed to sign out other devices");

        return;
      }

      await load();
    } finally {
      setRevokingOthers(false);
    }
  };

  const ordered = [...(sessions ?? [])].sort((a, b) => {
    if (a.token === currentToken) return -1;
    if (b.token === currentToken) return 1;

    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });

  const otherCount = ordered.filter((s) => s.token !== currentToken).length;

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <SettingsSection
        title="Devices signed in to your account"
        description="If you don't recognise a device, sign it out and change your password."
        footer={
          sessions === null ? null : otherCount > 0 ? (
            <>
              <span className="text-sm text-neutral-500">
                {otherCount} other device{otherCount === 1 ? "" : "s"} signed in
              </span>
              <InlineConfirm
                label="Sign out all other devices"
                prompt="Sign out every other device?"
                confirmLabel="Yes, sign out"
                busy={revokingOthers}
                onConfirm={handleRevokeOthers}
              />
            </>
          ) : (
            <span className="text-sm text-neutral-500">This is the only device signed in.</span>
          )
        }
      >
        {sessions === null ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : ordered.length === 0 ? (
          <p className="text-sm text-neutral-500">No active sessions found.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-neutral-100">
            {ordered.map((session) => {
              const isCurrent = session.token === currentToken;
              const { name, kind } = describeUserAgent(session.userAgent);
              const Icon = deviceIcons[kind];

              return (
                <li key={session.id} className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center bg-neutral-100 text-neutral-600">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium text-neutral-900">{name}</span>
                        {isCurrent && <Badge variant="secondary">This device</Badge>}
                      </div>
                      <span className="truncate text-xs text-neutral-500">
                        {isCurrent ? "Active now" : `Last active ${relativeTime(session.updatedAt)}`}
                        {session.ipAddress ? ` · ${session.ipAddress}` : ""}
                      </span>
                    </div>
                  </div>
                  {!isCurrent && (
                    <InlineConfirm
                      label="Sign out"
                      prompt="Sign out this device?"
                      confirmLabel="Yes"
                      busy={busyToken === session.token}
                      onConfirm={() => handleRevoke(session.token)}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </SettingsSection>
    </div>
  );
}
