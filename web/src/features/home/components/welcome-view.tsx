import { ArrowRight, Check } from "lucide-react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/core/i18n";

/** Home page body: what the project ships with and a link to the example. */
export function WelcomeView() {
  const { t } = useI18n();
  const stack = Object.values(t.home.stack);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2 pt-6">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{t.home.title}</h1>
        <p className="text-muted-foreground max-w-2xl">{t.home.subtitle}</p>
      </header>

      <section className="bg-card flex flex-col gap-3 rounded-xl border p-4">
        <h2 className="font-semibold">{t.home.stackTitle}</h2>
        <ul className="flex flex-col gap-2">
          {stack.map((item) => (
            <li key={item} className="flex items-start gap-2 text-sm">
              <Check className="text-primary mt-0.5 size-4 shrink-0" />
              {item}
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-col gap-2">
        <Button asChild size="lg" className="self-start">
          <Link to="/example">
            {t.home.exampleEntry}
            <ArrowRight />
          </Link>
        </Button>
        <p className="text-muted-foreground text-xs">{t.home.exampleEntryDesc}</p>
      </div>
    </div>
  );
}
