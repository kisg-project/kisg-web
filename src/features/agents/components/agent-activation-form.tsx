"use client";

import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { PasswordField } from "@/components/shared/password-field";
import { TextField } from "@/components/shared/text-field";
import { Button } from "@/components/ui/button";
import { activateAgentAction } from "../actions";
import { agentActivationSchema, type AgentActivationInput } from "../schemas";

export function AgentActivationForm({ email, phone }: { email: string; phone: string | null }) {
  const form = useForm<AgentActivationInput>({
    resolver: zodResolver(agentActivationSchema),
    defaultValues: { phone: phone?.replace(/^\+62/, "0") ?? "", password: "", confirm: "" },
  });
  const { execute, result, isExecuting, hasNavigated } = useAction(activateAgentAction);
  const busy = isExecuting || hasNavigated;
  const password = useWatch({ control: form.control, name: "password" });
  return (
    <form
      noValidate
      aria-label="Aktivasi akun agen"
      className="grid gap-5"
      onSubmit={(event) => {
        void form.handleSubmit((values) => {
          execute(values);
        })(event);
      }}
    >
      <TextField label="Email" value={email} readOnly disabled hint="Email untuk masuk." />
      <TextField
        label="Nomor HP (WhatsApp)"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="0812 3456 7890"
        error={form.formState.errors.phone?.message}
        {...form.register("phone")}
      />
      <PasswordField
        label="Password baru"
        autoComplete="new-password"
        meter
        currentValue={password}
        hint="Minimal 10 karakter, ada huruf besar, huruf kecil, dan angka."
        error={form.formState.errors.password?.message}
        {...form.register("password")}
      />
      <PasswordField
        label="Ulangi password"
        autoComplete="new-password"
        error={form.formState.errors.confirm?.message}
        {...form.register("confirm")}
      />
      {result.serverError ? (
        <p role="alert" className="text-sm text-destructive">
          {result.serverError}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={busy} aria-busy={busy} className="w-full">
        <Icon icon={CheckmarkCircle02Icon} aria-hidden="true" />
        {busy ? "Menyimpan" : "Aktifkan akun"}
      </Button>
    </form>
  );
}
