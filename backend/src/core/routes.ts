// Registro das rotas de todos os módulos (§8, §11.6 passo 9). Rotas fechadas por padrão: cada
// rota declara `authenticate` + `authorize` (exceto as públicas 🌐 da §14).
import { aiRouter } from '../modules/ai/routes.js';
import { authRouter } from '../modules/auth/routes.js';
import { chatRouter } from '../modules/chat/routes.js';
import { invitationsRouter } from '../modules/invitations/routes.js';
import { mediaRouter } from '../modules/media/routes.js';
import { notificationsRouter } from '../modules/notifications/routes.js';
import { platformRouter } from '../modules/platform/routes.js';
import { productsRouter } from '../modules/products/routes.js';
import { reportsRouter } from '../modules/reports/routes.js';
import { tasksRouter } from '../modules/tasks/routes.js';
import { tenantRouter } from '../modules/tenants/routes.js';
import { usersRouter } from '../modules/users/routes.js';

import type { Express } from 'express';

export function registerRoutes(app: Express): void {
  app.use('/api/auth', authRouter);
  app.use('/api/tenant', tenantRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/invitations', invitationsRouter);
  app.use('/api/products', productsRouter);
  app.use('/api/media', mediaRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/tasks', tasksRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/chat', chatRouter);
  app.use('/api/platform', platformRouter);
}
