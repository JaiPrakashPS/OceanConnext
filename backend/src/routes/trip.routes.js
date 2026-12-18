const express = require('express');
const router = express.Router();
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');
const { startTrip, syncTrip, getMyTrips, getBoatCrewStatus } = require('../controllers/trip.controller');

router.use(authenticate);

router.post('/start', authorize('fisherman'), startTrip);
router.post('/sync', authorize('fisherman'), syncTrip);
router.get('/my', authorize('fisherman'), getMyTrips);
router.get('/boat/:boatId/status', authorize('officer', 'admin'), getBoatCrewStatus);

module.exports = router;
