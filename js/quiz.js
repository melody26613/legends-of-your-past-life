/**
 * MBTI 12-question calculation and theme-scoped character matcher.
 */

const QUIZ_STORAGE_KEY = 'lpl_quiz_result_v1';

export function saveQuizResult(result) {
  try {
    if (!result || !result.type || !result.percentages) return;
    localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(result));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function loadQuizResult() {
  try {
    const raw = localStorage.getItem(QUIZ_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      /^[EI][SN][TF][JP]$/.test(parsed.type) &&
      parsed.percentages &&
      typeof parsed.percentages === 'object'
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearQuizResult() {
  try {
    localStorage.removeItem(QUIZ_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function calculateMbtiResult(questions, answers) {
  const counts = { E: 0, I: 0, S: 0, N: 0, T: 0, F: 0, J: 0, P: 0 };

  questions.forEach((q, idx) => {
    const choice = answers[idx];
    if (choice === 'a') {
      counts[q.aDim] += 1;
    } else if (choice === 'b') {
      counts[q.bDim] += 1;
    }
  });

  const axes = [
    ['E', 'I'],
    ['S', 'N'],
    ['T', 'F'],
    ['J', 'P'],
  ];

  const letters = [];
  const percentages = {};

  for (const [pos, neg] of axes) {
    const total = counts[pos] + counts[neg] || 1;
    percentages[pos] = Math.round((counts[pos] / total) * 100);
    percentages[neg] = 100 - percentages[pos];
    letters.push(counts[pos] >= counts[neg] ? pos : neg);
  }

  return {
    type: letters.join(''),
    counts,
    percentages,
  };
}

function mbtiSimilarity(userType, userPercentages, targetMbti) {
  if (!targetMbti || targetMbti.length !== 4) return 0;
  let score = 0;
  for (let i = 0; i < 4; i += 1) {
    const targetLetter = targetMbti[i];
    if (userType[i] === targetLetter) {
      // Base 25 per matching letter + small tie-breaker by user's conviction strength
      score += 25 + (userPercentages[targetLetter] || 50) * 0.05;
    }
  }
  return score;
}

/**
 * Matches one or more characters strictly within the selected theme.
 */
export function matchCharactersByTheme(mbtiResult, storiesMap, activeThemeId) {
  const candidates = Object.values(storiesMap).filter(
    (story) => story.meta.theme === activeThemeId
  );

  if (candidates.length === 0) return [];

  const scored = candidates.map((story) => {
    const primary = (story.meta.mbti || '').toUpperCase();
    const secondary = Array.isArray(story.meta.secondaryMbti)
      ? story.meta.secondaryMbti.map((s) => String(s).toUpperCase())
      : [];

    let score = mbtiSimilarity(mbtiResult.type, mbtiResult.percentages, primary);
    let matchKind = 'close';

    if (primary === mbtiResult.type) {
      score += 30;
      matchKind = 'exact';
    } else if (secondary.includes(mbtiResult.type)) {
      score += 18;
      matchKind = 'exact';
    } else {
      // Check if secondary gives higher base similarity
      for (const sec of secondary) {
        const secScore = mbtiSimilarity(mbtiResult.type, mbtiResult.percentages, sec) + 5;
        if (secScore > score) score = secScore;
      }
    }

    return { story, score, matchKind };
  });

  scored.sort((a, b) => b.score - a.score);

  const exactMatches = scored.filter((item) => item.matchKind === 'exact');
  if (exactMatches.length > 0) {
    return exactMatches.slice(0, 3);
  }

  // Return top match plus any near-tied runner-up (within 8 points)
  const topScore = scored[0].score;
  return scored
    .filter((item) => topScore - item.score <= 8)
    .slice(0, 2);
}
