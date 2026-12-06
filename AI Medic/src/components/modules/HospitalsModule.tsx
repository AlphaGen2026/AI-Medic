import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Building2, ChevronDown, Clock3, FlaskConical, Hospital, MapPin, Search, ShieldCheck, Stethoscope } from "lucide-react";
import { useLanguage } from "@/hooks/useLanguage";
import { Button } from "@/components/ui/button";

type HospitalType = "hospital" | "diagnostic" | "clinic";

type DemoHospital = {
  id: string;
  type: HospitalType;
  services: string[];
};

const DEMO_HOSPITALS: DemoHospital[] = [
  { id: "central", type: "hospital", services: ["emergency", "cardiology", "diagnostics", "pediatrics"] },
  { id: "heart", type: "diagnostic", services: ["cardiology", "diagnostics", "laboratory"] },
  { id: "family", type: "clinic", services: ["family", "pediatrics", "laboratory"] },
];

const HospitalsModule = () => {
  const { t } = useLanguage();
  const [query, setQuery] = useState("");
  const [type, setType] = useState<"all" | HospitalType>("all");
  const [expanded, setExpanded] = useState<string | null>(null);

  const filtered = useMemo(() => DEMO_HOSPITALS.filter((hospital) => {
    const matchesType = type === "all" || hospital.type === type;
    const haystack = `${t(`hospitals.items.${hospital.id}.name`)} ${t(`hospitals.items.${hospital.id}.location`)}`.toLocaleLowerCase();
    return matchesType && haystack.includes(query.trim().toLocaleLowerCase());
  }), [query, type, t]);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <div className="flex flex-col gap-4 md:pr-36 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-display font-bold text-foreground">{t("hospitals.title")}</h2>
            <span className="medical-badge border border-primary/25 bg-primary/10 text-primary">
              <FlaskConical size={13} aria-hidden="true" /> {t("hospitals.demoBadge")}
            </span>
          </div>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{t("hospitals.subtitle")}</p>
        </div>
      </div>

      <div className="depth-panel rounded-2xl p-4 sm:p-5">
        <div className="flex items-start gap-3 rounded-xl border border-primary/15 bg-primary/5 p-3.5">
          <ShieldCheck className="mt-0.5 shrink-0 text-primary" size={18} aria-hidden="true" />
          <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">{t("hospitals.demoNotice")}</p>
        </div>
        <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
          <label className="relative block">
            <span className="sr-only">{t("hospitals.search")}</span>
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" size={17} aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("hospitals.search")}
              className="h-11 w-full rounded-xl border border-border bg-secondary/70 pl-10 pr-4 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
            />
          </label>
          <div className="flex flex-wrap gap-2" aria-label={t("hospitals.filterLabel")}>
            {(["all", "hospital", "diagnostic", "clinic"] as const).map((filter) => (
              <Button
                key={filter}
                type="button"
                variant={type === filter ? "default" : "outline"}
                size="sm"
                onClick={() => setType(filter)}
                aria-pressed={type === filter}
                className="rounded-xl"
              >
                {t(`hospitals.filters.${filter}`)}
              </Button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="depth-panel flex min-h-56 flex-col items-center justify-center rounded-2xl p-8 text-center">
          <Search className="mb-3 text-muted-foreground" size={28} aria-hidden="true" />
          <h3 className="font-display font-semibold text-foreground">{t("hospitals.emptyTitle")}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{t("hospitals.emptyText")}</p>
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-3">
          {filtered.map((hospital, index) => {
            const isExpanded = expanded === hospital.id;
            return (
              <motion.article
                key={hospital.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.06 }}
                className="depth-panel flex min-w-0 flex-col rounded-2xl p-5"
              >
                <div className="mb-5 flex items-start justify-between gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
                    {hospital.type === "clinic" ? <Stethoscope size={23} /> : hospital.type === "diagnostic" ? <Building2 size={23} /> : <Hospital size={23} />}
                  </div>
                  <span className="rounded-full border border-border bg-secondary/70 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("hospitals.demoBadge")}
                  </span>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-medium text-primary">{t(`hospitals.types.${hospital.type}`)}</p>
                  <h3 className="text-lg font-display font-bold leading-snug text-foreground">{t(`hospitals.items.${hospital.id}.name`)}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{t(`hospitals.items.${hospital.id}.description`)}</p>
                </div>
                <div className="mt-5 space-y-2.5 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2"><MapPin size={14} className="shrink-0 text-primary" />{t(`hospitals.items.${hospital.id}.location`)}</div>
                  <div className="flex items-center gap-2"><Clock3 size={14} className="shrink-0 text-primary" />{t(`hospitals.items.${hospital.id}.hours`)}</div>
                </div>
                <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="mt-5 border-t border-border/70 pt-4">
                        <p className="mb-2.5 text-xs font-semibold text-foreground">{t("hospitals.services")}</p>
                        <div className="flex flex-wrap gap-2">
                          {hospital.services.map((service) => (
                            <span key={service} className="rounded-lg bg-secondary px-2.5 py-1.5 text-xs text-secondary-foreground">
                              {t(`hospitals.serviceNames.${service}`)}
                            </span>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setExpanded(isExpanded ? null : hospital.id)}
                  aria-expanded={isExpanded}
                  className="mt-5 w-full justify-between rounded-xl"
                >
                  {t(isExpanded ? "hospitals.hideServices" : "hospitals.showServices")}
                  <ChevronDown size={16} className={`transition-transform ${isExpanded ? "rotate-180" : ""}`} aria-hidden="true" />
                </Button>
              </motion.article>
            );
          })}
        </div>
      )}
    </motion.div>
  );
};

export default HospitalsModule;
