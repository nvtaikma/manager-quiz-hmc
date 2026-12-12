"use client";

import React, { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { QuestionData } from "../hooks/useQuestions";
import { ComparisonResults as ComparisonResultsType } from "../hooks/useComparison";

interface ComparisonViewProps {
  pdfJsonData: QuestionData[];
  apiJsonData: QuestionData[];
  similarityThreshold: number;
  setSimilarityThreshold: (val: number) => void;
  comparisonResults: ComparisonResultsType | null;
  compareResults: (
    pdfJsonData: QuestionData[],
    apiJsonData: QuestionData[],
    threshold?: number,
  ) => ComparisonResultsType;
  isLoading: boolean;
}

const ComparisonView: React.FC<ComparisonViewProps> = ({
  pdfJsonData,
  apiJsonData,
  similarityThreshold,
  setSimilarityThreshold,
  comparisonResults,
  compareResults,
  isLoading,
}) => {
  const [executionTimeMs, setExecutionTimeMs] = useState<string | null>(null);

  const renderColumn = useCallback((data: QuestionData[], showExam = false) => {
    return data.map((q, index) => (
      <div
        key={index}
        className="p-3 mb-2 border rounded-md bg-white"
        data-index={index}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="font-semibold text-sm text-gray-800">{q.question}</p>
          {showExam && q.examName && (
            <span className="shrink-0 text-[11px] bg-gray-100 text-gray-600 px-2 py-0.5 rounded border border-gray-200">
              {q.examName}
            </span>
          )}
        </div>
      </div>
    ));
  }, []);

  const handleCompare = useCallback(() => {
    const startTime = performance.now();
    compareResults(pdfJsonData, apiJsonData, similarityThreshold);
    const elapsed = (performance.now() - startTime).toFixed(1);
    setExecutionTimeMs(elapsed);
  }, [compareResults, pdfJsonData, apiJsonData, similarityThreshold]);

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <h2 className="text-xl font-bold mb-2">
            Cột 1: Dữ liệu từ PDF
            <span className="text-base font-normal text-gray-500 ml-2">
              ({pdfJsonData.length} câu hỏi)
            </span>
          </h2>
          <div className="h-[52vh] overflow-y-auto p-3 bg-gray-50 rounded-lg border">
            {isLoading ? (
              <div className="flex justify-center items-center h-full">
                <div className="loader ease-linear rounded-full border-4 border-t-4 border-gray-200 h-12 w-12"></div>
              </div>
            ) : (
              renderColumn(pdfJsonData)
            )}
          </div>
        </div>
        <div>
          <h2 className="text-xl font-bold mb-2">
            Cột 2: Dữ liệu từ Đề cương API
            <span className="text-base font-normal text-gray-500 ml-2">
              ({apiJsonData.length} câu hỏi)
            </span>
          </h2>
          <div className="h-[52vh] overflow-y-auto p-3 bg-gray-50 rounded-lg border">
            {isLoading ? (
              <div className="flex justify-center items-center h-full">
                <div className="loader ease-linear rounded-full border-4 border-t-4 border-gray-200 h-12 w-12"></div>
              </div>
            ) : (
              renderColumn(apiJsonData, true)
            )}
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-col items-center gap-4">
        <div className="flex items-center gap-4 p-3 bg-gray-50 rounded-xl shadow-inner border border-gray-200 w-fit">
          <span className="text-sm font-medium text-gray-600">
            Ngưỡng tương đồng:
          </span>
          <input
            id="similarity-range"
            type="range"
            min="50"
            max="100"
            value={similarityThreshold}
            onChange={(e) =>
              setSimilarityThreshold(parseInt(e.target.value, 10))
            }
            className="w-48 accent-blue-600"
          />
          <span className="font-bold text-blue-600 w-14 text-center text-sm bg-white rounded-md border border-blue-300 px-2 py-1">
            {similarityThreshold}%
          </span>
        </div>

        <Button
          variant="default"
          className="bg-blue-600 hover:bg-blue-700"
          disabled={
            isLoading || pdfJsonData.length === 0 || apiJsonData.length === 0
          }
          onClick={handleCompare}
        >
          So sánh kết quả
        </Button>
      </div>

      {comparisonResults && (
        <div
          id="comparison-summary"
          className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg"
        >
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-gray-700">
            <div className="bg-white p-4 rounded-lg border border-blue-100">
              <p className="text-sm text-gray-500">Tổng câu hỏi đề thi</p>
              <p className="font-bold text-2xl text-blue-700">
                {pdfJsonData.length}
              </p>
            </div>
            <div className="bg-emerald-50 p-4 rounded-lg border border-emerald-200">
              <p className="text-sm text-emerald-700">Có trong đề cương</p>
              <p className="font-bold text-2xl text-emerald-800">
                {comparisonResults.matchedCount}
              </p>
            </div>
            <div className="bg-red-50 p-4 rounded-lg border border-red-200">
              <p className="text-sm text-red-700">Không có trong đề cương</p>
              <p className="font-bold text-2xl text-red-800">
                {comparisonResults.unmatchedPdfCount}
              </p>
            </div>
            <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
              <p className="text-sm text-slate-600">Tỉ lệ khớp</p>
              <p className="font-bold text-2xl text-slate-900">
                {comparisonResults.percentage.toFixed(1)}%
              </p>
            </div>
          </div>

          <div className="mt-4">
            <div className="bg-gray-200 h-3 w-full rounded-full overflow-hidden">
              <div
                className="bg-emerald-500 h-full transition-all"
                style={{
                  width: `${Math.min(100, comparisonResults.percentage).toFixed(
                    1,
                  )}%`,
                }}
              />
            </div>
            <div className="flex items-center justify-between mt-1.5 text-xs text-gray-600">
              <span>
                {executionTimeMs
                  ? `Hoàn tất trong ${executionTimeMs}ms (${pdfJsonData.length} PDF × ${apiJsonData.length} API)`
                  : ""}
              </span>
              <span className="font-medium">
                {comparisonResults.matchedCount}/{pdfJsonData.length} câu khớp
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default ComparisonView;
