// Target locations as chips, highest priority first. Click a chip to switch
// remote / on-site, change its priority or remove it in the edit bar.
import { useState } from "react";
import { addLocation, deleteLocation, patchLocation } from "@/lib/api";
import { GlobeIcon, PinIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import type { ProfileLocation } from "@/types/job";
import { AddField, Chip, ChipTag, EditBar, FieldError, SMALL_BTN, SMALL_SELECT, Section } from "./common";
import type { SaveState } from "./ProfileSaveState";

export function ProfileLocations({
  locations,
  onChanged,
  onSaveState,
  className,
}: {
  locations: ProfileLocation[];
  onChanged: (next: ProfileLocation[]) => void;
  onSaveState: (state: SaveState) => void;
  className?: string;
}) {
  const [name, setName] = useState("");
  const [remote, setRemote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRemote, setEditRemote] = useState(false);
  const [editPriority, setEditPriority] = useState("1");

  async function add() {
    const clean = name.trim();
    if (!clean) return;
    setBusy(true);
    setError(null);
    onSaveState({ kind: "saving", label: "Adding location…" });
    try {
      const result = await addLocation(undefined, { location_name: clean, is_remote: remote });
      if (!result.duplicate) onChanged([...locations, result.location]);
      onSaveState({ kind: "saved", label: result.duplicate ? "Location already targeted." : "Location added." });
      setName("");
      setRemote(false);
    } catch {
      setError("Could not add the location. Try again.");
      onSaveState({ kind: "error", label: "Add location failed." });
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    setError(null);
    try {
      const result = await deleteLocation(undefined, id);
      if (result.deleted) {
        onChanged(locations.filter((location) => location.id !== id));
        onSaveState({ kind: "saved", label: "Location removed." });
      }
      setEditingId(null);
    } catch {
      setError("Could not remove the location. Try again.");
      onSaveState({ kind: "error", label: "Remove location failed." });
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(location: ProfileLocation) {
    const priority = Number(editPriority);
    if (!location.id || !Number.isInteger(priority) || priority < 1) return;
    setBusy(true);
    setError(null);
    try {
      const next = await patchLocation(undefined, location.id, { is_remote: editRemote, priority });
      onChanged(locations.map((item) => (item.id === location.id ? next : item)));
      setEditingId(null);
      onSaveState({ kind: "saved", label: "Location updated." });
    } catch {
      setError("Could not update the location. Try again.");
      onSaveState({ kind: "error", label: "Update location failed." });
    } finally {
      setBusy(false);
    }
  }

  function toggleEdit(location: ProfileLocation) {
    if (!location.id || editingId === location.id) {
      setEditingId(null);
      return;
    }
    setEditingId(location.id);
    setEditRemote(location.is_remote);
    setEditPriority(String(location.priority ?? 1));
    setError(null);
  }

  const sorted = [...locations].sort(
    (a, b) => (a.priority ?? 1) - (b.priority ?? 1) || a.location_name.localeCompare(b.location_name),
  );
  const editing = locations.find((location) => location.id === editingId) ?? null;
  const maxPriority = Math.max(5, ...locations.map((location) => location.priority ?? 1));

  return (
    <Section className={className} title="Target locations" blurb="Where the search looks. P1 is searched first.">
      <AddField
        id="location-name"
        label="New location"
        value={name}
        onChange={setName}
        onAdd={add}
        placeholder="Add a city, e.g. Chennai"
        busy={busy}
        extra={
          <label className="flex shrink-0 items-center gap-1.5 text-sm text-zinc-200">
            <input
              type="checkbox"
              checked={remote}
              disabled={busy}
              onChange={(event) => setRemote(event.target.checked)}
              className="h-4 w-4 accent-chart"
            />
            Remote
          </label>
        }
      />
      <FieldError message={error} />
      {sorted.length === 0 ? (
        <p className="mt-4 text-sm text-fog">No target locations yet.</p>
      ) : (
        <ul className="mt-4 flex flex-wrap gap-1.5">
          {sorted.map((location) => (
            <li key={location.id ?? location.location_name} className="max-w-full">
              <Chip
                selected={editingId !== null && editingId === location.id}
                onClick={() => toggleEdit(location)}
                label={`Edit ${location.location_name}, ${location.is_remote ? "remote" : "on-site"}, priority ${location.priority ?? 1}`}
              >
                <ChipTag className={cn((location.priority ?? 1) === 1 && "bg-accent/[0.18] text-accent-soft")}>P{location.priority ?? 1}</ChipTag>
                {location.is_remote ? (
                  <GlobeIcon size={13} className="shrink-0 text-fog" />
                ) : (
                  <PinIcon size={13} className="shrink-0 text-fog" />
                )}
                <span className="truncate">{location.location_name}</span>
              </Chip>
            </li>
          ))}
        </ul>
      )}
      {sorted.length > 0 ? (
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-fog-dim">
          <span className="inline-flex items-center gap-1">
            <PinIcon size={11} /> On-site or hybrid
          </span>
          <span className="inline-flex items-center gap-1">
            <GlobeIcon size={11} /> Remote
          </span>
        </p>
      ) : null}

      {editing && editing.id ? (
        <EditBar title={editing.location_name}>
          <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
            <input
              type="checkbox"
              checked={editRemote}
              disabled={busy}
              onChange={(event) => setEditRemote(event.target.checked)}
              className="h-3.5 w-3.5 accent-chart"
            />
            Remote
          </label>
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
            <button type="button" className={cn(SMALL_BTN, "bg-accent text-accent-ink hover:bg-accent-hover")} disabled={busy} onClick={() => saveEdit(editing)}>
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
