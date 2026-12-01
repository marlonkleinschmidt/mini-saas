// §14.4 — /api/auth. Login, cadastro, aceite de convite e refresh devolvem a sessão nos cookies.
import { api, ApiError } from '../../../lib/api';

import type {
  AcceptInvitationInput,
  AuthSessionDTO,
  ChangePasswordInput,
  ForgotPasswordInput,
  InvitationPreviewDTO,
  LoginInput,
  MeDTO,
  MessageDTO,
  RegisterInput,
  ResetPasswordInput,
  UpdateProfileInput,
  UserDTO,
} from '@mini-saas/shared';

type Data<T> = { data: T };

/** `GET /api/auth/me`; sem sessão válida (nem após o refresh) devolve `null`. */
export async function getMe(): Promise<MeDTO | null> {
  try {
    const response = await api.get<Data<MeDTO>>('/auth/me');
    return response.data.data;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

// Rotas do próprio fluxo de sessão não tentam refresh em 401 (ex.: credenciais inválidas).
const publicRoute = { skipAuthRefresh: true };

export async function login(input: LoginInput): Promise<AuthSessionDTO> {
  const response = await api.post<Data<AuthSessionDTO>>('/auth/login', input, publicRoute);
  return response.data.data;
}

export async function register(input: RegisterInput): Promise<AuthSessionDTO> {
  const response = await api.post<Data<AuthSessionDTO>>('/auth/register', input, publicRoute);
  return response.data.data;
}

export async function logout(): Promise<void> {
  await api.post('/auth/logout');
}

export async function logoutAll(): Promise<void> {
  await api.post('/auth/logout-all');
}

export async function forgotPassword(input: ForgotPasswordInput): Promise<MessageDTO> {
  const response = await api.post<Data<MessageDTO>>('/auth/forgot-password', input, publicRoute);
  return response.data.data;
}

export async function resetPassword(input: ResetPasswordInput): Promise<void> {
  await api.post('/auth/reset-password', input, publicRoute);
}

export async function getInvitationPreview(token: string): Promise<InvitationPreviewDTO> {
  const response = await api.get<Data<InvitationPreviewDTO>>(
    `/auth/invitations/${encodeURIComponent(token)}`,
    publicRoute,
  );
  return response.data.data;
}

export async function acceptInvitation(input: AcceptInvitationInput): Promise<AuthSessionDTO> {
  const response = await api.post<Data<AuthSessionDTO>>(
    '/auth/invitations/accept',
    input,
    publicRoute,
  );
  return response.data.data;
}

export async function updateProfile(input: UpdateProfileInput): Promise<UserDTO> {
  const response = await api.patch<Data<UserDTO>>('/auth/me', input);
  return response.data.data;
}

export async function changePassword(input: ChangePasswordInput): Promise<void> {
  await api.post('/auth/change-password', input);
}
