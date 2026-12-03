import { useEffect, useState } from "react";
import { Download, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/hooks/useLanguage";
import { toast } from "sonner";
import { buildConsultationArchive, deliverConsultationArchive, type ConsultationReport } from "@/lib/consultationExport";

export default function ConsultationDownload({ report }: { report: ConsultationReport }) {
  const { t } = useLanguage();
  const [blob, setBlob] = useState<Blob | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setBlob(null); setFailed(false);
    buildConsultationArchive(report).then(value => { if (!cancelled) setBlob(value); }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [report, retry]);
  return <Button variant="outline" className="w-full gap-2 h-auto py-3 whitespace-normal" disabled={!blob && !failed} onClick={() => {
    if (failed) { setRetry(value => value + 1); return; }
    if (blob) void deliverConsultationArchive(blob, "AI-Medic-consultation.zip").catch(() => toast.error(t("consult.downloadError")));
  }}>{failed ? <RefreshCw size={18} /> : blob ? <Download size={18} /> : <Loader2 size={18} className="animate-spin" />}{failed ? t("consult.retry") : t("consult.download")}</Button>;
}