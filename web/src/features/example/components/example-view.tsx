import { PageHeader } from "@/components/layout/page-header";
import { useI18n } from "@/core/i18n";

import { ApiBaseCard } from "./api-base-card";
import { CounterCard } from "./counter-card";
import { HealthCard } from "./health-card";

/** Example page: one card per layer that is wired up. */
export function ExampleView() {
  const { t } = useI18n();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t.example.title} description={t.example.description} backTo="/" />
      <div className="grid gap-4 md:grid-cols-2">
        <HealthCard />
        <CounterCard />
        <ApiBaseCard />
      </div>
    </div>
  );
}
