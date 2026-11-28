import type { MockTest } from '../types/exam';

export interface ChapterTreeNode {
  chapter: string;
  tests: MockTest[];
}

export interface SubjectTreeNode {
  subject: string;
  totalTests: number;
  chapters: ChapterTreeNode[];
}

export function getTestSubject(test: MockTest): string {
  return (test.subject || 'General').trim() || 'General';
}

export function getTestChapter(test: MockTest): string {
  const explicitChapter = (test.chapter || '').trim();
  if (explicitChapter) {
    return explicitChapter;
  }

  const subjLower = getTestSubject(test).toLowerCase();

  // 1. Check if test title itself encodes "Subject > Chapter > Test" or "Chapter: Test"
  const rawTitle = (test.title || '').trim();
  if (rawTitle.includes('>')) {
    const parts = rawTitle
      .split('>')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      return parts[1];
    }
  }

  // 2. Count specific question topics (ignoring "General" and exact subject name)
  const topicCounts = new Map<string, { label: string; count: number }>();
  for (const q of test.questions || []) {
    const t = (q.topic || '').trim();
    if (!t) continue;
    const tLower = t.toLowerCase();
    if (tLower === 'general' || tLower === subjLower) continue;
    const prev = topicCounts.get(tLower);
    if (prev) {
      prev.count += 1;
    } else {
      topicCounts.set(tLower, { label: t, count: 1 });
    }
  }

  if (topicCounts.size > 0) {
    const sorted = Array.from(topicCounts.values()).sort((a, b) => b.count - a.count);
    return sorted[0].label;
  }

  // 3. Derive chapter prefix from test title (e.g. "Pronoun Test 1" -> "Pronoun", "Percentage - 1" -> "Percentage")
  if (rawTitle) {
    const stripped = rawTitle
      .replace(/\s*[-–—:|]?\s*(?:mock\s*)?(?:test|set|part|quiz|paper|practice|sheet)\s*#?\d*\s*$/i, '')
      .replace(/\s*[-–—]\s*\d+\s*$/i, '')
      .trim();
    if (stripped.length >= 2 && stripped.toLowerCase() !== subjLower) {
      return stripped;
    }
  }

  // 4. Fallback to first question topic or General
  const fallbackTopic = (test.questions?.[0]?.topic || '').trim();
  if (fallbackTopic) return fallbackTopic;
  return 'General';
}

export function getExistingSubjects(tests: MockTest[]): string[] {
  const seen = new Map<string, string>();
  for (const t of tests) {
    const subj = getTestSubject(t);
    const key = subj.toLowerCase();
    if (!seen.has(key)) seen.set(key, subj);
  }
  return Array.from(seen.values()).sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: 'base' }),
  );
}

export function getExistingChaptersForSubject(tests: MockTest[], subject?: string): string[] {
  const subjFilter = (subject || '').trim().toLowerCase();
  const seen = new Map<string, string>();
  for (const t of tests) {
    if (subjFilter && getTestSubject(t).toLowerCase() !== subjFilter) continue;
    const chap = getTestChapter(t);
    const key = chap.toLowerCase();
    if (!seen.has(key)) seen.set(key, chap);
  }
  return Array.from(seen.values()).sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: 'base' }),
  );
}

export function buildSubjectTree(tests: MockTest[]): SubjectTreeNode[] {
  const subjectMap = new Map<string, { label: string; chapters: Map<string, { label: string; tests: MockTest[] }> }>();

  for (const test of tests) {
    const subjectLabel = getTestSubject(test);
    const subjectKey = subjectLabel.toLowerCase();
    const chapterLabel = getTestChapter(test);
    const chapterKey = chapterLabel.toLowerCase();

    let subjEntry = subjectMap.get(subjectKey);
    if (!subjEntry) {
      subjEntry = { label: subjectLabel, chapters: new Map() };
      subjectMap.set(subjectKey, subjEntry);
    }

    let chapEntry = subjEntry.chapters.get(chapterKey);
    if (!chapEntry) {
      chapEntry = { label: chapterLabel, tests: [] };
      subjEntry.chapters.set(chapterKey, chapEntry);
    }

    chapEntry.tests.push(test);
  }

  return Array.from(subjectMap.values())
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }))
    .map((subj) => {
      const chapters = Array.from(subj.chapters.values())
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }))
        .map((chap) => ({
          chapter: chap.label,
          tests: [...chap.tests].sort((a, b) =>
            a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' }),
          ),
        }));

      const totalTests = chapters.reduce((sum, c) => sum + c.tests.length, 0);
      return {
        subject: subj.label,
        totalTests,
        chapters,
      };
    });
}
