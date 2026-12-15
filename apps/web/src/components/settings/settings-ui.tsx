"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@sql-learn/ui/lib/utils";
import { Button } from "@sql-learn/ui/components/button";

export function SettingsSection({
  title,
  description,
  children,
  footer,
  tone = "default",
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  tone?: "default" | "danger";
}) {
  return (
    <section
      className={cn(
        "overflow-hidden rounded-lg border bg-white",
        tone === "danger" ? "border-red-200" : "border-neutral-200",
      )}
    >
      <div className="flex flex-col gap-1 border-b border-neutral-100 px-6 py-4">
        <h2 className={cn("text-base font-semibold", tone === "danger" ? "text-red-700" : "text-neutral-900")}>
          {title}
        </h2>
        {description && <p className="text-sm text-neutral-500">{description}</p>}
      </div>
      <div className="px-6 py-5">{children}</div>
      {footer && (
        <div className="flex items-center justify-between gap-3 border-t border-neutral-100 bg-neutral-50 px-6 py-3">
          {footer}
        </div>
      )}
    </section>
  );
}

export function InlineConfirm({
  label,
  prompt,
  confirmLabel,
  busy,
  disabled,
  onConfirm,
  destructive = true,
}: {
  label: string;
  prompt: string;
  confirmLabel: string;
  busy?: boolean;
  disabled?: boolean;
  onConfirm: () => void;
  destructive?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);

  useEffect(() => {
    if (asking) cancelRef.current?.focus();
    else if (wasAsking.current) triggerRef.current?.focus();
    wasAsking.current = asking;
  }, [asking]);

  if (busy) {
    return (
      <Button size="sm" variant="outline" disabled>
        <Loader2 className="size-4 animate-spin" />
        Working...
      </Button>
    );
  }

  if (asking) {
    return (
      <div
        role="alertdialog"
        aria-label={prompt}
        className="flex flex-wrap items-center justify-end gap-2 text-sm"
        onKeyDown={(e) => {
          if (e.key === "Escape") setAsking(false);
        }}
      >
        <span className="text-neutral-600">{prompt}</span>
        <Button
          size="sm"
          variant="outline"
          className={destructive ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100" : undefined}
          onClick={() => {
            setAsking(false);
            onConfirm();
          }}
        >
          {confirmLabel}
        </Button>
        <Button ref={cancelRef} size="sm" variant="outline" onClick={() => setAsking(false)}>
          Cancel
        </Button>
      </div>
    );
  }

  return (
    <Button ref={triggerRef} size="sm" variant="outline" disabled={disabled} onClick={() => setAsking(true)}>
      {label}
    </Button>
  );
}

const relativeFormatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

export function relativeTime(date: Date | string): string {
  const diffSeconds = Math.round((new Date(date).getTime() - Date.now()) / 1000);
  const abs = Math.abs(diffSeconds);
  if (abs < 45) return "just now";
  if (abs < 3600) return relativeFormatter.format(Math.round(diffSeconds / 60), "minute");
  if (abs < 86_400) return relativeFormatter.format(Math.round(diffSeconds / 3600), "hour");
  if (abs < 86_400 * 30) return relativeFormatter.format(Math.round(diffSeconds / 86_400), "day");

  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(new Date(date));
}
