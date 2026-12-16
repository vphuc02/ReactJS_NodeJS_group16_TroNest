const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');

const { startTestServer, stopTestServer, clearTestData } = require('./helpers/test-setup');
const { TestClient } = require('./helpers/test-client');
const User = require('../models/user.model');
const PlatformReview = require('../models/platform-review.model');
const { ROLES, USER_STATUS, REVIEW_STATUS } = require('../configs/system.config');

let baseUrl;
let adminClient;
let customerClient;
let landlordClient;

before(async () => {
  const serverInfo = await startTestServer();
  baseUrl = serverInfo.baseUrl;
});

after(async () => {
  await clearTestData('review-test');
  await stopTestServer();
});

beforeEach(async () => {
  await clearTestData('review-test');

  const passwordHash = await bcrypt.hash('123456', 10);

  await User.create({
    fullName: 'Quản Trị Viên Review Test',
    email: 'admin@review-test.tronest.com',
    password: passwordHash,
    phone: '0988100001',
    role: ROLES.ADMIN,
    status: USER_STATUS.ACTIVE
  });

  await User.create({
    fullName: 'Khách Thuê Review Test',
    email: 'customer@review-test.tronest.com',
    password: passwordHash,
    phone: '0988100002',
    role: ROLES.CUSTOMER,
    status: USER_STATUS.ACTIVE
  });

  await User.create({
    fullName: 'Chủ Trọ Review Test',
    email: 'landlord@review-test.tronest.com',
    password: passwordHash,
    phone: '0988100003',
    role: ROLES.LANDLORD,
    status: USER_STATUS.APPROVED
  });

  adminClient = new TestClient(baseUrl);
  const adminLogin = await adminClient.post('/admin/login', {
    email: 'admin@review-test.tronest.com',
    password: '123456'
  });
  assert.equal(adminLogin.status, 200);

  customerClient = new TestClient(baseUrl);
  const custLogin = await customerClient.post('/login', {
    email: 'customer@review-test.tronest.com',
    password: '123456'
  });
  assert.equal(custLogin.status, 200);

  landlordClient = new TestClient(baseUrl);
  const landLogin = await landlordClient.post('/login', {
    email: 'landlord@review-test.tronest.com',
    password: '123456'
  });
  assert.equal(landLogin.status, 200);
});

describe('Platform Reviews - Client, Landlord & Admin Moderation', () => {
  test('1. Chặn người chưa đăng nhập (401) và chặn Admin (403) gửi đánh giá', async () => {
    const anonClient = new TestClient(baseUrl);
    const anonRes = await anonClient.post('/reviews', {
      rating: 5,
      content: 'Nền tảng tìm phòng rất tiện lợi và minh bạch.'
    });
    assert.equal(anonRes.status, 401);

    const adminPostRes = await adminClient.post('/reviews', {
      rating: 5,
      content: 'Admin không được phép tự gửi đánh giá.'
    });
    assert.equal(adminPostRes.status, 403);
  });

  test('2. Kiểm tra validation rating ngoài [1..5] hoặc nội dung quá ngắn trả 400', async () => {
    const badRating = await customerClient.post('/reviews', {
      rating: 6,
      content: 'Phòng trọ trên TroNest rất tốt và rõ ràng.'
    });
    assert.equal(badRating.status, 400);

    const shortContent = await customerClient.post('/reviews', {
      rating: 5,
      content: 'Quá ngắn'
    });
    assert.equal(shortContent.status, 400);
  });

  test('3. Khách thuê & Chủ trọ gửi đánh giá ở trạng thái PENDING và không lộ ra trang chủ', async () => {
    const custSubmit = await customerClient.post('/reviews', {
      rating: 5,
      authorLabel: 'Sinh viên Bách Khoa',
      content: 'Mình tìm phòng trọ khép kín rất nhanh, giá điện nước minh bạch.'
    });
    assert.equal(custSubmit.status, 200);
    assert.equal(custSubmit.body.data.review.status, REVIEW_STATUS.PENDING);
    assert.equal(custSubmit.body.data.review.userRole, ROLES.CUSTOMER);

    const landSubmit = await landlordClient.post('/reviews', {
      rating: 4,
      authorLabel: 'Chủ trọ khu vực Cầu Giấy',
      content: 'Đăng tin phòng lên TroNest tiếp cận được nhiều khách thuê văn minh.'
    });
    assert.equal(landSubmit.status, 200);
    assert.equal(landSubmit.body.data.review.status, REVIEW_STATUS.PENDING);
    assert.equal(landSubmit.body.data.review.userRole, ROLES.LANDLORD);

    const myCust = await customerClient.get('/reviews/me');
    assert.equal(myCust.status, 200);
    assert.equal(myCust.body.data.review.status, REVIEW_STATUS.PENDING);

    const publicRes = await new TestClient(baseUrl).get('/reviews');
    assert.equal(publicRes.status, 200);
    assert.equal(publicRes.body.data.reviews.length, 0);

    const homeRes = await new TestClient(baseUrl).get('/');
    assert.equal(homeRes.status, 200);
    assert.equal(homeRes.body.data.reviews.length, 0);
    assert.equal(homeRes.body.data.reviewStats.totalCount, 0);
  });

  test('4. Admin duyệt & ghim đánh giá -> hiển thị công khai đúng thứ tự và điểm TB', async () => {
    const custRes = await customerClient.post('/reviews', {
      rating: 5,
      authorLabel: 'Sinh viên ĐHQG',
      content: 'Tìm được căn studio ưng ý chỉ sau một buổi chiều trên TroNest.'
    });
    const landRes = await landlordClient.post('/reviews', {
      rating: 4,
      authorLabel: 'Chủ hệ thống Căn hộ Studio',
      content: 'Quy trình kiểm duyệt chuyên nghiệp, phòng trống lấp đầy rất nhanh.'
    });

    const custId = custRes.body.data.review._id;
    const landId = landRes.body.data.review._id;

    const listAdmin = await adminClient.get('/admin/reviews?status=PENDING');
    assert.equal(listAdmin.status, 200);
    assert.equal(listAdmin.body.data.counts.pending, 2);

    const app1 = await adminClient.post(`/admin/reviews/approve/${custId}`);
    assert.equal(app1.status, 200);
    assert.equal(app1.body.data.review.status, REVIEW_STATUS.APPROVED);

    const app2 = await adminClient.post(`/admin/reviews/approve/${landId}`);
    assert.equal(app2.status, 200);

    // Ghim đánh giá của khách thuê lên đầu (dù tạo trước)
    const pinRes = await adminClient.request('PATCH', `/admin/reviews/feature/${custId}`, {
      body: { isFeatured: true }
    });
    assert.equal(pinRes.status, 200);
    assert.equal(pinRes.body.data.review.isFeatured, true);

    const publicRes = await new TestClient(baseUrl).get('/reviews');
    assert.equal(publicRes.status, 200);
    assert.equal(publicRes.body.data.reviews.length, 2);
    assert.equal(publicRes.body.data.reviews[0]._id, custId);
    assert.equal(publicRes.body.data.reviews[0].userId.email, undefined);
    assert.equal(publicRes.body.data.stats.totalCount, 2);
    assert.equal(publicRes.body.data.stats.averageRating, 4.5);

    const homeRes = await new TestClient(baseUrl).get('/');
    assert.equal(homeRes.status, 200);
    assert.equal(homeRes.body.data.reviews.length, 2);
    assert.equal(homeRes.body.data.reviewStats.averageRating, 4.5);
  });

  test('5. Sửa lại đánh giá đã duyệt -> quay về PENDING và ẩn khỏi trang chủ cho tới khi duyệt lại', async () => {
    const createRes = await customerClient.post('/reviews', {
      rating: 5,
      content: 'Đánh giá ban đầu rất hài lòng về TroNest.'
    });
    const reviewId = createRes.body.data.review._id;
    await adminClient.post(`/admin/reviews/approve/${reviewId}`);

    const editRes = await customerClient.put('/reviews/me', {
      rating: 4,
      content: 'Nội dung đã được cập nhật lại để kiểm tra duyệt lại.'
    });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.review.status, REVIEW_STATUS.PENDING);
    assert.equal(editRes.body.data.review.isFeatured, false);

    const publicRes = await new TestClient(baseUrl).get('/reviews');
    assert.equal(publicRes.status, 200);
    assert.equal(publicRes.body.data.reviews.length, 0);
  });

  test('6. Admin từ chối đánh giá (bắt buộc lý do) & không cho ghim bài chưa duyệt', async () => {
    const createRes = await landlordClient.post('/reviews', {
      rating: 5,
      content: 'Liên hệ ngay số điện thoại để quảng cáo ngoài hệ thống.'
    });
    const reviewId = createRes.body.data.review._id;

    // Không cho ghim bài PENDING
    const pinPending = await adminClient.request('PATCH', `/admin/reviews/feature/${reviewId}`, {
      body: { isFeatured: true }
    });
    assert.equal(pinPending.status, 400);

    // Từ chối thiếu lý do -> 400
    const badReject = await adminClient.post(`/admin/reviews/reject/${reviewId}`, { reason: '' });
    assert.equal(badReject.status, 400);

    const rejectRes = await adminClient.post(`/admin/reviews/reject/${reviewId}`, {
      reason: 'Nội dung mang tính quảng cáo không phù hợp.'
    });
    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.body.data.review.status, REVIEW_STATUS.REJECTED);

    const myLand = await landlordClient.get('/reviews/me');
    assert.equal(myLand.status, 200);
    assert.equal(myLand.body.data.review.status, REVIEW_STATUS.REJECTED);
    assert.equal(
      myLand.body.data.review.rejectReason,
      'Nội dung mang tính quảng cáo không phù hợp.'
    );
  });

  test('7. Người dùng tự xóa đánh giá (DELETE /reviews/me) và Admin xóa đánh giá', async () => {
    await customerClient.post('/reviews', {
      rating: 5,
      content: 'Đánh giá của khách thuê sẽ tự xóa sau đó.'
    });
    const delMine = await customerClient.delete('/reviews/me');
    assert.equal(delMine.status, 200);

    const afterDelMine = await customerClient.get('/reviews/me');
    assert.equal(afterDelMine.status, 200);
    assert.equal(afterDelMine.body.data.review, null);

    const landRes = await landlordClient.post('/reviews', {
      rating: 5,
      content: 'Đánh giá của chủ trọ sẽ bị Admin xóa.'
    });
    const reviewId = landRes.body.data.review._id;

    const adminDel = await adminClient.delete(`/admin/reviews/delete/${reviewId}`);
    assert.equal(adminDel.status, 200);

    const exists = await PlatformReview.findById(reviewId);
    assert.equal(exists, null);
  });
});

