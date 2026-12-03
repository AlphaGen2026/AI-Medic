import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { matchSpecialties, topRecommendedDoctor, type RankedDoctor } from "@/lib/recommendedDoctor";
import { buildConsultationArchive } from "@/lib/consultationExport";

const doctors: RankedDoctor[] = [
  { user_id: "one", full_name: "First", avatar_url: null, specialty: "cardiology", patient_count: 2 },
  { user_id: "two", full_name: "Top", avatar_url: null, specialty: "cardiology", patient_count: 12 },
  { user_id: "three", full_name: "Other", avatar_url: null, specialty: "neurology", patient_count: 99 },
];
describe("Recommended registered doctor", () => {
  it("chooses the top-ranked doctor only within the recommended specialty", () => {
    expect(topRecommendedDoctor(doctors, "Kardiolog")?.user_id).toBe("two");
  });
  it("does not substitute a doctor in another specialty when none is registered", () => {
    expect(topRecommendedDoctor(doctors, "Ortoped")).toBeNull();
    expect(topRecommendedDoctor(doctors, "Endokrinolog")).toBeNull();
  });
  it("recognizes Uzbek, English and Russian specialist recommendations", () => {
    for (const name of ["Kardiolog", "Cardiologist", "Кардиолог"]) expect(matchSpecialties(name)).toEqual(["cardiology"]);
    for (const name of ["Umumiy amaliyot shifokori", "General practitioner", "Терапевт"]) expect(matchSpecialties(name)).toEqual(["general"]);
  });
  it("never opens a consultation with the current user", () => {
    expect(topRecommendedDoctor(doctors, "Kardiolog", "two")?.user_id).toBe("one");
  });
});
describe("Consultation archive", () => {
  it("preserves an original DICOM file even when the browser reports a generic MIME type", async () => {
    const blob = await buildConsultationArchive({ title: "DICOM", createdAt: "2026-12-02", sections: [], images: [{ name: "scan.dcm", dataUrl: "data:application/octet-stream;base64,AQID" }], disclaimer: "Review" });
    const buffer = await new Promise<ArrayBuffer>(resolve => { const reader = new FileReader(); reader.onload = () => resolve(reader.result as ArrayBuffer); reader.readAsArrayBuffer(blob); });
    const zip = await JSZip.loadAsync(buffer);
    expect(Array.from(await zip.file("scan-1.dcm")?.async("uint8array") || [])).toEqual([1, 2, 3]);
  });
  it("includes the AI result, submitted symptoms and original image bytes", async () => {
    const blob = await buildConsultationArchive({ title: "Radiology", createdAt: "2026-12-02", sections: [
      { label: "Symptoms", text: "Chest pain" }, { label: "Findings", text: "No acute findings" },
    ], images: [{ name: "scan.png", dataUrl: "data:image/png;base64,AQID" }], disclaimer: "Doctor review required" });
    const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader(); reader.onload = () => resolve(reader.result as ArrayBuffer); reader.onerror = reject; reader.readAsArrayBuffer(blob);
    });
    const zip = await JSZip.loadAsync(buffer);
    const text = await zip.file("report.txt")?.async("string");
    expect(text).toContain("Chest pain"); expect(text).toContain("No acute findings");
    expect(Array.from(await zip.file("scan-1.png")?.async("uint8array") || [])).toEqual([1, 2, 3]);
  });
  it("preserves Cyrillic and neutralizes executable report content", async () => {
    const blob = await buildConsultationArchive({ title: "Заключение", createdAt: "2026-12-02", sections: [{ label: "Симптомы", text: '<script>alert("x")</script>' }], disclaimer: "Врач" });
    const buffer = await new Promise<ArrayBuffer>(resolve => { const reader = new FileReader(); reader.onload = () => resolve(reader.result as ArrayBuffer); reader.readAsArrayBuffer(blob); });
    const zip = await JSZip.loadAsync(buffer);
    const html = await zip.file("report.html")?.async("string");
    expect(html).toContain("Заключение"); expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });
});