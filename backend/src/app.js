const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const errorHandler = require('./middleware/errorHandler');

// Route imports
const authRoutes = require('./routes/auth.routes');
const profileRoutes = require('./routes/profile.routes');
const boatRoutes = require('./routes/boat.routes');
const catchRoutes = require('./routes/catch.routes');
const fishingZoneRoutes = require('./routes/fishingZone.routes');
const sosRoutes = require('./routes/sos.routes');
const complaintRoutes = require('./routes/complaint.routes');
const marketPriceRoutes = require('./routes/marketPrice.routes');
const fishPriceRoutes = require('./routes/fishPrice.routes');
const schemeRoutes = require('./routes/scheme.routes');
const notificationRoutes = require('./routes/notification.routes');
const weatherRoutes = require('./routes/weather.routes');
const analyticsRoutes = require('./routes/analytics.routes');
const adminRoutes = require('./routes/admin.routes');
const boundaryRoutes = require('./routes/boundary.routes');
const borderConsentRoutes = require('./routes/borderConsent.routes');
const tripRoutes = require('./routes/trip.routes');
const recommendationRoutes = require('./routes/recommendation.routes');
const harbourPriceRoutes = require('./routes/harbourPrice.routes');
const authenticate = require('./middleware/authenticate');
const authorize = require('./middleware/authorize');
const { submitFeedback } = require('./controllers/recommendation.controller');
const { getBoatCatches } = require('./controllers/catch.controller');

const app = express();

// ─── Security middleware ───────────────────────────────────────────────────
// Disable Content-Security-Policy in dev (it blocks admin panel API calls)
app.use(helmet({
  contentSecurityPolicy: process.env.NODE_ENV === 'production',
  crossOriginEmbedderPolicy: false,
}));
app.use(cors({
  origin: true,  // reflect the request origin — allows all in dev
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// ─── Rate limiting ─────────────────────────────────────────────────────────
const isDev = process.env.NODE_ENV !== 'production';
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isDev ? 5000 : 300,
  message: { success: false, message: 'Too many requests. Please try again later.' },
});
app.use('/api', limiter);

// Stricter limiter for auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 200 : 20,
  message: { success: false, message: 'Too many auth attempts. Please try again in 15 minutes.' },
});

// ─── Body parsing ──────────────────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ─── Logging ───────────────────────────────────────────────────────────────
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// ─── Health check ─────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({
    success: true,
    service: 'OceanConnect API',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
  });
});

// ─── API Routes ────────────────────────────────────────────────────────────
const API_PREFIX = '/api/v1';

app.use(`${API_PREFIX}/auth`, authLimiter, authRoutes);
app.use(`${API_PREFIX}/profile`, profileRoutes);
app.use(`${API_PREFIX}/boats`, boatRoutes);
app.use(`${API_PREFIX}/catches`, catchRoutes);
app.use(`${API_PREFIX}/fishing-zones`, fishingZoneRoutes);
app.use(`${API_PREFIX}/sos`, sosRoutes);
app.use(`${API_PREFIX}/complaints`, complaintRoutes);
app.use(`${API_PREFIX}/market-prices`, marketPriceRoutes);
app.use(`${API_PREFIX}/fish-prices`, fishPriceRoutes);
app.use(`${API_PREFIX}/schemes`, schemeRoutes);
app.use(`${API_PREFIX}/notifications`, notificationRoutes);
app.use(`${API_PREFIX}/weather`, weatherRoutes);
app.use(`${API_PREFIX}/analytics`, analyticsRoutes);
app.use(`${API_PREFIX}/admin`, adminRoutes);
app.use(`${API_PREFIX}/boundary`, boundaryRoutes);
app.use(`${API_PREFIX}/consent`, borderConsentRoutes);
app.use(`${API_PREFIX}/trips`, tripRoutes);
app.use(`${API_PREFIX}/recommendations`, recommendationRoutes);
app.use(`${API_PREFIX}/harbour-prices`, harbourPriceRoutes);
app.post(`${API_PREFIX}/feedback`, authenticate, authorize('fisherman'), submitFeedback);
app.get(`${API_PREFIX}/boat/:boatId/catches`, authenticate, authorize('officer', 'admin'), getBoatCatches);

// ─── 404 Handler ──────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.method} ${req.url} not found.` });
});

// ─── Global error handler ─────────────────────────────────────────────────
app.use(errorHandler);

module.exports = app;
