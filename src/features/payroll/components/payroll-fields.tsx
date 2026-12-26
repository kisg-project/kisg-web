"use client";

import { useRouter } from "next/navigation";
import { NumberInput } from "@/components/shared/number-input";
import { toast } from "@/components/shared/toast";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

export function useDone(message: string, close: () => void) {
  const router = useRouter();
  return () => {
    close();
    toast.success(message);
    router.refresh();
  };
}

export const numberOrNull = (value: number) => (Number.isNaN(value) ? null : value);
export const numberOrNaN = (value: number | null | undefined) => value ?? Number.NaN;

export function AmountField({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  decimals = 0,
  prefix = "Rp",
  suffix,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
  error?: string | undefined;
  hint?: string;
  decimals?: number;
  prefix?: string | undefined;
  suffix?: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <NumberInput
        id={id}
        value={value}
        decimals={decimals}
        {...(prefix ? { prefix } : {})}
        {...(suffix ? { suffix } : {})}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        onValueChange={onChange}
      />
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function PercentField(props: {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
  error?: string | undefined;
  hint?: string;
}) {
  return <AmountField {...props} decimals={2} prefix={undefined} suffix="%" />;
}

export function Toggle({
  id,
  label,
  checked,
  onChange,
  disabled = false,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label htmlFor={id} className="flex min-h-11 items-center gap-3 text-[0.8125rem]">
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => {
          onChange(value === true);
        }}
      />
      {label}
    </label>
  );
}
