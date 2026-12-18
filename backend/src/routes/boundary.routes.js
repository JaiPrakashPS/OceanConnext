const express = require('express');
const router = express.Router();
const { getManifest, downloadBoundaryFile } = require('../controllers/boundary.controller');

router.get('/manifest', getManifest);
router.get('/files/:version/:name', downloadBoundaryFile);

module.exports = router;
