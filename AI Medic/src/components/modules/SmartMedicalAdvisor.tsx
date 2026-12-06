import { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Brain, Pill, Stethoscope, TestTube, Loader2, User, History, X } from "lucide-react";
import MedicalDisclaimer from "../shared/MedicalDisclaimer";
import AdvisorHistory from "./AdvisorHistory";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import HealthTrendChart from "@/components/health/HealthTrendChart";
import { confidenceToScore, loadHealthHistory, notifyDoctorsIfWorse } from "@/lib/healthScore";
import { ResultGauge3D } from "@/components/dashboard/Charts3D";
import { useLanguage } from "@/hooks/useLanguage";
import RecommendedDoctor from "@/components/shared/RecommendedDoctor";
import ConsultationDownload from "@/components/shared/ConsultationDownload";

interface PatientData {
  complaint: string;
  bloodResults: string;
  mriSummary: string;
  age: string;
  gender: string;
}

interface Diagnosis {
  condition: string;
  confidence: number;
  description: string;
  medications: { name: string; dose: string; frequency: string; duration: string }[];
  lifestyle: string[];
  recommended_doctor?: string;
}

const DAILY_LIMIT = 5;

const SmartMedicalAdvisor = () => {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [data, setData] = useState<PatientData>({ complaint: "", bloodResults: "", mriSummary: "", age: "", gender: "" });
  const [loading, setLoading] = useState(false);
  const [diagnosis, setDiagnosis] = useState<Diagnosis | null>(null);
  const [dailyCount, setDailyCount] = useState(0);
  const [healthKey, setHealthKey] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [submitted, setSubmitted] = useState<{ data: PatientData; date: string } | null>(null);
  const report = useMemo(() => diagnosis && submitted ? {
    title: t("nav.advisor"), createdAt: submitted.date,
    sections: [
      { label: t("auth.age"), text: submitted.data.age },
      { label: t("auth.gender"), text: submitted.data.gender ? t(`auth.${submitted.data.gender}`) : "" },
      { label: t("advisor.complaint"), text: submitted.data.complaint },
      { label: t("advisor.blood"), text: submitted.data.bloodResults },
      { label: t("advisor.scan"), text: submitted.data.mriSummary },
      { label: t("history.diagnosis"), text: `${diagnosis.condition}\n${diagnosis.confidence}% ${t("advisor.confidence")}\n${diagnosis.description}` },
      { label: t("advisor.medications"), text: diagnosis.medications.map(m => `${m.name} — ${m.dose}; ${m.frequency}; ${m.duration}`).join("\n") },
      { label: t("advisor.lifestyle"), text: diagnosis.lifestyle.join("\n") },
      { label: t("consult.specialty"), text: diagnosis.recommended_doctor || "" },
    ], disclaimer: t("consult.disclaimer"),
  } : null, [diagnosis, submitted, t]);

  // Check daily usage on mount
  useState(() => {
    if (!user) return;
    supabase.from("profiles").select("daily_ai_count, daily_ai_date").eq("user_id", user.id).single()
      .then(({ data: p }) => {
        if (p) {
          const today = new Date().toISOString().split("T")[0];
          if (p.daily_ai_date === today) {
            setDailyCount(p.daily_ai_count || 0);
          } else {
            setDailyCount(0);
          }
        }
      });
  });

  const handleSubmit = async () => {
    if (!data.complaint) return;
    if (dailyCount >= DAILY_LIMIT) {
      toast.error(t("advisor.limitReached"));
      return;
    }
    setLoading(true);
    try {
      const { data: result, error } = await supabase.functions.invoke("diagnose", {
        body: { ...data },
      });

      if (error) throw error;
      if (result.error) throw new Error(result.error);

      const d: Diagnosis = {
        condition: result.condition || t("dash.unknown"),
        confidence: result.confidence || 0,
        description: result.description || "",
        medications: result.medications || [],
        lifestyle: result.lifestyle || [],
        recommended_doctor: result.recommended_doctor,
      };
      setDiagnosis(d);
      setSubmitted({ data: { ...data }, date: new Date().toISOString() });

      // Save to database
      if (user) {
        const history = await loadHealthHistory(user.id);
        const previousScore = history.length ? history[history.length - 1].score : null;

        await supabase.from("diagnoses").insert({
          user_id: user.id,
          complaint: data.complaint,
          blood_results: data.bloodResults,
          mri_summary: data.mriSummary,
          condition_name: d.condition,
          confidence: d.confidence,
          description: d.description,
          medications: d.medications as any,
          lifestyle_tips: d.lifestyle as any,
          ai_model: "gemini-2.5-flash",
        });

        const sent = await notifyDoctorsIfWorse({
          currentScore: confidenceToScore(d.confidence),
          previousScore,
          patientName: user.user_metadata?.full_name || user.email || "Bemor",
          detail: `AI tashxis — ${d.condition} (${d.confidence}% ishonch)`,
          link: "patients",
        });
        if (sent) toast.warning(t("advisor.worsened"));
        setHealthKey((k) => k + 1);
      }


      // Update daily count
      const today = new Date().toISOString().split("T")[0];
      const newCount = dailyCount + 1;
      setDailyCount(newCount);
      await supabase.from("profiles").update({
        daily_ai_count: newCount,
        daily_ai_date: today,
      } as any).eq("user_id", user?.id || "");

      toast.success(t("advisor.success"));
    } catch (err: any) {
      console.error("Diagnosis error:", err);
      toast.error(err.message || t("advisor.error"));
    } finally {
      setLoading(false);
    }
  };

  const fields: { key: keyof PatientData; label: string; icon: React.ReactNode; placeholder: string; multiline?: boolean }[] = [
    { key: "complaint", label: t("advisor.complaint"), icon: <User size={18} />, placeholder: t("advisor.complaintHint"), multiline: true },
    { key: "bloodResults", label: t("advisor.blood"), icon: <TestTube size={18} />, placeholder: t("advisor.bloodHint") },
    { key: "mriSummary", label: t("advisor.scan"), icon: <Stethoscope size={18} />, placeholder: t("advisor.scanHint") },
  ];

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-display font-bold text-foreground">{t("nav.advisor")}</h2>
          <p className="text-muted-foreground mt-1">{t("advisor.subtitle")}</p>
        </div>
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setHistoryOpen(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-card border border-border shadow-card text-sm font-semibold text-foreground hover:bg-secondary transition-all"
        >
          <History size={18} className="text-primary" />
          {t("advisor.history")}
        </motion.button>
      </div>

      {/* History Modal */}
      <AnimatePresence>
        {historyOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4"
          >
            <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setHistoryOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: -20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.95 }}
              className="relative z-10 w-full max-w-lg max-h-[70vh] overflow-y-auto rounded-2xl bg-card border border-border shadow-elevated p-6"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display font-bold text-foreground flex items-center gap-2">
                  <History size={18} className="text-primary" /> {t("advisor.recent")}
                </h3>
                <button onClick={() => setHistoryOpen(false)} className="p-1.5 rounded-lg hover:bg-secondary transition-colors">
                  <X size={18} className="text-muted-foreground" />
                </button>
              </div>
              <AdvisorHistory />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <div className="space-y-4">
          <div className="bg-card rounded-2xl p-6 shadow-card border border-border space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium text-foreground mb-1.5 block">{t("auth.age")}</label>
                <input type="number" value={data.age} onChange={(e) => setData({ ...data, age: e.target.value })} placeholder="45"
                  className="w-full px-4 py-2.5 rounded-xl bg-secondary border border-border text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              <div>
                <label className="text-sm font-medium text-foreground mb-1.5 block">{t("auth.gender")}</label>
                <select value={data.gender} onChange={(e) => setData({ ...data, gender: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl bg-secondary border border-border text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30">
                  <option value="">{t("advisor.select")}</option>
                  <option value="male">{t("auth.male")}</option>
                  <option value="female">{t("auth.female")}</option>
                </select>
              </div>
            </div>

            {fields.map((f) => (
              <div key={f.key}>
                <label className="text-sm font-medium text-foreground mb-1.5 flex items-center gap-2">{f.icon} {f.label}</label>
                {f.multiline ? (
                  <textarea value={data[f.key]} onChange={(e) => setData({ ...data, [f.key]: e.target.value })} placeholder={f.placeholder} rows={3}
                    className="w-full px-4 py-2.5 rounded-xl bg-secondary border border-border text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none" />
                ) : (
                  <input value={data[f.key]} onChange={(e) => setData({ ...data, [f.key]: e.target.value })} placeholder={f.placeholder}
                    className="w-full px-4 py-2.5 rounded-xl bg-secondary border border-border text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                )}
              </div>
            ))}

            <div className="flex items-center justify-between text-xs text-muted-foreground mb-2">
              <span>{t("advisor.dailyLimit")}: {dailyCount}/{DAILY_LIMIT}</span>
              <div className="w-24 h-1.5 bg-secondary rounded-full overflow-hidden">
                <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${(dailyCount / DAILY_LIMIT) * 100}%` }} />
              </div>
            </div>
            <button onClick={handleSubmit} disabled={loading || !data.complaint || dailyCount >= DAILY_LIMIT}
              className="w-full gradient-accent text-accent-foreground py-3.5 rounded-xl font-semibold flex items-center justify-center gap-2 disabled:opacity-50">
              {loading ? <><Loader2 size={20} className="animate-spin" /> {t("advisor.analyzing")}</> : <><Brain size={20} /> {t("advisor.submit")}</>}
            </button>
          </div>
        </div>

        <div className="space-y-4 lg:col-start-2">
          <HealthTrendChart refreshKey={healthKey} />
          <AnimatePresence>
          {diagnosis && (
            <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-4">
              {/* 3D Result Gauge */}
              <div className="bg-card rounded-2xl p-6 shadow-card border border-border">
                <h4 className="font-display font-semibold text-sm text-foreground mb-3">{t("advisor.confidenceTitle")}</h4>
                <ResultGauge3D label={diagnosis.condition} value={diagnosis.confidence} severity={`${diagnosis.confidence}% ${t("advisor.confidence")}`} />
              </div>

              <div className="bg-card rounded-2xl p-6 shadow-card border border-border space-y-5">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-display font-bold text-foreground">{diagnosis.condition}</h3>
                    <span className="medical-badge bg-medical-teal-light text-medical-teal">{diagnosis.confidence}% {t("advisor.confidence")}</span>
                  </div>
                  <p className="text-sm text-muted-foreground leading-relaxed">{diagnosis.description}</p>
                </div>

                <div>
                  <h4 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-3">
                    <Pill size={16} className="text-medical-purple" /> {t("advisor.medications")}
                  </h4>
                  <div className="space-y-2">
                    {diagnosis.medications.map((med, i) => (
                      <div key={i} className="bg-medical-purple-light rounded-xl p-3 flex items-center justify-between">
                        <div>
                          <p className="font-medium text-sm text-foreground">{med.name}</p>
                          <p className="text-xs text-muted-foreground">{med.frequency} • {med.duration}</p>
                        </div>
                        <span className="medical-badge bg-card text-medical-purple">{med.dose}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-semibold text-foreground mb-3">{t("advisor.lifestyle")}</h4>
                  <div className="space-y-2">
                    {diagnosis.lifestyle.map((tip, i) => (
                      <div key={i} className="flex items-start gap-2 text-sm text-foreground/80">
                        <span className="w-5 h-5 rounded-full bg-medical-green-light text-medical-green flex items-center justify-center text-xs font-bold shrink-0">{i + 1}</span>
                        {tip}
                      </div>
                    ))}
                  </div>
                </div>

                {diagnosis.recommended_doctor && <RecommendedDoctor specialty={diagnosis.recommended_doctor} />}
                {report && <ConsultationDownload report={report} />}
              </div>
              <MedicalDisclaimer type="medication" />
            </motion.div>
          )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
};

export default SmartMedicalAdvisor;
