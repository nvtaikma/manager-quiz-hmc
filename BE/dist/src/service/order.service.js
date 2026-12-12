"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = __importDefault(require("mongoose"));
const customers_1 = __importDefault(require("../models/customers"));
const order_1 = __importDefault(require("../models/order"));
const products_1 = __importDefault(require("../models/products"));
const student_1 = __importDefault(require("../models/student"));
const student_service_1 = __importDefault(require("./student.service"));
class OrderService {
    getOrder(id) {
        return __awaiter(this, void 0, void 0, function* () {
            const order = yield order_1.default.aggregate([
                { $match: { _id: new mongoose_1.default.Types.ObjectId(id) } },
                {
                    $lookup: {
                        from: "customers",
                        localField: "customerId",
                        foreignField: "_id",
                        as: "customer",
                    },
                },
                {
                    $project: {
                        _id: 1,
                        customerId: {
                            _id: { $arrayElemAt: ["$customer._id", 0] },
                            name: { $arrayElemAt: ["$customer.name", 0] },
                            email: { $arrayElemAt: ["$customer.email", 0] },
                            avatar: { $arrayElemAt: ["$customer.avatar", 0] },
                        },
                        items: 1,
                        status: 1,
                        orderDate: 1,
                        totalAmount: 1,
                    },
                },
                {
                    $unwind: "$items",
                },
                {
                    $lookup: {
                        from: "products",
                        localField: "items.productId",
                        foreignField: "_id",
                        as: "product",
                    },
                },
                {
                    $project: {
                        _id: 1,
                        customerId: 1,
                        status: 1,
                        orderDate: 1,
                        totalAmount: 1,
                        products: {
                            _id: { $arrayElemAt: ["$product._id", 0] },
                            name: { $arrayElemAt: ["$product.name", 0] },
                            type: "$items.type",
                            amount: "$items.amount",
                        },
                    },
                },
                // gộp các sản phẩm có cùng id
                {
                    $group: {
                        _id: "$_id",
                        status: { $first: "$status" },
                        orderDate: { $first: "$orderDate" },
                        totalAmount: { $first: "$totalAmount" },
                        customer: { $first: "$customerId" },
                        products: { $push: "$products" },
                    },
                },
            ]);
            if (!order || order.length === 0) {
                return order;
            }
            // Lấy danh sách student gắn với orderId này
            const students = yield student_1.default.find({ orderId: id }).lean();
            const mappedOrder = Object.assign(Object.assign({}, order[0]), { students: students.map((s) => {
                    var _a;
                    return ({
                        _id: s._id.toString(),
                        productId: (_a = s.productId) === null || _a === void 0 ? void 0 : _a.toString(),
                        status: s.status,
                        email: s.email,
                    });
                }), products: (order[0].products || []).map((prod) => {
                    const matchingStudent = students.find((s) => { var _a, _b; return ((_a = s.productId) === null || _a === void 0 ? void 0 : _a.toString()) === ((_b = prod._id) === null || _b === void 0 ? void 0 : _b.toString()); });
                    return Object.assign(Object.assign({}, prod), { student: matchingStudent
                            ? {
                                _id: matchingStudent._id.toString(),
                                status: matchingStudent.status,
                            }
                            : null });
                }) });
            return [mappedOrder];
        });
    }
    /**  order
    async getListOrderByUser(userId: string, page: number = 1) {
      const limit = 15;
      const skip = (page - 1) * limit;
      const customer = await Customer.findOne({ _id: userId })
        .select("-__v -createdAt -updatedAt")
        .lean();
      if (!customer) {
        throw new Error("Customer not found");
      }
  
      const [orders, total] = await Promise.all([
        Order.find({
          customerId: customer._id,
        })
          .select("-__v -createdAt -updatedAt")
          .populate("customerId", "name email avatar")
          .skip(skip)
          .limit(limit)
          .lean()
          .then((orders) =>
            orders.map((order) => ({
              ...order,
              customer: order.customerId,
              customerId: undefined,
            }))
          ),
        Order.countDocuments({ customerId: customer._id }),
      ]);
  
      return {
        orders,
        pagination: {
          total,
          page,
          totalPages: Math.ceil(total / limit),
        },
      };
    }
  
    async getListOrderByProduct(productId: string, page: number = 1) {
      const limit = 15;
      const skip = (page - 1) * limit;
      const orders = await Order.find({
        "items.productId": productId,
      })
        .select("-__v -createdAt -updatedAt")
        .populate("customerId", "name email avatar")
        .skip(skip)
        .limit(limit)
        .lean()
        .then((orders) =>
          orders.map((order) => ({
            ...order,
            customer: order.customerId,
            customerId: undefined,
          }))
        );
      const total = await Order.countDocuments({
        "items.productId": productId,
      });
      return {
        orders,
        pagination: {
          total,
          page,
          totalPages: Math.ceil(total / limit),
        },
      };
    }
  
    async getListOrder(page: number = 1) {
      const limit = 15;
      const skip = (page - 1) * limit;
  
      const [orders, total] = await Promise.all([
        Order.find()
          .select("-__v -createdAt -updatedAt")
          .populate({
            path: "customerId",
            select: "name email avatar",
            model: "Customer",
          })
          .sort({ orderDate: -1 })
          .skip(skip)
          .limit(limit)
          .lean()
          .then((orders) =>
            orders.map((order) => ({
              ...order,
              customer: order.customerId,
              customerId: undefined,
            }))
          ),
        Order.countDocuments(),
      ]);
  
      return {
        orders,
        pagination: {
          total,
          page,
          totalPages: Math.ceil(total / limit),
        },
      };
    }
    
    */
    getListOrder(options) {
        return __awaiter(this, void 0, void 0, function* () {
            // Thiết lập giá trị mặc định
            const { userId, productId, status, search, startDate, endDate, page = 1, limit = 15, sort = { orderDate: -1 }, } = options;
            const skip = (page - 1) * limit;
            let query = {};
            // Xác định query dựa trên tham số đầu vào
            if (userId) {
                // Kiểm tra customer tồn tại
                const customer = yield customers_1.default.findOne({ _id: userId })
                    .select("-__v -createdAt -updatedAt")
                    .lean();
                if (!customer) {
                    throw new Error("Customer not found");
                }
                query.customerId = customer._id;
            }
            if (productId) {
                query["items.productId"] = productId;
            }
            if (status && status !== "all") {
                query.status = status;
            }
            if (startDate || endDate) {
                query.orderDate = {};
                if (startDate) {
                    query.orderDate.$gte = new Date(startDate);
                }
                if (endDate) {
                    query.orderDate.$lte = new Date(endDate);
                }
            }
            if (search && search.trim()) {
                const cleanSearch = search.trim();
                const matchedCustomers = yield customers_1.default.find({
                    $or: [
                        { name: { $regex: cleanSearch, $options: "i" } },
                        { email: { $regex: cleanSearch, $options: "i" } },
                    ],
                })
                    .select("_id")
                    .lean();
                const customerIds = matchedCustomers.map((c) => c._id);
                const searchConditions = [{ customerId: { $in: customerIds } }];
                if (mongoose_1.default.Types.ObjectId.isValid(cleanSearch)) {
                    searchConditions.push({ _id: new mongoose_1.default.Types.ObjectId(cleanSearch) });
                }
                if (query.$and) {
                    query.$and.push({ $or: searchConditions });
                }
                else {
                    query.$and = [{ $or: searchConditions }];
                }
            }
            // Thực hiện truy vấn và đếm tổng số
            const [orders, total] = yield Promise.all([
                order_1.default.find(query)
                    .select("-__v -createdAt -updatedAt")
                    .populate({
                    path: "customerId",
                    select: "name email avatar",
                    model: "Customer",
                })
                    .sort(sort)
                    .skip(skip)
                    .limit(limit)
                    .lean()
                    .then((orders) => orders.map((order) => (Object.assign(Object.assign({}, order), { customer: order.customerId, customerId: undefined })))),
                order_1.default.countDocuments(query),
            ]);
            return {
                orders,
                pagination: {
                    total,
                    page,
                    limit,
                    totalPages: Math.ceil(total / limit),
                },
            };
        });
    }
    createOrder(_a) {
        return __awaiter(this, arguments, void 0, function* ({ customerId, items, isVip = false, }) {
            console.log("customerId", customerId);
            const foundCustomer = yield customers_1.default.findById(new mongoose_1.default.Types.ObjectId(customerId))
                .select("-__v -createdAt -updatedAt")
                .lean();
            console.log("foundCustomer", foundCustomer);
            if (!foundCustomer) {
                throw new Error("Customer not found");
            }
            const foundListProductId = yield products_1.default.find({
                _id: { $in: items.map((item) => item.productId) },
            }).lean();
            if (foundListProductId.length !== items.length) {
                throw new Error("Some products not found");
            }
            // --- LOGIC MỚI: KIỂM TRA SINH VIÊN ĐÃ SỞ HỮU MÔN HỌC (COMPLETED HOẶC PENDING HOẶC VIP) CHƯA ---
            const existingCompletedStudents = yield student_1.default.find({
                email: foundCustomer.email.toLowerCase(),
                productId: { $in: items.map(item => item.productId) },
                status: { $in: ["completed", "pending", "vip"] }
            }).lean();
            if (existingCompletedStudents.length > 0) {
                throw new Error("Sinh viên này đã sở hữu hoặc đang chờ duyệt khóa học trong đơn. Vui lòng kiểm tra lại để tránh trùng lặp đơn hàng.");
            }
            // -------------------------------------------------------------------------
            const newOrder = yield order_1.default.create({
                customerId,
                items: items.map((item) => ({
                    productId: item.productId,
                    type: item.selectedType,
                })),
                orderDate: new Date(),
                status: "pending",
            });
            // Thêm sinh viên vào lớp sau khi đơn hàng được tạo thành công
            try {
                const initialStudentStatus = isVip ? "vip" : "pending";
                // Thêm sinh viên cho mỗi sản phẩm trong đơn hàng
                const studentCreationPromises = items.map((item) => __awaiter(this, void 0, void 0, function* () {
                    return student_service_1.default.createStudent({
                        email: foundCustomer.email,
                        productId: item.productId,
                        orderId: newOrder._id.toString(),
                        status: initialStudentStatus,
                    });
                }));
                yield Promise.all(studentCreationPromises);
                console.log(`Đã thêm học sinh ${foundCustomer.email} (${initialStudentStatus}) vào các lớp học tương ứng`);
            }
            catch (error) {
                console.error("Lỗi khi thêm học sinh vào lớp:", error);
                // Không ném lỗi ra ngoài vì đơn hàng vẫn được tạo thành công
                // Có thể xem xét xử lý thêm tùy theo yêu cầu nghiệp vụ
            }
            return {
                name: foundCustomer.name,
                email: foundCustomer.email,
                items: newOrder.items,
                orderDate: newOrder.orderDate,
                status: newOrder.status,
                totalAmount: newOrder.totalAmount,
                _id: newOrder._id,
            };
        });
    }
    updateOrder(_a) {
        return __awaiter(this, arguments, void 0, function* ({ id, customerId, items, }) {
            const foundOrder = yield order_1.default.findById(id).lean();
            if (!foundOrder) {
                throw new Error("Không tìm thấy đơn hàng");
            }
            const foundCustomer = yield customers_1.default.findById(customerId).lean();
            if (!foundCustomer) {
                throw new Error("Không tìm thấy khách hàng");
            }
            const foundListProductId = yield products_1.default.find({
                _id: { $in: items.map((item) => item.productId) },
            }).lean();
            if (foundListProductId.length !== items.length) {
                throw new Error("Một số sản phẩm không tồn tại");
            }
            return yield order_1.default.findByIdAndUpdate(id, {
                items: items.map((item) => ({
                    productId: item.productId,
                    type: item.selectedType,
                })),
                orderDate: new Date(),
            }, { new: true });
        });
    }
    updateStatusOrder(id, status) {
        return __awaiter(this, void 0, void 0, function* () {
            if (status === "completed" || status === "pending") {
                const orderToUpdate = yield order_1.default.findById(id).lean();
                if (!orderToUpdate)
                    throw new Error("Không tìm thấy đơn hàng");
                const foundCustomer = yield customers_1.default.findById(orderToUpdate.customerId).lean();
                if (foundCustomer) {
                    // Kiểm tra xem sinh viên đã có vé học (do thêm bằng tay hoặc đơn khác) chưa
                    const existingCompletedStudents = yield student_1.default.find({
                        email: foundCustomer.email.toLowerCase(),
                        productId: { $in: orderToUpdate.items.map(item => item.productId) },
                        status: { $in: ["completed", "pending", "vip"] },
                        orderId: { $ne: id } // Bỏ qua vé do chính đơn này tạo ra (nếu vé mang orderId hiện tại vẫn còn sống)
                    }).lean();
                    if (existingCompletedStudents.length > 0) {
                        throw new Error("Khôi phục đơn thất bại: Khách hàng đã được cấp một hoặc nhiều khóa học trong đơn này (thêm bằng tay hoặc từ đơn khác).");
                    }
                }
            }
            const orderUpdated = yield order_1.default.findByIdAndUpdate(id, { status }, { new: true });
            if (!orderUpdated)
                return null;
            // Nếu đơn bị huỷ thì xoá record học sinh đăng kí theo orderId đó
            if (status === "cancelled") {
                try {
                    yield student_service_1.default.deleteStudentsByOrderId(id);
                    console.log(`Đã hủy vé học tập cho đơn hàng ${id}`);
                }
                catch (e) {
                    console.error("Lỗi khi hủy sinh viên theo mã Order: ", e);
                }
            }
            else if (status === "completed" || status === "pending") {
                try {
                    // Đồng bộ trạng thái của đơn hàng sang Student
                    const updateResult = yield student_service_1.default.updateStudentStatusByOrderId(id, status);
                    // Nếu không có record nào được cập nhật, tức là đơn đã từng bị 'cancelled' và xoá mất sinh viên
                    // Ta cần phục hồi lại các thẻ Học viên này
                    if (updateResult.matchedCount === 0) {
                        const foundCustomer = yield customers_1.default.findById(orderUpdated.customerId).lean();
                        if (foundCustomer) {
                            // Tái tạo lại student record cho các item
                            const studentCreationPromises = orderUpdated.items.map((item) => __awaiter(this, void 0, void 0, function* () {
                                return student_service_1.default.createStudent({
                                    email: foundCustomer.email,
                                    productId: item.productId.toString(),
                                    orderId: id,
                                    status: status // Giữ đúng trạng thái mới của đơn
                                });
                            }));
                            yield Promise.all(studentCreationPromises);
                            console.log(`Đã tái tạo vé học tập thành ${status} cho đơn hàng ${id} (phục hồi sau huỷ)`);
                        }
                    }
                    else {
                        console.log(`Đã cập nhật vé học tập thành ${status} cho đơn hàng ${id}`);
                    }
                }
                catch (e) {
                    console.error("Lỗi khi cập nhật sinh viên theo mã Order: ", e);
                }
            }
            return orderUpdated;
        });
    }
    updateStudentStatusByOrderId(orderId, status) {
        return __awaiter(this, void 0, void 0, function* () {
            return yield student_service_1.default.updateStudentStatusByOrderId(orderId, status);
        });
    }
    getCountOrder() {
        return __awaiter(this, void 0, void 0, function* () {
            return yield order_1.default.countDocuments();
        });
    }
    getCountOrderByStatus(status) {
        return __awaiter(this, void 0, void 0, function* () {
            return yield order_1.default.countDocuments({ status });
        });
    }
    // tổng doanh thu theo status success
    getTotalAmountOrderByStatusSuccess() {
        return __awaiter(this, void 0, void 0, function* () {
            const result = yield order_1.default.aggregate([
                { $match: { status: "completed" } },
                { $group: { _id: null, totalAmount: { $sum: "$totalAmount" } } },
                { $project: { _id: 0, totalAmount: 1 } },
            ]);
            return result[0] || { totalAmount: 0 };
        });
    }
    // Helper tính khoảng ngày theo múi giờ Việt Nam (GMT+7)
    getVietnamDateRange() {
        const now = new Date();
        const formatter = new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Ho_Chi_Minh",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        });
        const todayStr = formatter.format(now); // "YYYY-MM-DD"
        // 00:00:00 hôm nay theo GMT+7
        const startOfToday = new Date(`${todayStr}T00:00:00+07:00`);
        const startOfTomorrow = new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000);
        const startOfYesterday = new Date(startOfToday.getTime() - 24 * 60 * 60 * 1000);
        // 7 ngày gần nhất (tính cả hôm nay, tức lùi 6 ngày về trước)
        const startOf7DaysAgo = new Date(startOfToday.getTime() - 6 * 24 * 60 * 60 * 1000);
        return {
            todayStr,
            startOfToday,
            startOfTomorrow,
            startOfYesterday,
            startOf7DaysAgo,
        };
    }
    getTotalAmountOrderByDate() {
        return __awaiter(this, void 0, void 0, function* () {
            const { startOfToday, startOfTomorrow } = this.getVietnamDateRange();
            const result = yield order_1.default.aggregate([
                {
                    $match: {
                        orderDate: {
                            $gte: startOfToday,
                            $lt: startOfTomorrow,
                        },
                        status: "completed",
                    },
                },
                { $group: { _id: null, totalAmount: { $sum: "$totalAmount" } } },
                { $project: { _id: 0, totalAmount: 1 } },
            ]);
            return result[0] || { totalAmount: 0 };
        });
    }
    // tổng thu nhập hôm qua (theo giờ Việt Nam GMT+7)
    getTotalAmountYesterday() {
        return __awaiter(this, void 0, void 0, function* () {
            const { startOfYesterday, startOfToday } = this.getVietnamDateRange();
            const result = yield order_1.default.aggregate([
                {
                    $match: {
                        orderDate: {
                            $gte: startOfYesterday,
                            $lt: startOfToday,
                        },
                        status: "completed",
                    },
                },
                { $group: { _id: null, totalAmount: { $sum: "$totalAmount" } } },
                { $project: { _id: 0, totalAmount: 1 } },
            ]);
            return result[0] || { totalAmount: 0 };
        });
    }
    // Doanh thu 7 ngày gần nhất theo giờ Việt Nam GMT+7
    getTotalAmountLast7Days() {
        return __awaiter(this, void 0, void 0, function* () {
            const { startOf7DaysAgo, startOfTomorrow } = this.getVietnamDateRange();
            const result = yield order_1.default.aggregate([
                {
                    $match: {
                        orderDate: {
                            $gte: startOf7DaysAgo,
                            $lt: startOfTomorrow,
                        },
                        status: "completed",
                    },
                },
                {
                    $group: {
                        _id: {
                            $dateToString: {
                                format: "%Y-%m-%d",
                                date: "$orderDate",
                                timezone: "+07:00",
                            },
                        },
                        totalAmount: { $sum: "$totalAmount" },
                    },
                },
                { $sort: { _id: 1 } },
                { $project: { date: "$_id", totalAmount: 1, _id: 0 } },
            ]);
            return result;
        });
    }
    // Doanh thu 12 tháng gần nhất theo giờ Việt Nam GMT+7
    getTotalAmountLast12Months() {
        return __awaiter(this, void 0, void 0, function* () {
            const now = new Date();
            const twelveMonthsAgo = new Date(now);
            twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12);
            const result = yield order_1.default.aggregate([
                {
                    $match: {
                        orderDate: { $gte: twelveMonthsAgo },
                        status: "completed",
                    },
                },
                {
                    $group: {
                        _id: {
                            year: { $year: { date: "$orderDate", timezone: "+07:00" } },
                            month: { $month: { date: "$orderDate", timezone: "+07:00" } },
                        },
                        totalAmount: { $sum: "$totalAmount" },
                    },
                },
                {
                    $project: {
                        _id: 0,
                        date: {
                            $concat: [
                                { $toString: "$_id.year" },
                                "-",
                                { $toString: "$_id.month" },
                            ],
                        },
                        totalAmount: 1,
                    },
                },
                { $sort: { date: 1 } },
            ]);
            return result;
        });
    }
    // async getOrderByEmail(email: string) {
    //   const customer = await Customer.findOne({ email })
    //     .select("-__v -createdAt -updatedAt")
    //     .lean();
    //   if (!customer) {
    //     throw new Error("Customer not found");
    //   }
    //   const orders = await Order.aggregate([
    //     { $match: { customerId: new mongoose.Types.ObjectId(customer._id) } },
    //     {
    //       $lookup: {
    //         from: "customers",
    //         localField: "customerId",
    //         foreignField: "_id",
    //         as: "customer",
    //       },
    //     },
    //     {
    //       $project: {
    //         _id: 1,
    //         customerId: {
    //           name: { $arrayElemAt: ["$customer.name", 0] },
    //           email: { $arrayElemAt: ["$customer.email", 0] },
    //           avatar: { $arrayElemAt: ["$customer.avatar", 0] },
    //         },
    //         items: 1,
    //         status: 1,
    //         orderDate: 1,
    //         totalAmount: 1,
    //       },
    //     },
    //     {
    //       $unwind: "$items",
    //     },
    //     {
    //       $lookup: {
    //         from: "products",
    //         localField: "items.productId",
    //         foreignField: "_id",
    //         as: "product",
    //       },
    //     },
    //     {
    //       $project: {
    //         _id: 1,
    //         customerId: 1,
    //         status: 1,
    //         orderDate: 1,
    //         totalAmount: 1,
    //         products: {
    //           _id: { $arrayElemAt: ["$product._id", 0] },
    //           name: { $arrayElemAt: ["$product.name", 0] },
    //           type: "$items.type",
    //           amount: "$items.amount",
    //         },
    //       },
    //     },
    //     // gộp các sản phẩm có cùng id
    //     {
    //       $group: {
    //         _id: "$_id",
    //         status: { $first: "$status" },
    //         orderDate: { $first: "$orderDate" },
    //         totalAmount: { $first: "$totalAmount" },
    //         customer: { $first: "$customerId" },
    //         products: { $push: "$products" },
    //       },
    //     },
    //   ]);
    //   console.log("orders", orders);
    //   return {
    //     customer,
    //     orders,
    //   };
    // }
    getOrderByEmail(email) {
        return __awaiter(this, void 0, void 0, function* () {
            // 1. Fetch Customer (Giữ nguyên vì đã tốt)
            const customer = yield customers_1.default.findOne({ email })
                .select("-__v -createdAt -updatedAt")
                .lean();
            if (!customer) {
                throw new Error("Customer not found");
            }
            // 2. Aggregation tối ưu
            const orders = yield order_1.default.aggregate([
                // Bước 1: Match chính xác, ép kiểu an toàn
                {
                    $match: {
                        customerId: new mongoose_1.default.Types.ObjectId(customer._id.toString()),
                    },
                },
                // Bước 2: Lấy thông tin Products một lần duy nhất cho mảng items
                {
                    $lookup: {
                        from: "products",
                        localField: "items.productId",
                        foreignField: "_id",
                        as: "productDetails", // Lấy toàn bộ info sản phẩm liên quan vào mảng tạm này
                    },
                },
                // Bước 3: Map dữ liệu để merge thông tin (Thay thế cho Unwind/Group)
                {
                    $project: {
                        _id: 1,
                        status: 1,
                        orderDate: 1,
                        totalAmount: 1,
                        // Không cần lookup customer, lát nữa ta sẽ gán customer vào return
                        products: {
                            $map: {
                                input: "$items",
                                as: "item",
                                in: {
                                    // Tìm product tương ứng trong mảng productDetails
                                    $let: {
                                        vars: {
                                            productInfo: {
                                                $arrayElemAt: [
                                                    {
                                                        $filter: {
                                                            input: "$productDetails",
                                                            as: "pd",
                                                            cond: { $eq: ["$$pd._id", "$$item.productId"] },
                                                        },
                                                    },
                                                    0,
                                                ],
                                            },
                                        },
                                        in: {
                                            _id: "$$productInfo._id",
                                            name: "$$productInfo.name",
                                            type: "$$item.type",
                                            amount: "$$item.amount",
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            ]);
            // 3. Mapping data ở tầng ứng dụng (NodeJS) - Nhanh hơn DB làm
            // Nếu FE cần cấu trúc customer nằm trong từng order (dù hơi dư thừa):
            const populatedOrders = orders.map((order) => (Object.assign(Object.assign({}, order), { customer: {
                    name: customer.name,
                    email: customer.email,
                    avatar: customer.avatar,
                } })));
            console.log("orders", populatedOrders.length);
            return {
                customer,
                orders: populatedOrders, // Hoặc trả về 'orders' gốc nếu FE không cần customer lặp lại
            };
        });
    }
    getCustomerByEmailForExtension(email) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!email || typeof email !== "string" || !email.trim()) {
                throw new Error("Vui lòng nhập email");
            }
            const normalizedEmail = email.toLowerCase().trim();
            const customer = yield customers_1.default.findOne({ email: normalizedEmail })
                .select("_id name email avatar status")
                .lean();
            return {
                exists: !!customer,
                customer: customer || null,
            };
        });
    }
    getProductsWithRecentForExtension() {
        return __awaiter(this, void 0, void 0, function* () {
            const [products, recentOrders] = yield Promise.all([
                products_1.default.find({ status: { $ne: "inactive" } })
                    .select("_id name status")
                    .lean(),
                order_1.default.find()
                    .sort({ orderDate: -1 })
                    .limit(40)
                    .select("items.productId")
                    .lean(),
            ]);
            const recentIds = [];
            const seen = new Set();
            for (const ord of recentOrders) {
                if (!Array.isArray(ord.items))
                    continue;
                for (const item of ord.items) {
                    const pid = (item === null || item === void 0 ? void 0 : item.productId) ? String(item.productId) : null;
                    if (pid && !seen.has(pid)) {
                        seen.add(pid);
                        recentIds.push(pid);
                        if (recentIds.length >= 10)
                            break;
                    }
                }
                if (recentIds.length >= 10)
                    break;
            }
            return {
                products,
                recentProductIds: recentIds,
            };
        });
    }
    createOrderFromExtension(_a) {
        return __awaiter(this, arguments, void 0, function* ({ name, email, items, isVip = true, }) {
            if (!email || typeof email !== "string" || !email.trim()) {
                throw new Error("Email không được để trống");
            }
            const normalizedEmail = email.toLowerCase().trim();
            const isAllowedDomain = normalizedEmail.endsWith("@gmail.com") ||
                normalizedEmail.endsWith("@icloud.com");
            if (!isAllowedDomain) {
                throw new Error("Email phải là @gmail.com hoặc @icloud.com");
            }
            if (!Array.isArray(items) || items.length === 0) {
                throw new Error("Vui lòng chọn ít nhất một môn học");
            }
            const existingCustomer = yield customers_1.default.findOne({ email: normalizedEmail })
                .select("_id name email avatar")
                .lean();
            let customerId;
            if (existingCustomer) {
                customerId = String(existingCustomer._id);
            }
            else {
                const cleanName = typeof name === "string" ? name.trim() : "";
                if (cleanName.length < 2) {
                    throw new Error("Tên khách hàng phải có ít nhất 2 ký tự");
                }
                const created = yield customers_1.default.create({
                    name: cleanName,
                    email: normalizedEmail,
                });
                customerId = String(created._id);
            }
            const createdOrder = yield this.createOrder({
                customerId,
                items,
                isVip,
            });
            const productDocs = yield products_1.default.find({
                _id: { $in: items.map((item) => item.productId) },
            })
                .select("_id name")
                .lean();
            const productNameMap = new Map(productDocs.map((p) => [String(p._id), p.name]));
            return Object.assign(Object.assign({}, createdOrder), { customerId, products: (createdOrder.items || []).map((it) => ({
                    _id: String(it.productId),
                    name: productNameMap.get(String(it.productId)) || "Môn học",
                    type: it.type,
                    amount: it.amount,
                })) });
        });
    }
}
exports.default = new OrderService();
