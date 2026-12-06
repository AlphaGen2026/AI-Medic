import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Pie3D, Bar3D, Area3D } from "./Charts3D";
import { useLanguage } from "@/hooks/useLanguage";
import { summarizeConditions, type DiagnosisConditionRow } from "@/lib/dashboardStats";

type DiagnosisRow = DiagnosisConditionRow & { created_at: string };

const DashboardCharts = () => {
  const { user } = useAuth();
  const { t, lang } = useLanguage();
  const [monthlyData, setMonthlyData] = useState<{ month: string; scans: number; diagnoses: number; rehabs: number }[]>([]);
  const [diseaseData, setDiseaseData] = useState<{ name: string; value: number }[]>([]);
  const [totalDiseases, setTotalDiseases] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!user) return;
    let alive = true;

    const loadCharts = async () => {
      setLoading(true);
      setLoadError(false);
      try {
        const sixMonthsAgo = new Date();
        sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

        // Diagnoses are fetched without a date filter: the total must include
        // the user's full history, not only activity visible in the 6-month chart.
        const loadAllDiagnoses = async () => {
          const pageSize = 1000;
          const rows: DiagnosisRow[] = [];
          let from = 0;
          while (true) {
            const { data, error, count } = await supabase
              .from("diagnoses")
              .select("created_at, condition_name", { count: "exact" })
              .eq("user_id", user.id)
              .order("created_at", { ascending: false })
              .range(from, from + pageSize - 1);
            if (error) throw error;
            rows.push(...((data || []) as DiagnosisRow[]));
            from += data?.length || 0;
            if (!data || data.length < pageSize || rows.length >= (count ?? rows.length)) break;
          }
          return rows;
        };

        const [scans, rehabs, diagnoses] = await Promise.all([
          supabase.from("scan_analyses").select("created_at").eq("user_id", user.id).gte("created_at", sixMonthsAgo.toISOString()),
          supabase.from("rehab_sessions").select("created_at").eq("user_id", user.id).gte("created_at", sixMonthsAgo.toISOString()),
          loadAllDiagnoses(),
        ]);
        if (scans.error) throw scans.error;
        if (rehabs.error) throw rehabs.error;
        if (!alive) return;

        const months: Record<string, { scans: number; diagnoses: number; rehabs: number }> = {};
        const locale = lang === "uz" ? "uz-UZ" : lang === "ru" ? "ru-RU" : "en-US";
        const monthNames = Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat(locale, { month: "short" }).format(new Date(2025, i, 1)));

        for (let i = 5; i >= 0; i--) {
          const d = new Date();
          d.setMonth(d.getMonth() - i);
          months[`${d.getFullYear()}-${d.getMonth()}`] = { scans: 0, diagnoses: 0, rehabs: 0 };
        }

        (scans.data || []).forEach((row) => {
          const d = new Date(row.created_at);
          const key = `${d.getFullYear()}-${d.getMonth()}`;
          if (months[key]) months[key].scans++;
        });
        diagnoses.forEach((row) => {
          const d = new Date(row.created_at);
          const key = `${d.getFullYear()}-${d.getMonth()}`;
          if (months[key]) months[key].diagnoses++;
        });
        (rehabs.data || []).forEach((row) => {
          const d = new Date(row.created_at);
          const key = `${d.getFullYear()}-${d.getMonth()}`;
          if (months[key]) months[key].rehabs++;
        });

        setMonthlyData(Object.entries(months).map(([key, value]) => ({
          month: monthNames[Number(key.split("-")[1])],
          ...value,
        })));
        const summary = summarizeConditions(diagnoses, { unknown: t("dash.unknown"), other: t("chart.other") });
        setDiseaseData(summary.slices);
        setTotalDiseases(summary.total);
      } catch (error) {
        console.error("Dashboard charts could not be loaded:", error);
        if (alive) {
          setMonthlyData([]);
          setDiseaseData([]);
          setTotalDiseases(0);
          setLoadError(true);
        }
      } finally {
        if (alive) setLoading(false);
      }
    };

    void loadCharts();
    const channel = supabase.channel(`dashboard-charts:${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "diagnoses", filter: `user_id=eq.${user.id}` }, () => void loadCharts())
      .subscribe();

    return () => {
      alive = false;
      void supabase.removeChannel(channel);
    };
  }, [user, lang, t, reloadKey]);
  const totalMonthly = monthlyData.reduce((s, m) => s + m.scans + m.diagnoses + m.rehabs, 0);

  // Prepare 3D Area Chart data
  const areaLabels = monthlyData.map((m) => m.month);
  const areaSeries = [
     { name: t("chart.scans"), data: monthlyData.map((m) => m.scans), color: { start: "#00e5ff", end: "#00838f" } },
     { name: t("chart.diagnoses"), data: monthlyData.map((m) => m.diagnoses), color: { start: "#e040fb", end: "#9c27b0" } },
     { name: t("chart.rehabilitation"), data: monthlyData.map((m) => m.rehabs), color: { start: "#7c4dff", end: "#4a148c" } },
  ];

  // Prepare 3D Pie data
  const pieData = diseaseData.map((d) => ({ label: d.name, value: d.value }));

  // Prepare 3D Bar data from monthly totals
  const barData = monthlyData.map((m) => ({
    label: m.month,
    value: m.scans + m.diagnoses + m.rehabs,
  }));

  return (
    <div className="space-y-6">
      {loadError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/25 bg-destructive/10 px-4 py-3 text-sm text-foreground">
          <span>{t("chart.loadError")}</span>
          <button type="button" onClick={() => setReloadKey((key) => key + 1)} className="font-semibold text-primary underline underline-offset-4">
            {t("chart.retry")}
          </button>
        </div>
      )}
      {/* Row 1: 3D Area Chart + 3D Pie Chart */}
      <div className="grid md:grid-cols-2 gap-6">
        {/* Monthly 3D Area Chart */}
        <motion.div
          whileHover={{ y: -4 }}
          className="relative min-w-0 bg-card/80 backdrop-blur-md rounded-2xl p-5 sm:p-6 shadow-elevated border border-border/60 overflow-hidden"
        >
          <div className="absolute -top-24 -right-16 w-56 h-56 rounded-full bg-primary/10 blur-3xl pointer-events-none" />
          <div className="relative flex items-start justify-between gap-3 mb-4">
            <div className="min-w-0 space-y-1.5">
               <h4 className="font-display font-semibold text-sm text-foreground">{t("chart.monthly")}</h4>
               <p className="text-xs text-muted-foreground">{t("chart.monthlySub")}</p>
            </div>
            <span className="shrink-0 rounded-full border border-border bg-secondary/60 px-2.5 py-1 text-[11px] font-semibold text-foreground tabular-nums">
               {t("chart.total")} {totalMonthly}
            </span>
          </div>
          {loading ? (
            <div className="h-60 flex items-center justify-center text-muted-foreground text-sm">{t("general.loading")}</div>
          ) : monthlyData.length > 0 ? (
            <Area3D series={areaSeries} labels={areaLabels} />
          ) : (
            <div className="h-60 flex items-center justify-center text-muted-foreground text-sm">{t("chart.empty")}</div>
          )}
        </motion.div>

        {/* Disease 3D Pie Chart */}
        <motion.div
          whileHover={{ y: -4 }}
          className="relative min-w-0 bg-card/80 backdrop-blur-md rounded-2xl p-5 sm:p-6 shadow-elevated border border-border/60 overflow-hidden"
        >
          <div className="absolute -bottom-24 -left-16 w-56 h-56 rounded-full bg-accent/10 blur-3xl pointer-events-none" />
          <div className="relative flex items-start justify-between gap-3 mb-4">
            <div className="space-y-1.5">
               <h4 className="font-display font-semibold text-sm text-foreground">{t("chart.diseases")}</h4>
               <p className="text-xs text-muted-foreground">{t("chart.diseasesSub")}</p>
            </div>
            <span className="shrink-0 rounded-full border border-border bg-secondary/60 px-2.5 py-1 text-[11px] font-semibold text-foreground tabular-nums">
               {t("chart.total")} {totalDiseases}
            </span>
          </div>
          {loading ? (
            <div className="h-60 flex items-center justify-center text-muted-foreground text-sm">{t("general.loading")}</div>
          ) : diseaseData.length > 0 ? (
            <Pie3D data={pieData} />
          ) : (
            <div className="h-60 flex items-center justify-center text-muted-foreground text-sm">{t("chart.noDiagnoses")}</div>
          )}
        </motion.div>
      </div>

      {/* Row 2: 3D Bar Chart */}
      {barData.some((b) => b.value > 0) && (
        <motion.div
          whileHover={{ y: -4 }}
          className="relative min-w-0 bg-card/80 backdrop-blur-md rounded-2xl p-5 sm:p-6 shadow-elevated border border-border/60 overflow-hidden"
        >
          <div className="absolute -top-20 -left-20 w-48 h-48 rounded-full bg-accent/8 blur-3xl pointer-events-none" />
          <div className="relative flex items-start justify-between gap-3 mb-4">
            <div className="space-y-1.5">
               <h4 className="font-display font-semibold text-sm text-foreground">{t("chart.overall")}</h4>
               <p className="text-xs text-muted-foreground">{t("chart.columns")}</p>
            </div>
          </div>
          <Bar3D data={barData} />
        </motion.div>
      )}
    </div>
  );
};

export default DashboardCharts;
