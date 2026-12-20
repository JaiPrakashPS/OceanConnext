const express = require('express');
const router = express.Router();
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');
const deviceAuth = require('../middleware/deviceAuth');
const {
  createSOS,
  syncSOS,
  getSOSRequests,
  updateSOSStatus,
  getPendingLoRaMessages,
  reportLoRaResult,
  receiveGatewayPacket,
  getSOSStatusByMessageId,
  getActiveSOS,
} = require('../controllers/sos.controller');

// Hardware & Serial Gateway routes (authenticated via X-Device-Token)
router.get('/lora/pending', deviceAuth, getPendingLoRaMessages);
router.post('/lora/result', deviceAuth, reportLoRaResult);
router.post('/lora/gateway', deviceAuth, receiveGatewayPacket);

// App & Admin Dashboard routes (authenticated via JWT)
router.use(authenticate);

router.post('/', authorize('fisherman'), createSOS);
router.post('/sync', authorize('fisherman'), syncSOS);
router.get('/active', authorize('fisherman'), getActiveSOS);
router.get('/status/:messageId', authorize('fisherman', 'officer', 'admin'), getSOSStatusByMessageId);
router.get('/', authorize('officer', 'admin'), getSOSRequests);
router.put('/:id/status', authorize('officer', 'admin'), updateSOSStatus);
router.patch('/:id/status', authorize('officer', 'admin'), updateSOSStatus); // PATCH alias

module.exports = router;
