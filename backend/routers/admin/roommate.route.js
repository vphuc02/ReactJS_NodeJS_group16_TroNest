const express = require('express');
const router = express.Router();
const roommateController = require('../../controllers/admin/roommate.controller');

router.get('/', roommateController.index);
router.get('/detail/:id', roommateController.detail);
router.post('/approve/:id', roommateController.approve);
router.post('/reject/:id', roommateController.reject);
router.post('/delete/:id', roommateController.delete);
router.delete('/delete/:id', roommateController.delete);

module.exports = router;
