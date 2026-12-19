import { ChevronLeft } from "lucide-react";
import { Link } from "react-router";

import { useI18n } from "@/core/i18n";

/** Page title with an optional back link and description. */
export function PageHeader({
  title,
  description,
  backTo,
}: {
  title: string;
  description?: string;
  backTo?: string;
}) {
  const { t } = useI18n();

  return (
    <header className="flex flex-col gap-1">
      <div className="flex items-center gap-1">
        {backTo && (
          <Link
            to={backTo}
            className="hover:bg-muted -ml-2 rounded-full p-1"
            aria-label={t.common.back}
          >
            <ChevronLeft className="size-6" />
          </Link>
        )}
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      </div>
      {description && <p className="text-muted-foreground text-sm">{description}</p>}
    </header>
  );
}
