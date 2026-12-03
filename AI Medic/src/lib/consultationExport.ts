import JSZip from "jszip";

export interface ConsultationReport {
  title: string;
  createdAt: string;
  sections: { label: string; text: string }[];
  images?: { name: string; dataUrl: string }[];
  disclaimer: string;
}

export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char] || char));

export async function buildConsultationArchive(report: ConsultationReport): Promise<Blob> {
  const zip = new JSZip();
  const text = ["AI Medic", report.title, report.createdAt, ...report.sections.map(s => `${s.label}\n${s.text}`), report.disclaimer].join("\n\n");
  zip.file("report.txt", text);
  const figures: string[] = [];
  (report.images || []).forEach((image, index) => {
    const match = /^data:(image\/[a-zA-Z0-9.+-]+|application\/dicom|application\/octet-stream|);base64,([A-Za-z0-9+/=\s]+)$/.exec(image.dataUrl);
    if (!match) throw new Error("Invalid report attachment");
    const dicom = match[1] === "application/dicom" || /\.dcm$/i.test(image.name);
    if (!match[1].startsWith("image/") && !dicom) throw new Error("Unsupported report attachment");
    const extension = dicom ? "dcm" : match[1].split("/")[1].replace("jpeg", "jpg");
    const filename = `scan-${index + 1}.${extension}`;
    zip.file(filename, match[2], { base64: true });
    if (match[1].startsWith("image/")) figures.push(`<figure><img src="${filename}" alt="${escapeHtml(image.name)}"><figcaption>${escapeHtml(image.name)}</figcaption></figure>`);
  });
  zip.file("report.html", `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(report.title)}</title></head><body><main><h1>AI Medic — ${escapeHtml(report.title)}</h1><p>${escapeHtml(report.createdAt)}</p>${report.sections.map(s => `<section><h2>${escapeHtml(s.label)}</h2><p style="white-space:pre-wrap;overflow-wrap:anywhere">${escapeHtml(s.text)}</p></section>`).join("")}${figures.join("")}<p>${escapeHtml(report.disclaimer)}</p></main></body></html>`);
  return zip.generateAsync({ type: "blob", mimeType: "application/zip", compression: "STORE" });
}

export async function deliverConsultationArchive(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: "application/zip" });
  if (window.matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return; }
    catch (error) { if (error instanceof DOMException && error.name === "AbortError") return; }
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = filename;
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}