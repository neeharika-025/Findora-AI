export const DEMO_PERSONA_IDS = [
  "demo-alex",
  "demo-maya",
  "demo-judge",
] as const;

export function isDemoPersonaId(userId: string): boolean {
  return DEMO_PERSONA_IDS.some((demoId) => demoId === userId);
}
