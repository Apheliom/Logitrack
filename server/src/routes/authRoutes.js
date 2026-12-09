const express = require('express');
const router = express.Router();
const { register, login, getMe, submitKYC, updateProfile, changePassword } = require('../controllers/authController');
const { verifyToken } = require('../middleware/auth');

router.post('/register', register);
router.post('/login', login);
router.get('/me', verifyToken, getMe);
router.put('/profile', verifyToken, updateProfile);
router.put('/password', verifyToken, changePassword);
router.post('/kyc/submit', verifyToken, submitKYC);

module.exports = router;
