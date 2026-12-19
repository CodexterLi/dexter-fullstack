import { CircleCheck, CircleX, RefreshCw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/core/i18n";
import { formatClock } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { HealthStatus } from "@/types";

import { useHealthStatus } from "../hooks";

const STATUS_BADGE: Record<HealthStatus, "default" | "success" | "destructive" | "outline"> = {
  checking: "outline",
  ok: "success",
  degraded: "destructive",
  unreachable: "destructive",
};

/** Backend health: overall status, per-dependency probes and a manual refresh. */
export function HealthCard() {
  const { t, locale } = useI18n();
  const { status, checks, updatedAt, isFetching, refetch } = useHealthStatus();

  return (
    <section className="bg-card flex flex-col gap-3 rounded-xl border p-4">
      <div className="flex items-center gap-2">
        <h2 className="font-semibold">{t.example.health.title}</h2>
        <Badge variant={STATUS_BADGE[status]}>{t.example.health.status[status]}</Badge>
        <Button
          variant="ghost"
          size="icon-sm"
          className="ml-auto"
          onClick={() => refetch()}
          disabled={isFetching}
          aria-label={t.example.health.refresh}
        >
          <RefreshCw className={cn(isFetching && "animate-spin")} />
        </Button>
      </div>
      <p className="text-muted-foreground text-xs">{t.example.health.hint}</p>

      {status === "checking" ? (
        <Skeleton className="h-5 w-40" />
      ) : (
        checks.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span className="text-muted-foreground text-xs font-semibold">
              {t.example.health.checks}
            </span>
            <ul className="flex flex-wrap gap-2">
              {checks.map(([name, ok]) => (
                <li key={name} className="flex items-center gap-1 text-sm">
                  {ok ? (
                    <CircleCheck className="text-success size-4" />
                  ) : (
                    <CircleX className="text-destructive size-4" />
                  )}
                  {name}
                </li>
              ))}
            </ul>
          </div>
        )
      )}

      {updatedAt > 0 && (
        <p className="text-muted-foreground tabular text-xs">
          {t.common.updatedAt(formatClock(updatedAt, locale))}
        </p>
      )}
    </section>
  );
}
