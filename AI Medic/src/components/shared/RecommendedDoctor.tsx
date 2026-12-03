import { useEffect, useState } from "react";
import { Loader2, MessageCircle, Stethoscope, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/hooks/useLanguage";
import { Button } from "@/components/ui/button";
import { topRecommendedDoctor, type RankedDoctor } from "@/lib/recommendedDoctor";

export default function RecommendedDoctor({ specialty }: { specialty: string }) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [doctor, setDoctor] = useState<RankedDoctor | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setLoading(true); setDoctor(null); setFailed(false);
    async function load() {
      try {
        const [profiles, counts] = await Promise.all([supabase.rpc("get_public_doctors"), supabase.rpc("get_doctor_patient_counts")]);
        if (profiles.error || counts.error) throw profiles.error || counts.error;
        const countMap = new Map((counts.data || []).map(row => [row.doctor_id, Number(row.patient_count) || 0]));
        const doctors = (profiles.data || []).map(p => ({ ...p, patient_count: countMap.get(p.user_id) || 0 }));
        if (!cancelled) setDoctor(topRecommendedDoctor(doctors, specialty, user?.id));
      } catch { if (!cancelled) setFailed(true); }
      finally { if (!cancelled) setLoading(false); }
    }
    void load();
    return () => { cancelled = true; };
  }, [specialty, user?.id, retry]);
  return <section className="border-t border-border pt-4 space-y-3">
    <h4 className="flex items-center gap-2 text-sm font-semibold text-foreground"><Stethoscope size={16} className="text-primary" />{t("consult.specialty")}</h4>
    <p className="text-sm text-muted-foreground">{specialty}</p>
    {loading ? <Loader2 aria-label={t("consult.loading")} className="animate-spin text-primary" size={18} /> : failed ?
      <div className="flex flex-wrap items-center gap-2"><p className="text-sm text-muted-foreground">{t("consult.error")}</p><Button variant="ghost" size="sm" onClick={() => setRetry(r => r + 1)}><RefreshCw size={14} />{t("consult.retry")}</Button></div> : doctor ?
      <Button variant="outline" className="h-auto w-full justify-start gap-3 py-3 whitespace-normal text-left" onClick={() => {
        localStorage.setItem("open_chat_with", doctor.user_id);
        window.dispatchEvent(new CustomEvent("app:navigate", { detail: { tab: "chat" } }));
      }}>
        <MessageCircle size={20} className="shrink-0 text-primary" />
        <span className="min-w-0"><span className="block font-semibold break-words">{doctor.full_name || t("auth.doctor")}</span><span className="block text-xs text-muted-foreground">{t("consult.openChat")}</span></span>
      </Button> : <p className="text-sm text-muted-foreground">{t("consult.noDoctor")}</p>}
  </section>;
}