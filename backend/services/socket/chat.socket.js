const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../../models/user.model');
const Conversation = require('../../models/conversation.model');
const { JWT_SECRET, USER_STATUS } = require('../../configs/system.config');

let ioInstance = null;

const parseCookies = (cookieHeader = '') => {
  const result = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return result;

  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
};

const buildAllowedOriginsChecker = () => {
  const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  return (origin, callback) => {
    if (!origin) return callback(null, true);
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
      return callback(null, true);
    }
    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Not allowed by CORS'));
  };
};

const initSocket = (httpServer) => {
  if (ioInstance) return ioInstance;

  ioInstance = new Server(httpServer, {
    cors: {
      origin: buildAllowedOriginsChecker(),
      credentials: true,
      methods: ['GET', 'POST']
    }
  });

  // Xác thực JWT qua HttpOnly Cookie hoặc handshake.auth.token
  ioInstance.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers?.cookie);
      const authToken = socket.handshake.auth?.token;
      const token = authToken || cookies.token || cookies.token_admin;

      if (!token) {
        return next(new Error('UNAUTHORIZED'));
      }

      const decoded = jwt.verify(token, JWT_SECRET);
      const user = await User.findById(decoded.id).select('_id fullName avatar role status isBlocked').lean();

      if (!user || user.isBlocked || user.status === USER_STATUS.INACTIVE) {
        return next(new Error('UNAUTHORIZED'));
      }

      socket.user = user;
      return next();
    } catch {
      return next(new Error('UNAUTHORIZED'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const userId = String(socket.user._id);
    socket.join(`user:${userId}`);

    socket.on('chat:join', async (conversationId) => {
      if (!mongoose.Types.ObjectId.isValid(conversationId)) return;
      const isParticipant = await Conversation.exists({
        _id: conversationId,
        participants: socket.user._id
      });
      if (isParticipant) {
        socket.join(`conv:${conversationId}`);
      }
    });

    socket.on('chat:leave', (conversationId) => {
      if (!conversationId) return;
      socket.leave(`conv:${conversationId}`);
    });

    socket.on('chat:typing', async (conversationId) => {
      if (!mongoose.Types.ObjectId.isValid(conversationId)) return;
      const isParticipant = await Conversation.exists({
        _id: conversationId,
        participants: socket.user._id
      });
      if (!isParticipant) return;
      socket.to(`conv:${conversationId}`).emit('chat:typing', {
        conversationId,
        userId,
        fullName: socket.user.fullName
      });
    });

    socket.on('chat:stop_typing', (conversationId) => {
      if (!mongoose.Types.ObjectId.isValid(conversationId)) return;
      socket.to(`conv:${conversationId}`).emit('chat:stop_typing', {
        conversationId,
        userId
      });
    });
  });

  return ioInstance;
};

const getIO = () => ioInstance;

module.exports = {
  initSocket,
  getIO
};
