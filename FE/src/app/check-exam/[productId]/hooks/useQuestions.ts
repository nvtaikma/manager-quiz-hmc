import { useState, useCallback } from "react";
import { fetchApi } from "@/lib/api";

export interface Question {
  _id: string;
  text: string;
  answers: Array<{
    text: string;
    isCorrect: boolean;
    order?: number;
  }>;
  examName?: string;
}

export interface QuestionData {
  question: string;
  options: Record<string, string>;
  correct_answer: string | null;
  examName?: string;
}

const ANSWER_KEYS = ["A", "B", "C", "D", "E", "F"];

export const useQuestions = (productId: string) => {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [apiJsonData, setApiJsonData] = useState<QuestionData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Hàm lấy tất cả câu hỏi từ các đề thi
  const fetchAllQuestions = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetchApi(`/products/${productId}/exams?limit=0`);

      if (!response.ok) {
        throw new Error(
          `Không thể tải danh sách đề thi. Mã lỗi: ${response.status}`
        );
      }

      const examData = await response.json();
      const examList = examData.data.data || [];

      if (examList.length === 0) {
        setQuestions([]);
        setApiJsonData([]);
        return;
      }

      // Lấy tất cả câu hỏi từ các đề thi
      const allQuestions: Question[] = [];
      for (const exam of examList) {
        try {
          const questionResponse = await fetchApi(`/exams/${exam._id}/questions`);
          if (questionResponse.ok) {
            const questionData = await questionResponse.json();
            const examQuestions = (questionData.data.data || []).map(
              (q: Omit<Question, "examName">) => ({
                ...q,
                examName: exam.name,
              })
            );
            allQuestions.push(...examQuestions);
          }
        } catch (err) {
          console.error(`Lỗi khi tải câu hỏi cho đề thi ${exam.name}:`, err);
        }
      }

      setQuestions(allQuestions);

      // Chuyển đổi định dạng câu hỏi để sử dụng trong so sánh
      const apiData: QuestionData[] = allQuestions.map((item) => {
        const sortedAnswers = [...(item.answers || [])].sort(
          (a, b) => (a.order ?? 0) - (b.order ?? 0)
        );
        const options: Record<string, string> = {};
        let correctAnswer: string | null = null;

        sortedAnswers.forEach((ans, idx) => {
          const letter = ANSWER_KEYS[idx] || String(idx + 1);
          const cleanText = String(ans.text || "")
            .trim()
            .replace(/^[A-F]\s*[.):]\s*/i, "");
          options[letter] = cleanText;
          if (ans.isCorrect && correctAnswer === null) {
            correctAnswer = letter;
          }
        });

        return {
          question: item.text
            .replace(/^(câu\s*(hỏi)?\s*\d+\s*[:.)\-]\s*|\d+\.\s*)/i, "")
            .trim(),
          options,
          correct_answer: correctAnswer,
          examName: item.examName,
        };
      });

      setApiJsonData(apiData);
    } catch (err) {
      console.error("Lỗi khi tải câu hỏi:", err);
      setError(
        err instanceof Error ? err.message : "Có lỗi xảy ra khi tải câu hỏi"
      );
    } finally {
      setLoading(false);
    }
  }, [productId]);

  return {
    questions,
    apiJsonData,
    loading,
    error,
    fetchAllQuestions,
  };
};

export default useQuestions;
