import { create } from "zustand";
import { persist } from "zustand/middleware";

interface ExampleCounterState {
  count: number;
  increment: () => void;
  reset: () => void;
}

/**
 * Example counter
 * @description Template for a persisted store (localStorage key `dexter-full.example-counter`).
 *   Delete it together with src/features/example.
 */
export const useExampleCounter = create<ExampleCounterState>()(
  persist(
    (set) => ({
      count: 0,
      increment: () => set((state) => ({ count: state.count + 1 })),
      reset: () => set({ count: 0 }),
    }),
    {
      name: "dexter-full.example-counter",
    },
  ),
);
