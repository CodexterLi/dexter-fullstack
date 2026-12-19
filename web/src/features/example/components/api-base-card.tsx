import { Copy } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/core/i18n";
import { env } from "@/env";
import { copyToClipboard } from "@/lib/utils/clipboard";

/** Shows where API requests go and copies it to the clipboard. */
export function ApiBaseCard() {
  const { t } = useI18n();
  const apiBase = env.VITE_API_BASE_URL || window.location.origin;

  const handleCopy = async () => {
    if (await copyToClipboard(apiBase)) {
      toast.success(t.common.copied);
    } else {
      toast.error(t.common.copyFailed);
    }
  };

  return (
    <section className="bg-card flex flex-col gap-3 rounded-xl border p-4">
      <h2 className="font-semibold">{t.example.apiBase.title}</h2>
      <div className="flex items-center gap-2">
        <code className="bg-muted min-w-0 flex-1 truncate rounded-md px-2 py-1.5 text-sm">
          {apiBase}
        </code>
        <Button variant="outline" size="sm" onClick={handleCopy}>
          <Copy />
          {t.common.copy}
        </Button>
      </div>
      {!env.VITE_API_BASE_URL && (
        <p className="text-muted-foreground text-xs">{t.example.apiBase.sameOrigin}</p>
      )}
    </section>
  );
}
