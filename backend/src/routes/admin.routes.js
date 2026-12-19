const express = require('express');
const router = express.Router();
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');
const { getOverview, getUsers, updateUserStatus, createOfficer, getOfficers, getAuditLogs } = require('../controllers/admin.controller');
const { listBoundaryVersions, createBoundaryVersion, updateBoundaryVersionStatus } = require('../controllers/boundary.controller');
const { getCatchReportSummary, deleteSyntheticCatches, getAllCatchReportsAdmin, getCellFeedbackAdmin } = require('../controllers/catch.controller');
const { getPriceRuns, getPriceStatus, importManualCsv } = require('../controllers/harbourPrice.controller');

router.use(authenticate);

router.get('/overview', authorize('admin'), getOverview);
router.get('/users', authorize('admin', 'officer'), getUsers);
router.put('/users/:id/status', authorize('admin'), updateUserStatus);
router.post('/officers', authorize('admin'), createOfficer);
router.get('/officers', authorize('admin'), getOfficers);
router.get('/audit-logs', authorize('admin'), getAuditLogs);
router.get('/boundary-versions', authorize('admin'), listBoundaryVersions);
router.post('/boundary-versions', authorize('admin'), createBoundaryVersion);
router.patch('/boundary-versions/:id', authorize('admin'), updateBoundaryVersionStatus);
router.get('/catches/summary', authorize('admin'), getCatchReportSummary);
router.get('/catches/reports', authorize('admin'), getAllCatchReportsAdmin);
router.get('/catches/feedback/:cellId', authorize('admin'), getCellFeedbackAdmin);
router.delete('/catches', authorize('admin'), deleteSyntheticCatches);
router.get('/price-runs', authorize('admin'), getPriceRuns);
router.get('/price-status', authorize('admin'), getPriceStatus);
router.post('/harbour-prices', authorize('admin'), importManualCsv);

module.exports = router;
