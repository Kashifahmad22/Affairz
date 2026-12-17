import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env';
import { prisma } from './lib/prisma';
import { errorHandler } from './middleware/error';
import authRoutes from './modules/auth/routes';
import newsRoutes from './modules/news/routes';
import pyqRoutes from './modules/pyq/routes';
import adminNewsRoutes from './modules/news/adminRoutes';
import adminSourceRoutes from './modules/sources/adminRoutes';
import adminPyqRoutes from './modules/pyq/adminRoutes';
import mappingRoutes from './modules/mappings/routes';
import practiceRoutes from './modules/practice/routes';
import { requireAdmin, requireAuth } from './middleware/auth';
import catalogRoutes, { adminCatalogRouter } from './modules/catalog/routes';
import bookmarkRoutes from './modules/bookmarks/routes';
import adminImportRoutes from './modules/imports/adminRoutes';
import adminEvalRoutes from './modules/eval/adminRoutes';
import adminDashboardRoutes from './modules/admin/dashboardRoutes';
export const app = express();
app.set('trust proxy', 1); // behind the host's load balancer: use the real client address for rate limits
app.use(helmet());
app.use(cors({
  origin: (requestOrigin, callback) => {
    if (!requestOrigin || env.webOrigins.includes(requestOrigin)) return callback(null, true);
    return callback(new Error(`CORS origin not allowed: ${requestOrigin}`));
  },
}));
app.use('/api/v1/admin/imports', requireAuth, requireAdmin, express.json({ limit: '10mb' }), adminImportRoutes);
app.use('/api/v1/admin/eval', requireAuth, requireAdmin, express.json({ limit: '10mb' }), adminEvalRoutes);
app.use(express.json({ limit: '1mb' }));
app.get('/api/v1/health', (_req, res) => res.json({ success: true, data: { status: 'ok', service: 'affairz-api' } }));
app.use('/api/v1/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 50 }), authRoutes);
app.use('/api/v1/news', newsRoutes); app.use('/api/v1/pyqs', pyqRoutes);
app.use('/api/v1/practice', practiceRoutes);
app.use('/api/v1/bookmarks', bookmarkRoutes);
app.use('/api/v1/catalog', catalogRoutes);
app.use('/api/v1/admin/news', requireAuth, requireAdmin, adminNewsRoutes);
app.use('/api/v1/admin/sources', requireAuth, requireAdmin, adminSourceRoutes);
app.use('/api/v1/admin/pyqs', requireAuth, requireAdmin, adminPyqRoutes);
app.use('/api/v1/admin', requireAuth, requireAdmin, mappingRoutes);
app.use('/api/v1/admin', requireAuth, requireAdmin, adminDashboardRoutes);
app.use('/api/v1/admin', requireAuth, requireAdmin, adminCatalogRouter);
app.use('/api/v1', (_req, res) => res.status(404).json({ success: false, error: { message: 'Route not found' } }));
app.use(errorHandler);
if (require.main === module) app.listen(env.API_PORT, () => console.log(`Affairz API listening on ${env.API_PORT}`));
process.on('SIGINT', async () => { await prisma.$disconnect(); process.exit(0); });
