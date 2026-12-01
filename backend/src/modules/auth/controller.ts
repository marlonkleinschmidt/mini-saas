// §14.4 — controller de auth: lê `req.validated`, chama o service e aplica os cookies de sessão.
import { AppError } from '../../base/errors/index.js';
import { BaseController } from '../../base/http/base-controller.js';
import { cookieNames } from '../../core/config.js';
import { getAuth } from '../../core/middlewares/authenticate.js';
import {
  ANONYMOUS_CSRF_SESSION,
  assertCsrf,
  createCsrfToken,
  csrfSessionFromAccessToken,
} from '../../core/middlewares/csrf.js';

import {
  clearSessionCookies,
  readCookie,
  setAccessCookie,
  setCsrfCookie,
  setSessionCookies,
} from './cookies.js';
import { authService, type AuthService, type RequestMeta } from './service.js';

import type {
  AcceptInvitationInput,
  ChangePasswordInput,
  ForgotPasswordInput,
  InvitationTokenParams,
  LoginInput,
  MessageDTO,
  RegisterInput,
  ResetPasswordInput,
  UpdateProfileInput,
} from '@mini-saas/shared';
import type { Request, RequestHandler, Response } from 'express';

const requestMeta = (req: Request): RequestMeta => ({
  ip: req.ip ?? '',
  userAgent: req.get('user-agent') ?? '',
});

/** Fim da sessão no navegador: remove access/refresh e deixa um CSRF anônimo para o próximo login. */
function endBrowserSession(res: Response): void {
  clearSessionCookies(res);
  setCsrfCookie(res, createCsrfToken(ANONYMOUS_CSRF_SESSION));
}

class AuthController extends BaseController<AuthService> {
  csrf: RequestHandler = async (req, res) => {
    const sessionId = await this.service.resolveCsrfSession(
      csrfSessionFromAccessToken(req),
      readCookie(req, cookieNames.refresh),
    );
    const csrfToken = createCsrfToken(sessionId);
    setCsrfCookie(res, csrfToken);
    this.ok(res, { csrfToken });
  };

  register: RequestHandler = async (req, res) => {
    const input = req.validated.body as RegisterInput;
    const { session, cookies } = await this.service.register(input, requestMeta(req));
    setSessionCookies(res, cookies);
    this.created(res, session);
  };

  login: RequestHandler = async (req, res) => {
    const input = req.validated.body as LoginInput;
    const { session, cookies } = await this.service.login(input, requestMeta(req));
    setSessionCookies(res, cookies);
    this.ok(res, session);
  };

  refresh: RequestHandler = async (req, res) => {
    try {
      const { session, cookies } = await this.service.refresh(
        readCookie(req, cookieNames.refresh),
        requestMeta(req),
        (sessionId) => assertCsrf(req, sessionId),
      );
      setSessionCookies(res, cookies);
      this.ok(res, session);
    } catch (err) {
      // Sessão inválida: limpa os cookies. Falha de CSRF não mexe nos cookies (pode ser forjada).
      if (err instanceof AppError && err.code !== 'CSRF_INVALID') endBrowserSession(res);
      throw err;
    }
  };

  logout: RequestHandler = async (req, res) => {
    await this.service.logout(getAuth(req));
    endBrowserSession(res);
    this.noContent(res);
  };

  logoutAll: RequestHandler = async (req, res) => {
    await this.service.logoutAll(getAuth(req));
    endBrowserSession(res);
    this.noContent(res);
  };

  me: RequestHandler = async (req, res) => {
    this.ok(res, await this.service.me(getAuth(req)));
  };

  updateProfile: RequestHandler = async (req, res) => {
    const input = req.validated.body as UpdateProfileInput;
    this.ok(res, await this.service.updateProfile(getAuth(req), input));
  };

  changePassword: RequestHandler = async (req, res) => {
    const input = req.validated.body as ChangePasswordInput;
    setAccessCookie(res, await this.service.changePassword(getAuth(req), input));
    this.noContent(res);
  };

  forgotPassword: RequestHandler = (req, res) => {
    const input = req.validated.body as ForgotPasswordInput;
    this.service.requestPasswordReset(input, requestMeta(req));
    const body: MessageDTO = {
      message:
        'Se houver uma conta com este email, enviaremos um link para redefinir a senha em instantes.',
    };
    this.accepted(res, body);
  };

  resetPassword: RequestHandler = async (req, res) => {
    await this.service.resetPassword(req.validated.body as ResetPasswordInput);
    this.noContent(res);
  };

  previewInvitation: RequestHandler = async (req, res) => {
    const { token } = req.validated.params as InvitationTokenParams;
    this.ok(res, await this.service.previewInvitation(token));
  };

  acceptInvitation: RequestHandler = async (req, res) => {
    const input = req.validated.body as AcceptInvitationInput;
    const { session, cookies } = await this.service.acceptInvitation(input, requestMeta(req));
    setSessionCookies(res, cookies);
    this.created(res, session);
  };
}

export const authController = new AuthController(authService);
