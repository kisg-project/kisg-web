"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  ArrowTurnBackwardIcon,
  BubbleChatIcon,
  CustomerService01Icon,
  SentIcon,
  UserSwitchIcon,
} from "@hugeicons/core-free-icons";
import { DetailCard, DetailRows, DetailSection } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CHAT_ASSISTANT, CHAT_LIMITS, CHAT_STATUS_META } from "@/config/chat";
import { formatDateTimeWIB } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  releaseChatAction,
  replyChatAction,
  takeChatAction,
  transferChatAction,
} from "../actions/inbox";
import { chatReplySchema, type ChatReplyInput } from "../schemas/inbox";
import type { ChatInboxMessage, ChatInboxSession } from "../server/inbox";

function ServerError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

function senderLabel(message: ChatInboxMessage): string {
  if (message.role === "user") return "Pengunjung";
  if (message.role === "assistant") return CHAT_ASSISTANT.name;
  return message.senderName ?? "Marketing";
}

function Thread({ messages }: { messages: ChatInboxMessage[] }) {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight });
  }, [messages.length]);
  if (messages.length === 0) {
    return <p className="text-sm text-muted-foreground">Belum ada pesan.</p>;
  }
  return (
    <ol
      ref={ref}
      aria-label="Isi percakapan"
      className="grid max-h-[22rem] gap-2.5 overflow-y-auto rounded-xl border border-(--line-strong) bg-(--band-soft) p-3"
    >
      {messages.map((message) => (
        <li
          key={message.id}
          className={cn("flex", message.role === "user" ? "justify-start" : "justify-end")}
        >
          <div
            className={cn(
              "max-w-[85%] rounded-2xl px-3 py-2 text-[0.8125rem] leading-relaxed whitespace-pre-wrap",
              message.role === "user" && "rounded-bl-md bg-card",
              message.role === "assistant" && "bg-sky-100 text-sky-950 rounded-br-md",
              message.role === "agent" && "rounded-br-md bg-primary-700 text-white",
            )}
          >
            <p className="mb-0.5 text-[0.6875rem] font-semibold opacity-80">
              {senderLabel(message)}, {formatDateTimeWIB(message.createdAt)}
            </p>
            {message.content}
          </div>
        </li>
      ))}
    </ol>
  );
}

function ReplyForm({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const blank = (): ChatReplyInput => ({ sessionId, clientId: crypto.randomUUID(), content: "" });
  const form = useForm<ChatReplyInput>({
    resolver: zodResolver(chatReplySchema),
    defaultValues: blank(),
  });
  const { execute, isExecuting, result } = useAction(replyChatAction, {
    onSuccess() {
      form.reset(blank());
      router.refresh();
    },
  });
  const fieldId = `balas-${sessionId}`;
  const error = form.formState.errors.content?.message;
  return (
    <form
      noValidate
      aria-label="Balas pengunjung"
      className="grid gap-2"
      onSubmit={(event) => {
        void form.handleSubmit((values) => {
          execute(values);
        })(event);
      }}
    >
      <Label htmlFor={fieldId}>Balasan</Label>
      <Textarea
        id={fieldId}
        rows={3}
        maxLength={CHAT_LIMITS.maxReplyChars}
        aria-invalid={error ? true : undefined}
        placeholder="Tulis balasan untuk pengunjung"
        {...form.register("content")}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }
        }}
      />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <ServerError message={result.serverError} />
      <div className="flex justify-end">
        <Button type="submit" size="sm" disabled={isExecuting}>
          <Icon icon={SentIcon} size={16} />
          {isExecuting ? "Mengirim" : "Kirim balasan"}
        </Button>
      </div>
    </form>
  );
}

function TransferForm({
  sessionId,
  currentAgentId,
  marketers,
}: {
  sessionId: string;
  currentAgentId: string | null;
  marketers: readonly { id: string; name: string }[];
}) {
  const router = useRouter();
  const choices = marketers.filter((person) => person.id !== currentAgentId);
  const [agentId, setAgentId] = useState<string>("");
  const { execute, isExecuting, result } = useAction(transferChatAction, {
    onSuccess() {
      toast.success("Chat dipindahkan.");
      setAgentId("");
      router.refresh();
    },
  });
  if (choices.length === 0) return null;
  const fieldId = `pindah-${sessionId}`;
  return (
    <DetailSection title="Pindahkan ke marketing lain">
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid min-w-0 flex-1 basis-48 gap-1.5">
          <Label htmlFor={fieldId}>Marketing tujuan</Label>
          <Select value={agentId} onValueChange={setAgentId}>
            <SelectTrigger id={fieldId} className="h-10 w-full rounded-md px-3">
              <SelectValue placeholder="Pilih marketing" />
            </SelectTrigger>
            <SelectContent position="popper">
              {choices.map((person) => (
                <SelectItem key={person.id} value={person.id} className="min-h-10">
                  {person.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-10"
          disabled={!agentId || isExecuting}
          onClick={() => {
            execute({ sessionId, agentId });
          }}
        >
          <Icon icon={UserSwitchIcon} size={16} />
          {isExecuting ? "Memindahkan" : "Pindahkan"}
        </Button>
      </div>
      <ServerError message={result.serverError} />
    </DetailSection>
  );
}

function TakeButton({ sessionId, label }: { sessionId: string; label: string }) {
  const router = useRouter();
  const { execute, isExecuting } = useAction(takeChatAction, {
    onSuccess() {
      toast.success("Chat Anda pegang. Jaka berhenti menjawab.");
      router.refresh();
    },
    onError({ error }) {
      toast.error(error.serverError ?? "Chat belum bisa diambil alih. Coba lagi.");
    },
  });
  return (
    <Button
      type="button"
      disabled={isExecuting}
      aria-label={`Ambil alih chat ${label}`}
      onClick={() => {
        execute({ sessionId });
      }}
    >
      <Icon icon={CustomerService01Icon} size={16} />
      {isExecuting ? "Mengambil" : "Ambil alih"}
    </Button>
  );
}

function ReleaseButton({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const { execute, isExecuting } = useAction(releaseChatAction, {
    onSuccess() {
      toast.success("Chat kembali dijawab Jaka.");
      router.refresh();
    },
    onError({ error }) {
      toast.error(error.serverError ?? "Chat belum bisa dikembalikan. Coba lagi.");
    },
  });
  return (
    <Button
      type="button"
      variant="outline"
      disabled={isExecuting}
      onClick={() => {
        execute({ sessionId });
      }}
    >
      <Icon icon={ArrowTurnBackwardIcon} size={16} />
      {isExecuting ? "Mengembalikan" : "Kembalikan ke Jaka"}
    </Button>
  );
}

export function ChatInboxCard({
  session,
  userId,
  canTake,
  manager,
  marketers,
  defaultOpen,
}: {
  session: ChatInboxSession;
  userId: string;
  canTake: boolean;
  manager: boolean;
  marketers: readonly { id: string; name: string }[];
  defaultOpen: boolean;
}) {
  const label = session.leadName ?? "Pengunjung website";
  const mine = session.status === "dipegang" && session.agentId === userId;
  const held = session.status === "dipegang";
  const meta = CHAT_STATUS_META[session.status];
  const last = session.messages.at(-1);
  const statusLabel = held && session.agentName ? `Dipegang ${session.agentName}` : meta.label;
  const showTake = !mine && canTake && session.status !== "selesai" && (!held || manager);
  return (
    <DetailCard
      itemLabel={`Chat ${label}`}
      title={label}
      meta={last ? `${formatDateTimeWIB(session.lastMessageAt)}, ${last.content}` : undefined}
      defaultOpen={defaultOpen}
      leading={
        <span className="bg-sky-100 text-sky-700 flex size-9 items-center justify-center rounded-full">
          <Icon icon={BubbleChatIcon} className="size-4" />
        </span>
      }
      status={
        <span className={cn("rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold", meta.tone)}>
          {statusLabel}
        </span>
      }
      dialogTitle={`Chat ${label}`}
      dialogDescription={statusLabel}
      dialogIcon={BubbleChatIcon}
      actions={
        <>
          {mine || (manager && held) ? <ReleaseButton sessionId={session.id} /> : null}
          {showTake ? <TakeButton sessionId={session.id} label={label} /> : null}
        </>
      }
    >
      {session.handoffSummary ? (
        <DetailSection title="Kebutuhan pengunjung">
          <p className="text-[0.8125rem]">{session.handoffSummary}</p>
        </DetailSection>
      ) : null}
      <DetailRows
        rows={[
          ["Mulai", formatDateTimeWIB(session.createdAt)],
          ["Halaman", session.pagePath ?? "-"],
          ["Dipegang", session.agentName ?? "-"],
          [
            "Lead",
            session.leadId && session.leadName ? (
              <Link
                key="lead"
                href={`/portal/crm/${session.leadId}`}
                className="font-medium text-primary underline-offset-2 hover:underline"
              >
                Buka data lead
              </Link>
            ) : session.leadId ? (
              "Tercatat, dipegang marketing lain"
            ) : (
              "Belum tercatat"
            ),
          ],
        ]}
      />
      <Thread messages={session.messages} />
      {mine ? <ReplyForm sessionId={session.id} /> : null}
      {manager && session.status !== "selesai" ? (
        <TransferForm
          sessionId={session.id}
          currentAgentId={session.agentId}
          marketers={marketers}
        />
      ) : null}
    </DetailCard>
  );
}
