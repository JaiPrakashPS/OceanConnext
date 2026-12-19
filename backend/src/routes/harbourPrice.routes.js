const express = require('express');
const router = express.Router();
const { getMarkets, getLatestPrices } = require('../controllers/harbourPrice.controller');

router.get('/markets', getMarkets);
router.get('/latest', getLatestPrices);

module.exports = router;
