"use client";

import React, { useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { fetchApi } from "@/lib/api";
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  FileSpreadsheet,
  ImageIcon,
  Search,
  Trash2,
  X,
} from "lucide-react";

export interface DuplicateAnswerItem {
  _id: string;
  text: string;
  isCorrect: boolean;
  order: number;
}

export interface DuplicateQuestionItem {
  _id: string;
  examId: string;
  examName: string;
  text: string;
  image?: string;
  answers: DuplicateAnswerItem[];
  difficulty: "easy" | "medium" | "hard";
  createdAt: string;
  updatedAt: string;
}

type MatchKind = "exact" | "diff_correct" | "diff_answers";
type MatchFilter = "all" | MatchKind;
type ScopeFilter = "all" | "same_exam" | "cross_exam";

interface DuplicateEntry {
  question: DuplicateQuestionItem;
  matchKind: MatchKind;
  sameExam: boolean;
}

interface DuplicateGroup {
  key: string;
  primary: DuplicateQuestionItem;
  duplicates: DuplicateEntry[];
}

interface DuplicateQuestionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  questions: DuplicateQuestionItem[];
  productName?: string;
  getDifficultyText: (difficulty: string) => string;
  onImagePreview: (url: string) => void;
  onQuestionsDeleted: (deletedIds: string[]) => Promise<void> | void;
}

const ANSWER_LABELS = ["A", "B", "C", "D", "E", "F"];

function normalizeQuestionText(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/^(câu\s*\d+\s*[:.)\-]\s*|\d+\s*[:.)\-]\s*)/i, "")
    .replace(/\s+/g, " ")
    .replace(/[?:.\s]+$/, "");
}

function normalizeAnswerText(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/^[a-f]\s*[.):]\s*/i, "")
    .replace(/\s+/g, " ");
}

function stripAnswerPrefix(text: string): string {
  return text.trim().replace(/^[A-F]\.\s*/i, "");
}

function getSortedAnswers(answers: DuplicateAnswerItem[]): DuplicateAnswerItem[] {
  return [...answers].sort((a, b) => a.order - b.order);
}

function compareWithPrimary(
  primary: DuplicateQuestionItem,
  dup: DuplicateQuestionItem,
): MatchKind {
  const primaryAnswers = getSortedAnswers(primary.answers).map((a) => ({
    text: normalizeAnswerText(a.text),
    isCorrect: a.isCorrect,
  }));
  const dupAnswers = getSortedAnswers(dup.answers).map((a) => ({
    text: normalizeAnswerText(a.text),
    isCorrect: a.isCorrect,
  }));

  const primarySet = primaryAnswers.map((a) => a.text).sort().join("||");
  const dupSet = dupAnswers.map((a) => a.text).sort().join("||");

  const primaryCorrect = primaryAnswers
    .filter((a) => a.isCorrect)
    .map((a) => a.text)
    .sort()
    .join("||");
  const dupCorrect = dupAnswers
    .filter((a) => a.isCorrect)
    .map((a) => a.text)
    .sort()
    .join("||");

  if (primaryCorrect !== dupCorrect) {
    return "diff_correct";
  }

  const sameImage = Boolean(primary.image) === Boolean(dup.image);
  if (primarySet === dupSet && sameImage) {
    return "exact";
  }

  return "diff_answers";
}

function getMatchLabel(kind: MatchKind): string {
  switch (kind) {
    case "exact":
      return "Trùng y hệt";
    case "diff_correct":
      return "Lệch đáp án đúng";
    case "diff_answers":
      return "Khác đáp án";
  }
}

function renderAnswerList(answers: DuplicateAnswerItem[]) {
  const sorted = getSortedAnswers(answers);
  return (
    <div className="mt-2 space-y-1">
      {sorted.map((ans, idx) => {
        const label = ANSWER_LABELS[idx] || `${idx + 1}`;
        const content = stripAnswerPrefix(ans.text);
        return (
          <div
            key={ans._id || `${label}-${idx}`}
            className={`flex items-start gap-1.5 rounded px-2 py-1 text-xs leading-relaxed ${
              ans.isCorrect
                ? "bg-emerald-50 text-emerald-900 border border-emerald-200 font-medium"
                : "bg-muted/30 text-foreground/90 border border-transparent"
            }`}
          >
            <span className="font-semibold shrink-0">{label}.</span>
            <span className="flex-1 break-words">{content}</span>
            {ans.isCorrect && (
              <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
            )}
          </div>
        );
      })}
    </div>
  );
}

export function DuplicateQuestionsDialog({
  open,
  onOpenChange,
  questions,
  productName,
  getDifficultyText,
  onImagePreview,
  onQuestionsDeleted,
}: DuplicateQuestionsDialogProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [matchFilter, setMatchFilter] = useState<MatchFilter>("all");
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [primaryOverrides, setPrimaryOverrides] = useState<
    Record<string, string>
  >({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const { toast } = useToast();

  // Gom nhóm các câu hỏi có nội dung trùng nhau
  const allGroups = useMemo<DuplicateGroup[]>(() => {
    const map = new Map<string, DuplicateQuestionItem[]>();
    for (const q of questions) {
      const key = normalizeQuestionText(q.text);
      if (!key) continue;
      const list = map.get(key);
      if (list) {
        list.push(q);
      } else {
        map.set(key, [q]);
      }
    }

    const groups: DuplicateGroup[] = [];
    map.forEach((items, key) => {
      if (items.length < 2) return;

      const sorted = [...items].sort((a, b) => {
        const imgDiff = Number(Boolean(b.image)) - Number(Boolean(a.image));
        if (imgDiff !== 0) return imgDiff;
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      });

      const overrideId = primaryOverrides[key];
      const primary =
        (overrideId ? sorted.find((item) => item._id === overrideId) : null) ||
        sorted[0];

      const duplicates: DuplicateEntry[] = sorted
        .filter((item) => item._id !== primary._id)
        .map((dup) => ({
          question: dup,
          matchKind: compareWithPrimary(primary, dup),
          sameExam: dup.examId === primary.examId,
        }));

      if (duplicates.length > 0) {
        groups.push({ key, primary, duplicates });
      }
    });

    return groups;
  }, [questions, primaryOverrides]);

  // Lọc theo từ khóa, loại trùng và phạm vi đề
  const filteredGroups = useMemo<DuplicateGroup[]>(() => {
    const query = searchTerm.trim().toLowerCase();

    return allGroups
      .map((group) => {
        const filteredDups = group.duplicates.filter((entry) => {
          if (matchFilter !== "all" && entry.matchKind !== matchFilter) {
            return false;
          }
          if (scopeFilter === "same_exam" && !entry.sameExam) {
            return false;
          }
          if (scopeFilter === "cross_exam" && entry.sameExam) {
            return false;
          }
          return true;
        });

        if (filteredDups.length === 0) return null;

        if (query) {
          const allInGroup = [
            group.primary,
            ...filteredDups.map((d) => d.question),
          ];
          const matchesQuery = allInGroup.some(
            (q) =>
              q.text.toLowerCase().includes(query) ||
              q.examName.toLowerCase().includes(query) ||
              q.answers.some((a) => a.text.toLowerCase().includes(query)),
          );
          if (!matchesQuery) return null;
        }

        return {
          ...group,
          duplicates: filteredDups,
        };
      })
      .filter((g): g is DuplicateGroup => g !== null);
  }, [allGroups, matchFilter, scopeFilter, searchTerm]);

  const totalDuplicateCount = useMemo(
    () =>
      filteredGroups.reduce((sum, group) => sum + group.duplicates.length, 0),
    [filteredGroups],
  );

  const toggleSelect = (questionId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(questionId)) {
        next.delete(questionId);
      } else {
        next.add(questionId);
      }
      return next;
    });
  };

  const handleSetPrimary = (groupKey: string, newPrimaryId: string) => {
    setPrimaryOverrides((prev) => ({ ...prev, [groupKey]: newPrimaryId }));
    // Đảm bảo câu vừa chọn làm gốc không nằm trong danh sách chờ xóa
    setSelectedIds((prev) => {
      if (!prev.has(newPrimaryId)) return prev;
      const next = new Set(prev);
      next.delete(newPrimaryId);
      return next;
    });
  };

  const handleDeleteSelected = async () => {
    const idsToDelete = Array.from(selectedIds);
    if (idsToDelete.length === 0) return;

    try {
      setDeleting(true);
      const response = await fetchApi("/questions/bulk", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionIds: idsToDelete }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => null);
        throw new Error(errData?.message || "Không thể xóa các câu hỏi đã chọn");
      }

      const deletedSet = new Set(idsToDelete);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        deletedSet.forEach((id) => next.delete(id));
        return next;
      });
      setConfirmOpen(false);

      await onQuestionsDeleted(idsToDelete);

      toast({
        title: "Thành công",
        description: `Đã xóa ${idsToDelete.length} câu hỏi trùng.`,
      });
    } catch (error) {
      toast({
        title: "Lỗi",
        description:
          error instanceof Error
            ? error.message
            : "Không thể xóa các câu hỏi đã chọn.",
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleExportExcel = async () => {
    if (filteredGroups.length === 0) {
      toast({
        title: "Thông báo",
        description: "Không có câu hỏi trùng nào để xuất.",
      });
      return;
    }

    try {
      setExporting(true);
      const ExcelJS = (await import("exceljs")).default;
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet("Câu hỏi trùng");

      sheet.columns = [
        { header: "Nhóm", key: "group", width: 10 },
        { header: "Vai trò", key: "role", width: 14 },
        { header: "Đối chiếu", key: "compare", width: 18 },
        { header: "Tên đề", key: "exam", width: 26 },
        { header: "Câu hỏi", key: "text", width: 55 },
        { header: "Đáp án A", key: "a", width: 28 },
        { header: "Đáp án B", key: "b", width: 28 },
        { header: "Đáp án C", key: "c", width: 28 },
        { header: "Đáp án D", key: "d", width: 28 },
        { header: "Đáp án đúng", key: "correct", width: 14 },
        { header: "Độ khó", key: "difficulty", width: 12 },
        { header: "Hình ảnh", key: "image", width: 26 },
        { header: "ID câu hỏi", key: "id", width: 26 },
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

      const addQuestionRow = (
        groupIndex: number,
        role: string,
        compare: string,
        q: DuplicateQuestionItem,
        highlightDiffCorrect: boolean,
      ) => {
        const sorted = getSortedAnswers(q.answers);
        const correctLabels = sorted
          .map((a, i) => (a.isCorrect ? ANSWER_LABELS[i] || `${i + 1}` : null))
          .filter(Boolean)
          .join(", ");

        const row = sheet.addRow({
          group: `#${groupIndex + 1}`,
          role,
          compare,
          exam: q.examName,
          text: q.text.trim(),
          a: sorted[0] ? stripAnswerPrefix(sorted[0].text) : "",
          b: sorted[1] ? stripAnswerPrefix(sorted[1].text) : "",
          c: sorted[2] ? stripAnswerPrefix(sorted[2].text) : "",
          d: sorted[3] ? stripAnswerPrefix(sorted[3].text) : "",
          correct: correctLabels,
          difficulty: getDifficultyText(q.difficulty),
          image: q.image || "",
          id: q._id,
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
          row.getCell(3).fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFFFF2CC" },
          };
          row.getCell(3).font = { bold: true, color: { argb: "FF9C6500" } };
        }

        if (role === "Câu gốc (A)") {
          row.getCell(2).font = { bold: true };
        }

        [1, 2, 10, 11].forEach((c) => {
          row.getCell(c).alignment = {
            vertical: "top",
            horizontal: "center",
            wrapText: true,
          };
        });
      };

      filteredGroups.forEach((group, groupIndex) => {
        addQuestionRow(
          groupIndex,
          "Câu gốc (A)",
          "Gốc đối chiếu",
          group.primary,
          false,
        );
        group.duplicates.forEach((entry) => {
          addQuestionRow(
            groupIndex,
            "Câu trùng (B)",
            getMatchLabel(entry.matchKind),
            entry.question,
            entry.matchKind === "diff_correct",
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
      const safeName = (productName || "de-cuong")
        .replace(/[\\/:*?"<>|]/g, "-")
        .trim();
      link.href = url;
      link.download = `Trung-lap-${safeName}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast({
        title: "Thành công",
        description: `Đã xuất ${filteredGroups.length} nhóm câu hỏi trùng ra Excel.`,
      });
    } catch (error) {
      console.error("Lỗi khi xuất Excel trùng lặp:", error);
      toast({
        title: "Lỗi",
        description: "Không thể xuất file Excel. Vui lòng thử lại.",
        variant: "destructive",
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-[95vw] w-[1400px] h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
          {/* Header */}
          <DialogHeader className="px-6 py-4 border-b shrink-0">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pr-6">
              <div>
                <DialogTitle className="text-xl font-bold">
                  Lọc câu hỏi trùng lặp
                  {productName ? ` - ${productName}` : ""}
                </DialogTitle>
                <p className="text-sm text-muted-foreground mt-1">
                  Tìm thấy{" "}
                  <span className="font-semibold text-foreground">
                    {filteredGroups.length}
                  </span>{" "}
                  nhóm trùng ({totalDuplicateCount} câu ở Cột B). Đang chọn xóa:{" "}
                  <span className="font-semibold text-destructive">
                    {selectedIds.size}
                  </span>{" "}
                  câu.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportExcel}
                  disabled={exporting || filteredGroups.length === 0}
                >
                  <FileSpreadsheet className="mr-2 h-4 w-4" />
                  {exporting ? "Đang xuất..." : "Xuất Excel"}
                </Button>

                {selectedIds.size > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedIds(new Set())}
                  >
                    Bỏ chọn ({selectedIds.size})
                  </Button>
                )}

                <Button
                  variant="destructive"
                  size="sm"
                  disabled={selectedIds.size === 0 || deleting}
                  onClick={() => setConfirmOpen(true)}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Xóa đã chọn ({selectedIds.size})
                </Button>
              </div>
            </div>

            {/* Filters */}
            <div className="flex flex-col md:flex-row gap-2 pt-3">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Tìm kiếm câu hỏi, đáp án hoặc tên đề..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 pr-8 h-9"
                />
                {searchTerm && (
                  <Button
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
                onValueChange={(v) => setMatchFilter(v as MatchFilter)}
              >
                <SelectTrigger className="w-full md:w-52 h-9">
                  <SelectValue placeholder="Loại trùng" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả loại trùng</SelectItem>
                  <SelectItem value="exact">Trùng y hệt</SelectItem>
                  <SelectItem value="diff_correct">Lệch đáp án đúng</SelectItem>
                  <SelectItem value="diff_answers">Khác đáp án / ảnh</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={scopeFilter}
                onValueChange={(v) => setScopeFilter(v as ScopeFilter)}
              >
                <SelectTrigger className="w-full md:w-52 h-9">
                  <SelectValue placeholder="Phạm vi đề" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả phạm vi</SelectItem>
                  <SelectItem value="same_exam">Trùng trong cùng 1 đề</SelectItem>
                  <SelectItem value="cross_exam">
                    Trùng giữa các đề khác nhau
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </DialogHeader>

          {/* Table Body */}
          <div className="flex-1 overflow-auto">
            {filteredGroups.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center p-8 text-muted-foreground">
                <CheckCircle2 className="h-12 w-12 text-emerald-500 mb-3" />
                <p className="text-base font-medium text-foreground">
                  {allGroups.length === 0
                    ? "Không phát hiện câu hỏi trùng lặp nào"
                    : "Không có nhóm trùng nào khớp với bộ lọc hiện tại"}
                </p>
              </div>
            ) : (
              <table className="w-full border-collapse table-fixed">
                <thead className="sticky top-0 z-10 bg-muted border-b">
                  <tr className="text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <th className="w-[44%] px-4 py-3 border-r">
                      Cột A — Câu hỏi gốc (giữ lại đối chiếu)
                    </th>
                    <th className="w-[56%] px-4 py-3">
                      Cột B — Danh sách câu hỏi trùng (tích để xóa thủ công)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredGroups.map((group, index) => (
                    <tr
                      key={group.key}
                      className={`border-b align-top ${
                        index % 2 === 0 ? "bg-white" : "bg-muted/20"
                      }`}
                    >
                      {/* Column A: Primary Question */}
                      <td className="px-4 py-4 border-r">
                        <div className="rounded-lg border bg-background p-3.5 shadow-sm">
                          <div className="flex flex-wrap items-center gap-1.5 mb-2">
                            <Badge className="bg-slate-800 text-white hover:bg-slate-800">
                              #{index + 1} Gốc
                            </Badge>
                            <Badge variant="outline">
                              {group.primary.examName}
                            </Badge>
                            <Badge variant="secondary" className="text-xs">
                              {getDifficultyText(group.primary.difficulty)}
                            </Badge>
                            {group.primary.image && (
                              <Badge
                                variant="outline"
                                className="text-xs gap-1 text-blue-600 border-blue-200 bg-blue-50 cursor-pointer hover:bg-blue-100"
                                onClick={() =>
                                  onImagePreview(group.primary.image!)
                                }
                              >
                                <ImageIcon className="h-3 w-3" />
                                Xem ảnh
                              </Badge>
                            )}
                          </div>

                          <p className="text-sm font-medium leading-snug break-words">
                            {group.primary.text}
                          </p>

                          {renderAnswerList(group.primary.answers)}
                        </div>
                      </td>

                      {/* Column B: Duplicate Questions */}
                      <td className="px-4 py-4">
                        <div className="space-y-3">
                          {group.duplicates.map(({ question: dup, matchKind, sameExam }) => {
                            const isSelected = selectedIds.has(dup._id);
                            return (
                              <div
                                key={dup._id}
                                className={`rounded-lg border p-3.5 transition-colors ${
                                  isSelected
                                    ? "border-red-400 bg-red-50/70"
                                    : "bg-background"
                                }`}
                              >
                                <div className="flex items-start gap-3">
                                  <input
                                    type="checkbox"
                                    aria-label={`Chọn xóa câu hỏi ở đề ${dup.examName}`}
                                    checked={isSelected}
                                    onChange={() => toggleSelect(dup._id)}
                                    className="mt-1 h-4 w-4 rounded border-gray-300 accent-red-600 cursor-pointer shrink-0"
                                  />

                                  <div className="flex-1 min-w-0">
                                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <Badge variant="outline">
                                          {dup.examName}
                                        </Badge>

                                        {sameExam && (
                                          <Badge
                                            variant="secondary"
                                            className="text-xs"
                                          >
                                            Cùng đề
                                          </Badge>
                                        )}

                                        {matchKind === "exact" && (
                                          <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 text-xs">
                                            Trùng y hệt
                                          </Badge>
                                        )}
                                        {matchKind === "diff_correct" && (
                                          <Badge className="bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-100 text-xs gap-1">
                                            <AlertTriangle className="h-3 w-3" />
                                            Lệch đáp án đúng
                                          </Badge>
                                        )}
                                        {matchKind === "diff_answers" && (
                                          <Badge className="bg-blue-100 text-blue-800 border border-blue-200 hover:bg-blue-100 text-xs">
                                            Khác đáp án
                                          </Badge>
                                        )}

                                        <Badge
                                          variant="secondary"
                                          className="text-xs"
                                        >
                                          {getDifficultyText(dup.difficulty)}
                                        </Badge>

                                        {dup.image && (
                                          <Badge
                                            variant="outline"
                                            className="text-xs gap-1 text-blue-600 border-blue-200 bg-blue-50 cursor-pointer hover:bg-blue-100"
                                            onClick={() =>
                                              onImagePreview(dup.image!)
                                            }
                                          >
                                            <ImageIcon className="h-3 w-3" />
                                            Xem ảnh
                                          </Badge>
                                        )}
                                      </div>

                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                                        title="Đổi câu này sang Cột A làm câu gốc giữ lại"
                                        onClick={() =>
                                          handleSetPrimary(group.key, dup._id)
                                        }
                                      >
                                        <ArrowLeftRight className="mr-1 h-3 w-3" />
                                        Đặt làm gốc
                                      </Button>
                                    </div>

                                    <p className="text-sm font-medium leading-snug break-words">
                                      {dup.text}
                                    </p>

                                    {renderAnswerList(dup.answers)}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirm Bulk Delete */}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Xác nhận xóa {selectedIds.size} câu hỏi trùng?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Hành động này không thể hoàn tác. Toàn bộ {selectedIds.size} câu
              hỏi đã tích ở Cột B sẽ bị xóa vĩnh viễn khỏi các đề thi tương
              ứng.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Hủy</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDeleteSelected();
              }}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? "Đang xóa..." : `Xóa ${selectedIds.size} câu`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
