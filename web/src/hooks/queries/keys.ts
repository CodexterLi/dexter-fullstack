/** React Query keys live here so domains can invalidate each other's data. */
export const queryKeys = {
  health: ["system", "health"] as const,
};
