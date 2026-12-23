export interface QuizAttemptSummary {
  id: string;
  exam: string;
  subject: string;
  topic: string;
  difficulty: string;
  score: number;
  total_questions: number;
  weak_topics: string[];
  study_date: string;
  created_at: string;
}

export interface LeaderboardEntry {
  student_id: number;
  display_name: string;
  exam_tag: string | null;
  total_minutes: number;
  sprints_count: number;
  is_me: boolean;
}

/**
 * Computes consecutive study days ending today or yesterday (in YYYY-MM-DD IST strings).
 */
export function computeStudyStreak(studyDates: string[], todayStr: string): number {
  const uniqueDates = new Set(studyDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)));
  if (uniqueDates.size === 0) return 0;

  const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
  const formatIso = (dt: Date) => dt.toISOString().slice(0, 10);

  let cursor = toDate(todayStr);
  if (!uniqueDates.has(formatIso(cursor))) {
    // Allow streak to continue if yesterday was studied and today hasn't started yet
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    if (!uniqueDates.has(formatIso(cursor))) {
      return 0;
    }
  }

  let streak = 0;
  while (uniqueDates.has(formatIso(cursor))) {
    streak += 1;
    cursor = new Date(cursor.getTime());
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

export function toPublicDisplayName(fullName?: string | null): string {
  const parts = (fullName || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Student";
  if (parts.length === 1) return parts[0].slice(0, 24);
  return `${parts[0].slice(0, 20)} ${parts[1].charAt(0).toUpperCase()}.`;
}

export function daysUntilExam(examDateIso: string, todayIso: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(examDateIso) || !/^\d{4}-\d{2}-\d{2}$/.test(todayIso)) {
    return null;
  }
  const target = new Date(`${examDateIso}T00:00:00Z`).getTime();
  const today = new Date(`${todayIso}T00:00:00Z`).getTime();
  if (!Number.isFinite(target) || !Number.isFinite(today)) return null;
  return Math.ceil((target - today) / (24 * 60 * 60 * 1000));
}

export function aggregateWeakTopics(attempts: Array<{ weak_topics?: string[] | null }>): Array<{ topic: string; misses: number }> {
  const counts = new Map<string, number>();
  for (const attempt of attempts) {
    for (const rawTopic of attempt.weak_topics || []) {
      const clean = rawTopic.trim();
      if (!clean) continue;
      counts.set(clean, (counts.get(clean) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([topic, misses]) => ({ topic, misses }))
    .sort((a, b) => b.misses - a.misses)
    .slice(0, 6);
}
