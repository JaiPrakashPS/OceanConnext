require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');
const { port } = require('./config/env');

const { seedHistoricalPrices, syncDailyPrices } = require('./services/fmpis.service');
const { runAggregation } = require('./services/recommendationAggregator');
const cron = require('node-cron');
const { runFmpisScraper } = require('./services/fmpisScraper.service');

const startServer = async () => {
  await connectDB();

  // Seed historical fish price data
  await seedHistoricalPrices();

  // Schedule daily synchronization task (every 24 hours)
  setInterval(async () => {
    try {
      console.log('🔄 Running daily fish market price sync...');
      await syncDailyPrices();
    } catch (err) {
      console.error('❌ Daily sync error:', err.message);
    }
  }, 24 * 60 * 60 * 1000);

  // Schedule catch recommendation aggregation every 6 hours
  setInterval(async () => {
    try {
      await runAggregation();
    } catch (err) {
      console.error('❌ Recommendation aggregation error:', err.message);
    }
  }, 6 * 60 * 60 * 1000);

  // Schedule daily FMPIS price scraper at 07:30 IST (Section 8 S1)
  cron.schedule(
    '30 7 * * *',
    async () => {
      try {
        console.log('🐟 Running scheduled 07:30 IST FMPIS price scraper...');
        await runFmpisScraper();
      } catch (err) {
        console.error('❌ FMPIS scraper error:', err.message);
      }
    },
    { timezone: 'Asia/Kolkata' }
  );

  const server = app.listen(port, () => {
    console.log(`\n🚀 OceanConnect API running on port ${port}`);
    console.log(`📍 Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`🔗 Health: http://localhost:${port}/health`);
    console.log(`🔗 API: http://localhost:${port}/api/v1\n`);
  });

  // Graceful shutdown
  process.on('SIGTERM', () => {
    console.log('SIGTERM received. Shutting down gracefully...');
    server.close(() => {
      console.log('HTTP server closed.');
      process.exit(0);
    });
  });

  process.on('unhandledRejection', (err) => {
    console.error('💥 Unhandled Promise Rejection:', err.message);
    server.close(() => process.exit(1));
  });
};

startServer();
