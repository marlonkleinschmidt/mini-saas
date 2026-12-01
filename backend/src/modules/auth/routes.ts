// §14.4 — rotas de autenticação. Públicas: csrf, register, login, refresh (todas as mutações exigem
// o CSRF, anônimo antes do login). As demais exigem sessão. Forgot/reset e convites: Sprint 3.
import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from '@mini-saas/shared';
import { Router } from 'express';

import { authenticate } from '../../core/middlewares/authenticate.js';
import { rateLimits } from '../../core/middlewares/rate-limit.js';
import { validate } from '../../core/middlewares/validate.js';

import { authController as controller } from './controller.js';

const requireSession = [authenticate, rateLimits.authenticated];

export const authRouter = Router();

authRouter.get('/csrf', controller.csrf);
authRouter.post(
  '/register',
  rateLimits.register,
  validate({ body: registerSchema }),
  controller.register,
);
authRouter.post('/login', rateLimits.login, validate({ body: loginSchema }), controller.login);
authRouter.post('/refresh', rateLimits.refresh, controller.refresh);

authRouter.post('/logout', ...requireSession, controller.logout);
authRouter.post('/logout-all', ...requireSession, controller.logoutAll);
authRouter.get('/me', ...requireSession, controller.me);
authRouter.patch(
  '/me',
  ...requireSession,
  validate({ body: updateProfileSchema }),
  controller.updateProfile,
);
authRouter.post(
  '/change-password',
  ...requireSession,
  validate({ body: changePasswordSchema }),
  controller.changePassword,
);
