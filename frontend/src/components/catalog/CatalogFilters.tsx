import { useId, useState, type ReactNode } from "react"
import { activeFilterCount, csv, DIFFICULTIES, ORDERINGS, type FilterKey } from "../../lib/tasks"
import { chipClass, difficultyDot, inputClass } from "../../lib/ui"
import type { TaskFacets } from "../../types/task"
import { Fold } from "../ui/Fold"
import { Icon } from "../ui/Icon"
import { Select } from "../ui/Select"
import { DebouncedInput } from "./DebouncedInput"

export type FilterUpdate = Partial<Record<FilterKey, string | null>>

type Props = {
  params: URLSearchParams
  update: (changes: FilterUpdate) => void
  facets: TaskFacets | null
}

const TAGS_SHOWN = 24

const rating = (v: string) => {
  const n = Number(v)
  return v.trim() && Number.isInteger(n) && n >= 0 && n <= 5000 ? String(n) : null
}

const toggle = (list: string[], value: string) =>
  (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]).join(",") || null

// the count gives way to the cross under the mouse or keyboard focus; a touch screen has no hover, so there it stays
const countOff = "group-hover:scale-50 group-hover:opacity-0 group-focus-visible:scale-50 group-focus-visible:opacity-0 [@media(hover:none)]:scale-50 [@media(hover:none)]:opacity-0"
const crossOn = "group-hover:rotate-45 group-hover:scale-100 group-hover:opacity-100 group-focus-visible:rotate-45 group-focus-visible:scale-100 group-focus-visible:opacity-100 [@media(hover:none)]:rotate-45 [@media(hover:none)]:scale-100 [@media(hover:none)]:opacity-100"

/**
 * A filter on or off. Pointing at one that is on turns its count into a cross in a circle: a click takes it away.
 * The icon is the plus in a circle of arturkhamitov.online, turned 45 degrees. Both share one grid cell, so the chip keeps its width.
 */
const FilterChip = ({ active, count, onClick, children, className = "" }: { active: boolean; count?: number; onClick: () => void; children: ReactNode; className?: string }) => (
  <button type="button" aria-pressed={active} onClick={onClick} className={`${chipClass(active)} group ${className}`}>
    {children}
    <span className="grid place-items-center">
      <span className={`num col-start-1 row-start-1 text-sub transition-[opacity,scale] duration-200 ease-out motion-reduce:transition-none ${active ? countOff : ""}`}>
        {count}
      </span>
      <svg
        viewBox="0 0 18 18"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.3}
        strokeLinecap="round"
        aria-hidden="true"
        className={`col-start-1 row-start-1 h-3.75 w-3.75 -rotate-45 scale-50 opacity-0 transition-[opacity,scale,rotate] duration-[350ms] ease-overshoot motion-reduce:transition-none ${active ? crossOn : ""}`}
      >
        <circle cx="9" cy="9" r="8.2" />
        <path d="M5 9h8M9 5v8" />
      </svg>
    </span>
  </button>
)

export const CatalogFilters = ({ params, update, facets }: Props) => {
  const uid = useId()
  const [open, setOpen] = useState(false)
  const [tagQuery, setTagQuery] = useState("")
  const difficulties = csv(params, "difficulty")
  const tags = csv(params, "tags")
  const sources = csv(params, "source")
  // the panel's own filters, so a closed panel still says it is narrowing the list
  const panelCount = activeFilterCount(params) - (params.get("search") ? 1 : 0) - (difficulties.length ? 1 : 0)
  const difficultyCount = (value: string) => facets?.difficulties.find((d) => d.value === value)?.count

  const needle = tagQuery.trim().toLowerCase()
  const tagOptions = (facets?.tags ?? [])
    .filter((t) => tags.includes(t.value) || !needle || t.value.toLowerCase().includes(needle))
    .sort((a, b) => Number(tags.includes(b.value)) - Number(tags.includes(a.value)))
  const shownTags = tagOptions.slice(0, Math.max(TAGS_SHOWN, tags.length))

  return (
    <div data-tour="training-filters" className="flex flex-col gap-2.5">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-sub" />
          <DebouncedInput
            type="search"
            value={params.get("search") ?? ""}
            onCommit={(v) => update({ search: v.trim() || null })}
            placeholder="Name or number"
            aria-label="Search problems"
            maxLength={100}
            enterKeyHint="search"
            className={`${inputClass} pl-9`}
          />
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={`${uid}-panel`}
          className={`${chipClass(open || panelCount > 0)} min-h-10 rounded-lg`}
        >
          <Icon name="filter" />
          <span className="max-sm:sr-only">Filters</span>
          {panelCount > 0 && <span className="num rounded-full bg-accent px-1.5 text-xs font-semibold text-bg">{panelCount}</span>}
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Difficulty">
        {DIFFICULTIES.map((d) => {
          const active = difficulties.includes(d)
          return (
            <FilterChip key={d} active={active} className={`max-sm:grow max-sm:justify-center max-sm:px-2 ${active ? "" : "max-sm:[&>:last-child]:hidden"}`} count={difficultyCount(d)} onClick={() => update({ difficulty: toggle(difficulties, d) })}>
              <span className={`h-2 w-2 rounded-full ${difficultyDot[d]}`} aria-hidden="true" />
              <span className="capitalize">{d}</span>
            </FilterChip>
          )
        })}
      </div>

      {/* the gap above belongs to the panel, so a closed one leaves none */}
      <Fold open={open} className="-mt-2.5">
        <div id={`${uid}-panel`} className="mt-2.5 flex flex-col gap-4 rounded-lg border border-input-border bg-bg/60 p-3">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-xs font-medium text-text">
              Tags {tags.length > 0 && <span className="text-sub">· all of {tags.length} selected</span>}
            </legend>
            <input
              type="search"
              value={tagQuery}
              onChange={(e) => setTagQuery(e.target.value)}
              placeholder="Find a tag"
              aria-label="Find a tag"
              className={inputClass}
            />
            <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
              {!facets && <span className="text-xs text-sub">Loading tags…</span>}
              {facets && shownTags.length === 0 && <span className="text-xs text-sub">No tag matches “{tagQuery}”.</span>}
              {shownTags.map((t) => (
                <FilterChip key={t.value} active={tags.includes(t.value)} count={t.count} onClick={() => update({ tags: toggle(tags, t.value) })}>
                  {t.value}
                </FilterChip>
              ))}
            </div>
          </fieldset>

          {facets && facets.sources.length > 1 && (
            <fieldset>
              <legend className="mb-2 text-xs font-medium text-text">Source</legend>
              <div className="flex flex-wrap gap-1.5">
                {facets.sources.map((s) => (
                  <FilterChip key={s.value} active={sources.includes(s.value)} count={s.count} onClick={() => update({ source: toggle(sources, s.value) })}>
                    {s.label ?? s.value}
                  </FilterChip>
                ))}
              </div>
            </fieldset>
          )}

          <fieldset>
            <legend className="mb-2 text-xs font-medium text-text">Codeforces rating</legend>
            <div className="flex items-center gap-2">
              <DebouncedInput
                type="number"
                inputMode="numeric"
                min={0}
                max={5000}
                step={100}
                value={params.get("rating_min") ?? ""}
                onCommit={(v) => update({ rating_min: rating(v) })}
                placeholder={facets?.rating.min ? `from ${facets.rating.min}` : "from"}
                aria-label="Minimum rating"
                className={inputClass}
                delay={600}
              />
              <span className="text-sub" aria-hidden="true">–</span>
              <DebouncedInput
                type="number"
                inputMode="numeric"
                min={0}
                max={5000}
                step={100}
                value={params.get("rating_max") ?? ""}
                onCommit={(v) => update({ rating_max: rating(v) })}
                placeholder={facets?.rating.max ? `to ${facets.rating.max}` : "to"}
                aria-label="Maximum rating"
                className={inputClass}
                delay={600}
              />
            </div>
            <p className="mt-1.5 text-xs text-sub">A range leaves out problems without a rating.</p>
          </fieldset>
        </div>
      </Fold>
    </div>
  )
}

export const SortSelect = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => {
  const id = useId()
  return (
    <span className="flex items-center gap-1.5 text-xs text-sub">
      <label htmlFor={id}>Sort</label>
      <Select id={id} size="sm" value={value} onChange={onChange} options={ORDERINGS} />
    </span>
  )
}
