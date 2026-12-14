"use client";
import { useEffect, useId, useState } from "react";

export function timeLabel(value: string) {
  const [hour, minute] = value.split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}
export function parseTime(value: string) {
  const match = value.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i);
  if (!match || +match[1] < 1 || +match[1] > 12 || +(match[2] ?? 0) > 59)
    return "";
  return `${String((+match[1] % 12) + (match[3].toLowerCase() === "pm" ? 12 : 0)).padStart(2, "0")}:${match[2] ?? "00"}`;
}
type Option = { value: string; label: string };
/** In-flow listbox stays inside the modal scroller, including on touch screens. */
function SearchChoice({
  label,
  name,
  initial,
  options,
  exact = false,
  onChange,
}: {
  label: string;
  name: string;
  initial: string;
  options: Option[];
  exact?: boolean;
  onChange?: (value: string) => void;
}) {
  const id = useId();
  const [value, setValue] = useState(initial),
    [query, setQuery] = useState(
      options.find((item) => item.value === initial)?.label ?? initial,
    ),
    [open, setOpen] = useState(false),
    [active, setActive] = useState(0),
    [typing, setTyping] = useState(false);
  const matches = options
    .filter(
      (item) =>
        (exact &&
          !typing &&
          query === options.find((option) => option.value === value)?.label) ||
        `${item.label} ${item.value}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .slice(0, 100);
  const shown = matches.length ? matches : exact ? options : [];
  useEffect(() => {
    if (open)
      document
        .getElementById(`${id}-${active}`)
        ?.scrollIntoView?.({ block: "nearest" });
  }, [open, id, active]);
  const display =
    !open && value
      ? (options.find((item) => item.value === value)?.label ?? query)
      : query;
  function select(item: Option) {
    setValue(item.value);
    onChange?.(item.value);
    setTyping(false);
    setQuery(item.label);
    setOpen(false);
  }
  return (
    <div
      className="form-field schedule-choice"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <label htmlFor={id}>{label}</label>
      <input type="hidden" name={name} value={value} />
      <input
        id={id}
        role="combobox"
        autoComplete="off"
        required
        value={display}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={
          open && shown[active] ? `${id}-${active}` : undefined
        }
        onFocus={() => {
          setTyping(false);
          setQuery(display);
          setOpen(true);
          setActive(
            exact
              ? Math.max(
                  0,
                  options.findIndex((item) => item.value === value),
                )
              : 0,
          );
        }}
        onChange={(e) => {
          setTyping(true);
          setQuery(e.target.value);
          setValue(exact ? parseTime(e.target.value) : "");
          onChange?.(exact ? parseTime(e.target.value) : "");
          setOpen(true);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" && open) {
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
          }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setOpen(true);
            setActive((index) =>
              Math.max(
                0,
                Math.min(
                  shown.length - 1,
                  index + (e.key === "ArrowDown" ? 1 : -1),
                ),
              ),
            );
          }
          if (e.key === "Enter" && open) {
            e.preventDefault();
            if (
              exact &&
              parseTime(query) &&
              (typing || !options.some((item) => item.label === query))
            ) {
              setValue(parseTime(query));
              onChange?.(parseTime(query));
              setQuery(timeLabel(parseTime(query)));
              setOpen(false);
            } else if (shown[active]) select(shown[active]);
          }
        }}
      />
      {open && (
        <ul
          id={`${id}-list`}
          className="schedule-options"
          role="listbox"
          aria-label={`${label} choices`}
        >
          {shown.map((item, index) => (
            <li
              role="option"
              aria-selected={active === index}
              id={`${id}-${index}`}
              key={item.value}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => select(item)}
            >
              {item.label}
            </li>
          ))}
          {!shown.length && (
            <li role="presentation">
              No matching timezone. Search a city or region.
            </li>
          )}
        </ul>
      )}
      {exact && <small className="muted-text">Choose or type a time.</small>}
    </div>
  );
}
const times: Option[] = Array.from({ length: 96 }, (_, index) => {
  const value = `${String(Math.floor(index / 4)).padStart(2, "0")}:${String((index % 4) * 15).padStart(2, "0")}`;
  return { value, label: timeLabel(value) };
});
export function TimeChoice({
  name,
  label,
  initial,
  onChange,
}: {
  name: string;
  label: string;
  initial: string;
  onChange?: (value: string) => void;
}) {
  return (
    <SearchChoice
      name={name}
      label={label}
      initial={initial}
      onChange={onChange}
      options={times}
      exact
    />
  );
}
const common: Record<string, string> = {
  "America/New_York": "Eastern Time — New York",
  "America/Chicago": "Central Time — Chicago",
  "America/Denver": "Mountain Time — Denver",
  "America/Los_Angeles": "Pacific Time — Los Angeles",
  "Europe/London": "United Kingdom Time — London",
  "Europe/Berlin": "Central European Time — Berlin",
  "Asia/Tokyo": "Japan Time — Tokyo",
  UTC: "Coordinated Universal Time — UTC",
};
export function zoneOptions(initial: string, date: string): Option[] {
  const zones = new Set([
    ...Intl.supportedValuesOf("timeZone"),
    "UTC",
    initial,
  ]);
  return [...zones]
    .flatMap((value) => {
      try {
        const canonical = new Intl.DateTimeFormat("en", {
          timeZone: value,
        }).resolvedOptions().timeZone;
        const instant = new Date(`${date}T12:00:00Z`);
        const name = new Intl.DateTimeFormat("en", {
          timeZone: value,
          timeZoneName: "long",
        })
          .formatToParts(instant)
          .find((part) => part.type === "timeZoneName")?.value;
        const offset = new Intl.DateTimeFormat("en", {
          timeZone: value,
          timeZoneName: "shortOffset",
        })
          .formatToParts(instant)
          .find((part) => part.type === "timeZoneName")?.value;
        return [
          {
            value: value === initial ? initial : canonical,
            label: `${common[value] ?? `${name} — ${value.replaceAll("_", " ").replaceAll("/", " / ")}`} (${offset})`,
          },
        ];
      } catch {
        return [];
      }
    })
    .filter(
      (item, index, all) =>
        all.findIndex((other) => other.value === item.value) === index,
    );
}
export function TimezoneChoice({
  initial,
  date,
  onChange,
}: {
  initial: string;
  date: string;
  onChange?: (value: string) => void;
}) {
  return (
    <SearchChoice
      key={initial}
      label="Timezone"
      name="timeZone"
      initial={initial}
      onChange={onChange}
      options={zoneOptions(initial, date)}
    />
  );
}
