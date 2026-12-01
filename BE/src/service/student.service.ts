import mongoose from "mongoose";
import Student from "../models/student";
import Product from "../models/products"; // Sửa lại tên file model

const DEFAULT_LIFESPAN_MS = 180 * 24 * 60 * 60 * 1000;

function parseExpiryDate(expiryDate?: string, durationDays?: number): Date | null {
  if (expiryDate && typeof expiryDate === "string") {
    const trimmed = expiryDate.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const parsed = new Date(`${trimmed}T23:59:59.999+07:00`);
      return isNaN(parsed.getTime()) ? null : parsed;
    }
    const parsed = new Date(trimmed);
    return isNaN(parsed.getTime()) ? null : parsed;
  }

  if (typeof durationDays === "number" && !isNaN(durationDays) && durationDays > 0) {
    return new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000);
  }

  return null;
}

class StudentsService {
  async createStudent({
    email,
    productId,
    orderId, // new parameter
    status = "pending",
    expiryDate,
    durationDays,
  }: {
    email: string;
    productId: string;
    orderId?: string;
    status?: string;
    expiryDate?: string;
    durationDays?: number;
  }) {
    const normalizedEmail = email.toLowerCase();
    const targetExpiry = parseExpiryDate(expiryDate, durationDays);
    const customCreatedAt = targetExpiry
      ? new Date(targetExpiry.getTime() - DEFAULT_LIFESPAN_MS)
      : null;

    try {
      // 1. Kiểm tra xem sinh viên đã có trong môn học và có trạng thái completed/pending chưa
      const existingCompletedStudent = await Student.findOne({
        email: normalizedEmail,
        productId,
        status: { $in: ["completed", "pending", "vip"] }
      }).lean();

      // Nếu đã có và đang completed hoặc pending thì chặn ngay, trả về message lỗi
      if (existingCompletedStudent) {
        return {
          message: "User already in the class"
        };
      }

      if (orderId) {
        // Trường hợp thêm qua Đơn hàng: Luôn tạo một Record Mới (Ticket mới) để lưu vết lịch sử
        // kể cả khi đã có vé cũ hết hạn
        const student = await Student.create({
           email: normalizedEmail,
           productId,
           orderId,
           status: status
        });
        if (customCreatedAt && student?._id) {
          await Student.collection.updateOne(
            { _id: new mongoose.Types.ObjectId(String(student._id)) },
            { $set: { createdAt: customCreatedAt, updatedAt: new Date() } }
          );
          return { student: { ...student.toObject(), createdAt: customCreatedAt } };
        }
        return { student };
      } else {
        // Trường hợp Thêm thủ công bằng tay (không có orderId): Upsert
        const manualStatus =
          targetExpiry && targetExpiry.getTime() <= Date.now()
            ? "expired"
            : "completed";

        const student = await Student.findOneAndUpdate(
          { email: normalizedEmail, productId, orderId: { $exists: false } }, // Chỉ update lên các thẻ thêm tay
          { 
            email: normalizedEmail, 
            productId,
            status: manualStatus // Luôn lưu thành completed khi add thủ công (trừ khi chọn ngày trong quá khứ)
          },
          { new: true, upsert: true }
        ).lean();

        // Mongoose timestamps khóa cập nhật createdAt trên findOneAndUpdate -> ghi trực tiếp qua Mongo driver
        const finalCreatedAt = customCreatedAt || new Date();
        if (student?._id) {
          await Student.collection.updateOne(
            { _id: new mongoose.Types.ObjectId(String(student._id)) },
            { $set: { createdAt: finalCreatedAt, updatedAt: new Date() } }
          );
          return { student: { ...student, createdAt: finalCreatedAt } };
        }

        return { student };
      }
    } catch (error) {
      console.error("Error creating/finding student:", error);
      throw error;
    }
  }

  async getListStudentByProductId(productId: string, page: number = 1) {
    const limit = 15;
    const skip = (page - 1) * limit;
    const [students, total] = await Promise.all([
      Student.find({ productId })
        .sort({ createdAt: -1 })
        .select("-__v")
        .skip(skip)
        .limit(limit)
        .lean(),
      Student.countDocuments({ productId }),
    ]);
    console.log("students", students);
    console.log("total", total);
    return {
      students,
      pagination: {
        total,
        page,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getAllStudent({
    status,
    page = 1, // Gán giá trị mặc định trực tiếp trong cấu trúc tham số
    limit = 15, // Gán giá trị mặc định trực tiếp trong cấu trúc tham số
  }: {
    status: string;
    page?: number;
    limit?: number;
  }) {
    // Đặt page và limit là optional (?) trong type

    // Đảm bảo page và limit là số dương, tránh lỗi hoặc truy vấn không hợp lệ
    const currentPage = Math.max(1, page);
    const currentLimit = Math.max(1, limit);

    // Tạo filter object
    const filter = { status };

    // Thực hiện truy vấn
    const [students, total] = await Promise.all([
      Student.aggregate([
        { $match: filter },
        { $project: { __v: 0, createdAt: 0, updatedAt: 0 } },
        {
          $lookup: {
            from: "products",
            localField: "productId",
            foreignField: "_id",
            as: "product",
          },
        },
        { $unwind: "$product" },
        {
          $project: {
            email: 1,
            productId: 1,
            status: 1,
            product: { name: 1, _id: 1 },
          },
        },
        { $sort: { createdAt: -1 } },
        { $skip: (currentPage - 1) * currentLimit },
        { $limit: currentLimit },
      ]),
      Student.countDocuments(filter),
    ]);
    return {
      students,
      pagination: {
        total,
        page: currentPage,
        limit: currentLimit,
        totalPages: Math.ceil(total / currentLimit),
      },
    };
  }

  // Sử dụng studentId trong tham số để khớp với logic tìm kiếm
  async updateStudentStatus(studentId: string, status: string) {
    // Tạo đối tượng cập nhật
    const update = { status };

    // Thực hiện tìm kiếm theo ID và cập nhật trạng thái,
    // { new: true } đảm bảo trả về document sau khi đã được cập nhật
    const updatedStudent = await Student.findByIdAndUpdate(studentId, update, {
      new: true,
    });

    return updatedStudent;
  }

  async getStudentByEmailAndProductId(email: string, productId: string) {
    const normalizedEmail = email.toLowerCase();
    return await Student.findOne({ email: normalizedEmail, productId }).lean();
  }

  async deleteStudent(studentId: string) {
    return await Student.findByIdAndDelete(studentId);
  }

  async updateStudentExpiry(studentId: string, expiryDate: string) {
    if (!mongoose.Types.ObjectId.isValid(studentId)) {
      throw new Error("ID sinh viên không hợp lệ");
    }

    const existing = await Student.findById(studentId).lean();
    if (!existing) {
      throw new Error("Không tìm thấy sinh viên");
    }

    const targetExpiry = parseExpiryDate(expiryDate);
    if (!targetExpiry) {
      throw new Error("Ngày hết hạn không hợp lệ");
    }

    const newCreatedAt = new Date(targetExpiry.getTime() - DEFAULT_LIFESPAN_MS);
    let newStatus = existing.status;

    if (existing.status !== "vip") {
      if (targetExpiry.getTime() > Date.now() && existing.status === "expired") {
        newStatus = "completed";
      } else if (targetExpiry.getTime() <= Date.now()) {
        newStatus = "expired";
      }
    }

    await Student.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(studentId) },
      { $set: { createdAt: newCreatedAt, status: newStatus, updatedAt: new Date() } }
    );

    return await Student.findById(studentId).select("-__v").lean();
  }

  async deleteStudentByProductIdAndEmail(productId: string, email: string) {
    return await Student.findOneAndDelete({ productId, email, orderId: { $exists: false } }); // Chặn xóa những tk có OrderID dùng nhầm
  }

  async deleteStudentsByOrderId(orderId: string) {
    return await Student.deleteMany({ orderId });
  }

  async updateStudentStatusByOrderId(orderId: string, status: string) {
    return await Student.updateMany({ orderId }, { status });
  }

  async searchStudentByProductId(
    keyword: string,
    productId: string,
    page: number = 1
  ) {
    const limit = 15;
    const skip = (page - 1) * limit;
    const [students, total] = await Promise.all([
      Student.find({
        $or: [{ email: { $regex: keyword, $options: "i" } }],
        productId,
      })
        .sort({ createdAt: -1 })
        .select("-__v")
        .skip(skip)
        .limit(limit)
        .lean(),
      Student.countDocuments({
        $or: [{ email: { $regex: keyword, $options: "i" } }],
        productId,
      }),
    ]);
    return {
      students,
      pagination: {
        total,
        page,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getCountStudentByProductId(productId: string) {
    return await Student.countDocuments({ productId });
  }

  /**
   * Lấy danh sách đề thi của sinh viên theo khóa học
   * @param studentId ID của sinh viên
   * @param productId ID của khóa học
   * @returns Danh sách đề thi
   */
  async getStudentExams(studentId: string, productId: string) {
    try {
      // Xác nhận sinh viên tồn tại và có quyền truy cập khóa học
      const student = await Student.findOne({ _id: studentId, productId });

      if (!student) {
        throw new Error("Sinh viên không có quyền truy cập khóa học này");
      }

      // Giả định rằng có một model Exam với cấu trúc phù hợp
      // Bạn cần thay thế đoạn này bằng truy vấn thực tế đến model Exam của bạn
      // Ví dụ:
      // const exams = await Exam.find({ productId }).lean();

      // Hiện tại trả về dữ liệu mẫu
      return {
        exams: [],
        message: "Cần triển khai kết nối với model Exam thực tế",
      };
    } catch (error) {
      console.error("Error fetching student exams:", error);
      throw error;
    }
  }

  /**
   * Lấy danh sách bài kiểm tra của sinh viên theo khóa học
   * @param studentId ID của sinh viên
   * @param productId ID của khóa học
   * @returns Danh sách bài kiểm tra
   */
  async getStudentTests(studentId: string, productId: string) {
    try {
      // Xác nhận sinh viên tồn tại và có quyền truy cập khóa học
      const student = await Student.findOne({ _id: studentId, productId });

      if (!student) {
        throw new Error("Sinh viên không có quyền truy cập khóa học này");
      }

      // Giả định rằng có một model Test với cấu trúc phù hợp
      // Bạn cần thay thế đoạn này bằng truy vấn thực tế đến model Test của bạn
      // Ví dụ:
      // const tests = await Test.find({ productId }).lean();

      // Hiện tại trả về dữ liệu mẫu
      return {
        tests: [],
        message: "Cần triển khai kết nối với model Test thực tế",
      };
    } catch (error) {
      console.error("Error fetching student tests:", error);
      throw error;
    }
  }

  /**
   * Lấy danh sách khóa học mà một sinh viên đang sở hữu thông qua Email
   */
  async getStudentCoursesByEmail(email: string) {
    const normalizedEmail = email.toLowerCase();
    return await Student.find({ email: normalizedEmail })
      .populate("productId", "name status")
      .select("-__v")
      .lean();
  }
}

export default new StudentsService();
