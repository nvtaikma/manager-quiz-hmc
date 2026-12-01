"use client";

import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { addDays, format } from "date-fns";
import { vi } from "date-fns/locale";
import {
  Plus,
  Trash2,
  SearchIcon,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Clock,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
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
import { CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { fetchApi } from "@/lib/api";

interface Student {
  _id: string;
  email: string;
  productId: string;
  status?: "completed" | "pending" | "expired" | "vip" | string;
  createdAt?: string;
}

interface PaginationData {
  total: number;
  page: number;
  totalPages: number;
}

interface StudentSearchResponse {
  students: Student[];
  pagination: PaginationData;
}

const formSchema = z.object({
  email: z.string().email("Email không hợp lệ").min(1, "Email là bắt buộc"),
});

const ITEMS_PER_PAGE = 5; // Số items trên mỗi trang
const DEFAULT_LIFESPAN_DAYS = 180;
const ADD_QUICK_DAYS = [7, 15, 30, 90, 180];
const EXTEND_QUICK_DAYS = [7, 30, 90, 180];

function getExpiryDate(createdAt?: string): Date | null {
  if (!createdAt) return null;
  const parsed = new Date(createdAt);
  if (isNaN(parsed.getTime())) return null;
  return addDays(parsed, DEFAULT_LIFESPAN_DAYS);
}

function getRemainingDays(expiryDate: Date): number {
  return Math.ceil((expiryDate.getTime() - Date.now()) / (24 * 60 * 60 * 1000));
}

const StudentManager = ({ productId }: { productId: string }) => {
  const [students, setStudents] = useState<Student[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [addExpiryDate, setAddExpiryDate] = useState<Date>(() =>
    addDays(new Date(), DEFAULT_LIFESPAN_DAYS)
  );
  const [addCalendarMonth, setAddCalendarMonth] = useState<Date>(() =>
    addDays(new Date(), DEFAULT_LIFESPAN_DAYS)
  );
  const [showAddCalendar, setShowAddCalendar] = useState(false);
  const [extendingStudent, setExtendingStudent] = useState<Student | null>(
    null
  );
  const [extendDate, setExtendDate] = useState<Date | undefined>(undefined);
  const [extendMonth, setExtendMonth] = useState<Date>(() => new Date());
  const [showExtendCalendar, setShowExtendCalendar] = useState(false);
  const [isExtending, setIsExtending] = useState(false);
  const [deletingStudent, setDeletingStudent] = useState<Student | null>(null);

  const [studentCount, setStudentCount] = useState<number | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [, setTotalStudents] = useState(0); // Tổng số sinh viên
  const [pagination, setPagination] = useState<PaginationData>({
    total: 0,
    page: 1,
    totalPages: 1,
  });
  const { toast } = useToast();
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: "",
    },
  });

  useEffect(() => {
    if (isSearching && searchTerm) {
      fetchSearchStudents(searchTerm, 1);
    } else {
      fetchStudents();
      fetchStudentCount();
    }
  }, [productId]);

  useEffect(() => {
    if (isSearching && searchTerm) {
      // Khi search, fetch search results với trang hiện tại
      fetchSearchStudents(searchTerm, currentPage);
    } else if (!isSearching && currentPage > 1) {
      // Khi normal mode và currentPage > 1, fetch students từ trang đó
      fetchStudents(currentPage);
    }
  }, [currentPage]);

  const fetchStudentCount = async () => {
    try {
      const response = await fetchApi(`/students/count/${productId}`
      );
      if (!response.ok) throw new Error("Failed to fetch student count");
      const data = await response.json();
      setStudentCount(data?.data || 0);
    } catch (error) {
      console.error("Error fetching student count:", error);
    }
  };

  const fetchSearchStudents = async (keyword: string, page: number = 1) => {
    try {
      setIsLoading(true);
      const response = await fetchApi(`/students/search/${productId}?keyword=${encodeURIComponent(
        keyword
      )}&page=${page}`
      );
      if (!response.ok) throw new Error("Failed to search students");
      const data = await response.json();
      const responseData = data?.data as StudentSearchResponse;
      setStudents(responseData?.students || []);
      setPagination(
        responseData?.pagination || { total: 0, page: 1, totalPages: 1 }
      );
    } catch (error) {
      console.error("Error searching students:", error);
      toast({
        title: "Lỗi",
        description: "Không thể tìm kiếm sinh viên",
        variant: "destructive",
      });
      setStudents([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSearch = (value: string) => {
    setSearchTerm(value);
    setCurrentPage(1);

    if (value.trim()) {
      setIsSearching(true);
      fetchSearchStudents(value, 1);
    } else {
      setIsSearching(false);
      fetchStudents();
      fetchStudentCount();
    }
  };

  // const fetchStudents = async () => {
  //   try {
  //     const response = await fetch(
  //       `${process.env.NEXT_PUBLIC_API_URL}/students/${productId}`
  //     );
  //     if (!response.ok) throw new Error("Failed to fetch students");
  //     const data = await response.json();
  //     const studentsList = data?.data?.students || [];
  //     setStudents(studentsList);
  //     // setStudentCount(studentsList.length);
  //     console.log("Fetched students:", data);
  //   } catch (error) {
  //     console.error("Error fetching students:", error);
  //     toast({
  //       title: "Lỗi",
  //       description: "Không thể tải danh sách sinh viên",
  //       variant: "destructive",
  //     });
  //     setStudents([]);
  //   } finally {
  //     setIsLoading(false);
  //   }
  // };

  // const handleAddStudent = async (values: z.infer<typeof formSchema>) => {
  //   try {
  //     const response = await fetch(
  //       `${process.env.NEXT_PUBLIC_API_URL}/students`,
  //       {
  //         method: "POST",
  //         headers: {
  //           "Content-Type": "application/json",
  //         },
  //         body: JSON.stringify({
  //           ...values,
  //           productId,
  //         }),
  //       }
  //     );

  //     const data = await response.json();

  //     if (data?.data.message === "User already in the class") {
  //       toast({
  //         title: "Lỗi",
  //         description: "Sinh viên đã tồn tại. Vui lòng thử lại.",
  //         variant: "destructive",
  //       });
  //       return;
  //     }

  //     if (!response.ok) throw new Error("Failed to add student");

  //     // Đóng dialog và reset form trước khi cập nhật state
  //     setShowAddDialog(false);
  //     form.reset();

  //     // Cập nhật state sau khi đóng dialog
  //     const newStudent = {
  //       _id: data.data._id,
  //       email: values.email,
  //       productId: productId,
  //     };

  //     setStudents((prevStudents) => [...prevStudents, newStudent]);
  //     setStudentCount((prevCount) => (prevCount || 0) + 1);

  //     toast({
  //       title: "Thành công",
  //       description: "Thêm sinh viên thành công.",
  //     });
  //   } catch (error) {
  //     toast({
  //       title: "Lỗi",
  //       description: "Thêm sinh viên không thành công. Vui lòng thử lại.",
  //       variant: "destructive",
  //     });
  //   }
  // };

  // Trong hàm fetchStudents
  const fetchStudents = async (page: number = 1) => {
    try {
      setIsLoading(true);
      const url = `/students/${productId}?page=${page}&limit=${ITEMS_PER_PAGE}`;

      const response = await fetchApi(url);
      if (!response.ok) throw new Error("Failed to fetch students");
      const data = await response.json();

      // Handle API response structure
      const studentsList = data?.data?.students || data?.data || [];
      const paginationData = data?.data?.pagination || data?.pagination;

      setStudents(studentsList);

      // Cập nhật pagination từ API
      if (paginationData && paginationData.total) {
        setPagination({
          total: paginationData.total,
          page: paginationData.page || page,
          totalPages:
            paginationData.totalPages ||
            Math.ceil(paginationData.total / ITEMS_PER_PAGE),
        });
        setTotalStudents(paginationData.total);
      } else {
        // Fallback: Nếu API không trả về pagination, sử dụng studentCount từ API
        const total = data?.total || studentCount || 0;
        const calculatedPages = Math.ceil(total / ITEMS_PER_PAGE) || 1;

        setPagination({
          total: total,
          page: page,
          totalPages: calculatedPages,
        });
        setTotalStudents(total);
      }

      console.log("Fetched students:", {
        studentCount: studentsList.length,
        pagination: paginationData,
        total: paginationData?.total || studentCount,
      });
    } catch (error) {
      console.error("Error fetching students:", error);
      toast({
        title: "Lỗi",
        description: "Không thể tải danh sách sinh viên",
        variant: "destructive",
      });
      setStudents([]);
    } finally {
      setIsLoading(false);
    }
  };

  // Trong hàm handleAddStudent
  const handleAddStudent = async (values: z.infer<typeof formSchema>) => {
    try {
      const response = await fetchApi(`/students`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...values,
          productId,
          expiryDate: format(addExpiryDate, "yyyy-MM-dd"),
        }),
      });

      const data = await response.json();

      if (data?.data?.message === "User already in the class") {
        toast({
          title: "Lỗi",
          description: "Sinh viên đã tồn tại. Vui lòng thử lại.",
          variant: "destructive",
        });
        return;
      }

      if (!response.ok) {
        // Có thể thêm log lỗi chi tiết hơn từ `data` nếu API trả về
        console.error("Failed to add student:", data);
        throw new Error(data?.message || "Failed to add student");
      }

      setShowAddDialog(false);
      form.reset();

      toast({
        title: "Thành công",
        description: "Thêm sinh viên thành công.",
        duration: 500,
      });

      // Fetch lại dữ liệu thay vì cập nhật state thủ công
      if (isSearching && searchTerm) {
        fetchSearchStudents(searchTerm, 1);
      } else {
        fetchStudents();
        fetchStudentCount();
      }
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : "Lỗi không xác định";
      console.error("Error adding student:", error);
      toast({
        title: "Lỗi",
        description:
          errorMessage || "Thêm sinh viên không thành công. Vui lòng thử lại.",
        variant: "destructive",
      });
    }
  };

  const openExtendDialog = (student: Student) => {
    const currentExpiry = getExpiryDate(student.createdAt);
    const initialDate =
      currentExpiry && currentExpiry.getTime() > Date.now()
        ? currentExpiry
        : addDays(new Date(), DEFAULT_LIFESPAN_DAYS);
    setExtendingStudent(student);
    setExtendDate(initialDate);
    setExtendMonth(initialDate);
    setShowExtendCalendar(false);
  };

  const handleQuickExtend = (days: number) => {
    if (!extendingStudent) return;
    const currentExpiry = getExpiryDate(extendingStudent.createdAt);
    const baseDate =
      currentExpiry && currentExpiry.getTime() > Date.now()
        ? currentExpiry
        : new Date();
    const nextDate = addDays(baseDate, days);
    setExtendDate(nextDate);
    setExtendMonth(nextDate);
  };

  const handleSaveExpiry = async () => {
    if (!extendingStudent || !extendDate) return;
    try {
      setIsExtending(true);
      const formattedDate = format(extendDate, "yyyy-MM-dd");
      const response = await fetchApi(`/students/${extendingStudent._id}/expiry`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ expiryDate: formattedDate }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data?.message || "Không thể cập nhật ngày hết hạn");
      }

      toast({
        title: "Thành công",
        description: `Đã cập nhật hạn đến ${format(extendDate, "dd/MM/yyyy")}`,
        duration: 500,
      });
      setExtendingStudent(null);

      if (isSearching && searchTerm) {
        fetchSearchStudents(searchTerm, currentPage);
      } else {
        fetchStudents(currentPage);
      }
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : "Không thể cập nhật ngày hết hạn";
      toast({
        title: "Lỗi",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setIsExtending(false);
    }
  };

  const handleDeleteStudent = async (studentId: string) => {
    try {
      const response = await fetchApi(`/students/${studentId}`, {
        method: "DELETE",
      });

      if (!response.ok) throw new Error("Failed to delete student");

      toast({
        title: "Thành công",
        description: "Xóa sinh viên thành công.",
        duration: 500,
      });
      setDeletingStudent(null);
      if (isSearching && searchTerm) {
        fetchSearchStudents(searchTerm, currentPage);
      } else {
        fetchStudents(currentPage);
        fetchStudentCount();
      }
    } catch (error) {
      toast({
        title: "Lỗi",
        description: "Không thể xóa sinh viên. Vui lòng thử lại.",
        variant: "destructive",
      });
    }
  };

  // Khi sử dụng search API, không cần filter thêm vì API đã trả về kết quả đã lọc
  const filteredStudents = isSearching
    ? students
    : Array.isArray(students)
      ? students.filter(
        (student) =>
          student &&
          student._id && // <-- Thêm kiểm tra này
          student.email &&
          student.email.toLowerCase().includes(searchTerm.toLowerCase())
      )
      : [];

  const renderStatusBadge = (status?: string) => {
    switch (status) {
      case "vip":
        return (
          <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 border border-amber-300 font-semibold">
            ⭐ VIP
          </Badge>
        );
      case "pending":
        return (
          <Badge className="bg-yellow-100 text-yellow-800 hover:bg-yellow-100 border border-yellow-200 font-medium">
            Đang chờ
          </Badge>
        );
      case "expired":
        return (
          <Badge className="bg-red-100 text-red-700 hover:bg-red-100 border border-red-200 font-medium">
            Hết hạn
          </Badge>
        );
      default:
        return (
          <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 font-medium">
            Đang học
          </Badge>
        );
    }
  };

  const renderExpiryInfo = (student: Student) => {
    if (student.status === "vip") {
      return (
        <span className="text-xs font-medium text-amber-700">
          Không giới hạn
        </span>
      );
    }

    const expiryDate = getExpiryDate(student.createdAt);
    if (!expiryDate) {
      return <span className="text-xs text-muted-foreground">—</span>;
    }

    const remainingDays = getRemainingDays(expiryDate);
    const formatted = format(expiryDate, "dd/MM/yyyy");

    if (student.status === "expired" || remainingDays <= 0) {
      const overdueDays = Math.abs(remainingDays);
      return (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-medium text-red-600">{formatted}</span>
          <span className="rounded bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-700 border border-red-200">
            {overdueDays === 0 ? "Hết hạn hôm nay" : `Quá hạn ${overdueDays} ngày`}
          </span>
        </div>
      );
    }

    const isSoon = remainingDays <= 7;
    return (
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="font-medium text-foreground">{formatted}</span>
        <span
          className={`rounded px-1.5 py-0.5 text-[11px] font-medium border ${isSoon
              ? "bg-orange-50 text-orange-700 border-orange-200"
              : "bg-emerald-50 text-emerald-700 border-emerald-200"
            }`}
        >
          Còn {remainingDays} ngày
        </span>
      </div>
    );
  };

  const addDialogPreviewDays = getRemainingDays(addExpiryDate);
  const extendDialogPreviewDays = extendDate
    ? getRemainingDays(extendDate)
    : null;
  const extendingCurrentExpiry = extendingStudent
    ? getExpiryDate(extendingStudent.createdAt)
    : null;

  return (
    <div className="rounded-md">
      <CardHeader className="px-0 pt-0 pb-3">
        <div className="flex items-center">
          {studentCount !== null && (
            <Badge variant="secondary">
              {studentCount} sinh viên
            </Badge>
          )}
        </div>
      </CardHeader>

      <div className="flex flex-col sm:flex-row justify-between mb-4 gap-2.5 sm:gap-4">
        <div className="relative w-full sm:max-w-sm">
          <SearchIcon className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Tìm kiếm sinh viên..."
            value={searchTerm}
            onChange={(e) => handleSearch(e.target.value)}
            className="pl-8"
          />
        </div>

        <Dialog
          open={showAddDialog}
          onOpenChange={(open) => {
            setShowAddDialog(open);
            setShowAddCalendar(false);
            if (open) {
              const defaultDate = addDays(new Date(), DEFAULT_LIFESPAN_DAYS);
              setAddExpiryDate(defaultDate);
              setAddCalendarMonth(defaultDate);
            }
          }}
        >
          <DialogTrigger asChild>
            <Button className="w-full sm:w-auto">
              <Plus className="h-4 w-4 mr-2" />
              Thêm sinh viên
            </Button>
          </DialogTrigger>
          <DialogContent className="w-[94vw] sm:max-w-md max-h-[90vh] overflow-y-auto p-4 sm:p-6">
            <DialogHeader className="pr-6">
              <DialogTitle className="text-left">Thêm sinh viên mới</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(handleAddStudent)}
                className="space-y-4"
              >
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type="email"
                          placeholder="Email của sinh viên"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <FormLabel className="flex items-center gap-1.5">
                      <CalendarDays className="h-4 w-4 text-muted-foreground" />
                      Ngày hết hạn
                    </FormLabel>
                    <span className="text-xs font-medium text-emerald-700">
                      {format(addExpiryDate, "dd/MM/yyyy")} (
                      {addDialogPreviewDays > 0
                        ? `Còn ${addDialogPreviewDays} ngày`
                        : "Hết hạn ngay"}
                      )
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {ADD_QUICK_DAYS.map((days) => {
                      const isActive =
                        Math.abs(addDialogPreviewDays - days) <= 1 &&
                        format(addExpiryDate, "yyyy-MM-dd") ===
                        format(addDays(new Date(), days), "yyyy-MM-dd");
                      return (
                        <Button
                          key={days}
                          type="button"
                          size="sm"
                          variant={isActive ? "default" : "outline"}
                          className="h-7 px-2.5 text-xs"
                          onClick={() => {
                            const nextDate = addDays(new Date(), days);
                            setAddExpiryDate(nextDate);
                            setAddCalendarMonth(nextDate);
                          }}
                        >
                          {days} ngày
                        </Button>
                      );
                    })}
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    className="w-full justify-between font-normal"
                    onClick={() => setShowAddCalendar((prev) => !prev)}
                  >
                    <span className="flex items-center gap-2">
                      <CalendarDays className="h-4 w-4 text-muted-foreground" />
                      <span>
                        {format(addExpiryDate, "dd/MM/yyyy")} (
                        {addDialogPreviewDays > 0
                          ? `Còn ${addDialogPreviewDays} ngày`
                          : "Hết hạn ngay"}
                        )
                      </span>
                    </span>
                    <span className="text-xs text-primary font-medium">
                      {showAddCalendar ? "Ẩn lịch" : "Chọn ngày"}
                    </span>
                  </Button>

                  {showAddCalendar && (
                    <div className="flex justify-center pt-1">
                      <Calendar
                        mode="single"
                        selected={addExpiryDate}
                        month={addCalendarMonth}
                        onMonthChange={setAddCalendarMonth}
                        onSelect={(date) => {
                          if (date) {
                            setAddExpiryDate(date);
                            setAddCalendarMonth(date);
                            setShowAddCalendar(false);
                          }
                        }}
                        locale={vi}
                        className="rounded-md border w-fit"
                      />
                    </div>
                  )}
                </div>

                <Button type="submit" className="w-full">
                  Thêm sinh viên
                </Button>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Pagination Info & Controls */}
      {pagination.totalPages > 0 && (
        <div className="mb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs sm:text-sm">
          <span className="text-muted-foreground">
            {isSearching ? "Kết quả tìm kiếm: " : "Hiển thị: "}
            <strong>{students.length}</strong> sinh viên | Trang{" "}
            <strong>{pagination.page}</strong> /{" "}
            <strong>{pagination.totalPages}</strong> | Tổng cộng:{" "}
            <strong>{pagination.total}</strong> sinh viên
          </span>
          <div className="flex gap-2 w-full sm:w-auto justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
              disabled={pagination.page === 1 || isLoading}
            >
              <ChevronLeft className="h-4 w-4" />
              Trước
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setCurrentPage((prev) =>
                  Math.min(pagination.totalPages, prev + 1)
                )
              }
              disabled={pagination.page === pagination.totalPages || isLoading}
            >
              Tiếp
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Giao diện Mobile (< md): Danh sách thẻ sinh viên */}
      <div className="grid grid-cols-1 gap-2.5 md:hidden">
        {isLoading ? (
          <div className="text-center py-8 text-sm text-muted-foreground border rounded-lg">
            Đang tải...
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="text-center py-8 text-sm text-muted-foreground border rounded-lg">
            Không tìm thấy sinh viên nào
          </div>
        ) : (
          filteredStudents.map((student) => (
            <div
              key={student._id}
              className="rounded-xl border bg-card p-3.5 shadow-sm space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium text-sm text-foreground truncate flex-1 min-w-0">
                  {student.email}
                </p>
                <div className="shrink-0">{renderStatusBadge(student.status)}</div>
              </div>

              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <span>Hạn:</span>
                {renderExpiryInfo(student)}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t">
                {student.status !== "vip" && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs gap-1.5"
                    onClick={() => openExtendDialog(student)}
                  >
                    <CalendarDays className="h-3.5 w-3.5" />
                    Gia hạn
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700 gap-1"
                  onClick={() => setDeletingStudent(student)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Xóa
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Giao diện Tablet & Desktop (>= md): Bảng sinh viên */}
      <div className="hidden md:block rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Email sinh viên</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead>Ngày hết hạn</TableHead>
              <TableHead className="text-right">Hành động</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center py-8">
                  Đang tải...
                </TableCell>
              </TableRow>
            ) : filteredStudents.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center py-8">
                  Không tìm thấy sinh viên nào
                </TableCell>
              </TableRow>
            ) : (
              filteredStudents.map((student) => (
                <TableRow key={student._id}>
                  <TableCell className="font-medium">{student.email}</TableCell>
                  <TableCell>{renderStatusBadge(student.status)}</TableCell>
                  <TableCell>{renderExpiryInfo(student)}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      {student.status !== "vip" && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs gap-1.5"
                          onClick={() => openExtendDialog(student)}
                        >
                          <CalendarDays className="h-3.5 w-3.5" />
                          Gia hạn
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-red-500 hover:text-red-700 hover:bg-red-50"
                        onClick={() => setDeletingStudent(student)}
                        title="Xóa sinh viên"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Dialog Gia hạn ngày hết hạn */}
      <Dialog
        open={!!extendingStudent}
        onOpenChange={(open) => {
          if (!open) {
            setExtendingStudent(null);
            setShowExtendCalendar(false);
          }
        }}
      >
        <DialogContent className="w-[94vw] sm:max-w-md max-h-[90vh] overflow-y-auto p-4 sm:p-6">
          <DialogHeader className="pr-6">
            <DialogTitle className="flex items-center gap-2 text-base sm:text-lg text-left">
              <CalendarDays className="h-5 w-5 text-primary shrink-0" />
              Gia hạn ngày hết hạn
            </DialogTitle>
            <DialogDescription className="text-left text-xs sm:text-sm break-all">
              Sinh viên: <strong className="text-foreground">{extendingStudent?.email}</strong>
              {extendingCurrentExpiry && (
                <span className="block mt-0.5">
                  Hạn hiện tại: <strong>{format(extendingCurrentExpiry, "dd/MM/yyyy")}</strong>
                </span>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">
                Cộng nhanh từ hạn hiện tại (hoặc từ hôm nay nếu đã hết hạn):
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {EXTEND_QUICK_DAYS.map((days) => (
                  <Button
                    key={days}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs px-2"
                    onClick={() => handleQuickExtend(days)}
                  >
                    +{days} ngày
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">
                Chọn ngày hết hạn mới:
              </p>
              <Button
                type="button"
                variant="outline"
                className="w-full justify-between font-normal"
                onClick={() => setShowExtendCalendar((prev) => !prev)}
              >
                <span className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-muted-foreground" />
                  <span>
                    {extendDate ? (
                      <>
                        {format(extendDate, "dd/MM/yyyy")}{" "}
                        {extendDialogPreviewDays !== null && (
                          <span
                            className={
                              extendDialogPreviewDays > 0
                                ? "text-emerald-700"
                                : "text-red-600"
                            }
                          >
                            (
                            {extendDialogPreviewDays > 0
                              ? `Còn ${extendDialogPreviewDays} ngày`
                              : "Đã quá hạn"}
                            )
                          </span>
                        )}
                      </>
                    ) : (
                      "Chọn ngày hết hạn"
                    )}
                  </span>
                </span>
                <span className="text-xs text-primary font-medium">
                  {showExtendCalendar ? "Ẩn lịch" : "Chọn ngày"}
                </span>
              </Button>
            </div>

            {showExtendCalendar && (
              <div className="flex justify-center pt-1">
                <Calendar
                  mode="single"
                  selected={extendDate}
                  month={extendMonth}
                  onMonthChange={setExtendMonth}
                  onSelect={(date) => {
                    if (date) {
                      setExtendDate(date);
                      setExtendMonth(date);
                      setShowExtendCalendar(false);
                    }
                  }}
                  locale={vi}
                  className="rounded-md border w-fit"
                />
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setExtendingStudent(null)}
              disabled={isExtending}
            >
              Hủy
            </Button>
            <Button
              type="button"
              onClick={handleSaveExpiry}
              disabled={!extendDate || isExtending}
            >
              {isExtending ? "Đang lưu..." : "Lưu ngày hết hạn"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* AlertDialog Xác nhận xóa sinh viên dùng chung */}
      <AlertDialog
        open={!!deletingStudent}
        onOpenChange={(open) => {
          if (!open) setDeletingStudent(null);
        }}
      >
        <AlertDialogContent className="w-[94vw] sm:max-w-lg rounded-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Xác nhận xóa</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn có chắc chắn muốn xóa sinh viên có email{" "}
              <span className="font-semibold text-foreground break-all">
                {deletingStudent?.email}
              </span>
              ? Hành động này không thể hoàn tác.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deletingStudent) {
                  handleDeleteStudent(deletingStudent._id);
                }
              }}
              className="bg-red-500 hover:bg-red-700"
            >
              Xóa
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export { StudentManager };
