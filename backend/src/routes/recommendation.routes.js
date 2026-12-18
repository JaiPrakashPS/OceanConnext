const express = require('express');
const router = express.Router();
const { getRecommendations, getRecommendationFile } = require('../controllers/recommendation.controller');

router.get('/', getRecommendations);
router.get('/file', getRecommendationFile);

module.exports = router;
