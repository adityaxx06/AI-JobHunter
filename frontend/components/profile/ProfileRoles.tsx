// Target roles as chips, highest priority first (P1 is searched first).
// Click a chip to change its priority or remove it in the edit bar.
import { useState } from "react";
import { addRole, deleteRole, patchRole } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { ProfileRole } from "@/types/job";
import { AddField, Chip, ChipTag, EditBar, FieldError, SMALL_BTN, SMALL_SELECT, Section } from "./common";
import type { SaveState } from "./ProfileSaveState";

export function ProfileRoles({
  roles,
  onChanged,
  onSaveState,
  className,
}: {
  roles: ProfileRole[];
  onChanged: (next: ProfileRole[]) => void;
  onSaveState: (state: SaveState) => void;
  className?: string;
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPriority, setEditPriority] = useState("1");

  async function add() {
    const clean = name.trim();
    if (!clean) return;
    setBusy(true);
    setError(null);
    onSaveState({ kind: "saving", label: "Adding role…" });
    try {
      const result = await addRole(undefined, { role_name: clean });
      if (!result.duplicate) onChanged([...roles, result.role]);
      onSaveState({ kind: "saved", label: result.duplicate ? "Role already targeted." : "Role added." });
      setName("");
    } catch {
      setError("Could not add the role. Try again.");
      onSaveState({ kind: "error", label: "Add role failed." });
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    setError(null);
    try {
      const result = await deleteRole(undefined, id);
      if (result.deleted) {
        onChanged(roles.filter((role) => role.id !== id));
        onSaveState({ kind: "saved", label: "Role removed." });
      }
      setEditingId(null);
    } catch {
      setError("Could not remove the role. Try again.");
      onSaveState({ kind: "error", label: "Remove role failed." });
    } finally {
      setBusy(false);
    }
  }

  async function savePriority(role: ProfileRole) {
    const priority = Number(editPriority);
    if (!role.id || !Number.isInteger(priority) || priority < 1) return;
    setBusy(true);
    setError(null);
    try {
      const next = await patchRole(undefined, role.id, { priority });
      onChanged(roles.map((item) => (item.id === role.id ? next : item)));
      setEditingId(null);
      onSaveState({ kind: "saved", label: "Priority updated." });
    } catch {
      setError("Could not update priority. Try again.");
      onSaveState({ kind: "error", label: "Update priority failed." });
    } finally {
      setBusy(false);
    }
  }

  function toggleEdit(role: ProfileRole) {
    if (!role.id || editingId === role.id) {
      setEditingId(null);
      return;
    }
    setEditingId(role.id);
    setEditPriority(String(role.priority ?? 1));
    setError(null);
  }

  const sorted = [...roles].sort(
    (a, b) => (a.priority ?? 1) - (b.priority ?? 1) || a.role_name.localeCompare(b.role_name),
  );
  const editing = roles.find((role) => role.id === editingId) ?? null;
  const maxPriority = Math.max(5, ...roles.map((role) => role.priority ?? 1));

  return (
    <Section className={className} title="Target roles" blurb="Job titles the search looks for. P1 is searched first.">
      <AddField id="role-name" label="New role" value={name} onChange={setName} onAdd={add} placeholder="Add a role, e.g. Java Developer" busy={busy} />
      <FieldError message={error} />
      {sorted.length === 0 ? (
        <p className="mt-4 text-sm text-fog">No target roles yet.</p>
      ) : (
        <ul className="mt-4 flex flex-wrap gap-1.5">
          {sorted.map((role) => (
            <li key={role.id ?? role.role_name} className="max-w-full">
              <Chip
                selected={editingId !== null && editingId === role.id}
                onClick={() => toggleEdit(role)}
                label={`Edit ${role.role_name}, priority ${role.priority ?? 1}`}
              >
                <ChipTag className={cn((role.priority ?? 1) === 1 && "bg-accent/[0.18] text-accent-soft")}>P{role.priority ?? 1}</ChipTag>
                <span className="truncate">{role.role_name}</span>
              </Chip>
            </li>
          ))}
        </ul>
      )}

      {editing && editing.id ? (
        <EditBar title={editing.role_name}>
          <label className="flex items-center gap-1.5 text-xs font-medium text-fog">
            Priority
            <select className={SMALL_SELECT} value={editPriority} disabled={busy} onChange={(event) => setEditPriority(event.target.value)}>
              {Array.from({ length: maxPriority }, (_, index) => index + 1).map((value) => (
                <option key={value} value={value}>
                  P{value}
                  {value === 1 ? " (first)" : ""}
                </option>
              ))}
            </select>
          </label>
          <span className="ml-auto flex flex-wrap gap-1.5">
            <button type="button" className={cn(SMALL_BTN, "bg-accent text-accent-ink hover:bg-accent-hover")} disabled={busy} onClick={() => savePriority(editing)}>
              Save
            </button>
            <button type="button" className={cn(SMALL_BTN, "text-fog hover:text-danger")} disabled={busy} onClick={() => remove(editing.id ?? "")}>
              Remove
            </button>
            <button type="button" className={cn(SMALL_BTN, "text-fog hover:text-zinc-100")} disabled={busy} onClick={() => setEditingId(null)}>
              Cancel
            </button>
          </span>
        </EditBar>
      ) : null}
    </Section>
  );
}
