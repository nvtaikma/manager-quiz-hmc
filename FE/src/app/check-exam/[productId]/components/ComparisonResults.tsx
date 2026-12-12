"use client";

import React, { useState, useMemo } from "react";
import {
  AnswerMatchKind,
  ComparisonResults as ComparisonResultsType,
} from "../hooks/useComparison";
import { QuestionData } from "../hooks/useQuestions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowRight, Check, Search, X } from "lucide-react";

interface ComparisonResultsProps {
  results: ComparisonResultsType | null;
  pdfJsonData: QuestionData[];
  apiJsonData: QuestionData[];
  onMoveToUnmatched?: (pdfIndex: number) => void;
}

type MatchFilterType = "all" | AnswerMatchKind;

function renderQuestionCardContent(q: QuestionData, showExamBadge = false) {
  const optionEntries = Object.entries(q.options || {});
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sm font-medium text-gray-900 leading-snug break-words">
          {q.question}
        </p>
        {showExamBadge && q.examName && (
          <Badge variant="outline" className="shrink-0 text-xs">
            {q.examName}
          </Badge>
        )}
      </div>

      {optionEntries.length > 0 && (
        <div className="space-y-1">
          {optionEntries.map(([key, value]) => {
            const isCorrect = q.correct_answer === key;
            return (
              <div
                key={key}
                className={`flex items-start gap-1.5 rounded px-2 py-1 text-xs leading-relaxed ${
                  isCorrect
                    ? "bg-emerald-50 text-emerald-900 border border-emerald-200 font-medium"
                    : "bg-gray-50 text-gray-700 border border-transparent"
                }`}
              >
                <span className="font-semibold shrink-0">{key}.</span>
                <span className="flex-1 break-words">{value}</span>
                {isCorrect && (
                  <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function renderAnswerMatchBadge(answerMatch?: AnswerMatchKind) {
  switch (answerMatch) {
    case "exact":
      return (
        <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 text-xs">
          Trùng y hệt
        </Badge>
      );
    case "diff_correct":
      return (
        <Badge className="bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-100 text-xs">
          Lệch đáp án đúng
        </Badge>
      );
    case "diff_answers":
      return (
        <Badge className="bg-blue-100 text-blue-800 border border-blue-200 hover:bg-blue-100 text-xs">
          Khác đáp án
        </Badge>
      );
    default:
      return null;
  }
}

const ComparisonResults: React.FC<ComparisonResultsProps> = ({
  results,
  pdfJsonData,
  apiJsonData,
  onMoveToUnmatched,
}) => {
  const BATCH_SIZE = 50;

  const [matchedSearch, setMatchedSearch] = useState("");
  const [answerMatchFilter, setAnswerMatchFilter] =
    useState<MatchFilterType>("all");
  const [visibleMatchedCount, setVisibleMatchedCount] = useState(BATCH_SIZE);
  const [visibleUnmatchedCount, setVisibleUnmatchedCount] =
    useState(BATCH_SIZE);

  const matchEntries = useMemo(() => {
    if (!results) return [];
    const query = matchedSearch.trim().toLowerCase();

    return Array.from(results.matches.entries()).filter(
      ([pdfIndex, apiIndex]) => {
        const detail = results.matchDetails?.get(pdfIndex);
        if (
          answerMatchFilter !== "all" &&
          detail?.answerMatch !== answerMatchFilter
        ) {
          return false;
        }
        if (query) {
          const pdfQ = pdfJsonData[pdfIndex];
          const apiQ = apiJsonData[apiIndex];
          const hit =
            pdfQ?.question.toLowerCase().includes(query) ||
            apiQ?.question.toLowerCase().includes(query) ||
            apiQ?.examName?.toLowerCase().includes(query);
          if (!hit) return false;
        }
        return true;
      },
    );
  }, [
    results,
    matchedSearch,
    answerMatchFilter,
    pdfJsonData,
    apiJsonData,
  ]);

  const unmatchedIndices = useMemo(
    () => (results ? results.unmatchedPdfIndices : []),
    [results],
  );

  if (!results) return null;

  const matchesToShow = matchEntries.slice(0, visibleMatchedCount);
  const unmatchedToShow = unmatchedIndices.slice(0, visibleUnmatchedCount);

  return (
    <div className="mt-8 space-y-8">
      {/* Bảng 1: Câu hỏi có trong đề cương */}
      <div>
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b pb-3 mb-4">
          <h2 className="text-2xl font-bold text-gray-800">
            Câu hỏi có trong đề cương ({matchEntries.length})
          </h2>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Tìm trong câu đã khớp..."
                value={matchedSearch}
                onChange={(e) => setMatchedSearch(e.target.value)}
                className="pl-8 pr-8 h-9"
              />
              {matchedSearch && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1 h-7 w-7"
                  onClick={() => setMatchedSearch("")}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>

            <Select
              value={answerMatchFilter}
              onValueChange={(v) => setAnswerMatchFilter(v as MatchFilterType)}
            >
              <SelectTrigger className="w-full sm:w-48 h-9">
                <SelectValue placeholder="Đối chiếu đáp án" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tất cả đối chiếu</SelectItem>
                <SelectItem value="exact">Trùng y hệt</SelectItem>
                <SelectItem value="diff_correct">Lệch đáp án đúng</SelectItem>
                <SelectItem value="diff_answers">Khác đáp án</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {matchEntries.length > 0 ? (
          <div
            className="overflow-auto max-h-[65vh] border rounded-lg"
            role="region"
            aria-label="Câu hỏi có trong đề cương"
          >
            <table className="w-full text-sm text-left border-collapse table-fixed">
              <thead className="text-xs text-gray-700 uppercase bg-gray-100 sticky top-0 z-10 border-b">
                <tr>
                  <th className="w-[46%] px-4 py-3 border-r">
                    Câu hỏi trong PDF
                  </th>
                  <th className="w-[54%] px-4 py-3">
                    Câu hỏi tương ứng trong Đề cương API (đối chiếu đáp án)
                  </th>
                </tr>
              </thead>
              <tbody>
                {matchesToShow.map(([pdfIndex, apiIndex], rowIdx) => {
                  const detail = results.matchDetails?.get(pdfIndex);
                  return (
                    <tr
                      key={`match-${pdfIndex}`}
                      className={`border-b align-top ${
                        rowIdx % 2 === 0 ? "bg-white" : "bg-gray-50/70"
                      }`}
                    >
                      <td className="px-4 py-3 border-r">
                        <div className="mb-1.5 flex items-center gap-2">
                          <Badge variant="outline" className="text-xs">
                            PDF #{pdfIndex + 1}
                          </Badge>
                        </div>
                        {renderQuestionCardContent(pdfJsonData[pdfIndex])}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {detail && (
                              <Badge className="bg-blue-600 text-white hover:bg-blue-600 text-xs">
                                Giống {detail.similarity}%
                              </Badge>
                            )}
                            {renderAnswerMatchBadge(detail?.answerMatch)}
                          </div>
                          {onMoveToUnmatched && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs text-red-600 hover:text-red-700 hover:bg-red-50"
                              onClick={() => onMoveToUnmatched(pdfIndex)}
                            >
                              Chuyển sang chưa khớp
                              <ArrowRight className="ml-1 h-3 w-3" />
                            </Button>
                          )}
                        </div>
                        {renderQuestionCardContent(apiJsonData[apiIndex], true)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {visibleMatchedCount < matchEntries.length && (
              <div className="py-3 text-center bg-gray-50 border-t">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setVisibleMatchedCount((prev) => prev + BATCH_SIZE)
                  }
                >
                  Hiển thị thêm ({matchEntries.length - visibleMatchedCount} câu
                  còn lại)
                </Button>
              </div>
            )}
          </div>
        ) : (
          <p className="text-center p-4 bg-gray-50 border border-gray-200 rounded-md text-gray-600">
            Không tìm thấy câu hỏi nào khớp với bộ lọc hiện tại.
          </p>
        )}
      </div>

      {/* Bảng 2: Câu hỏi không có trong đề cương */}
      <div>
        <h2 className="text-2xl font-bold text-gray-800 border-b pb-2 mb-4">
          Câu hỏi không có trong đề cương ({unmatchedIndices.length})
        </h2>

        {unmatchedIndices.length > 0 ? (
          <div
            className="overflow-auto max-h-[60vh] border rounded-lg"
            role="region"
            aria-label="Câu hỏi không có trong đề cương"
          >
            <table className="w-full text-sm text-left border-collapse table-fixed">
              <thead className="text-xs text-gray-700 uppercase bg-gray-100 sticky top-0 z-10 border-b">
                <tr>
                  <th className="w-[75%] px-4 py-3 border-r">
                    Câu hỏi trong PDF
                  </th>
                  <th className="w-[25%] px-4 py-3">Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {unmatchedToShow.map((pdfIndex, rowIdx) => (
                  <tr
                    key={`unmatched-${pdfIndex}`}
                    className={`border-b align-top ${
                      rowIdx % 2 === 0 ? "bg-white" : "bg-gray-50/70"
                    }`}
                  >
                    <td className="px-4 py-3 border-r">
                      <div className="mb-1.5">
                        <Badge variant="outline" className="text-xs">
                          PDF #{pdfIndex + 1}
                        </Badge>
                      </div>
                      {renderQuestionCardContent(pdfJsonData[pdfIndex])}
                    </td>
                    <td className="px-4 py-3 text-gray-500 italic text-xs">
                      Không tìm thấy trong đề cương API (sẽ đưa sang Bước 4 để
                      lọc trùng nội bộ)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {visibleUnmatchedCount < unmatchedIndices.length && (
              <div className="py-3 text-center bg-gray-50 border-t">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setVisibleUnmatchedCount((prev) => prev + BATCH_SIZE)
                  }
                >
                  Hiển thị thêm ({unmatchedIndices.length - visibleUnmatchedCount}{" "}
                  câu còn lại)
                </Button>
              </div>
            )}
          </div>
        ) : (
          <p className="text-center p-4 bg-gray-50 border border-gray-200 rounded-md text-gray-600">
            Tất cả các câu hỏi đều đã khớp với đề cương.
          </p>
        )}
      </div>
    </div>
  );
};

export default ComparisonResults;
