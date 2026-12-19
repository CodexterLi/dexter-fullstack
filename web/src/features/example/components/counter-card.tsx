import { Minus, Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/core/i18n";
import { useExampleCounter } from "@/store";

/** Persisted Zustand state: the count survives a reload. */
export function CounterCard() {
  const { t } = useI18n();
  const count = useExampleCounter((s) => s.count);
  const increment = useExampleCounter((s) => s.increment);
  const reset = useExampleCounter((s) => s.reset);

  const handleReset = () => {
    reset();
    toast.success(t.example.counter.resetDone);
  };

  return (
    <section className="bg-card flex flex-col gap-3 rounded-xl border p-4">
      <h2 className="font-semibold">{t.example.counter.title}</h2>
      <p className="text-muted-foreground text-xs">{t.example.counter.hint}</p>
      <div className="flex items-center gap-3">
        <span className="tabular min-w-12 text-3xl font-bold">{count}</span>
        <Button onClick={increment}>
          <Plus />
          {t.example.counter.increment}
        </Button>
        <Button variant="outline" onClick={handleReset} disabled={count === 0}>
          <Minus />
          {t.example.counter.reset}
        </Button>
      </div>
    </section>
  );
}
