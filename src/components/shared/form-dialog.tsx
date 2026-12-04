"use client";

import { useRef, type ReactNode } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Alert02Icon, Loading03Icon, PencilEdit01Icon } from "@hugeicons/core-free-icons";
import { Icon, type AppIcon } from "@/components/shared/icon";
import { useSwipeClose } from "@/components/shared/use-swipe-close";

export type DialogTone = "primary" | "danger";
const TONE: Record<DialogTone, string> = {
  primary: "bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-200",
  danger: "bg-danger-50 text-danger-700 dark:bg-danger-950 dark:text-danger-200",
};

export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  trigger,
  busy = false,
  icon = PencilEdit01Icon,
  tone = "primary",
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  trigger?: ReactNode;
  busy?: boolean;
  icon?: AppIcon;
  tone?: DialogTone;
  children: ReactNode;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const swipe = useSwipeClose(
    sheet,
    () => {
      onOpenChange(false);
    },
    busy,
  );

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        if (busy && !next) return;
        onOpenChange(next);
      }}
    >
      {trigger ? <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger> : null}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-neutral-950/45 supports-backdrop-filter:backdrop-blur-[2px] data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <DialogPrimitive.Content
          ref={sheet}
          onPointerDownOutside={(event) => {
            event.preventDefault();
          }}
          onInteractOutside={(event) => {
            event.preventDefault();
          }}
          className={cn(
            "app-feel portal-layer fixed z-50 flex flex-col overflow-hidden border border-border bg-popover text-popover-foreground shadow-xl outline-none",
            "inset-x-0 bottom-0 max-h-[92dvh] rounded-t-2xl border-b-0 pb-[env(safe-area-inset-bottom)] data-open:animate-in data-open:slide-in-from-bottom data-closed:animate-out data-closed:slide-out-to-bottom",
            "sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-h-[85dvh] sm:w-[calc(100%-2rem)] sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border-b sm:pb-0 sm:data-open:fade-in-0 sm:data-open:slide-in-from-bottom-0 sm:data-open:zoom-in-95 sm:data-closed:fade-out-0 sm:data-closed:slide-out-to-bottom-0 sm:data-closed:zoom-out-95",
          )}
        >
          <div
            className="shrink-0 touch-none border-b border-border px-5 pt-2.5 pb-4 sm:px-6 sm:pt-5"
            {...swipe}
          >
            <span
              aria-hidden="true"
              className="mx-auto mb-3 block h-1 w-10 rounded-full bg-neutral-300 sm:hidden dark:bg-neutral-700"
            />
            <div className="flex items-start gap-3">
              <span
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-xl",
                  TONE[tone],
                )}
              >
                <Icon icon={icon} className="size-5" />
              </span>
              <div className="min-w-0 pt-0.5">
                <DialogPrimitive.Title className="text-base leading-snug font-semibold">
                  {title}
                </DialogPrimitive.Title>
                {description ? (
                  <DialogPrimitive.Description className="mt-0.5 text-[0.8125rem] leading-relaxed text-muted-foreground">
                    {description}
                  </DialogPrimitive.Description>
                ) : (
                  <DialogPrimitive.Description className="sr-only">
                    {title}
                  </DialogPrimitive.Description>
                )}
              </div>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 sm:px-6">
            {" "}
            {children}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export function FormDialogFooter({
  onCancel,
  busy = false,
  saveLabel = "Simpan",
  busyLabel = "Menyimpan",
  tone = "primary",
  saveIcon,
  disabled = false,
}: {
  onCancel: () => void;
  busy?: boolean;
  saveLabel?: string;
  busyLabel?: string;
  tone?: DialogTone;
  saveIcon?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <div className="sticky bottom-0 -mx-5 mt-5 grid grid-cols-2 gap-2.5 border-t border-border bg-popover px-5 py-3.5 sm:-mx-6 sm:flex sm:justify-end sm:px-6 sm:py-4">
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        onClick={onCancel}
        className="sm:min-w-28"
      >
        Batal
      </Button>
      <Button
        type="submit"
        variant={tone === "danger" ? "destructive" : "default"}
        disabled={busy || disabled}
        aria-busy={busy}
        className="aria-busy:opacity-100 sm:min-w-28"
      >
        {busy ? (
          <Icon icon={Loading03Icon} aria-hidden="true" className="size-4 animate-spin" />
        ) : (
          saveIcon
        )}
        {busy ? busyLabel : saveLabel}
      </Button>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  busyLabel = "Memproses",
  busy = false,
  error,
  onConfirm,
  trigger,
  icon = Alert02Icon,
  tone = "danger",
}: {
  icon?: AppIcon;
  tone?: DialogTone;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  busyLabel?: string;
  busy?: boolean;
  error?: string;
  onConfirm: () => void;
  trigger?: ReactNode;
}) {
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      trigger={trigger}
      busy={busy}
      icon={icon}
      tone={tone}
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) onConfirm();
        }}
      >
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <FormDialogFooter
          busy={busy}
          saveLabel={confirmLabel}
          busyLabel={busyLabel}
          tone={tone}
          onCancel={() => {
            onOpenChange(false);
          }}
        />
      </form>
    </FormDialog>
  );
}
