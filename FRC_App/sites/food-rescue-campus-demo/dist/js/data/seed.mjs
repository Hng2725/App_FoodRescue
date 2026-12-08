export const SEED_VERSION = 1;

const DAY = 24 * 60 * 60 * 1000;
const at = offset => new Date(Date.UTC(2026, 9, 12, 9, 0, 0) + offset).toISOString();

export function createSeedState() {
  return {
    version: SEED_VERSION,
    session: {activeRole: 'student', userId: 'user-student-approved'},
    ui: {offline: false, serverError: false, pending: false},
    users: [
      {id: 'user-student-approved', role: 'student', name: 'Minh Anh', email: 'minhanh@campus.edu.vn', phone: '090 123 4567', status: 'ACTIVE'},
      {id: 'user-student-pending', role: 'student', name: 'Thu Hà', email: 'thuha@campus.edu.vn', phone: '090 234 5678', status: 'ACTIVE'},
      {id: 'user-student-rejected', role: 'student', name: 'Gia Huy', email: 'giahuy@campus.edu.vn', phone: '090 345 6789', status: 'ACTIVE'},
      {id: 'user-student-draft', role: 'student', name: 'Bảo Ngọc', email: 'baongoc@campus.edu.vn', phone: '090 456 7890', status: 'ACTIVE'},
      {id: 'user-store-active', role: 'store', name: 'Bếp Xanh', email: 'bepxanh@example.vn', phone: '028 3822 1188', status: 'ACTIVE'},
      {id: 'user-store-pending', role: 'store', name: 'Tiệm Nhà Mây', email: 'nhamay@example.vn', phone: '028 3822 2299', status: 'ACTIVE'},
      {id: 'user-store-rejected', role: 'store', name: 'Góc Bếp Nhỏ', email: 'gocbep@example.vn', phone: '028 3822 3300', status: 'ACTIVE'},
      {id: 'user-store-draft', role: 'store', name: 'An Nhiên', email: 'annhien@example.vn', phone: '028 3822 4400', status: 'ACTIVE'},
      {id: 'user-admin', role: 'admin', name: 'Quản trị FRC', email: 'admin@foodrescue.vn', phone: '', status: 'ACTIVE'},
      {id: 'user-suspended', role: 'student', name: 'Tài khoản tạm khóa', email: 'suspended@campus.edu.vn', phone: '', status: 'SUSPENDED'},
    ],
    studentProfiles: [
      {id: 'student-approved', userId: 'user-student-approved', school: 'Đại học Kinh tế TP.HCM', studentCode: 'SV220184', area: 'Quận 3, TP.HCM', verificationId: 'sv-approved'},
      {id: 'student-pending', userId: 'user-student-pending', school: 'Đại học Sài Gòn', studentCode: 'SGU23109', area: 'Quận 5, TP.HCM', verificationId: 'sv-pending'},
      {id: 'student-rejected', userId: 'user-student-rejected', school: 'Đại học Văn Lang', studentCode: 'VL22908', area: 'Bình Thạnh, TP.HCM', verificationId: 'sv-rejected'},
      {id: 'student-draft', userId: 'user-student-draft', school: '', studentCode: '', area: 'Quận 1, TP.HCM', verificationId: 'sv-draft'},
    ],
    studentVerifications: [
      {id: 'sv-draft', profileId: 'student-draft', status: 'DRAFT', cardAsset: null, reason: '', submittedAt: null},
      {id: 'sv-pending', profileId: 'student-pending', status: 'PENDING', cardAsset: 'student-card.svg', reason: '', submittedAt: at(-DAY)},
      {id: 'sv-approved', profileId: 'student-approved', status: 'APPROVED', cardAsset: 'student-card.svg', reason: '', submittedAt: at(-4 * DAY)},
      {id: 'sv-rejected', profileId: 'student-rejected', status: 'REJECTED', cardAsset: 'student-card.svg', reason: 'Ảnh thẻ bị mờ, chưa thấy rõ mã sinh viên.', submittedAt: at(-2 * DAY)},
    ],
    storeProfiles: [
      {id: 'store-active', userId: 'user-store-active', name: 'Bếp Xanh', description: 'Cơm nhà lành mạnh mỗi ngày.', phone: '028 3822 1188', address: '42 Nguyễn Đình Chiểu, Quận 3', distanceKm: 0.8, rating: 4.9, verificationId: 'store-v-approved'},
      {id: 'store-pending', userId: 'user-store-pending', name: 'Tiệm Nhà Mây', description: 'Bánh và món nhẹ trong ngày.', phone: '028 3822 2299', address: '18 An Dương Vương, Quận 5', distanceKm: 2.4, rating: 4.7, verificationId: 'store-v-pending'},
      {id: 'store-rejected', userId: 'user-store-rejected', name: 'Góc Bếp Nhỏ', description: 'Món Việt theo mùa.', phone: '028 3822 3300', address: '93 Điện Biên Phủ, Bình Thạnh', distanceKm: 3.1, rating: 4.5, verificationId: 'store-v-rejected'},
      {id: 'store-draft', userId: 'user-store-draft', name: 'An Nhiên', description: '', phone: '028 3822 4400', address: 'Quận 1, TP.HCM', distanceKm: 1.7, rating: 0, verificationId: 'store-v-draft'},
    ],
    storeVerifications: [
      {id: 'store-v-draft', storeId: 'store-draft', status: 'DRAFT', proofAsset: null, reason: '', submittedAt: null},
      {id: 'store-v-pending', storeId: 'store-pending', status: 'PENDING', proofAsset: 'store-proof.svg', reason: '', submittedAt: at(-DAY)},
      {id: 'store-v-approved', storeId: 'store-active', status: 'APPROVED', proofAsset: 'store-proof.svg', reason: '', submittedAt: at(-10 * DAY)},
      {id: 'store-v-rejected', storeId: 'store-rejected', status: 'REJECTED', proofAsset: 'store-proof.svg', reason: 'Giấy phép kinh doanh chưa đầy đủ.', submittedAt: at(-3 * DAY)},
    ],
    subscriptions: [
      {id: 'sub-active', storeId: 'store-active', status: 'ACTIVE', planName: 'Đồng hành 30 ngày', price: 199000, proofAsset: 'bank-proof.svg', startAt: at(-9 * DAY), endAt: at(21 * DAY)},
      {id: 'sub-pending', storeId: 'store-pending', status: 'PENDING', planName: 'Đồng hành 30 ngày', price: 199000, proofAsset: 'bank-proof.svg', startAt: null, endAt: null},
      {id: 'sub-rejected', storeId: 'store-rejected', status: 'REJECTED', planName: 'Đồng hành 30 ngày', price: 199000, proofAsset: 'bank-proof.svg', reason: 'Thông tin chuyển khoản chưa khớp.', startAt: null, endAt: null},
      {id: 'sub-expired', storeId: 'store-draft', status: 'EXPIRED', planName: 'Đồng hành 30 ngày', price: 199000, proofAsset: 'bank-proof.svg', startAt: at(-40 * DAY), endAt: at(-10 * DAY)},
    ],
    offers: [
      {id: 'offer-rice', storeId: 'store-active', title: 'Cơm gà rau củ', description: 'Cơm gà áp chảo cùng rau củ theo mùa.', ingredients: ['Gạo', 'Gà', 'Cà rốt', 'Bông cải'], allergens: ['Đậu nành'], originalPrice: 55000, price: 29000, quantity: 8, remaining: 3, reserved: 5, distanceKm: 0.8, pickupStartAt: at(8 * 60 * 60 * 1000), pickupEndAt: at(11 * 60 * 60 * 1000), saleStartAt: at(-2 * 60 * 60 * 1000), status: 'PUBLISHED', image: 'food-rice.svg'},
      {id: 'offer-salad', storeId: 'store-active', title: 'Salad cá ngừ', description: 'Rau xanh, cá ngừ và sốt mè rang.', ingredients: ['Xà lách', 'Cá ngừ', 'Cà chua'], allergens: ['Mè', 'Cá'], originalPrice: 62000, price: 32000, quantity: 6, remaining: 1, reserved: 5, distanceKm: 0.8, pickupStartAt: at(6 * 60 * 60 * 1000), pickupEndAt: at(9 * 60 * 60 * 1000), saleStartAt: at(-2 * 60 * 60 * 1000), status: 'PUBLISHED', image: 'food-salad.svg'},
      {id: 'offer-bread', storeId: 'store-active', title: 'Bánh mì ngũ cốc', description: 'Bánh mới trong ngày, mềm và thơm.', ingredients: ['Bột mì', 'Hạt'], allergens: ['Gluten'], originalPrice: 35000, price: 18000, quantity: 10, remaining: 10, reserved: 0, distanceKm: 0.8, pickupStartAt: at(7 * 60 * 60 * 1000), pickupEndAt: at(10 * 60 * 60 * 1000), saleStartAt: null, status: 'DRAFT', image: 'food-bread.svg'},
      {id: 'offer-bowl', storeId: 'store-active', title: 'Bún chả chay', description: 'Bún rau và chả nấm.', ingredients: ['Bún', 'Nấm', 'Rau'], allergens: [], originalPrice: 48000, price: 24000, quantity: 5, remaining: 0, reserved: 5, distanceKm: 0.8, pickupStartAt: at(5 * 60 * 60 * 1000), pickupEndAt: at(8 * 60 * 60 * 1000), saleStartAt: at(-DAY), status: 'SOLD_OUT', image: 'food-bowl.svg'},
      {id: 'offer-expired', storeId: 'store-active', title: 'Mì rau nấm', description: 'Món đã kết thúc.', ingredients: ['Mì', 'Nấm'], allergens: ['Gluten'], originalPrice: 45000, price: 22000, quantity: 4, remaining: 0, reserved: 4, distanceKm: 0.8, pickupStartAt: at(-6 * 60 * 60 * 1000), pickupEndAt: at(-3 * 60 * 60 * 1000), saleStartAt: at(-DAY), status: 'EXPIRED', image: 'food-bowl.svg'},
      {id: 'offer-cancelled', storeId: 'store-active', title: 'Cơm cuộn rau', description: 'Offer đã hủy.', ingredients: ['Cơm', 'Rau'], allergens: [], originalPrice: 50000, price: 25000, quantity: 4, remaining: 4, reserved: 0, distanceKm: 0.8, pickupStartAt: at(DAY), pickupEndAt: at(DAY + 3 * 60 * 60 * 1000), saleStartAt: at(-DAY), status: 'CANCELLED', image: 'food-rice.svg'},
    ],
    orders: [
      {id: 'order-reserved', code: 'FRC-1048', offerId: 'offer-rice', studentId: 'student-approved', storeId: 'store-active', quantity: 2, total: 58000, status: 'RESERVED', createdAt: at(-60 * 60 * 1000), updatedAt: at(-60 * 60 * 1000)},
      {id: 'order-ready', code: 'FRC-1044', offerId: 'offer-salad', studentId: 'student-approved', storeId: 'store-active', quantity: 1, total: 32000, status: 'READY', createdAt: at(-2 * DAY), updatedAt: at(-30 * 60 * 1000)},
      {id: 'order-picked', code: 'FRC-1026', offerId: 'offer-expired', studentId: 'student-approved', storeId: 'store-active', quantity: 1, total: 22000, status: 'PICKED_UP', createdAt: at(-5 * DAY), updatedAt: at(-4 * DAY)},
      {id: 'order-cancelled-student', code: 'FRC-1019', offerId: 'offer-rice', studentId: 'student-pending', storeId: 'store-active', quantity: 1, total: 29000, status: 'CANCELLED_BY_STUDENT', createdAt: at(-7 * DAY), updatedAt: at(-7 * DAY)},
      {id: 'order-cancelled-store', code: 'FRC-1012', offerId: 'offer-cancelled', studentId: 'student-rejected', storeId: 'store-active', quantity: 1, total: 25000, status: 'CANCELLED_BY_STORE', createdAt: at(-8 * DAY), updatedAt: at(-8 * DAY)},
      {id: 'order-no-show', code: 'FRC-1008', offerId: 'offer-expired', studentId: 'student-approved', storeId: 'store-active', quantity: 1, total: 22000, status: 'NO_SHOW', createdAt: at(-10 * DAY), updatedAt: at(-9 * DAY)},
    ],
    notifications: [
      {id: 'notification-1', userId: 'user-student-approved', type: 'ORDER_READY', title: 'Món đã sẵn sàng', body: 'Đơn FRC-1044 đang chờ bạn tại Bếp Xanh.', read: false, createdAt: at(-30 * 60 * 1000), orderId: 'order-ready'},
      {id: 'notification-2', userId: 'user-store-active', type: 'NEW_ORDER', title: 'Có đơn mới', body: 'Minh Anh vừa đặt 2 phần Cơm gà rau củ.', read: false, createdAt: at(-60 * 60 * 1000), orderId: 'order-reserved'},
      {id: 'notification-3', userId: 'user-store-active', type: 'SUBSCRIPTION_EXPIRING', title: 'Gói sắp hết hạn', body: 'Gói Đồng hành còn 21 ngày.', read: true, createdAt: at(-DAY)},
    ],
    reviews: [],
    reports: [
      {id: 'report-open', reporterUserId: 'user-student-approved', offerId: 'offer-salad', storeId: 'store-active', reason: 'Thông tin dị ứng chưa rõ', detail: 'Cần ghi rõ thành phần sốt.', status: 'OPEN', createdAt: at(-DAY)},
      {id: 'report-resolved', reporterUserId: 'user-student-pending', offerId: 'offer-rice', storeId: 'store-active', reason: 'Ảnh chưa phù hợp', detail: '', status: 'RESOLVED', createdAt: at(-8 * DAY)},
    ],
    auditLogs: [
      {id: 'audit-1', action: 'STUDENT_APPROVED', actor: 'Quản trị FRC', target: 'Minh Anh', createdAt: at(-4 * DAY)},
      {id: 'audit-2', action: 'STORE_APPROVED', actor: 'Quản trị FRC', target: 'Bếp Xanh', createdAt: at(-10 * DAY)},
    ],
    meta: {operations: []},
  };
}
