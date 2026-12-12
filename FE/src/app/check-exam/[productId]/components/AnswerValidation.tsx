"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";

interface AnswerValidationProps {
  questions: string[];
  layout?: "banner" | "sidebar";
}

interface InvalidQuestion {
  index: number; // 0-based
  displayIndex: number; // 1-based
  answerCount: number;
  type: "not_separated" | "wrong_count";
  preview: string;
}

/**
 * Component hiển thị kết quả kiểm tra đáp án ở Step 2:
 * - layout="banner": hiển thị thông báo xanh inline khi 100% câu hỏi đã hợp lệ
 * - layout="sidebar": hiển thị bảng câu lỗi sticky bên phải card chính (desktop) hoặc nút nổi góc dưới (mobile)
 */
const AnswerValidation: React.FC<AnswerValidationProps> = ({
  questions,
  layout = "sidebar",
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeQuestionIndex, setActiveQuestionIndex] = useState<number | null>(
    null,
  );

  const { invalidQuestions, validCount } = useMemo(() => {
    const invalid: InvalidQuestion[] = [];

    questions.forEach((q, idx) => {
      const parts = q
        .replace(/#{2,}/g, "#")
        .split("#")
        .map((p) => p.trim())
        .filter((p) => p);

      const answerCount = parts.length - 1;

      if (answerCount !== 4) {
        const firstPart = parts[0] || q;
        const cleanFirst = firstPart.replace(/^(câu\s*\d+\s*[:.)\-]\s*|\d+\s*[:.)\-]\s*)/i, "").trim();
        const preview =
          cleanFirst.length > 52
            ? cleanFirst.substring(0, 52).trim() + "..."
            : cleanFirst;

        invalid.push({
          index: idx,
          displayIndex: idx + 1,
          answerCount,
          type: answerCount === 0 ? "not_separated" : "wrong_count",
          preview,
        });
      }
    });

    return {
      invalidQuestions: invalid,
      validCount: questions.length - invalid.length,
    };
  }, [questions]);

  const scrollToQuestion = (index: number) => {
    setActiveQuestionIndex(index);
    const element = document.getElementById(`question-row-${index}`);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "center" });
      element.classList.add("ring-2", "ring-blue-500", "ring-offset-2");
      setTimeout(() => {
        element.classList.remove("ring-2", "ring-blue-500", "ring-offset-2");
      }, 2000);
    }
  };

  const activePosition = invalidQuestions.findIndex(
    (q) => q.index === activeQuestionIndex,
  );

  const stepInvalidQuestion = (direction: -1 | 1) => {
    if (invalidQuestions.length === 0) return;
    let nextPos: number;
    if (activePosition === -1) {
      nextPos = direction === 1 ? 0 : invalidQuestions.length - 1;
    } else {
      nextPos =
        (activePosition + direction + invalidQuestions.length) %
        invalidQuestions.length;
    }
    scrollToQuestion(invalidQuestions[nextPos].index);
  };

  if (questions.length === 0) return null;

  const hasSeparated = questions.some((q) => q.includes("#"));
  if (!hasSeparated) return null;

  // Chế độ banner inline: chỉ hiện khi tất cả câu đã hợp lệ
  if (layout === "banner") {
    if (invalidQuestions.length > 0) return null;
    return (
      <div className="mt-4 p-4 bg-emerald-50 border border-emerald-200 rounded-xl">
        <div className="flex items-center gap-2.5">
          <CheckCircle className="h-5 w-5 text-emerald-600 shrink-0" />
          <p className="text-emerald-900 text-sm font-medium">
            Tất cả {questions.length} câu hỏi đều có đúng 4 đáp án. Sẵn sàng
            chuyển sang bước 3.
          </p>
        </div>
      </div>
    );
  }

  // Chế độ sidebar: chỉ hiện khi có ít nhất 1 câu lỗi
  if (invalidQuestions.length === 0) return null;

  const validPercentage =
    questions.length > 0 ? Math.round((validCount / questions.length) * 100) : 0;

  const panelInner = (onCollapseOrClose: () => void, isMobile = false) => (
    <>
      {/* Header */}
      <div className="shrink-0 px-4 py-3.5 border-b border-gray-100 bg-gradient-to-r from-red-50/90 to-white">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-red-100 text-red-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-gray-900 leading-tight">
                Cần sửa {invalidQuestions.length} câu
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                {validCount}/{questions.length} câu hợp lệ ({validPercentage}%)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCollapseOrClose}
            className="text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg p-1.5 transition-colors shrink-0"
            title={isMobile ? "Đóng" : "Thu gọn"}
            aria-label={isMobile ? "Đóng danh sách lỗi" : "Thu gọn danh sách lỗi"}
          >
            {isMobile ? (
              <X className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Progress Bar */}
        <div className="mt-2.5 h-1.5 w-full bg-gray-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-500 rounded-full transition-all duration-300"
            style={{ width: `${validPercentage}%` }}
          />
        </div>
      </div>

      {/* Navigation */}
      <div className="shrink-0 flex items-center gap-1.5 px-3 py-2 border-b border-gray-100 bg-gray-50/70">
        <button
          type="button"
          onClick={() => stepInvalidQuestion(-1)}
          className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-gray-700 bg-white hover:bg-gray-100 border border-gray-200 rounded-lg shadow-2xs transition-colors"
        >
          <ChevronUp className="h-3.5 w-3.5" />
          Trước
        </button>
        <span className="px-2 text-[11px] font-semibold text-gray-500 tabular-nums">
          {activePosition >= 0 ? activePosition + 1 : 0}/{invalidQuestions.length}
        </span>
        <button
          type="button"
          onClick={() => stepInvalidQuestion(1)}
          className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-gray-700 bg-white hover:bg-gray-100 border border-gray-200 rounded-lg shadow-2xs transition-colors"
        >
          Tiếp
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* List */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1.5">
        {invalidQuestions.map((q) => {
          const isActive = activeQuestionIndex === q.index;
          const isUnseparated = q.type === "not_separated";
          return (
            <button
              key={q.index}
              type="button"
              onClick={() => {
                scrollToQuestion(q.index);
                if (isMobile) setMobileOpen(false);
              }}
              className={`w-full text-left p-2.5 rounded-xl border transition-all group ${
                isActive
                  ? "bg-red-50/90 border-red-300 shadow-xs"
                  : "bg-white border-gray-100 hover:border-red-200 hover:bg-red-50/40"
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold ${
                      isActive
                        ? "bg-red-600 text-white"
                        : "bg-gray-100 text-gray-800 group-hover:bg-red-100 group-hover:text-red-800"
                    }`}
                  >
                    Câu {q.displayIndex}
                  </span>
                  <span
                    className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium ${
                      isUnseparated
                        ? "bg-amber-100 text-amber-800"
                        : "bg-red-100 text-red-700"
                    }`}
                  >
                    {isUnseparated ? "Chưa tách #" : `${q.answerCount} đáp án`}
                  </span>
                </div>
                <ArrowRight
                  className={`h-3.5 w-3.5 transition-all shrink-0 ${
                    isActive
                      ? "text-red-600 translate-x-0.5"
                      : "text-gray-300 group-hover:text-red-500 group-hover:translate-x-0.5"
                  }`}
                />
              </div>
              <p className="text-xs text-gray-600 truncate leading-relaxed">
                {q.preview}
              </p>
            </button>
          );
        })}
      </div>
    </>
  );

  return (
    <>
      {/* Desktop: Sidebar sticky nằm cạnh phải card chính, không che nội dung */}
      {isCollapsed ? (
        <div className="hidden xl:block xl:sticky xl:top-6 shrink-0">
          <button
            type="button"
            onClick={() => setIsCollapsed(false)}
            className="flex items-center gap-2 px-3.5 py-2.5 bg-white hover:bg-red-50 text-red-700 text-xs font-bold rounded-2xl shadow-lg border border-red-200 transition-colors"
            title="Mở bảng câu hỏi lỗi"
          >
            <ChevronLeft className="h-4 w-4 shrink-0" />
            <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
            <span>{invalidQuestions.length} lỗi</span>
          </button>
        </div>
      ) : (
        <aside
          aria-label="Danh sách câu hỏi lỗi"
          className="hidden xl:flex xl:flex-col xl:sticky xl:top-6 xl:w-80 shrink-0 max-h-[calc(100vh-3rem)] bg-white rounded-2xl shadow-lg border border-gray-200 overflow-hidden"
        >
          {panelInner(() => setIsCollapsed(true), false)}
        </aside>
      )}

      {/* Tablet/Mobile (< xl): Nút nổi gọn ở góc dưới phải, bấm mới mở danh sách */}
      <div className="xl:hidden fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2">
        {mobileOpen && (
          <div className="w-80 max-w-[calc(100vw-2.5rem)] max-h-[65vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden">
            {panelInner(() => setMobileOpen(false), true)}
          </div>
        )}

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-full shadow-lg border border-red-400 transition-colors"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{invalidQuestions.length} câu lỗi</span>
          {mobileOpen ? (
            <ChevronDown className="h-4 w-4 shrink-0" />
          ) : (
            <ChevronUp className="h-4 w-4 shrink-0" />
          )}
        </button>
      </div>
    </>
  );
};

export default AnswerValidation;
