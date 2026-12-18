const express = require('express');
const router = express.Router();
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');
const { getConsent, recordConsent, enableBorderAlert } = require('../controllers/borderConsent.controller');

router.use(authenticate);

router.get('/fisherman/:id', getConsent);
router.post('/fisherman/:id', authorize('fisherman'), recordConsent);
router.put('/fisherman/:id/enable', authorize('officer', 'admin'), enableBorderAlert);

module.exports = router;
