"use client";

import React, { useEffect } from "react";
import { motion } from "framer-motion";

interface NoticeProps {
  variant: "success" | "error";
  message: string;
  onDismiss: () => void;
  durationMs?: number;
}

export function Notice({
  variant,
  message,
  onDismiss,
  durationMs = 4000,
}: NoticeProps) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, durationMs);
    return () => clearTimeout(timer);
  }, [onDismiss, durationMs, message]);

  const styles =
    variant === "success"
      ? "border-green-200 bg-green-50 text-green-800"
      : "border-red-200 bg-red-50 text-red-800";

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className={`mb-4 flex items-center justify-between gap-3 rounded-md border px-4 py-2.5 text-sm ${styles}`}
    >
      <p>{message}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss message"
        className="rounded px-1.5 py-0.5 text-xs font-medium opacity-75 hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-current"
      >
        Dismiss
      </button>
    </motion.div>
  );
}
