"use client";

import React from "react";
import { Spinner } from "./Spinner";

interface ToggleProps {
  checked: boolean;
  onChange: (nextChecked: boolean) => void;
  label: string;
  disabled?: boolean;
  loading?: boolean;
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
  loading = false,
}: ToggleProps) {
  const isDisabled = disabled || loading;

  return (
    <div className="flex items-center gap-2">
      {loading && <Spinner size="sm" label={`Updating ${label}`} />}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={isDisabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${
          checked ? "bg-blue-600" : "bg-gray-300"
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}
