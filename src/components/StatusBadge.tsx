import React from "react";
import { Badge, type BadgeVariant } from "./Badge";
import type { TaskStatus } from "@/lib/types";

const STATUS_VARIANT: Record<TaskStatus, BadgeVariant> = {
  TODO: "gray",
  IN_PROGRESS: "amber",
  DONE: "green",
};

const STATUS_LABEL: Record<TaskStatus, string> = {
  TODO: "To Do",
  IN_PROGRESS: "In Progress",
  DONE: "Done",
};

export function StatusBadge({ status }: { status: TaskStatus }) {
  return <Badge variant={STATUS_VARIANT[status]}>{STATUS_LABEL[status]}</Badge>;
}
