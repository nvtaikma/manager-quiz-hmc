import { useState, useCallback, useMemo } from "react";
import { QuestionData } from "./useQuestions";
import {
  AnswerMatchKind,
  ComparisonResults,
  compareQuestionOptions,
} from "./useComparison";

export interface DuplicateEntry {
  index: number;
  question: QuestionData;
  similarityScore: number;
  answerMatch: AnswerMatchKind;
}

export interface DuplicateGroup {
  originalIndex: number;
  originalQuestion: QuestionData;
  duplicates: DuplicateEntry[];
}

export interface DeduplicationState {
  originalUnmatchedCount: number;
  duplicatesCount: number;
  finalCount: number;
  deduplicated: QuestionData[];
  isProcessing: boolean;
  duplicateGroups: DuplicateGroup[];
}

export const useDeduplication = (
  calculateOptimizedSimilarity: (str1: string, str2: string) => number,
) => {
  const [duplicateThreshold, setDuplicateThreshold] = useState<number>(85);
  const [unmatchedPool, setUnmatchedPool] = useState<QuestionData[]>([]);
  const [duplicateGroups, setDuplicateGroups] = useState<DuplicateGroup[]>([]);
  const [removedIndices, setRemovedIndices] = useState<Set<number>>(new Set());
  const [isProcessing, setIsProcessing] = useState(false);

  const buildGroups = useCallback(
    (questions: QuestionData[], threshold: number) => {
      const processed = new Set<number>();
      const groups: DuplicateGroup[] = [];
      const initialRemoved = new Set<number>();

      for (let i = 0; i < questions.length; i++) {
        if (processed.has(i)) continue;
        processed.add(i);

        const group: DuplicateGroup = {
          originalIndex: i,
          originalQuestion: questions[i],
          duplicates: [],
        };

        for (let j = i + 1; j < questions.length; j++) {
          if (processed.has(j)) continue;

          const similarity = calculateOptimizedSimilarity(
            questions[i].question,
            questions[j].question,
          );

          if (similarity >= threshold) {
            processed.add(j);
            const roundedSim = parseFloat(similarity.toFixed(1));
            const answerMatch = compareQuestionOptions(
              questions[i],
              questions[j],
            );

            group.duplicates.push({
              index: j,
              question: questions[j],
              similarityScore: roundedSim,
              answerMatch,
            });

            // Chỉ tự động tích các câu trùng y hệt >= 98%; còn lại để người dùng đối chiếu đáp án và tích thủ công
            if (roundedSim >= 98 && answerMatch === "exact") {
              initialRemoved.add(j);
            }
          }
        }

        if (group.duplicates.length > 0) {
          groups.push(group);
        }
      }

      return { groups, initialRemoved };
    },
    [calculateOptimizedSimilarity],
  );

  // Phát hiện trùng lặp trong danh sách câu hỏi chưa khớp
  const deduplicateUnmatchedQuestions = useCallback(
    (
      comparisonResults: ComparisonResults,
      pdfJsonData: QuestionData[],
      thresholdOverride?: number,
    ) => {
      setIsProcessing(true);
      try {
        const unmatchedQuestions = comparisonResults.unmatchedPdfIndices
          .map((index) => pdfJsonData[index])
          .filter(Boolean);

        setUnmatchedPool(unmatchedQuestions);

        if (unmatchedQuestions.length === 0) {
          setDuplicateGroups([]);
          setRemovedIndices(new Set());
          return { deduplicated: [], duplicatesCount: 0 };
        }

        const threshold = thresholdOverride ?? duplicateThreshold;
        const { groups, initialRemoved } = buildGroups(
          unmatchedQuestions,
          threshold,
        );

        setDuplicateGroups(groups);
        setRemovedIndices(initialRemoved);

        const deduplicated = unmatchedQuestions.filter(
          (_, idx) => !initialRemoved.has(idx),
        );

        return {
          deduplicated,
          duplicatesCount: initialRemoved.size,
        };
      } catch (error) {
        console.error("Lỗi khi loại bỏ trùng lặp:", error);
        return {
          deduplicated: [],
          duplicatesCount: 0,
        };
      } finally {
        setIsProcessing(false);
      }
    },
    [buildGroups, duplicateThreshold],
  );

  const rerunDeduplication = useCallback(
    (thresholdOverride?: number) => {
      if (unmatchedPool.length === 0) return;
      const threshold = thresholdOverride ?? duplicateThreshold;
      setIsProcessing(true);
      try {
        const { groups, initialRemoved } = buildGroups(unmatchedPool, threshold);
        setDuplicateGroups(groups);
        setRemovedIndices(initialRemoved);
      } finally {
        setIsProcessing(false);
      }
    },
    [buildGroups, duplicateThreshold, unmatchedPool],
  );

  const toggleRemoveIndex = useCallback((unmatchedIndex: number) => {
    setRemovedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(unmatchedIndex)) {
        next.delete(unmatchedIndex);
      } else {
        next.add(unmatchedIndex);
      }
      return next;
    });
  }, []);

  const selectAllExactDuplicates = useCallback(() => {
    setRemovedIndices((prev) => {
      const next = new Set(prev);
      duplicateGroups.forEach((group) => {
        group.duplicates.forEach((dup) => {
          if (dup.answerMatch === "exact") {
            next.add(dup.index);
          }
        });
      });
      return next;
    });
  }, [duplicateGroups]);

  const clearAllRemoved = useCallback(() => {
    setRemovedIndices(new Set());
  }, []);

  const swapGroupPrimary = useCallback(
    (groupIndex: number, newPrimaryUnmatchedIndex: number) => {
      setDuplicateGroups((prev) =>
        prev.map((group, idx) => {
          if (idx !== groupIndex) return group;

          const newPrimary = unmatchedPool[newPrimaryUnmatchedIndex];
          if (!newPrimary) return group;

          const allMembers: { index: number; question: QuestionData }[] = [
            { index: group.originalIndex, question: group.originalQuestion },
            ...group.duplicates.map((d) => ({
              index: d.index,
              question: d.question,
            })),
          ];

          const nextDuplicates: DuplicateEntry[] = allMembers
            .filter((m) => m.index !== newPrimaryUnmatchedIndex)
            .map((m) => ({
              index: m.index,
              question: m.question,
              similarityScore: parseFloat(
                calculateOptimizedSimilarity(
                  newPrimary.question,
                  m.question.question,
                ).toFixed(1),
              ),
              answerMatch: compareQuestionOptions(newPrimary, m.question),
            }));

          return {
            originalIndex: newPrimaryUnmatchedIndex,
            originalQuestion: newPrimary,
            duplicates: nextDuplicates,
          };
        }),
      );

      // Đảm bảo câu vừa chọn làm gốc không nằm trong tập bị loại bỏ
      setRemovedIndices((prev) => {
        if (!prev.has(newPrimaryUnmatchedIndex)) return prev;
        const next = new Set(prev);
        next.delete(newPrimaryUnmatchedIndex);
        return next;
      });
    },
    [calculateOptimizedSimilarity, unmatchedPool],
  );

  const deduplicationState = useMemo<DeduplicationState>(() => {
    const deduplicated = unmatchedPool.filter(
      (_, idx) => !removedIndices.has(idx),
    );
    return {
      originalUnmatchedCount: unmatchedPool.length,
      duplicatesCount: removedIndices.size,
      finalCount: deduplicated.length,
      deduplicated,
      isProcessing,
      duplicateGroups,
    };
  }, [unmatchedPool, removedIndices, isProcessing, duplicateGroups]);

  return {
    deduplicationState,
    duplicateThreshold,
    setDuplicateThreshold,
    removedIndices,
    toggleRemoveIndex,
    selectAllExactDuplicates,
    clearAllRemoved,
    swapGroupPrimary,
    rerunDeduplication,
    deduplicateUnmatchedQuestions,
  };
};

export default useDeduplication;
