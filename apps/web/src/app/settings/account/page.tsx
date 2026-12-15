"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Check, Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { useAuth } from "@/context/AuthContext";
import { getAllProgress } from "@/services/progress.service";
import { Button } from "@sql-learn/ui/components/button";
import { Input } from "@sql-learn/ui/components/input";
import { Label } from "@sql-learn/ui/components/label";
import { Alert, AlertDescription } from "@sql-learn/ui/components/alert";
import { SettingsSection } from "@/components/settings/settings-ui";
import { StatTilesSkeleton } from "@/components/skeletons";

type Status = { kind: "ok" | "error"; message: string } | null;

function StatusLine({ status }: { status: Status }) {
  if (!status) return <span />;

  return status.kind === "ok" ? (
    <span role="status" className="flex items-center gap-1.5 text-sm text-emerald-700">
      <Check className="size-4" />
      {status.message}
    </span>
  ) : (
    <span role="alert" className="text-sm text-red-600">
      {status.message}
    </span>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 bg-white px-3 py-4 sm:px-5">
      <span className="truncate text-[11px] uppercase tracking-wider text-neutral-500 sm:text-xs">{label}</span>
      <span className="text-2xl font-semibold tabular-nums text-neutral-900">{value}</span>
    </div>
  );
}

export default function AccountSettingsPage() {
  const router = useRouter();
  const { user, refresh, logout } = useAuth();

  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [nameStatus, setNameStatus] = useState<Status>(null);
  const [nameSubmitting, setNameSubmitting] = useState(false);

  const [hasPassword, setHasPassword] = useState<boolean | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordStatus, setPasswordStatus] = useState<Status>(null);
  const [passwordSubmitting, setPasswordSubmitting] = useState(false);

  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  const progressQuery = useQuery({
    queryKey: ["progress", "all", user?.id],
    queryFn: getAllProgress,
    enabled: Boolean(user),
  });

  const entries = progressQuery.data ?? [];
  const solved = entries.filter((e) => e.progress.isCompleted).length;
  const attempted = entries.filter((e) => e.progress.attemptCount > 0).length;
  const totalAttempts = entries.reduce((sum, e) => sum + e.progress.attemptCount, 0);

  useEffect(() => {
    let cancelled = false;
    authClient
      .listAccounts()
      .then(({ data }) => {
        if (!cancelled) setHasPassword((data ?? []).some((a) => a.providerId === "credential"));
      })
      .catch(() => {
        if (!cancelled) setHasPassword(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const trimmedName = displayName.trim();
  const nameDirty = trimmedName !== (user?.displayName ?? "");

  const handleNameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNameStatus(null);

    if (!trimmedName) {
      setNameStatus({ kind: "error", message: "Display name is required" });

      return;
    }

    setNameSubmitting(true);

    try {
      const { error } = await authClient.updateUser({ name: trimmedName });

      if (error) {
        setNameStatus({ kind: "error", message: error.message ?? "Failed to update name" });
      } else {
        setNameStatus({ kind: "ok", message: "Saved" });
        await refresh();
      }
    } finally {
      setNameSubmitting(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordStatus(null);
    setPasswordSubmitting(true);

    try {
      const { error } = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      });

      if (error) {
        setPasswordStatus({ kind: "error", message: error.message ?? "Failed to change password" });
      } else {
        setPasswordStatus({ kind: "ok", message: "Password changed. Other devices were signed out." });
        setCurrentPassword("");
        setNewPassword("");
      }
    } finally {
      setPasswordSubmitting(false);
    }
  };

  const handleDelete = async () => {
    setDeleteError(null);
    setDeleteSubmitting(true);

    try {
      const { error } = await authClient.deleteUser({ password: deletePassword });

      if (error) {
        setDeleteError(error.message ?? "Failed to delete account");

        return;
      }

      await logout();
      router.push("/login");
    } finally {
      setDeleteSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <SettingsSection
        title="Your progress"
        description="Everything you've practised so far. Deleting your account removes it."
        footer={
          <Link
            href="/assignments"
            className="text-sm font-medium text-emerald-700 hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            {solved === 0 ? "Start your first problem" : "Keep practising"}
          </Link>
        }
      >
        {progressQuery.isLoading ? (
          <StatTilesSkeleton />
        ) : progressQuery.isError ? (
          <p className="text-sm text-neutral-500">Couldn&apos;t load your progress right now.</p>
        ) : (
          <div className="grid grid-cols-3 gap-px overflow-hidden border border-neutral-200 bg-neutral-200">
            <Stat label="Solved" value={solved} />
            <Stat label="Attempted" value={attempted} />
            <Stat label="Attempts" value={totalAttempts} />
          </div>
        )}
      </SettingsSection>

      <form onSubmit={handleNameSubmit}>
        <SettingsSection
          title="Profile"
          description="Your display name is shown across the app."
          footer={
            <>
              <StatusLine status={nameStatus} />
              <Button type="submit" size="sm" disabled={nameSubmitting || !nameDirty}>
                {nameSubmitting && <Loader2 className="size-4 animate-spin" />}
                Save changes
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="displayName" className="text-neutral-700">
                Display name
              </Label>
              <Input
                id="displayName"
                value={displayName}
                maxLength={60}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  setNameStatus(null);
                }}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="email" className="text-neutral-700">
                Email
              </Label>
              <Input id="email" value={user?.email ?? ""} readOnly disabled />
            </div>
          </div>
        </SettingsSection>
      </form>

      {hasPassword !== false ? (
        <form onSubmit={handlePasswordSubmit}>
          <SettingsSection
            title="Password"
            description="Changing your password signs you out of every other device."
            footer={
              <>
                <StatusLine status={passwordStatus} />
                <Button
                  type="submit"
                  size="sm"
                  disabled={passwordSubmitting || !currentPassword || newPassword.length < 8}
                >
                  {passwordSubmitting && <Loader2 className="size-4 animate-spin" />}
                  Update password
                </Button>
              </>
            }
          >
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="currentPassword" className="text-neutral-700">
                  Current password
                </Label>
                <Input
                  id="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="newPassword" className="text-neutral-700">
                  New password
                </Label>
                <Input
                  id="newPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <p className="text-xs text-neutral-500">At least 8 characters.</p>
              </div>
            </div>
          </SettingsSection>
        </form>
      ) : (
        <SettingsSection title="Password" description="You sign in with Google or GitHub, so there's no password to manage.">
          <Link
            href="/settings/connections"
            className="text-sm font-medium text-emerald-700 hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            Manage sign-in methods
          </Link>
        </SettingsSection>
      )}

      <SettingsSection
        tone="danger"
        title="Delete account"
        description="Permanently deletes your account, saved queries and progress. This can't be undone."
      >
        <div className="flex flex-col gap-3">
          {deleteError && (
            <Alert variant="destructive">
              <AlertDescription>{deleteError}</AlertDescription>
            </Alert>
          )}
          {confirmingDelete ? (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="deletePassword" className="text-neutral-700">
                  Enter your password to confirm
                </Label>
                <Input
                  id="deletePassword"
                  type="password"
                  autoComplete="current-password"
                  autoFocus
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                />
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="destructive"
                  disabled={deleteSubmitting || !deletePassword}
                  onClick={handleDelete}
                >
                  {deleteSubmitting ? "Deleting..." : "Permanently delete account"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setConfirmingDelete(false);
                    setDeletePassword("");
                    setDeleteError(null);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <Button type="button" variant="destructive" className="w-fit" onClick={() => setConfirmingDelete(true)}>
              Delete account
            </Button>
          )}
        </div>
      </SettingsSection>
    </div>
  );
}
