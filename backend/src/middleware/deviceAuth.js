const crypto = require('crypto');
const env = require('../config/env');

/**
 * Authenticates ESP32 LoRa sender devices and the laptop USB serial gateway
 * using the shared secret configured in LORA_DEVICE_TOKEN via X-Device-Token.
 */
const deviceAuth = (req, res, next) => {
  const configuredToken = env.loraDeviceToken;
  if (!configuredToken) {
    return res.status(503).json({
      success: false,
      message: 'LoRa device authentication is not configured on the server.',
    });
  }

  const provided = req.headers['x-device-token'];
  if (!provided || typeof provided !== 'string') {
    return res.status(401).json({
      success: false,
      message: 'Missing X-Device-Token header.',
    });
  }

  const expectedBuf = Buffer.from(configuredToken, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');

  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return res.status(401).json({
      success: false,
      message: 'Invalid device token.',
    });
  }

  next();
};

module.exports = deviceAuth;
