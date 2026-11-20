"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { MapPin, PenLine } from "lucide-react";
import { CategoryIcon } from "@/components/map/icons";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CATEGORY_BY_VALUE } from "@/lib/places";
import {
  NOT_ON_MAP,
  buildList,
  choiceText,
  enterChoice,
  homeOptionName,
  homeSubline,
  moveActive,
  placeSubline,
  rowKey,
  selectedAnnouncement,
  typedLabel,
  type Choice,
  type HomeOption,
  type PlaceOption,
  type Row,
} from "@/lib/place-picker";
import { cn } from "@/lib/utils";

/**
 * One box for "Where": type to filter map places and friends' places together, pick one, or use the text as
 * typed. An accessible combobox (role=combobox, aria-expanded, aria-controls, aria-activedescendant). After
 * choosing, the list closes and a bordered card shows the choice with a "Change" button; text that matches
 * nothing can be used as is, and "Add to map" is optional.
 */
export function PlacePicker({
  value,
  onChange,
  places,
  homes,
  byWalk,
  onAddToMap,
}: {
  value: Choice;
  onChange: (c: Choice) => void;
  places: PlaceOption[];
  homes: HomeOption[];
  /** True once the plan has a time: sort by average walk. Otherwise A to Z. */
  byWalk: boolean;
  /** Called with the typed text when "Add to map" is pressed. Omit to hide the button. */
  onAddToMap?: (text: string) => void;
}) {
  const uid = useId();
  const inputId = `${uid}-input`;
  const listId = `${uid}-list`;
  const labelId = `${uid}-label`;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [editing, setEditing] = useState(false);
  const [announce, setAnnounce] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);

  const showCard = value !== null && !editing;
  const list = useMemo(() => buildList({ places, homes, query, byWalk }), [places, homes, query, byWalk]);
  const optionId = (r: Row) => `${uid}-opt-${rowKey(r)}`;
  const indexOf = (r: Row) => list.rows.findIndex((x) => rowKey(x) === rowKey(r));

  function choose(row: Row) {
    let name: string;
    if (row.kind === "place") {
      name = places.find((p) => p.id === row.id)?.name ?? "";
      onChange({ kind: "place", id: row.id });
    } else if (row.kind === "home") {
      const h = homes.find((x) => x.userId === row.userId);
      name = h ? homeOptionName(h) : "";
      onChange({ kind: "home", userId: row.userId });
    } else {
      name = query.trim();
      onChange({ kind: "text", text: name });
    }
    setOpen(false);
    setEditing(false);
    setQuery("");
    setActive(-1);
    setAnnounce(selectedAnnouncement(name));
  }

  function change() {
    setQuery(choiceText(value, places, homes));
    setEditing(true);
    setOpen(true);
    setActive(-1);
  }

  // After "Change", put the cursor in the box with the old text selected, so typing replaces it.
  useEffect(() => {
    if (!editing) return;
    input.current?.focus();
    input.current?.select();
  }, [editing]);

  // Tapping outside closes the list; if a choice was already made, the card comes back unchanged.
  useEffect(() => {
    if (!open && !editing) return;
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) {
        setOpen(false);
        if (value !== null) setEditing(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open, editing, value]);

  // Keep the highlighted option in view.
  useEffect(() => {
    if (active < 0 || !open) return;
    const row = list.rows[active];
    if (row) document.getElementById(optionId(row))?.scrollIntoView({ block: "nearest" });
    // optionId is derived from stable inputs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, open]);

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => moveActive(a, list.rows.length, e.key as "ArrowDown" | "ArrowUp"));
    } else if (e.key === "Enter") {
      e.preventDefault(); // never submit the plan from here
      const r = enterChoice(list, active, query);
      if (r) choose(r);
    } else if (e.key === "Escape") {
      if (open) e.stopPropagation(); // close the list, not the sheet around the form
      setOpen(false);
      setActive(-1);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  }

  const activeRow = active >= 0 ? list.rows[active] : undefined;

  const option = (row: Row, children: React.ReactNode) => {
    const i = indexOf(row);
    const isActive = i === active;
    return (
      <div
        key={rowKey(row)}
        id={optionId(row)}
        role="option"
        aria-selected={isActive}
        // keep focus in the input while clicking
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => choose(row)}
        className={cn(
          "flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-150",
          isActive ? "bg-sand ring-2 ring-cypress" : "hover:bg-sand",
        )}
      >
        {children}
      </div>
    );
  };

  const placeIcon = (p: PlaceOption) => (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-full text-white ring-2 ring-white" style={{ background: CATEGORY_BY_VALUE[p.categories[0]].color }}>
      <CategoryIcon category={p.categories[0]} className="size-4" />
    </span>
  );
  const homeAvatar = (h: HomeOption, size: number) => <MemberAvatar name={h.name} color={h.color ?? "#476770"} size={size} ring src={h.avatarUrl} />;

  // ---- the chosen card ----
  if (showCard && value) {
    const p = value.kind === "place" ? places.find((x) => x.id === value.id) : undefined;
    const h = value.kind === "home" ? homes.find((x) => x.userId === value.userId) : undefined;
    const name = value.kind === "text" ? value.text : p ? p.name : h ? homeOptionName(h) : "";
    const sub = value.kind === "text" ? NOT_ON_MAP : p ? placeSubline(p) : h ? homeSubline(h) : "";
    return (
      <div className="space-y-2">
        <p id={labelId} className="text-sm font-medium">
          Where
        </p>
        <div role="group" aria-labelledby={labelId} className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-cypress bg-surface p-3">
          {p ? placeIcon(p) : h ? homeAvatar(h, 36) : (
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sand text-ink" aria-hidden>
              <PenLine className="size-4" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{name}</p>
            <p className="text-sm text-muted-foreground">{sub}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={change}>
              Change
            </Button>
            {value.kind === "text" && onAddToMap && (
              <Button type="button" variant="outline" onClick={() => onAddToMap(value.text)}>
                <MapPin /> Add to map
              </Button>
            )}
          </div>
        </div>
        <p role="status" aria-live="polite" className="sr-only">
          {announce}
        </p>
      </div>
    );
  }

  // ---- the box and its list ----
  return (
    <div ref={box} className="space-y-2">
      <Label htmlFor={inputId}>Where</Label>
      <Input
        ref={input}
        id={inputId}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && activeRow ? optionId(activeRow) : undefined}
        autoComplete="off"
        maxLength={80}
        placeholder="Search places or type anything"
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={onKeyDown}
      />
      {open && (
        <div id={listId} role="listbox" aria-label="Places and friends' places" className="max-h-72 space-y-1.5 overflow-y-auto rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-1.5">
          {list.places.length > 0 && (
            <div role="group" aria-labelledby={`${uid}-g-places`} className="space-y-1">
              <p id={`${uid}-g-places`} className="px-3 pb-0.5 pt-1 text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                Places
              </p>
              {list.places.map((p) =>
                option(
                  { kind: "place", id: p.id },
                  <>
                    {placeIcon(p)}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{p.name}</span>
                      <span className="block text-sm text-muted-foreground">{placeSubline(p)}</span>
                    </span>
                  </>,
                ),
              )}
            </div>
          )}
          {list.homes.length > 0 && (
            <div role="group" aria-labelledby={`${uid}-g-homes`} className="space-y-1">
              <p id={`${uid}-g-homes`} className="px-3 pb-0.5 pt-1 text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                Friends&apos; places
              </p>
              {list.homes.map((h) =>
                option(
                  { kind: "home", userId: h.userId },
                  <>
                    {homeAvatar(h, 36)}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{homeOptionName(h)}</span>
                      <span className="block truncate text-sm text-muted-foreground">{homeSubline(h)}</span>
                    </span>
                  </>,
                ),
              )}
            </div>
          )}
          {list.showUse &&
            option(
              { kind: "use" },
              <>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sand text-ink" aria-hidden>
                  <PenLine className="size-4" />
                </span>
                <span className="min-w-0 flex-1 truncate font-medium">{typedLabel(query)}</span>
              </>,
            )}
          {list.rows.length === 0 && <p className="p-3 text-sm text-muted-foreground">No places on the map yet. Type any location to use it.</p>}
        </div>
      )}
      <p role="status" aria-live="polite" className="sr-only">
        {announce}
      </p>
    </div>
  );
}
