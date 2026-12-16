const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');

const { startTestServer, stopTestServer, clearTestData } = require('./helpers/test-setup');
const { TestClient } = require('./helpers/test-client');
const User = require('../models/user.model');
const RoommatePost = require('../models/roommate-post.model');
const { ROLES, USER_STATUS, ROOMMATE_STATUS } = require('../configs/system.config');

let baseUrl;
let customerA;
let customerB;
let landlordUser;
let customerAClient;
let customerBClient;
let landlordClient;
let adminClient;

before(async () => {
  const serverInfo = await startTestServer();
  baseUrl = serverInfo.baseUrl;
});

after(async () => {
  await clearTestData('rm-test');
  await stopTestServer();
});

beforeEach(async () => {
  await clearTestData('rm-test');
  const hash = await bcrypt.hash('123456', 10);

  customerA = await User.create({
    fullName: 'Khách A Tìm Ghép',
    email: 'customera@rm-test.tronest.com',
    password: hash,
    phone: '0911111111',
    role: ROLES.CUSTOMER,
    status: USER_STATUS.ACTIVE
  });

  customerB = await User.create({
    fullName: 'Khách B Muốn Ghép',
    email: 'customerb@rm-test.tronest.com',
    password: hash,
    phone: '0922222222',
    role: ROLES.CUSTOMER,
    status: USER_STATUS.ACTIVE
  });

  landlordUser = await User.create({
    fullName: 'Chủ Trọ Tìm Ghép',
    email: 'landlord@rm-test.tronest.com',
    password: hash,
    phone: '0933333333',
    role: ROLES.LANDLORD,
    status: USER_STATUS.APPROVED
  });

  await User.create({
    fullName: 'Admin Duyệt Ghép',
    email: 'admin@rm-test.tronest.com',
    password: hash,
    role: ROLES.ADMIN,
    status: USER_STATUS.ACTIVE
  });

  customerAClient = new TestClient(baseUrl);
  await customerAClient.post('/login', {
    email: customerA.email,
    password: '123456'
  });

  customerBClient = new TestClient(baseUrl);
  await customerBClient.post('/login', {
    email: customerB.email,
    password: '123456'
  });

  landlordClient = new TestClient(baseUrl);
  await landlordClient.post('/login', {
    email: landlordUser.email,
    password: '123456'
  });

  adminClient = new TestClient(baseUrl);
  await adminClient.post('/admin/login', {
    email: 'admin@rm-test.tronest.com',
    password: '123456'
  });
});

describe('Quy trình Đăng bài, Kiểm duyệt & Tìm bạn ghép trọ', () => {
  test('Khách hàng và Chủ trọ đăng bài -> Chờ Admin duyệt mới hiển thị công khai', async () => {
    const createCustomerPost = await customerAClient.post('/roommates/create', {
      title: '[RM-TEST] Tìm 1 bạn nữ ở ghép studio Cầu Giấy',
      postType: 'HAVE_ROOM',
      province: 'Thành phố Hà Nội',
      district: 'Cầu Giấy',
      ward: 'Phường Dịch Vọng Hậu',
      address: 'Số 18 ngõ 175 Xuân Thủy',
      rentPerPerson: 1800000,
      area: 28,
      neededSlots: 1,
      showPhonePublicly: false,
      posterInfo: {
        gender: 'female',
        birthYear: 2003,
        occupation: 'student',
        workplaceOrSchool: 'ĐH Quốc Gia Hà Nội'
      },
      lifestyle: {
        preferredGender: 'female',
        sleepSchedule: 'early_bird',
        cookingHabit: 'share_cooking',
        smoking: 'no',
        pets: 'no'
      },
      actionStatus: 'PENDING'
    });

    assert.equal(createCustomerPost.status, 200);
    const postId = createCustomerPost.body.postId;
    assert.ok(postId);

    // Chủ trọ cũng đăng bài tìm bạn ghép
    const createLandlordPost = await landlordClient.post('/roommates/create', {
      title: '[RM-TEST] Chủ trọ tìm bạn ghép phòng 2 giường Đống Đa',
      postType: 'HAVE_ROOM',
      province: 'Thành phố Hà Nội',
      address: 'Số 50 Thái Hà',
      rentPerPerson: 1500000,
      actionStatus: 'PENDING'
    });
    assert.equal(createLandlordPost.status, 200);

    // Khi chưa duyệt, người dùng B không thấy ở trang công khai và bị 404 khi xem chi tiết
    const publicBefore = await customerBClient.get('/roommates');
    assert.equal(publicBefore.status, 200);
    assert.equal(
      publicBefore.body.data.posts.some((p) => String(p._id) === String(postId)),
      false
    );

    const detailBefore = await customerBClient.get(`/roommates/detail/${postId}`);
    assert.equal(detailBefore.status, 404);

    // Admin từ chối rồi tác giả gửi duyệt lại, sau đó Admin duyệt
    const rejectRes = await adminClient.post(`/admin/roommates/reject/${postId}`, {
      reason: 'Vui lòng bổ sung mô tả giờ giấc chi tiết hơn'
    });
    assert.equal(rejectRes.status, 200);
    const rejectedDoc = await RoommatePost.findById(postId).lean();
    assert.equal(rejectedDoc.status, ROOMMATE_STATUS.REJECTED);

    const resubmitRes = await customerAClient.post(`/roommates/submit/${postId}`);
    assert.equal(resubmitRes.status, 200);

    const approveRes = await adminClient.post(`/admin/roommates/approve/${postId}`);
    assert.equal(approveRes.status, 200);

    // Sau khi duyệt, lọc theo thói quen ngủ sớm + không hút thuốc hiển thị đúng bài đăng
    const publicAfter = await customerBClient.get('/roommates?sleepSchedule=early_bird&smoking=no');
    assert.equal(publicAfter.status, 200);
    const found = publicAfter.body.data.posts.find((p) => String(p._id) === String(postId));
    assert.ok(found);
    // Ẩn SĐT vì showPhonePublicly = false
    assert.equal(found.authorId.phone, '');

    // Xem chi tiết trả về đầy đủ thói quen sinh hoạt
    const detailAfter = await customerBClient.get(`/roommates/detail/${postId}`);
    assert.equal(detailAfter.status, 200);
    assert.equal(detailAfter.body.data.post.lifestyle.sleepSchedule, 'early_bird');
    assert.equal(detailAfter.body.data.post.lifestyle.cookingHabit, 'share_cooking');
    assert.equal(detailAfter.body.data.post.authorId.phone, '');
  });
});

describe('Hệ thống Nhắn tin qua Web (In-app Chat)', () => {
  test('Bắt đầu hội thoại từ bài tìm ghép, gửi tin nhắn và bảo vệ quyền riêng tư', async () => {
    const post = await RoommatePost.create({
      title: '[RM-TEST] Phòng ghép thoáng mát',
      authorId: customerA._id,
      authorRole: ROLES.CUSTOMER,
      address: 'Số 10 Xuân Thủy',
      rentPerPerson: 2000000,
      status: ROOMMATE_STATUS.APPROVED
    });

    // Khách B mở chat hỏi Khách A về bài ghép trọ
    const startRes = await customerBClient.post('/chat/conversations/start', {
      recipientId: String(customerA._id),
      roommatePostId: String(post._id)
    });
    assert.equal(startRes.status, 200);
    const convId = startRes.body.data.conversation._id;
    assert.ok(convId);

    // Khách B gửi tin nhắn văn bản
    const sendRes = await customerBClient.post(`/chat/conversations/${convId}/messages`, {
      content: 'Chào bạn, phòng còn chỗ ghép không và mấy giờ đóng cổng?'
    });
    assert.equal(sendRes.status, 200);
    assert.equal(
      sendRes.body.data.message.content,
      'Chào bạn, phòng còn chỗ ghép không và mấy giờ đóng cổng?'
    );

    // Khách A kiểm tra unread count > 0 và đọc tin nhắn
    const unreadRes = await customerAClient.get('/chat/unread-count');
    assert.equal(unreadRes.status, 200);
    assert.ok(unreadRes.body.data.totalUnread >= 1);

    const msgsRes = await customerAClient.get(`/chat/conversations/${convId}/messages`);
    assert.equal(msgsRes.status, 200);
    assert.ok(msgsRes.body.data.messages.some((m) => m.type === 'post_card'));
    assert.ok(
      msgsRes.body.data.messages.some(
        (m) => m.content === 'Chào bạn, phòng còn chỗ ghép không và mấy giờ đóng cổng?'
      )
    );

    // Người thứ 3 (landlordClient) không thể đọc hoặc gửi tin vào cuộc hội thoại này
    const intruderRes = await landlordClient.get(`/chat/conversations/${convId}/messages`);
    assert.equal(intruderRes.status, 404);

    // Chặn cuộc hội thoại ngăn gửi tin nhắn mới
    const blockRes = await customerAClient.post(`/chat/conversations/${convId}/block`);
    assert.equal(blockRes.status, 200);

    const blockedSend = await customerBClient.post(`/chat/conversations/${convId}/messages`, {
      content: 'Tin nhắn sau khi bị chặn'
    });
    assert.equal(blockedSend.status, 403);
  });
});
