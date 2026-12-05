export const FEATURES = {
  PROJECTS: "projects",
  TASKS: "tasks",
  ANALYTICS: "analytics",
  EXPORT: "export",
} as const;

export type FeatureKey = (typeof FEATURES)[keyof typeof FEATURES];

/**
 * Checks whether a feature key is enabled in the given list.
 * Note: UI gating is for UX only; the back-end enforces feature access on every request.
 */
export function hasFeature(features: string[], key: string): boolean {
  return features.includes(key);
}
