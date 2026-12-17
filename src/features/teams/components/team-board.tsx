"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import {
  Add01Icon,
  Building03Icon,
  Delete02Icon,
  Edit02Icon,
  UserGroupIcon,
  UserMinus01Icon,
} from "@hugeicons/core-free-icons";
import { DetailCard } from "@/components/shared/detail-card";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  PROJECT_ROLES,
  PROJECT_ROLE_LABEL,
  TEAM_KINDS,
  TEAM_KIND_LABEL,
  type ProjectRole,
} from "@/config/teams";
import {
  assignToProjectAction,
  deleteTeamAction,
  removeProjectAssignmentAction,
  removeTeamMemberAction,
  saveTeamAction,
  setTeamMemberAction,
} from "../actions";
import type { BoardPerson, BoardProject, BoardTeam, TeamBoard } from "../queries";
import { projectAssignmentSchema, teamMemberSchema, teamSchema } from "../schemas";

const NONE = "__none";
const MARKETING_ROLES = ["marketing", "marketing_supervisor", "marketing_manager"];

function Choice({
  id,
  label,
  value,
  onChange,
  options,
  error,
  optionalLabel,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
  error?: string;
  optionalLabel?: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select
        value={value || (optionalLabel ? NONE : "")}
        onValueChange={(next) => {
          onChange(next === NONE ? "" : next);
        }}
      >
        <SelectTrigger
          id={id}
          className="h-11 w-full rounded-md px-3"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          <SelectValue placeholder="Pilih" />
        </SelectTrigger>
        <SelectContent position="popper">
          {optionalLabel ? (
            <SelectItem value={NONE} className="min-h-10">
              {optionalLabel}
            </SelectItem>
          ) : null}
          {options.map((item) => (
            <SelectItem key={item.value} value={item.value} className="min-h-10">
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function ServerError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

function useRefresh(message: string, done?: () => void) {
  const router = useRouter();
  return () => {
    done?.();
    toast.success(message);
    router.refresh();
  };
}

function TeamDialog({ team, people }: { team?: BoardTeam; people: BoardPerson[] }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState("");
  const [leaderId, setLeaderId] = useState("");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const { execute, isExecuting, result, reset } = useAction(saveTeamAction, {
    onSuccess: useRefresh(team ? "Tim disimpan." : "Tim dibuat.", () => {
      setOpen(false);
    }),
  });
  const title = team ? `Ubah tim ${team.name}` : "Tambah tim";
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setName(team?.name ?? "");
          setKind(team?.kind ?? "");
          setLeaderId(team?.leaderId ?? "");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={title}
      description="Ketua tim otomatis menjadi anggota."
      icon={team ? Edit02Icon : Add01Icon}
      busy={isExecuting}
      trigger={
        team ? (
          <Button type="button" variant="outline">
            <Icon icon={Edit02Icon} size={16} />
            Ubah tim
          </Button>
        ) : (
          <Button type="button" size="sm">
            <Icon icon={Add01Icon} size={16} />
            Tambah tim
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label={title}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = { id: team?.id, name, kind, leaderId };
          const check = teamSchema.safeParse(input);
          if (!check.success) {
            const next: Record<string, string> = {};
            for (const issue of check.error.issues) {
              const key = String(issue.path[0]);
              next[key] ??= issue.message;
            }
            setErrors(next);
            return;
          }
          setErrors({});
          execute({ ...input, kind: check.data.kind });
        }}
      >
        <TextField
          label="Nama tim"
          value={name}
          error={errors.name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
        <Choice
          id={`tim-jenis-${team?.id ?? "baru"}`}
          label="Jenis tim"
          value={kind}
          onChange={setKind}
          error={errors.kind}
          options={TEAM_KINDS.map((value) => ({ value, label: TEAM_KIND_LABEL[value] }))}
        />
        <Choice
          id={`tim-ketua-${team?.id ?? "baru"}`}
          label="Ketua tim"
          value={leaderId}
          onChange={setLeaderId}
          optionalLabel="Belum ada ketua"
          options={people.map((person) => ({ value: person.id, label: person.name }))}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel={team ? "Simpan tim" : "Buat tim"}
        />
      </form>
    </FormDialog>
  );
}

function DeleteTeamButton({ team }: { team: BoardTeam }) {
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(deleteTeamAction, {
    onSuccess: useRefresh("Tim dihapus.", () => {
      setOpen(false);
    }),
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
      title={`Hapus tim ${team.name}?`}
      description="Semua anggota keluar dari tim ini."
      confirmLabel="Ya, hapus tim"
      busyLabel="Menghapus"
      icon={Delete02Icon}
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ teamId: team.id });
      }}
      trigger={
        <Button type="button" variant="danger-outline">
          <Icon icon={Delete02Icon} size={16} />
          Hapus tim
        </Button>
      }
    />
  );
}

function MemberDialog({
  team,
  people,
  teams,
}: {
  team: BoardTeam;
  people: BoardPerson[];
  teams: BoardTeam[];
}) {
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState("");
  const [receivesLeads, setReceivesLeads] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const { execute, isExecuting, result, reset } = useAction(setTeamMemberAction, {
    onSuccess: useRefresh("Anggota ditambahkan.", () => {
      setOpen(false);
    }),
  });
  const teamName = new Map(teams.map((item) => [item.id, item.name]));
  const options = people
    .filter((person) => person.teamId !== team.id)
    .map((person) => ({
      value: person.id,
      label: person.teamId
        ? `${person.name} (pindah dari ${teamName.get(person.teamId) ?? "tim lain"})`
        : person.name,
    }));
  const title = `Tambah anggota ${team.name}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setUserId("");
          setReceivesLeads(true);
          setError(undefined);
          reset();
        }
        setOpen(next);
      }}
      title={title}
      description="Satu karyawan hanya ada di satu tim."
      icon={UserGroupIcon}
      busy={isExecuting}
      trigger={
        <Button type="button" variant="outline" size="sm">
          <Icon icon={Add01Icon} size={16} />
          Tambah anggota
        </Button>
      }
    >
      <form
        noValidate
        aria-label={title}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = { teamId: team.id, userId, receivesLeads };
          const check = teamMemberSchema.safeParse(input);
          if (!check.success) {
            setError(check.error.issues[0]?.message);
            return;
          }
          setError(undefined);
          execute(input);
        }}
      >
        <Choice
          id={`anggota-${team.id}`}
          label="Karyawan"
          value={userId}
          onChange={setUserId}
          error={error}
          options={options}
        />
        {team.kind === "marketing" ? (
          <div className="flex items-center gap-2">
            <Checkbox
              id={`anggota-lead-${team.id}`}
              checked={receivesLeads}
              onCheckedChange={(checked) => {
                setReceivesLeads(checked === true);
              }}
            />
            <Label htmlFor={`anggota-lead-${team.id}`}>Ikut giliran lead</Label>
          </div>
        ) : null}
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Tambah"
        />
      </form>
    </FormDialog>
  );
}

function LeadToggle({ team, member }: { team: BoardTeam; member: BoardTeam["members"][number] }) {
  const { execute, isExecuting } = useAction(setTeamMemberAction, {
    onSuccess: useRefresh(
      member.receivesLeads ? "Berhenti ikut giliran lead." : "Ikut giliran lead.",
    ),
  });
  const id = `lead-${team.id}-${member.id}`;
  return (
    <div className="flex items-center gap-2">
      <Checkbox
        id={id}
        checked={member.receivesLeads}
        disabled={isExecuting}
        onCheckedChange={(checked) => {
          execute({ teamId: team.id, userId: member.id, receivesLeads: checked === true });
        }}
      />
      <Label htmlFor={id} className="text-xs">
        <span className="sr-only">{member.name} </span>Ikut giliran lead
      </Label>
    </div>
  );
}

function RemoveButton({
  label,
  title,
  description,
  busy,
  error,
  onConfirm,
  open,
  onOpenChange,
}: {
  label: string;
  title: string;
  description: string;
  busy: boolean;
  error: string | undefined;
  onConfirm: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      confirmLabel="Ya, keluarkan"
      busyLabel="Memproses"
      icon={UserMinus01Icon}
      busy={busy}
      error={error}
      onConfirm={onConfirm}
      trigger={
        <Button type="button" variant="ghost" size="icon" aria-label={label}>
          <Icon icon={UserMinus01Icon} size={18} />
        </Button>
      }
    />
  );
}

function RemoveMemberButton({
  team,
  member,
}: {
  team: BoardTeam;
  member: BoardTeam["members"][number];
}) {
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(removeTeamMemberAction, {
    onSuccess: useRefresh("Anggota dikeluarkan.", () => {
      setOpen(false);
    }),
  });
  return (
    <RemoveButton
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
      label={`Keluarkan ${member.name} dari ${team.name}`}
      title={`Keluarkan ${member.name}?`}
      description={`${member.name} tidak lagi menjadi anggota ${team.name}.`}
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ teamId: team.id, userId: member.id });
      }}
    />
  );
}

function AssignDialog({ project, people }: { project: BoardProject; people: BoardPerson[] }) {
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState("");
  const [role, setRole] = useState("");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const { execute, isExecuting, result, reset } = useAction(assignToProjectAction, {
    onSuccess: useRefresh("Penugasan disimpan.", () => {
      setOpen(false);
    }),
  });
  const assigned = new Map(project.assignments.map((row) => [row.userId, row.role]));
  const person = people.find((item) => item.id === userId);
  const roles = PROJECT_ROLES.filter(
    (value) =>
      value !== "marketing" || !person || person.roles.some((r) => MARKETING_ROLES.includes(r)),
  );
  const title = `Tugaskan ke ${project.name}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setUserId("");
          setRole("");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={title}
      description="Pilih karyawan yang sudah ada untuk mengubah perannya."
      icon={Building03Icon}
      busy={isExecuting}
      trigger={
        <Button type="button">
          <Icon icon={Add01Icon} size={16} />
          Tugaskan
        </Button>
      }
    >
      <form
        noValidate
        aria-label={title}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = { projectId: project.id, userId, role };
          const check = projectAssignmentSchema.safeParse(input);
          if (!check.success) {
            const next: Record<string, string> = {};
            for (const issue of check.error.issues) {
              const key = String(issue.path[0]);
              next[key] ??= issue.message;
            }
            setErrors(next);
            return;
          }
          setErrors({});
          execute(check.data);
        }}
      >
        <Choice
          id={`tugas-orang-${project.id}`}
          label="Karyawan"
          value={userId}
          onChange={(next) => {
            setUserId(next);
            setRole(assigned.get(next) ?? "");
          }}
          error={errors.userId}
          options={people.map((item) => ({
            value: item.id,
            label: assigned.has(item.id)
              ? `${item.name} (${PROJECT_ROLE_LABEL[assigned.get(item.id) ?? "marketing"]})`
              : item.name,
          }))}
        />
        <Choice
          id={`tugas-peran-${project.id}`}
          label="Peran di proyek"
          value={role}
          onChange={setRole}
          error={errors.role}
          options={roles.map((value) => ({ value, label: PROJECT_ROLE_LABEL[value] }))}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan"
        />
      </form>
    </FormDialog>
  );
}

function RemoveAssignmentButton({
  project,
  row,
}: {
  project: BoardProject;
  row: BoardProject["assignments"][number];
}) {
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(removeProjectAssignmentAction, {
    onSuccess: useRefresh("Penugasan dihapus.", () => {
      setOpen(false);
    }),
  });
  return (
    <RemoveButton
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
      label={`Keluarkan ${row.name} dari ${project.name}`}
      title={`Keluarkan ${row.name} dari ${project.name}?`}
      description={
        row.role === "marketing"
          ? "Lead proyek ini tidak lagi dibagikan ke karyawan ini."
          : "Karyawan ini tidak lagi bertugas di proyek ini."
      }
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ projectId: project.id, userId: row.userId });
      }}
    />
  );
}

function Section({
  id,
  title,
  action,
  children,
}: {
  id: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id={id} className="text-sm font-semibold">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function teamMeta(team: BoardTeam, people: Map<string, string>): string {
  const leader = team.leaderId ? people.get(team.leaderId) : undefined;
  return [
    TEAM_KIND_LABEL[team.kind],
    `${String(team.members.length)} anggota`,
    leader ? `ketua ${leader}` : "belum ada ketua",
  ].join(", ");
}

function projectMeta(project: BoardProject): string {
  if (project.assignments.length === 0) return "Belum ada yang ditugaskan";
  const counts = new Map<ProjectRole, number>();
  for (const row of project.assignments) counts.set(row.role, (counts.get(row.role) ?? 0) + 1);
  return [...counts]
    .map(([role, count]) => `${String(count)} ${PROJECT_ROLE_LABEL[role].toLowerCase()}`)
    .join(", ");
}

export function TeamBoardView({ board }: { board: TeamBoard }) {
  const names = new Map(board.people.map((person) => [person.id, person.name]));
  return (
    <div className="grid gap-6">
      <Section id="papan-tim" title="Tim" action={<TeamDialog people={board.people} />}>
        {board.teams.length === 0 ? (
          <EmptyState title="Belum ada tim." description="Buat tim marketing atau lapangan." />
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {board.teams.map((team) => (
              <DetailCard
                key={team.id}
                itemLabel={team.name}
                title={team.name}
                meta={teamMeta(team, names)}
                dialogTitle={team.name}
                dialogDescription={teamMeta(team, names)}
                dialogIcon={UserGroupIcon}
                actions={
                  <>
                    <DeleteTeamButton team={team} />
                    <TeamDialog team={team} people={board.people} />
                  </>
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">Anggota</h3>
                  <MemberDialog team={team} people={board.people} teams={board.teams} />
                </div>
                {team.members.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Belum ada anggota.</p>
                ) : (
                  <ul aria-label={`Anggota ${team.name}`} className="grid gap-2">
                    {team.members.map((member) => (
                      <li
                        key={member.id}
                        aria-label={member.name}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--line-strong) px-3 py-2"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="truncate text-sm font-medium">{member.name}</span>
                          {member.id === team.leaderId ? (
                            <Badge variant="secondary">Ketua</Badge>
                          ) : null}
                        </span>
                        <span className="flex items-center gap-2">
                          {team.kind === "marketing" ? (
                            <LeadToggle team={team} member={member} />
                          ) : null}
                          {member.id === team.leaderId ? null : (
                            <RemoveMemberButton team={team} member={member} />
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </DetailCard>
            ))}
          </ul>
        )}
      </Section>

      <Section id="papan-proyek" title="Penugasan proyek">
        {board.projects.length === 0 ? (
          <EmptyState title="Belum ada proyek." description="Proyek dibuat dari panel CMS." />
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {board.projects.map((project) => (
              <DetailCard
                key={project.id}
                itemLabel={project.name}
                title={project.name}
                meta={projectMeta(project)}
                dialogTitle={project.name}
                dialogDescription={projectMeta(project)}
                dialogIcon={Building03Icon}
                actions={<AssignDialog project={project} people={board.people} />}
              >
                {project.assignments.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Belum ada yang ditugaskan.</p>
                ) : (
                  <ul aria-label={`Tim ${project.name}`} className="grid gap-2">
                    {project.assignments.map((row) => (
                      <li
                        key={row.userId}
                        aria-label={row.name}
                        className="flex items-center justify-between gap-2 rounded-lg border border-(--line-strong) px-3 py-2"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="truncate text-sm font-medium">{row.name}</span>
                          <Badge variant="secondary">{PROJECT_ROLE_LABEL[row.role]}</Badge>
                        </span>
                        <RemoveAssignmentButton project={project} row={row} />
                      </li>
                    ))}
                  </ul>
                )}
              </DetailCard>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
