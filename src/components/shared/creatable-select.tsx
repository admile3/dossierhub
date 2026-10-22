"use client";
import { useId, useState } from "react";
const clean = (value: string) => value.trim().replace(/\s+/g, " ");
/** Local string selection; creation changes the caller's draft, not persistent data. */
export function CreatableSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState(""),
    [active, setActive] = useState(0);
  const unique = [
    ...new Map(
      options.map((option) => [clean(option).toLowerCase(), clean(option)]),
    ).values(),
  ];
  const matches = unique.filter((option) =>
    option.toLowerCase().includes(clean(query).toLowerCase()),
  );
  const custom = clean(query),
    exists = unique.some(
      (option) => option.toLowerCase() === custom.toLowerCase(),
    );
  const choices = [
    ...matches.map((name) => ({ name, label: name })),
    ...(custom && !exists
      ? [{ name: custom, label: `Create "${custom}"` }]
      : []),
  ];
  function choose(index: number) {
    if (choices[index]) onChange(choices[index].name);
    setOpen(false);
  }
  return (
    <div
      className="form-field creatable-select"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        role="combobox"
        autoComplete="off"
        maxLength={100}
        value={open ? query : value}
        aria-expanded={open}
        aria-controls={`${id}-options`}
        aria-autocomplete="list"
        aria-activedescendant={
          open && choices[active] ? `${id}-${active}` : undefined
        }
        onFocus={() => {
          setQuery("");
          setActive(0);
          setOpen(true);
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (["Escape", "Enter", "ArrowDown", "ArrowUp"].includes(event.key)) {
            event.preventDefault();
            event.stopPropagation();
            if (event.key === "Escape") setOpen(false);
            else if (event.key === "Enter" && open) choose(active);
            else {
              setOpen(true);
              setActive((old) =>
                Math.max(
                  0,
                  Math.min(
                    choices.length - 1,
                    old + (event.key === "ArrowUp" ? -1 : 1),
                  ),
                ),
              );
            }
          }
        }}
      />
      {open && (
        <ul
          id={`${id}-options`}
          role="listbox"
          aria-label={`${label} options`}
          className="creatable-options"
        >
          {choices.map((option, index) => (
            <li
              key={option.name}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(index)}
            >
              {option.label}
            </li>
          ))}
          {!choices.length && <li>No matching options</li>}
        </ul>
      )}
      <small>
        Choose an area or search and select Create to stage a new one.
      </small>
    </div>
  );
}
