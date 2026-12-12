import { useState, useCallback } from "react";
import { QuestionData } from "./useQuestions";

export type AnswerMatchKind = "exact" | "diff_correct" | "diff_answers";

export interface MatchDetail {
  apiIndex: number;
  similarity: number;
  answerMatch: AnswerMatchKind;
}

export interface ComparisonResults {
  matches: Map<number, number>;
  matchDetails: Map<number, MatchDetail>;
  unmatchedPdfIndices: number[];
  matchedCount: number;
  unmatchedPdfCount: number;
  percentage: number;
  usedApiIndices: Set<number>;
}

export function normalizeQuestionText(text: string): string {
  return String(text || "")
    .toLowerCase()
    .trim()
    .replace(/^(câu\s*(hỏi)?\s*\d+\s*[:.)\-]\s*|\d+\s*[:.)\-]\s*)/i, "")
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?""''«»]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeAnswerText(text: string): string {
  return String(text || "")
    .toLowerCase()
    .trim()
    .replace(/^[a-f]\s*[.):]\s*/i, "")
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?""''«»]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function compareQuestionOptions(
  q1: QuestionData,
  q2: QuestionData,
): AnswerMatchKind {
  const entries1 = Object.entries(q1.options || {});
  const entries2 = Object.entries(q2.options || {});

  if (entries1.length === 0 && entries2.length === 0) {
    return "exact";
  }

  const set1 = entries1
    .map(([, val]) => normalizeAnswerText(val))
    .filter(Boolean)
    .sort()
    .join("||");
  const set2 = entries2
    .map(([, val]) => normalizeAnswerText(val))
    .filter(Boolean)
    .sort()
    .join("||");

  const correctText1 = q1.correct_answer
    ? normalizeAnswerText(q1.options?.[q1.correct_answer] || q1.correct_answer)
    : "";
  const correctText2 = q2.correct_answer
    ? normalizeAnswerText(q2.options?.[q2.correct_answer] || q2.correct_answer)
    : "";

  if (correctText1 && correctText2 && correctText1 !== correctText2) {
    return "diff_correct";
  }

  if (set1 === set2 && correctText1 === correctText2) {
    return "exact";
  }

  return "diff_answers";
}

function getBigrams(str: string): Map<string, number> {
  const compact = str.replace(/\s+/g, " ");
  const map = new Map<string, number>();
  for (let i = 0; i < compact.length - 1; i++) {
    const gram = compact.slice(i, i + 2);
    map.set(gram, (map.get(gram) || 0) + 1);
  }
  return map;
}

function diceSimilarityFromMaps(
  mapA: Map<string, number>,
  lenA: number,
  mapB: Map<string, number>,
  lenB: number,
): number {
  if (lenA === 0 && lenB === 0) return 100;
  if (lenA === 0 || lenB === 0) return 0;

  let intersection = 0;
  mapA.forEach((countA, key) => {
    const countB = mapB.get(key);
    if (countB) {
      intersection += Math.min(countA, countB);
    }
  });

  return ((2 * intersection) / (lenA + lenB)) * 100;
}

const MATCH_PRIORITY: Record<AnswerMatchKind, number> = {
  exact: 3,
  diff_answers: 2,
  diff_correct: 1,
};

export const useComparison = () => {
  const [similarityThreshold, setSimilarityThreshold] = useState<number>(80);
  const [comparisonResults, setComparisonResults] =
    useState<ComparisonResults | null>(null);

  // So khớp tối ưu: kết hợp Sørensen-Dice theo từ (giữ cả từ ngắn 1-2 ký tự) & character 2-gram
  const calculateOptimizedSimilarity = useCallback(
    (str1: string, str2: string): number => {
      const normalizedStr1 = normalizeQuestionText(str1);
      const normalizedStr2 = normalizeQuestionText(str2);

      if (normalizedStr1 === normalizedStr2) return 100;
      if (!normalizedStr1 || !normalizedStr2) return 0;

      const maxLength = Math.max(normalizedStr1.length, normalizedStr2.length);
      const lengthDiff = Math.abs(
        normalizedStr1.length - normalizedStr2.length,
      );

      if (lengthDiff / maxLength > 0.55) {
        return 0;
      }

      const words1 = normalizedStr1.split(/\s+/).filter(Boolean);
      const words2 = normalizedStr2.split(/\s+/).filter(Boolean);

      const wordMap1 = new Map<string, number>();
      words1.forEach((w) => wordMap1.set(w, (wordMap1.get(w) || 0) + 1));
      const wordMap2 = new Map<string, number>();
      words2.forEach((w) => wordMap2.set(w, (wordMap2.get(w) || 0) + 1));

      const wordDice = diceSimilarityFromMaps(
        wordMap1,
        words1.length,
        wordMap2,
        words2.length,
      );

      if (normalizedStr1.length < 2 || normalizedStr2.length < 2) {
        return wordDice;
      }

      const bgMap1 = getBigrams(normalizedStr1);
      const bgMap2 = getBigrams(normalizedStr2);
      const bigramDice = diceSimilarityFromMaps(
        bgMap1,
        normalizedStr1.length - 1,
        bgMap2,
        normalizedStr2.length - 1,
      );

      return 0.55 * wordDice + 0.45 * bigramDice;
    },
    [],
  );

  // Compare results — tìm bản khớp tốt nhất cho từng câu PDF (không khóa 1-1)
  const compareResults = useCallback(
    (
      pdfJsonData: QuestionData[],
      apiJsonData: QuestionData[],
      threshold?: number,
    ): ComparisonResults => {
      const compareThreshold = threshold ?? similarityThreshold;

      const apiQuestionsByLength: Record<
        number,
        { index: number; normalized: string }[]
      > = {};

      apiJsonData.forEach((apiQ, apiIndex) => {
        const normalized = normalizeQuestionText(apiQ.question);
        const lengthKey = Math.floor(normalized.length / 10) * 10;
        if (!apiQuestionsByLength[lengthKey]) {
          apiQuestionsByLength[lengthKey] = [];
        }
        apiQuestionsByLength[lengthKey].push({ index: apiIndex, normalized });
      });

      const finalMatches = new Map<number, number>();
      const matchDetails = new Map<number, MatchDetail>();
      const usedApiIndices = new Set<number>();

      pdfJsonData.forEach((pdfQ, pdfIndex) => {
        const normalizedPdf = normalizeQuestionText(pdfQ.question);
        const pdfLength = normalizedPdf.length;

        const minLength = Math.floor((pdfLength * 0.65) / 10) * 10;
        const maxLength = Math.ceil((pdfLength * 1.35) / 10) * 10;

        let bestMatch: MatchDetail | null = null;

        for (let lengthKey = minLength; lengthKey <= maxLength; lengthKey += 10) {
          const candidates = apiQuestionsByLength[lengthKey];
          if (!candidates) continue;

          for (const { index: apiIndex, normalized: normalizedApi } of candidates) {
            const similarity = calculateOptimizedSimilarity(
              normalizedPdf,
              normalizedApi,
            );
            if (similarity < compareThreshold) continue;

            const answerMatch = compareQuestionOptions(pdfQ, apiJsonData[apiIndex]);
            const roundedSim = parseFloat(similarity.toFixed(1));

            if (
              !bestMatch ||
              roundedSim > bestMatch.similarity ||
              (roundedSim === bestMatch.similarity &&
                MATCH_PRIORITY[answerMatch] >
                  MATCH_PRIORITY[bestMatch.answerMatch])
            ) {
              bestMatch = {
                apiIndex,
                similarity: roundedSim,
                answerMatch,
              };
            }
          }
        }

        if (bestMatch) {
          finalMatches.set(pdfIndex, bestMatch.apiIndex);
          matchDetails.set(pdfIndex, bestMatch);
          usedApiIndices.add(bestMatch.apiIndex);
        }
      });

      const unmatchedPdfIndices = Array.from(
        { length: pdfJsonData.length },
        (_, i) => i,
      ).filter((i) => !finalMatches.has(i));

      const matchedCount = finalMatches.size;
      const totalPdf = pdfJsonData.length;
      const unmatchedPdfCount = unmatchedPdfIndices.length;
      const percentage = totalPdf > 0 ? (matchedCount / totalPdf) * 100 : 0;

      const results: ComparisonResults = {
        matches: finalMatches,
        matchDetails,
        unmatchedPdfIndices,
        matchedCount,
        unmatchedPdfCount,
        percentage,
        usedApiIndices,
      };

      setComparisonResults(results);
      return results;
    },
    [calculateOptimizedSimilarity, similarityThreshold],
  );

  // Cho phép chuyển thủ công câu nhận nhầm từ "Đã khớp" sang "Chưa khớp"
  const markPdfIndexAsUnmatched = useCallback(
    (pdfIndex: number, totalPdfCount: number) => {
      setComparisonResults((prev) => {
        if (!prev || !prev.matches.has(pdfIndex)) return prev;

        const nextMatches = new Map(prev.matches);
        nextMatches.delete(pdfIndex);

        const nextDetails = new Map(prev.matchDetails);
        nextDetails.delete(pdfIndex);

        const nextUsedApi = new Set<number>(nextMatches.values());
        const nextUnmatched = Array.from(
          new Set([...prev.unmatchedPdfIndices, pdfIndex]),
        ).sort((a, b) => a - b);

        const matchedCount = nextMatches.size;
        const unmatchedPdfCount = nextUnmatched.length;
        const percentage =
          totalPdfCount > 0 ? (matchedCount / totalPdfCount) * 100 : 0;

        return {
          matches: nextMatches,
          matchDetails: nextDetails,
          unmatchedPdfIndices: nextUnmatched,
          matchedCount,
          unmatchedPdfCount,
          percentage,
          usedApiIndices: nextUsedApi,
        };
      });
    },
    [],
  );

  return {
    similarityThreshold,
    setSimilarityThreshold,
    comparisonResults,
    setComparisonResults,
    calculateOptimizedSimilarity,
    compareResults,
    markPdfIndexAsUnmatched,
  };
};

export default useComparison;
