// Skills as chips in two groups (know it / learning it). Click a chip to set
// its level, move it between groups or remove it in the edit bar below.
// Names stay unique (the API reports duplicates).
import { useState } from "react";
import { addSkill, deleteSkill, patchSkill } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { ProfileSkill } from "@/types/job";
import { AddField, Chip, ChipTag, EditBar, FieldError, SMALL_BTN, SMALL_SELECT, Section } from "./common";
import type { SaveState } from "./ProfileSaveState";

const LEVELS = ["beginner", "intermediate", "advanced", "expert"];

export function ProfileSkills({
  skills,
  onChanged,
  onSaveState,
}: {
  skills: ProfileSkill[];
  onChanged: (next: ProfileSkill[]) => void;
  onSaveState: (state: SaveState) => void;
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLevel, setEditLevel] = useState("");
  const [editLearning, setEditLearning] = useState(false);

  async function add() {
    const clean = name.trim();
    if (!clean) return;
    setBusy(true);
    setError(null);
    onSaveState({ kind: "saving", label: "Adding skill…" });
    try {
      const result = await addSkill(undefined, { skill_name: clean });
      if (!result.duplicate) onChanged([...skills, result.skill]);
      onSaveState({ kind: "saved", label: result.duplicate ? "Skill already on your profile." : "Skill added." });
      setName("");
    } catch {
      setError("Could not add the skill. Try again.");
      onSaveState({ kind: "error", label: "Add skill failed." });
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    setError(null);
    try {
      const result = await deleteSkill(undefined, id);
      if (result.deleted) {
        onChanged(skills.filter((skill) => skill.id !== id));
        onSaveState({ kind: "saved", label: "Skill removed." });
      }
      setEditingId(null);
    } catch {
      setError("Could not remove the skill. Try again.");
      onSaveState({ kind: "error", label: "Remove skill failed." });
    } finally {
      setBusy(false);
    }
  }

  function toggleEdit(skill: ProfileSkill) {
    if (editingId === skill.id) {
      setEditingId(null);
      return;
    }
    setEditingId(skill.id);
    setEditLevel(skill.skill_level ?? "");
    setEditLearning(skill.is_learning);
    setError(null);
  }

  async function saveEdit(skill: ProfileSkill) {
    setBusy(true);
    setError(null);
    try {
      const next = await patchSkill(undefined, skill.id, {
        skill_level: editLevel.trim() || null,
        is_learning: editLearning,
      });
      onChanged(skills.map((item) => (item.id === skill.id ? next : item)));
      setEditingId(null);
      onSaveState({ kind: "saved", label: "Skill updated." });
    } catch {
      setError("Could not update the skill. Try again.");
      onSaveState({ kind: "error", label: "Update skill failed." });
    } finally {
      setBusy(false);
    }
  }

  const byName = (a: ProfileSkill, b: ProfileSkill) => a.skill_name.localeCompare(b.skill_name);
  const owned = skills.filter((skill) => !skill.is_learning).sort(byName);
  const learning = skills.filter((skill) => skill.is_learning).sort(byName);
  const editing = skills.find((skill) => skill.id === editingId) ?? null;

  function group(title: string, list: ProfileSkill[], dashed: boolean, empty: string) {
    return (
      <div>
        <h3 className="mb-2 text-xs font-semibold text-zinc-200">
          {title} <span className="font-normal text-fog-dim">{list.length}</span>
        </h3>
        {list.length === 0 ? (
          <p className="text-sm text-fog-dim">{empty}</p>
        ) : (
          <ul className="flex flex-wrap gap-1.5">
            {list.map((skill) => (
              <li key={skill.id} className="max-w-full">
                <Chip
                  selected={editingId === skill.id}
                  dashed={dashed}
                  onClick={() => toggleEdit(skill)}
                  label={`Edit ${skill.skill_name}`}
                >
                  <span className="truncate">{skill.skill_name}</span>
                  {!dashed && skill.skill_level ? <ChipTag className="capitalize">{skill.skill_level}</ChipTag> : null}
                </Chip>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <Section title="Skills" blurb="What you know and what you're learning. Matching uses these. Click a skill to edit it.">
      <AddField
        id="skill-name"
        label="New skill"
        value={name}
        onChange={setName}
        onAdd={add}
        placeholder="Add a skill, e.g. TypeScript"
        busy={busy}
      />
      <FieldError message={error} />

      {skills.length === 0 ? (
        <p className="mt-4 text-sm text-fog">No skills yet. Add your first one above, or upload your resume.</p>
      ) : (
        <div className="mt-5 space-y-5">
          {group("You know", owned, false, "Nothing here yet.")}
          {group("Learning", learning, true, "Nothing marked as learning.")}
        </div>
      )}

      {editing ? (
        <EditBar title={editing.skill_name}>
          <label className="sr-only" htmlFor="skill-level">
            Level
          </label>
          <select
            id="skill-level"
            className={SMALL_SELECT}
            value={editLevel}
            disabled={busy}
            onChange={(event) => setEditLevel(event.target.value)}
          >
            <option value="">No level</option>
            {LEVELS.map((level) => (
              <option key={level} value={level}>
                {level[0].toUpperCase() + level.slice(1)}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
            <input
              type="checkbox"
              checked={editLearning}
              disabled={busy}
              onChange={(event) => setEditLearning(event.target.checked)}
              className="h-3.5 w-3.5 accent-chart"
            />
            Still learning
          </label>
          <span className="ml-auto flex flex-wrap gap-1.5">
            <button type="button" className={cn(SMALL_BTN, "bg-accent text-accent-ink hover:bg-accent-hover")} disabled={busy} onClick={() => saveEdit(editing)}>
              Save
            </button>
            <button type="button" className={cn(SMALL_BTN, "text-fog hover:text-danger")} disabled={busy} onClick={() => remove(editing.id)}>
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
