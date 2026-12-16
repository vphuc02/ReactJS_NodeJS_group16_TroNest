const express = require('express');
const router = express.Router();

const homeRoutes = require('./home.route');
const roomRoutes = require('./room.route');
const authRoutes = require('./auth.route');
const favoriteRoutes = require('./favorite.route');
const profileRoutes = require('./profile.route');
const landlordRoutes = require('./landlord.route');
const roommateRoutes = require('./roommate.route');
const chatRoutes = require('./chat.route');
const reviewRoutes = require('./review.route');

router.use('/', authRoutes);
router.use('/', homeRoutes);
router.use('/rooms', roomRoutes);
router.use('/roommates', roommateRoutes);
router.use('/chat', chatRoutes);
router.use('/favorites', favoriteRoutes);
router.use('/reviews', reviewRoutes);
router.use('/profile', profileRoutes);
router.use('/user/profile', profileRoutes);
router.use('/account', profileRoutes);
router.use('/customer/profile', profileRoutes);
router.use('/landlords', landlordRoutes);
router.use('/chu-tro', landlordRoutes);
router.use('/landlord-detail', landlordRoutes);

module.exports = router;
