export interface RankedDoctor {
  user_id: string;
  full_name: string | null;
  avatar_url: string | null;
  specialty: string | null;
  patient_count: number;
}

const aliases: Record<string, string[]> = {
  general: ["general", "umumiy", "terapevt", "терапевт", "общая", "семейн", "family", "primary care"],
  cardiology: ["cardiol", "kardiol", "кардиол"],
  neurology: ["neurol", "nevrol", "неврол"],
  orthopedics: ["orthop", "ortop", "ортоп", "traumat", "travmat", "травмат"],
  pediatrics: ["pediatr", "педиатр", "bolalar"],
  radiology: ["radiol", "радиол", "rentgen", "рентген"],
  surgery: ["surg", "jarroh", "xirurg", "хирург"],
  dermatology: ["dermat", "дермат", "teri shifokor"],
};

export function matchSpecialties(recommendation: string): string[] {
  const normalized = recommendation.toLocaleLowerCase();
  return Object.entries(aliases).filter(([, words]) => words.some(word => normalized.includes(word))).map(([key]) => key);
}

export function topRecommendedDoctor(doctors: RankedDoctor[], recommendation: string, currentUserId?: string): RankedDoctor | null {
  const specialties = matchSpecialties(recommendation);
  return doctors.filter(d => d.user_id !== currentUserId && d.specialty && specialties.includes(d.specialty))
    .sort((a, b) => b.patient_count - a.patient_count)[0] ?? null;
}