process.env.NODE_ENV = 'test';
require('../../configs/env.config');

const { connectDB, disconnectDB } = require('../../configs/database.config');
const app = require('../../index');
const User = require('../../models/user.model');
const Room = require('../../models/room.model');
const Category = require('../../models/category.model');
const Favorite = require('../../models/favorite.model');
const ForgotPassword = require('../../models/forgot-password.model');
const LandlordVerification = require('../../models/landlord-verification.model');
const PropertyProof = require('../../models/property-proof.model');
const RoommatePost = require('../../models/roommate-post.model');
const Conversation = require('../../models/conversation.model');
const Message = require('../../models/message.model');
const PlatformReview = require('../../models/platform-review.model');

let server;
let baseUrl;

const startTestServer = async () => {
  await connectDB();
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  return { app, server, baseUrl };
};

const stopTestServer = async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDB();
};

const clearTestData = async (prefix = 'test') => {
  const matchedUsers = await User.find({
    email: { $regex: new RegExp(`@${prefix}\\.tronest\\.com$`, 'i') }
  })
    .select('_id')
    .lean();
  const userIds = matchedUsers.map((u) => u._id);

  await Promise.all([
    userIds.length > 0
      ? LandlordVerification.deleteMany({ userId: { $in: userIds } })
      : Promise.resolve(),
    userIds.length > 0
      ? PropertyProof.deleteMany({ landlordId: { $in: userIds } })
      : Promise.resolve(),
    userIds.length > 0
      ? RoommatePost.deleteMany({ authorId: { $in: userIds } })
      : Promise.resolve(),
    userIds.length > 0
      ? Conversation.find({ participants: { $in: userIds } })
          .select('_id')
          .lean()
          .then(async (convs) => {
            const cIds = convs.map((c) => c._id);
            if (cIds.length > 0) {
              await Message.deleteMany({ conversationId: { $in: cIds } });
              await Conversation.deleteMany({ _id: { $in: cIds } });
            }
          })
      : Promise.resolve(),
    userIds.length > 0
      ? PlatformReview.deleteMany({ userId: { $in: userIds } })
      : Promise.resolve(),
    User.deleteMany({ email: { $regex: new RegExp(`@${prefix}\\.tronest\\.com$`, 'i') } }),
    ForgotPassword.deleteMany({ email: { $regex: new RegExp(`@${prefix}\\.tronest\\.com$`, 'i') } }),
    Room.deleteMany({ title: { $regex: new RegExp(`^\\[${prefix.toUpperCase()}\\]`) } }),
    Category.deleteMany({ slug: { $regex: new RegExp(`^${prefix}-`) } }),
    Favorite.deleteMany({})
  ]);
};

module.exports = {
  startTestServer,
  stopTestServer,
  clearTestData,
  getBaseUrl: () => baseUrl
};
