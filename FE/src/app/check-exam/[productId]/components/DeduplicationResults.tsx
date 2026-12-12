"use client";

import React, { useMemo, useState } from "react";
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
import { useToast } from "@/hooks/use-toast";
import { DeduplicationState, DuplicateGroup } from "../hooks/useDeduplication";
import { AnswerMatchKind } from "../hooks/useComparison";
import { QuestionData } from "../hooks/useQuestions";
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  FileSpreadsheet,
  RefreshCw,
  Search,
  X,
} from "lucide-react";

interface DeduplicationResultsProps {
  deduplicationState: DeduplicationState;
  productName?: string;
  duplicateThreshold: number;
  onThresholdChange: (val: number) => void;
  onRerunDeduplication: (threshold?: number) => void;
  removedIndices: Set<number>;
  onToggleRemove: (unmatchedIndex: number) => void;
  onSelectAllExact: () => void;
  onClearAllRemoved: () => void;
  onSwapPrimary: (groupIndex: number, newPrimaryIndex: number) => void;
  onExportDeduplicated: () => void;
  onExportDetailedReport: () => void;
}

type FilterMatchType = "all" | AnswerMatchKind;

function getMatchLabel(kind: AnswerMatchKind): string {
  switch (kind) {
    case "exact":
      return "Trùng y hệt";
    case "diff_correct":
      return "Lệch đáp án đúng";
    case "diff_answers":
      return "Khác đáp án";
  }
}

function renderOptionsBlock(q: QuestionData) {
  const entries = Object.entries(q.options || {});
  if (entries.length === 0) return null;

  return (
    <div className="mt-2 space-y-1">
      {entries.map(([key, value]) => {
        const isCorrect = q.correct_answer === key;
        return (
          <div
            key={key}
            className={`flex items-start gap-1.5 rounded px-2 py-1 text-xs leading-relaxed ${
              isCorrect
                ? "bg-emerald-50 text-emerald-900 border border-emerald-200 font-medium"
                : "bg-gray-50 text-gray-800 border border-transparent"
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
  );
}

const DeduplicationResults: React.FC<DeduplicationResultsProps> = ({
  deduplicationState,
  productName,
  duplicateThreshold,
  onThresholdChange,
  onRerunDeduplication,
  removedIndices,
  onToggleRemove,
  onSelectAllExact,
  onClearAllRemoved,
  onSwapPrimary,
  onExportDeduplicated,
  onExportDetailedReport,
}) => {
  const {
    originalUnmatchedCount,
    duplicatesCount,
    finalCount,
    duplicateGroups,
  } = deduplicationState;

  const [searchTerm, setSearchTerm] = useState("");
  const [matchFilter, setMatchFilter] = useState<FilterMatchType>("all");
  const [exportingExcel, setExportingExcel] = useState(false);
  const { toast } = useToast();

  const indexedFilteredGroups = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    return duplicateGroups
      .map((group, originalGroupIdx) => {
        const filteredDups = group.duplicates.filter((entry) => {
          if (matchFilter !== "all" && entry.answerMatch !== matchFilter) {
            return false;
          }
          return true;
        });

        if (filteredDups.length === 0) return null;

        if (query) {
          const allMembers = [
            group.originalQuestion,
            ...filteredDups.map((d) => d.question),
          ];
          const hit = allMembers.some(
            (q) =>
              q.question.toLowerCase().includes(query) ||
              Object.values(q.options || {}).some((opt) =>
                opt.toLowerCase().includes(query),
              ),
          );
          if (!hit) return null;
        }

        return {
          originalGroupIdx,
          group: {
            ...group,
            duplicates: filteredDups,
          } as DuplicateGroup,
        };
      })
      .filter(
        (
          item,
        ): item is { originalGroupIdx: number; group: DuplicateGroup } =>
          item !== null,
      );
  }, [duplicateGroups, matchFilter, searchTerm]);

  const handleExportExcel = async () => {
    if (indexedFilteredGroups.length === 0) {
      toast({
        title: "Thông báo",
        description: "Không có nhóm câu hỏi trùng nào để xuất Excel.",
      });
      return;
    }

    try {
      setExportingExcel(true);
      const ExcelJS = (await import("exceljs")).default;
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet("Đối chiếu trùng lặp");

      sheet.columns = [
        { header: "Nhóm", key: "group", width: 10 },
        { header: "Vai trò", key: "role", width: 16 },
        { header: "Trạng thái lọc", key: "action", width: 20 },
        { header: "Tương đồng", key: "sim", width: 13 },
        { header: "Đối chiếu đáp án", key: "compare", width: 18 },
        { header: "Câu hỏi", key: "question", width: 56 },
        { header: "Đáp án A", key: "a", width: 28 },
        { header: "Đáp án B", key: "b", width: 28 },
        { header: "Đáp án C", key: "c", width: 28 },
        { header: "Đáp án D", key: "d", width: 28 },
        { header: "Đáp án đúng", key: "correct", width: 14 },
      ];

      const border = {
        top: { style: "thin" as const, color: { argb: "FFBFBFBF" } },
        left: { style: "thin" as const, color: { argb: "FFBFBFBF" } },
        bottom: { style: "thin" as const, color: { argb: "FFBFBFBF" } },
        right: { style: "thin" as const, color: { argb: "FFBFBFBF" } },
      };

      const headerRow = sheet.getRow(1);
      headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
      headerRow.alignment = { vertical: "middle", horizontal: "center" };
      headerRow.height = 24;
      headerRow.eachCell((cell) => {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FF404040" },
        };
        cell.border = border;
      });

      const addRow = (
        groupIndex: number,
        role: string,
        actionLabel: string,
        sim: string,
        compare: string,
        q: QuestionData,
        highlightDiffCorrect: boolean,
      ) => {
        const opts = q.options || {};
        const row = sheet.addRow({
          group: `#${groupIndex + 1}`,
          role,
          action: actionLabel,
          sim,
          compare,
          question: q.question.trim(),
          a: opts.A || "",
          b: opts.B || "",
          c: opts.C || "",
          d: opts.D || "",
          correct: q.correct_answer || "",
        });

        const bg = groupIndex % 2 === 0 ? "FFE7E6E6" : "FFFFFFFF";
        row.eachCell({ includeEmpty: true }, (cell) => {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: bg },
          };
          cell.border = border;
          cell.alignment = { vertical: "top", wrapText: true };
        });

        if (highlightDiffCorrect) {
          row.getCell(5).fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFFFF2CC" },
          };
          row.getCell(5).font = { bold: true, color: { argb: "FF9C6500" } };
        }

        if (role === "Câu gốc (A)") {
          row.getCell(2).font = { bold: true };
        }

        [1, 4, 11].forEach((c) => {
          row.getCell(c).alignment = {
            vertical: "top",
            horizontal: "center",
            wrapText: true,
          };
        });
      };

      indexedFilteredGroups.forEach(({ group }, displayIdx) => {
        addRow(
          displayIdx,
          "Câu gốc (A)",
          "Giữ lại",
          "100%",
          "Gốc đối chiếu",
          group.originalQuestion,
          false,
        );

        group.duplicates.forEach((dup) => {
          const isRemoved = removedIndices.has(dup.index);
          addRow(
            displayIdx,
            "Câu trùng (B)",
            isRemoved ? "Đã tích loại bỏ" : "Giữ lại (chưa tích)",
            `${dup.similarityScore}%`,
            getMatchLabel(dup.answerMatch),
            dup.question,
            dup.answerMatch === "diff_correct",
          );
        });
      });

      sheet.views = [{ state: "frozen", ySplit: 1 }];

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const safeName = (productName || "kiem-tra-de")
        .replace(/[\\/:*?"<>|]/g, "-")
        .trim();
      link.href = url;
      link.download = `Check-trung-${safeName}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast({
        title: "Thành công",
        description: `Đã xuất ${indexedFilteredGroups.length} nhóm câu hỏi trùng ra file Excel.`,
      });
    } catch (error) {
      console.error("Lỗi khi xuất Excel:", error);
      toast({
        title: "Lỗi",
        description: "Không thể xuất file Excel. Vui lòng thử lại.",
        variant: "destructive",
      });
    } finally {
      setExportingExcel(false);
    }
  };

  return (
    <div className="mt-6 space-y-6">
      {/* Summary Cards */}
      <div
        id="deduplication-summary"
        className="p-4 bg-slate-50 border border-slate-200 rounded-xl"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-gray-700">
          <div className="bg-blue-50 p-3.5 rounded-lg border border-blue-100">
            <p className="text-xs text-blue-700">Chưa khớp ban đầu</p>
            <p className="font-bold text-2xl text-blue-900">
              {originalUnmatchedCount}
            </p>
          </div>

          <div className="bg-amber-50 p-3.5 rounded-lg border border-amber-100">
            <p className="text-xs text-amber-800">Số nhóm nghi trùng</p>
            <p className="font-bold text-2xl text-amber-900">
              {duplicateGroups.length}
            </p>
          </div>

          <div className="bg-red-50 p-3.5 rounded-lg border border-red-100">
            <p className="text-xs text-red-700">Đang chọn loại bỏ</p>
            <p className="font-bold text-2xl text-red-800">
              {duplicatesCount}
            </p>
          </div>

          <div className="bg-emerald-50 p-3.5 rounded-lg border border-emerald-100">
            <p className="text-xs text-emerald-700">Câu hỏi giữ lại sau lọc</p>
            <p className="font-bold text-2xl text-emerald-900">{finalCount}</p>
          </div>
        </div>

        <div className="mt-4">
          <div className="bg-gray-200 h-3 w-full rounded-full overflow-hidden">
            <div
              className="bg-blue-600 h-full transition-all"
              style={{
                width: `${
                  originalUnmatchedCount > 0
                    ? (duplicatesCount / originalUnmatchedCount) * 100
                    : 0
                }%`,
              }}
            />
          </div>
          <div className="text-right mt-1 text-xs text-gray-600">
            Đang loại bỏ {duplicatesCount}/{originalUnmatchedCount} câu (
            {originalUnmatchedCount > 0
              ? ((duplicatesCount / originalUnmatchedCount) * 100).toFixed(1)
              : 0}
            %)
          </div>
        </div>
      </div>

      {/* Controls & Filters */}
      <div className="p-4 border rounded-xl bg-white space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-medium text-gray-700">
              Ngưỡng lọc trùng:
            </span>
            <input
              type="range"
              min={70}
              max={100}
              value={duplicateThreshold}
              onChange={(e) => onThresholdChange(parseInt(e.target.value, 10))}
              className="w-40 accent-blue-600"
            />
            <Badge variant="outline" className="font-bold text-blue-700">
              {duplicateThreshold}%
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onRerunDeduplication(duplicateThreshold)}
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Quét lại
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onSelectAllExact}
              disabled={duplicateGroups.length === 0}
            >
              Chọn tất cả trùng y hệt
            </Button>

            {duplicatesCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onClearAllRemoved}
              >
                Bỏ chọn ({duplicatesCount})
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              disabled={exportingExcel || indexedFilteredGroups.length === 0}
            >
              <FileSpreadsheet className="mr-1.5 h-4 w-4" />
              {exportingExcel ? "Đang xuất..." : "Xuất Excel đối chiếu"}
            </Button>
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Tìm kiếm câu hỏi hoặc đáp án..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8 pr-8 h-9"
            />
            {searchTerm && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-1 top-1 h-7 w-7"
                onClick={() => setSearchTerm("")}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>

          <Select
            value={matchFilter}
            onValueChange={(v) => setMatchFilter(v as FilterMatchType)}
          >
            <SelectTrigger className="w-full md:w-52 h-9">
              <SelectValue placeholder="Đối chiếu đáp án" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả loại trùng</SelectItem>
              <SelectItem value="exact">Trùng y hệt</SelectItem>
              <SelectItem value="diff_correct">Lệch đáp án đúng</SelectItem>
              <SelectItem value="diff_answers">Khác đáp án</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* 2-Column A/B Comparison Table */}
      {indexedFilteredGroups.length > 0 ? (
        <div className="border rounded-xl overflow-auto max-h-[68vh] bg-white">
          <table className="w-full border-collapse table-fixed">
            <thead className="sticky top-0 z-10 bg-gray-100 border-b">
              <tr className="text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
                <th className="w-[44%] px-4 py-3 border-r">
                  Cột A — Câu hỏi gốc (giữ lại đối chiếu)
                </th>
                <th className="w-[56%] px-4 py-3">
                  Cột B — Danh sách câu hỏi trùng (tích để loại bỏ)
                </th>
              </tr>
            </thead>
            <tbody>
              {indexedFilteredGroups.map(
                ({ originalGroupIdx, group }, displayIdx) => (
                  <tr
                    key={`${group.originalIndex}-${originalGroupIdx}`}
                    className={`border-b align-top ${
                      displayIdx % 2 === 0 ? "bg-white" : "bg-gray-50/70"
                    }`}
                  >
                    {/* Column A */}
                    <td className="px-4 py-4 border-r">
                      <div className="rounded-lg border bg-white p-3.5 shadow-sm">
                        <div className="flex flex-wrap items-center gap-1.5 mb-2">
                          <Badge className="bg-slate-800 text-white hover:bg-slate-800">
                            #{displayIdx + 1} Gốc (PDF #{group.originalIndex + 1})
                          </Badge>
                        </div>

                        <p className="text-sm font-medium leading-snug break-words text-gray-900">
                          {group.originalQuestion.question}
                        </p>

                        {renderOptionsBlock(group.originalQuestion)}
                      </div>
                    </td>

                    {/* Column B */}
                    <td className="px-4 py-4">
                      <div className="space-y-3">
                        {group.duplicates.map((dup) => {
                          const isRemoved = removedIndices.has(dup.index);
                          return (
                            <div
                              key={dup.index}
                              className={`rounded-lg border p-3.5 transition-colors ${
                                isRemoved
                                  ? "border-red-400 bg-red-50/70"
                                  : "bg-white"
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                <input
                                  type="checkbox"
                                  aria-label={`Chọn loại bỏ câu trùng #${dup.index + 1}`}
                                  checked={isRemoved}
                                  onChange={() => onToggleRemove(dup.index)}
                                  className="mt-1 h-4 w-4 rounded border-gray-300 accent-red-600 cursor-pointer shrink-0"
                                />

                                <div className="flex-1 min-w-0">
                                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <Badge variant="outline" className="text-xs">
                                        PDF #{dup.index + 1}
                                      </Badge>

                                      <Badge className="bg-blue-600 text-white hover:bg-blue-600 text-xs">
                                        Giống {dup.similarityScore}%
                                      </Badge>

                                      {dup.answerMatch === "exact" && (
                                        <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 text-xs">
                                          Trùng y hệt
                                        </Badge>
                                      )}
                                      {dup.answerMatch === "diff_correct" && (
                                        <Badge className="bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-100 text-xs gap-1">
                                          <AlertTriangle className="h-3 w-3" />
                                          Lệch đáp án đúng
                                        </Badge>
                                      )}
                                      {dup.answerMatch === "diff_answers" && (
                                        <Badge className="bg-blue-100 text-blue-800 border border-blue-200 hover:bg-blue-100 text-xs">
                                          Khác đáp án
                                        </Badge>
                                      )}
                                    </div>

                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      className="h-7 px-2 text-xs text-gray-600 hover:text-gray-900"
                                      title="Đổi câu này sang Cột A làm câu gốc giữ lại"
                                      onClick={() =>
                                        onSwapPrimary(
                                          originalGroupIdx,
                                          dup.index,
                                        )
                                      }
                                    >
                                      <ArrowLeftRight className="mr-1 h-3 w-3" />
                                      Đặt làm gốc
                                    </Button>
                                  </div>

                                  <p className="text-sm font-medium leading-snug break-words text-gray-900">
                                    {dup.question.question}
                                  </p>

                                  {renderOptionsBlock(dup.question)}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center p-8 bg-gray-50 border border-gray-200 rounded-xl text-center">
          <CheckCircle2 className="h-10 w-10 text-emerald-500 mb-2" />
          <p className="text-sm font-medium text-gray-700">
            {duplicateGroups.length === 0
              ? "Không tìm thấy câu hỏi trùng lặp nào ở ngưỡng hiện tại."
              : "Không có nhóm trùng lặp nào khớp với bộ lọc hiện tại."}
          </p>
        </div>
      )}

      {/* Export Word Buttons */}
      <div className="flex flex-wrap justify-center gap-3 pt-2">
        <Button
          id="export-deduplicated-btn"
          variant="default"
          className="bg-emerald-600 hover:bg-emerald-700"
          onClick={onExportDeduplicated}
          disabled={finalCount === 0}
        >
          Xuất {finalCount} câu hỏi đã lọc trùng (Word)
        </Button>

        <Button
          id="export-detailed-report-btn"
          variant="outline"
          onClick={onExportDetailedReport}
          disabled={duplicateGroups.length === 0}
        >
          Xuất báo cáo chi tiết (Word)
        </Button>
      </div>
    </div>
  );
};

export default DeduplicationResults;
