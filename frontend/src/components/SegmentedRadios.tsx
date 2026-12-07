"use client";

import { KeyboardEvent, useEffect, useRef } from "react";

export type SegmentedOption<T extends string> = {
  value: T;
  label: string;
  ariaLabel?: string;
  disabled?: boolean;
};

interface SegmentedRadiosProps<T extends string> {
  labelId: string;
  describedBy?: string;
  value: T;
  options: SegmentedOption<T>[];
  onChange: (value: T) => void;
  className?: string;
}

export function SegmentedRadios<T extends string>({
  labelId,
  describedBy,
  value,
  options,
  onChange,
  className = "",
}: SegmentedRadiosProps<T>) {
  const rootRef = useRef<HTMLDivElement>(null);
  const enabled = options.filter((option) => !option.disabled);

  useEffect(() => {
    const root = rootRef.current;
    if (!root?.contains(document.activeElement)) return;
    root.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
  }, [value]);

  const move = (from: T, delta: number) => {
    const index = enabled.findIndex((option) => option.value === from);
    const start = index === -1 ? 0 : index;
    const next = enabled[(start + delta + enabled.length) % enabled.length];
    if (next) onChange(next.value);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      move(value, 1);
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      move(value, -1);
    }
  };

  return (
    <div
      ref={rootRef}
      role="radiogroup"
      aria-labelledby={labelId}
      aria-describedby={describedBy}
      className={`segmented glass-thin w-full ${className}`.trim()}
      onKeyDown={onKeyDown}
    >
      {options.map((option) => {
        const checked = !option.disabled && value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={option.ariaLabel || option.label}
            aria-disabled={option.disabled || undefined}
            disabled={option.disabled}
            tabIndex={checked ? 0 : -1}
            className="px-2 text-center leading-tight"
            onClick={() => {
              if (!option.disabled) onChange(option.value);
            }}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
