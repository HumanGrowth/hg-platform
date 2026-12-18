import axios, { type AxiosInstance } from "axios";

import { useAuthStore } from "@/lib/auth-store";
import type { DashboardLayout } from "@/lib/dashboard-layout";
import { getCopy } from "@/lib/i18n";
import { toast } from "@/lib/toast-store";
import type {
  ContentFeedbackIn,
  ContentFeedbackOut,
  ContentFeedbackSummaryItem,
  OrgModule,
  Perspective,
  PerspectiveContentType,
  PerspectiveInput,
  PerspectiveSummary,
  BehaviorMatrix,
  DimensionPillarTips,
  PillarFeedback,
  CustomPath,
  CustomPathScope,
  MyBehaviorEvaluation,
  MyPath,
  OnboardingStatus,
  ResolvedCustomPath,
  SavedTip,
  Area,
  BulkImportResponse,
  SendInvitationsResponse,
  Company,
  CompanyAccess,
  CompanyAccessCode,
  CompanyLifecycleEventsPage,
  CompanyStatusChange,
  CompanyStatusChangeResult,
  LicenseProjection,
  CompanyMember,
  CompanyOrg,
  AdminUser,
  AssessmentDimensionCode,
  AssessmentSession,
  AssignableUnit,
  AuthResult,
  BlockProgressOut,
  ModuleAssignment,
  CareerPath,
  CommunityEvent,
  CommunityEventInput,
  Enrollment,
  FinalizeResult,
  HomeDashboard,
  InviteInfo,
  InteractiveLast,
  InteractiveSubmitOut,
  LearningUnitAttempt,
  LearningUnitDetail,
  LearningUnitFeed,
  LearningUnitFeedItem,
  ManagerWidgets,
  Me,
  MeWidgets,
  MyBadge,
  NotificationPreferences,
  SetNotificationPreferencesPayload,
  TimelineEvent,
  Org,
  OrgInsights,
  OrgMetrics,
  OrgWidgets,
  PaginatedUsers,
  DimensionProgression,
  DimensionResult,
  QuizSubmitPayload,
  QuizSubmitResponse,
  RadarHistory,
  SessionKind,
  TeamFilters,
  TeamMemberDetail,
  TeamResponse,
  UserCustomPath,
  UserMetrics,
  UserRole,
  AdminSupportTicketDetail,
  AdminSupportTicketList,
  AdminSupportTicketPatch,
  PublicSupportTicketCreate,
  SupportCategory,
  SupportStatus,
  SupportTicketCreate,
  SupportTicketDetail,
  SupportTicketList,
} from "@/lib/types";

const BACKEND = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

/** Llama a una API route de Next (gestiona la cookie httpOnly del refresh). */
async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = res.status === 204 ? null : await res.json();
  if (!res.ok) {
    const detail = data?.detail;
    // 403 de empresa (ADR-0016): `detail` es un objeto {code, message, grace_ends_at}.
    if (detail && typeof detail === "object" && typeof detail.code === "string") {
      throw new ApiError(detail.message ?? "request failed", res.status, detail.code);
    }
    throw new ApiError(detail ?? "request failed", res.status);
  }
  return data as T;
}

export class ApiError extends Error {
  status: number;
  /** Código del error de empresa (`company_*`), si el backend lo envió. */
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const COMPANY_CODES: readonly CompanyAccessCode[] = [
  "company_read_only",
  "company_suspended",
  "company_terminated",
];

export interface CompanyAccessError {
  code: CompanyAccessCode;
  message: string;
  graceEndsAt: string | null;
}

/** ¿El error es el 409 `license_overage` del envío de invitaciones (LC-06)? Devuelve los
 * números del sobrecupo, o null si es cualquier otro error. */
export function licenseOverageError(err: unknown): LicenseProjection | null {
  if (!axios.isAxiosError(err) || err.response?.status !== 409) return null;
  const d = (err.response.data as { detail?: unknown } | undefined)?.detail;
  if (!d || typeof d !== "object") return null;
  const o = d as Partial<LicenseProjection> & { code?: string };
  if (o.code !== "license_overage") return null;
  return {
    active: Number(o.active ?? 0),
    invited: Number(o.invited ?? 0),
    to_invite: Number(o.to_invite ?? 0),
    pool: Number(o.pool ?? 0),
    overage: Number(o.overage ?? 0),
  };
}

/** ¿El error es un 403 de ciclo de vida de empresa? (ApiError de las rutas de
 * sesión, o error de axios del backend). Devuelve null si es cualquier otro. */
export function companyAccessError(err: unknown): CompanyAccessError | null {
  if (err instanceof ApiError) {
    return COMPANY_CODES.includes(err.code as CompanyAccessCode)
      ? { code: err.code as CompanyAccessCode, message: err.message, graceEndsAt: null }
      : null;
  }
  if (axios.isAxiosError(err) && err.response?.status === 403) {
    const d = (err.response.data as { detail?: unknown } | undefined)?.detail;
    if (d && typeof d === "object") {
      const o = d as { code?: string; message?: string; grace_ends_at?: string | null };
      if (COMPANY_CODES.includes(o.code as CompanyAccessCode)) {
        return {
          code: o.code as CompanyAccessCode,
          message: o.message ?? "",
          graceEndsAt: o.grace_ends_at ?? null,
        };
      }
    }
  }
  return null;
}

/** Mensaje legible de un error de la API: `ApiError` (rutas de sesión) o el
 * `detail` que devuelve FastAPI en un error de axios (400/403/409…). Sin esto
 * los endpoints del backend caían siempre en el mensaje genérico. */
export function apiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  if (axios.isAxiosError(err)) {
    const detail = (err.response?.data as { detail?: unknown } | undefined)?.detail;
    if (typeof detail === "string" && detail.trim()) return detail;
    // `detail` como objeto {code, message} (errores de empresa y de ciclo de vida).
    if (detail && typeof detail === "object") {
      const msg = (detail as { message?: unknown }).message;
      if (typeof msg === "string" && msg.trim()) return msg;
    }
  }
  return fallback;
}

// ─────────────── Session ops (vía Next API routes + cookie) ───────────────

export const apiLogin = (email: string, password: string, orgSlug?: string) =>
  postJson<AuthResult>("/api/auth/login", { email, password, orgSlug });

export const apiAcceptInvite = (
  token: string,
  password: string,
  usernameOrEmail: string,
  acceptedTerms: boolean,
) =>
  postJson<AuthResult>("/api/auth/accept-invite", {
    token,
    password,
    usernameOrEmail,
    acceptedTerms,
  });

export const apiForgotPassword = (email: string) =>
  postJson<{ status: string }>("/api/auth/forgot-password", { email });

export const apiResetPassword = (token: string, password: string) =>
  postJson<null>("/api/auth/reset-password", { token, password });

/** Cambio autenticado (NT-02). El backend revoca todas las sesiones al tener éxito. */
export const apiChangePassword = async (current: string, next: string): Promise<void> => {
  await backend.post("/api/v1/auth/me/change-password", {
    current_password: current,
    new_password: next,
  });
};

export const apiValidateResetToken = async (token: string): Promise<void> => {
  await axios.get(`${BACKEND}/api/v1/auth/reset-password/validate`, { params: { token } });
};

/** Rehidrata el access token desde la cookie httpOnly (no recibe el refresh). */
const apiRefreshRaw = () => postJson<AuthResult>("/api/auth/refresh", {});

// El refresh ROTA el token (revoca el viejo, emite uno nuevo — un solo uso).
// Si dos llamadas concurrentes llegan con la misma cookie vieja (p.ej.
// SessionGate montando en una navegación + el interceptor de axios
// reintentando un 401 al mismo tiempo), la segunda pisa una sesión que la
// primera ya revocó y el backend responde 401 "revoked or expired" — eso
// tira al usuario a /login en medio de una navegación válida (visto en
// superadmin al entrar/salir de la gestión de orgs de una empresa). Un solo
// vuelo en curso evita la carrera: todo el que llega mientras hay un refresh
// pendiente espera ESA misma promesa en vez de disparar una rotación propia.
let inFlightRefresh: Promise<AuthResult> | null = null;
export const apiRefresh = (): Promise<AuthResult> => {
  if (!inFlightRefresh) {
    inFlightRefresh = apiRefreshRaw().finally(() => {
      inFlightRefresh = null;
    });
  }
  return inFlightRefresh;
};

export const apiLogout = () => postJson<null>("/api/auth/logout", {});

// ─────────────── Backend-direct (Bearer en memoria) ───────────────

/** Instancia axios contra el backend; inyecta el access token y auto-refresca 1 vez en 401. */
export const backend: AxiosInstance = axios.create({ baseURL: BACKEND, timeout: 15000 });

backend.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

backend.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config as (typeof error.config & { _retried?: boolean }) | undefined;
    if (error.response?.status === 401 && original && !original._retried) {
      original._retried = true;
      try {
        const session = await apiRefresh();
        useAuthStore.getState().setSession(session.user, session.accessToken);
        original.headers = { ...original.headers, Authorization: `Bearer ${session.accessToken}` };
        return backend(original);
      } catch (refreshErr) {
        // Empresa suspendida/terminada: el refresh responde 403 con código de empresa →
        // pantalla de acceso pausado en vez de "sesión expirada" (ADR-0016).
        const blocked = companyAccessError(refreshErr);
        if (blocked && blocked.code !== "company_read_only") {
          useAuthStore.getState().clear();
          if (typeof window !== "undefined") {
            window.location.href = `/acceso-pausado?code=${blocked.code}`;
          }
          return Promise.reject(error);
        }
        // Refresh falló (token revocado/expirado o backend caído): terminar la
        // sesión con feedback y un redirect duro a /login (full reload limpia
        // el estado en memoria de Zustand). Cierra ISSUE-1 (ver FU-03).
        useAuthStore.getState().clear();
        // Toast best-effort en la página actual + redirect duro con ?reason para
        // que /login lo vuelva a mostrar tras el full reload (que limpia Zustand).
        toast("Sesión expirada — iniciá sesión otra vez.", "danger");
        if (typeof window !== "undefined") {
          window.location.href = "/login?reason=expired";
        }
      }
    }
    // Ciclo de vida de la empresa (ADR-0016): suspendida/terminada → pantalla de
    // acceso pausado (la sesión ya no sirve); modo gracia → aviso al intentar una
    // escritura (los GET bloqueados los maneja cada pantalla, sin spamear toasts).
    const access = companyAccessError(error);
    if (access) {
      if (access.code === "company_read_only") {
        if (String(original?.method ?? "get").toLowerCase() !== "get") {
          toast(access.message || getCopy().companyLifecycle.readOnlyToast, "danger");
        }
      } else if (typeof window !== "undefined" && window.location.pathname !== "/acceso-pausado") {
        useAuthStore.getState().clear();
        window.location.href = `/acceso-pausado?code=${access.code}`;
      }
    }
    // Observabilidad en dev: un 422 trae en `detail` qué campo/regla falló
    // (FastAPI). Se loguea solo fuera de producción para diagnosticar payloads
    // sin exponer nada al usuario final.
    if (process.env.NODE_ENV !== "production" && error.response?.status === 422) {
      // eslint-disable-next-line no-console
      console.warn(
        `[api] 422 ${String(original?.method ?? "").toUpperCase()} ${original?.url ?? ""} —`,
        error.response?.data?.detail,
      );
    }
    return Promise.reject(error);
  },
);

export const apiMe = async (): Promise<Me> => {
  const res = await backend.get<Me>("/api/v1/auth/me");
  return res.data;
};

export const apiUpdateMe = async (payload: {
  full_name: string;
  job_title?: string | null;
}): Promise<Me> => {
  const res = await backend.patch<Me>("/api/v1/auth/me", payload);
  return res.data;
};

/** Marca/resetea el tour de onboarding (Release TASK 6). Devuelve el user actualizado. */
export const apiSetOnboardingSeen = async (seen: boolean): Promise<Me> => {
  const res = await backend.post<Me>("/api/v1/auth/me/onboarding-seen", { seen });
  return res.data;
};

export const apiInviteInfo = async (token: string): Promise<InviteInfo> => {
  const res = await axios.get<InviteInfo>(`${BACKEND}/api/v1/auth/invite-info`, {
    params: { token },
  });
  return res.data;
};

// ─────────────── Admin ───────────────

export const apiListOrgs = async (): Promise<{ items: Org[]; total: number }> => {
  const res = await backend.get("/api/v1/admin/orgs");
  return res.data;
};

export const apiCreateOrg = async (payload: Record<string, unknown>): Promise<Org> => {
  const res = await backend.post("/api/v1/admin/orgs", payload);
  return res.data;
};

export const apiCreateInvite = async (
  orgId: string,
  email: string,
  role: string,
  name?: string,
): Promise<{ invite_token: string; invite_url: string; expires_at: string; email: string }> => {
  const body: { email: string; role: string; name?: string } = { email, role };
  if (name && name.trim()) body.name = name.trim();
  const res = await backend.post(`/api/v1/admin/orgs/${orgId}/invite`, body);
  return res.data;
};

/** Sube una imagen (superadmin) → R2. Devuelve la URL pública. */
export const apiUploadImage = async (file: File): Promise<{ url: string }> => {
  const fd = new FormData();
  fd.append("file", file);
  const res = await backend.post<{ url: string }>("/api/v1/admin/upload/image", fd);
  return res.data;
};

export const apiListInvites = async (orgId: string, status?: string) => {
  const res = await backend.get(`/api/v1/admin/orgs/${orgId}/invitations`, {
    params: status ? { status } : undefined,
  });
  return res.data;
};

export const apiRevokeInvite = async (invitationId: string): Promise<void> => {
  await backend.delete(`/api/v1/admin/invitations/${invitationId}`);
};

export const apiListOrgUsers = async (
  orgId: string,
  params?: { status?: string; role?: string; page?: number; page_size?: number },
): Promise<PaginatedUsers> => {
  const res = await backend.get(`/api/v1/admin/orgs/${orgId}/users`, { params });
  return res.data as PaginatedUsers;
};

export const apiUpdateUser = async (
  userId: string,
  payload: Partial<Pick<AdminUser, "is_active" | "role" | "manager_id" | "career_level">>,
): Promise<AdminUser> => {
  const res = await backend.patch(`/api/v1/admin/users/${userId}`, payload);
  return res.data as AdminUser;
};

/** Borrado DEFINITIVO de un usuario — solo superadmin (M2). Irreversible. */
export const apiDeleteUser = async (userId: string): Promise<void> => {
  await backend.delete(`/api/v1/admin/users/${userId}`);
};

// ─────────────── Marketing (público, sin auth) ───────────────

export interface ContactInquiryPayload {
  name: string;
  email: string;
  company?: string;
  role?: string;
  message?: string;
  source?: string;
}

/** Lead del sitio público: POST directo al backend (endpoint sin auth). */
export const apiSubmitInquiry = async (payload: ContactInquiryPayload): Promise<void> => {
  const res = await fetch(`${BACKEND}/api/v1/contact/inquiry`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new ApiError(data?.detail ?? "request failed", res.status);
  }
};

// ─────────────── Catálogo PMM (career paths, auth Bearer) ───────────────

export const apiListPaths = async (): Promise<CareerPath[]> => {
  const res = await backend.get<CareerPath[]>("/api/v1/paths");
  return res.data;
};

// ─────────────── Manager & RRHH (B4-B) ───────────────

/** Dashboard agregado del colaborador (solo su propia data). */
export const apiGetHomeDashboard = async (): Promise<HomeDashboard> => {
  const res = await backend.get<HomeDashboard>("/api/v1/me/home");
  return res.data;
};

// ─────────────── Widgets dashboard v1 (B4-E) ───────────────

export const apiGetMeWidgets = async (): Promise<MeWidgets> => {
  const res = await backend.get<MeWidgets>("/api/v1/me/widgets");
  return res.data;
};

export const apiGetManagerWidgets = async (): Promise<ManagerWidgets> => {
  const res = await backend.get<ManagerWidgets>("/api/v1/manager/me/widgets");
  return res.data;
};

export const apiGetOrgWidgets = async (
  orgId?: string,
  companyId?: string,
): Promise<OrgWidgets> => {
  const res = await backend.get<OrgWidgets>("/api/v1/admin/org/widgets", {
    params: { ...(orgId ? { org_id: orgId } : {}), ...(companyId ? { company_id: companyId } : {}) },
  });
  return res.data;
};

export const apiGetOrgInsights = async (
  orgId?: string,
  companyId?: string,
): Promise<OrgInsights> => {
  const res = await backend.get<OrgInsights>("/api/v1/admin/org/insights", {
    params: { ...(orgId ? { org_id: orgId } : {}), ...(companyId ? { company_id: companyId } : {}) },
  });
  return res.data;
};

export const apiGetDashboardPrefs = async (dashboard: "org"): Promise<DashboardLayout> => {
  const res = await backend.get<DashboardLayout>(`/api/v1/auth/me/dashboard-prefs/${dashboard}`);
  return res.data;
};

export const apiPutDashboardPrefs = async (
  dashboard: "org",
  layout: DashboardLayout,
): Promise<DashboardLayout> => {
  const res = await backend.put<DashboardLayout>(
    `/api/v1/auth/me/dashboard-prefs/${dashboard}`,
    layout,
  );
  return res.data;
};

export const apiResetDashboardPrefs = async (dashboard: "org"): Promise<void> => {
  await backend.delete(`/api/v1/auth/me/dashboard-prefs/${dashboard}`);
};

export const apiGetMyTeam = async (filters?: TeamFilters): Promise<TeamResponse> => {
  const res = await backend.get<TeamResponse>("/api/v1/manager/me/team", { params: filters });
  return res.data;
};

export const apiGetTeamMemberDetail = async (userId: string): Promise<TeamMemberDetail> => {
  const res = await backend.get<TeamMemberDetail>(`/api/v1/manager/users/${userId}/detail`);
  return res.data;
};

/** Progreso + próximos pasos de un reporte — mismo motor que "Mi Ruta" del
 * colaborador (`GET /me/path`), scoped a esa persona. */
export const apiGetTeamMemberPath = async (userId: string): Promise<MyPath> => {
  const res = await backend.get<MyPath>(`/api/v1/manager/users/${userId}/path`);
  return res.data;
};

/** Resultados completos del assessment de un reporte — mismo shape que
 * `/me/results` (incluye `suggested_next_step`), gateado por el mismo
 * consentimiento que `assessment_states`. Alimenta el "plan de acción" del
 * detalle de equipo, calculado con el MISMO `getDimensionInsight` que usa
 * `/dimensiones/{code}` para el propio colaborador. Sin consentimiento: []. */
export const apiGetTeamMemberResults = async (userId: string): Promise<DimensionResult[]> => {
  const res = await backend.get<DimensionResult[]>(`/api/v1/manager/users/${userId}/results`);
  return res.data;
};

// ─────────────────────────── Feedback del manager (FASE 1.2) ───────────────────────────

/** Matriz de comportamientos del pilar en curso del colaborador (+ contexto
 * del resto de pilares de esa dimensión). */
export const apiGetBehaviorMatrix = async (userId: string): Promise<BehaviorMatrix> => {
  const res = await backend.get<BehaviorMatrix>(`/api/v1/admin/users/${userId}/behavior-matrix`);
  return res.data;
};

/** Upsert batch de calificaciones 1..3. Devuelve la matriz actualizada
 * (incluye el `manager_pct` recalculado). */
export const apiUpsertBehaviorEvaluations = async (
  userId: string,
  evaluations: { behavior_id: string; rating: number; note?: string | null }[],
): Promise<BehaviorMatrix> => {
  const res = await backend.put<BehaviorMatrix>(
    `/api/v1/admin/users/${userId}/behavior-evaluations`,
    { evaluations },
  );
  return res.data;
};

/** Feedback de texto por pilar escrito por el manager (lectura del manager/admin). */
export const apiGetPillarFeedback = async (userId: string): Promise<PillarFeedback[]> => {
  const res = await backend.get<PillarFeedback[]>(`/api/v1/admin/users/${userId}/pillar-feedback`);
  return res.data;
};

/** Upsert del feedback vigente de un pilar. */
export const apiUpsertPillarFeedback = async (
  userId: string,
  dimensionCode: string,
  pillarCode: string,
  text: string,
): Promise<PillarFeedback> => {
  const res = await backend.put<PillarFeedback>(
    `/api/v1/admin/users/${userId}/pillar-feedback`,
    { dimension_code: dimensionCode, pillar_code: pillarCode, text },
  );
  return res.data;
};

/** El colaborador lee TODOS sus feedbacks de pilar (pasados y en curso). */
export const apiGetMyPillarFeedback = async (): Promise<PillarFeedback[]> => {
  const res = await backend.get<PillarFeedback[]>("/api/v1/me/pillar-feedback");
  return res.data;
};

/** Tips por dimensión, del pilar en curso (coaching + módulos del pilar). */
export const apiGetMyPillarTips = async (): Promise<DimensionPillarTips[]> => {
  const res = await backend.get<DimensionPillarTips[]>("/api/v1/me/pillar-tips");
  return res.data;
};

export const apiGetMyBehaviorFeedback = async (): Promise<MyBehaviorEvaluation[]> => {
  const res = await backend.get<MyBehaviorEvaluation[]>("/api/v1/me/behavior-feedback");
  return res.data;
};

// ─────────────────────────── Rutas customizables (FASE 2.3) ───────────────────────────

export const apiListCustomPaths = async (params: {
  companyId?: string;
  orgId?: string;
}): Promise<CustomPath[]> => {
  const res = await backend.get<CustomPath[]>("/api/v1/admin/custom-paths", {
    params: { company_id: params.companyId, org_id: params.orgId },
  });
  return res.data;
};

export const apiCreateCustomPath = async (
  body: { name: string; description?: string | null; scope: CustomPathScope; org_id?: string },
  companyId?: string,
): Promise<CustomPath> => {
  const res = await backend.post<CustomPath>("/api/v1/admin/custom-paths", body, {
    params: companyId ? { company_id: companyId } : undefined,
  });
  return res.data;
};

export const apiUpdateCustomPath = async (
  id: string,
  body: { name?: string; description?: string | null; is_active?: boolean },
  companyId?: string,
): Promise<CustomPath> => {
  const res = await backend.patch<CustomPath>(`/api/v1/admin/custom-paths/${id}`, body, {
    params: companyId ? { company_id: companyId } : undefined,
  });
  return res.data;
};

export const apiDeleteCustomPath = async (id: string, companyId?: string): Promise<void> => {
  await backend.delete(`/api/v1/admin/custom-paths/${id}`, {
    params: companyId ? { company_id: companyId } : undefined,
  });
};

export const apiSetCustomPathItems = async (
  id: string,
  items: { learning_unit_id: string; is_required: boolean }[],
  companyId?: string,
): Promise<CustomPath> => {
  const res = await backend.put<CustomPath>(
    `/api/v1/admin/custom-paths/${id}/items`,
    { items },
    { params: companyId ? { company_id: companyId } : undefined },
  );
  return res.data;
};

export const apiSetCustomPathAssignments = async (
  id: string,
  userIds: string[],
  companyId?: string,
): Promise<CustomPath> => {
  const res = await backend.put<CustomPath>(
    `/api/v1/admin/custom-paths/${id}/assignments`,
    { user_ids: userIds },
    { params: companyId ? { company_id: companyId } : undefined },
  );
  return res.data;
};

export const apiGetResolvedCustomPath = async (
  userId: string,
  companyId?: string,
): Promise<ResolvedCustomPath> => {
  const res = await backend.get<ResolvedCustomPath>(
    `/api/v1/admin/users/${userId}/custom-path`,
    { params: companyId ? { company_id: companyId } : undefined },
  );
  return res.data;
};

export const apiAssignPath = async (userId: string, pathCode: string): Promise<Enrollment> => {
  const res = await backend.post<Enrollment>(`/api/v1/manager/users/${userId}/enroll`, {
    career_path_code: pathCode,
  });
  return res.data;
};

export const apiUnassignPath = async (userId: string, pathCode: string): Promise<void> => {
  await backend.delete(`/api/v1/manager/users/${userId}/enroll/${pathCode}`);
};

export const apiListAvailableCustomPaths = async (userId: string): Promise<UserCustomPath[]> => {
  const res = await backend.get<UserCustomPath[]>(
    `/api/v1/manager/users/${userId}/available-custom-paths`,
  );
  return res.data;
};

export const apiListUserCustomPathAssignments = async (userId: string): Promise<UserCustomPath[]> => {
  const res = await backend.get<UserCustomPath[]>(
    `/api/v1/manager/users/${userId}/custom-path-assignments`,
  );
  return res.data;
};

export const apiAssignCustomPathToUser = async (
  userId: string,
  customPathId: string,
): Promise<UserCustomPath> => {
  const res = await backend.post<UserCustomPath>(
    `/api/v1/manager/users/${userId}/custom-path-assignments/${customPathId}`,
  );
  return res.data;
};

export const apiUnassignCustomPathFromUser = async (
  userId: string,
  customPathId: string,
): Promise<void> => {
  await backend.delete(`/api/v1/manager/users/${userId}/custom-path-assignments/${customPathId}`);
};

export const apiGetOrgMetrics = async (
  orgId?: string,
  companyId?: string,
): Promise<OrgMetrics> => {
  const res = await backend.get<OrgMetrics>("/api/v1/admin/org/metrics", {
    params: { ...(orgId ? { org_id: orgId } : {}), ...(companyId ? { company_id: companyId } : {}) },
  });
  return res.data;
};

/**
 * Descarga el CSV de usuarios de la org. El endpoint requiere auth Bearer, así
 * que usamos fetch + blob (no <a download> directo) y disparamos el download.
 */
/** Descarga el CSV con las métricas del equipo del manager (sus reportes). */
export const apiExportMyTeamCsv = async (): Promise<void> => {
  const token = useAuthStore.getState().accessToken;
  const res = await fetch(`${BACKEND}/api/v1/manager/me/team/export.csv`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!res.ok) throw new ApiError("export failed", res.status);
  const blob = await res.blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = "mi-equipo.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
};

export const apiExportOrgUsersCsv = async (
  orgId?: string,
  companyId?: string,
): Promise<void> => {
  const token = useAuthStore.getState().accessToken;
  const qs = new URLSearchParams();
  if (orgId) qs.set("org_id", orgId);
  if (companyId) qs.set("company_id", companyId);
  const url = `${BACKEND}/api/v1/admin/org/users/export.csv${qs.toString() ? `?${qs}` : ""}`;
  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!res.ok) throw new ApiError("export failed", res.status);
  const blob = await res.blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = "org-users.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
};

// ─────────────── Assessment engine (B2-03) ───────────────

export const apiStartSession = async (payload: {
  kind: SessionKind;
  target_dimension?: AssessmentDimensionCode;
}): Promise<AssessmentSession> => {
  const res = await backend.post<AssessmentSession>("/api/v1/assessment/sessions", payload);
  return res.data;
};

export const apiGetSession = async (id: string): Promise<AssessmentSession> => {
  const res = await backend.get<AssessmentSession>(`/api/v1/assessment/sessions/${id}`);
  return res.data;
};

export const apiRespondItem = async (
  sessionId: string,
  payload: {
    item_id: string;
    response_value: number;
    qualitative_text?: string;
    response_time_ms?: number;
  },
): Promise<AssessmentSession> => {
  const res = await backend.post<AssessmentSession>(
    `/api/v1/assessment/sessions/${sessionId}/respond`,
    payload,
  );
  return res.data;
};

export const apiFinalizeSession = async (sessionId: string): Promise<FinalizeResult> => {
  const res = await backend.post<FinalizeResult>(
    `/api/v1/assessment/sessions/${sessionId}/finalize`,
  );
  return res.data;
};

export const apiGetMyResults = async (): Promise<{ results: DimensionResult[] }> => {
  const res = await backend.get<{ results: DimensionResult[] }>("/api/v1/assessment/me/results");
  return res.data;
};

export const apiConfirmResult = async (pillar: AssessmentDimensionCode): Promise<DimensionResult> => {
  const res = await backend.post<DimensionResult>(
    `/api/v1/assessment/me/results/${pillar}/confirm`,
  );
  return res.data;
};

/** Catálogo de badges + estado de desbloqueo del usuario (Sprint Tarde · TASK 4). */
export const apiGetMyTimeline = async (): Promise<TimelineEvent[]> => {
  const res = await backend.get<TimelineEvent[]>("/api/v1/me/timeline");
  return res.data;
};

export const apiGetMyBadges = async (): Promise<MyBadge[]> => {
  const res = await backend.get<MyBadge[]>("/api/v1/me/badges");
  return res.data;
};

/** Métricas canónicas del usuario (Release TASK 2) — misma fuente que el manager
 * consume en /team/[id], garantizando consistencia cross-role. */
export const apiGetMyMetrics = async (): Promise<UserMetrics> => {
  const res = await backend.get<UserMetrics>("/api/v1/me/metrics");
  return res.data;
};

/** Radar actual + evaluación anterior por dimensión (overlay histórico · TASK 6.3). */
export const apiGetMyRadar = async (): Promise<RadarHistory> => {
  const res = await backend.get<RadarHistory>("/api/v1/assessment/me/radar");
  return res.data;
};

// ─────────────── Eventos de comunidad (Sprint Tarde · TASK 5) ───────────────

export const apiListCommunityEvents = async (): Promise<CommunityEvent[]> => {
  const res = await backend.get<{ items: CommunityEvent[] }>("/api/v1/community-events");
  return res.data.items;
};

export const apiAdminListCommunityEvents = async (): Promise<CommunityEvent[]> => {
  const res = await backend.get<{ items: CommunityEvent[] }>("/api/v1/admin/community-events");
  return res.data.items;
};

export const apiCreateCommunityEvent = async (
  payload: CommunityEventInput,
): Promise<CommunityEvent> => {
  const res = await backend.post<CommunityEvent>("/api/v1/admin/community-events", payload);
  return res.data;
};

export const apiUpdateCommunityEvent = async (
  id: string,
  payload: Partial<CommunityEventInput>,
): Promise<CommunityEvent> => {
  const res = await backend.patch<CommunityEvent>(`/api/v1/admin/community-events/${id}`, payload);
  return res.data;
};

export const apiDeleteCommunityEvent = async (id: string): Promise<void> => {
  await backend.delete(`/api/v1/admin/community-events/${id}`);
};

// ─────────────── Learning Units / Módulos (Fase 1, B-02) ───────────────

export const apiGetModulosFeed = async (): Promise<LearningUnitFeed> => {
  const res = await backend.get<LearningUnitFeed>("/api/v1/modulos/feed");
  return res.data;
};

export const apiGetModulo = async (slug: string): Promise<LearningUnitDetail> => {
  const res = await backend.get<LearningUnitDetail>(`/api/v1/modulos/${slug}`);
  return res.data;
};


export const apiListModulosByDimension = async (
  careerPathCode: string,
  levelCode?: string,
  limit = 10,
): Promise<LearningUnitFeedItem[]> => {
  const res = await backend.get<LearningUnitFeedItem[]>("/api/v1/modulos/by-dimension", {
    params: { dimension_code: careerPathCode, level_code: levelCode, limit },
  });
  return res.data;
};

export const apiStartAttempt = async (slug: string): Promise<LearningUnitAttempt> => {
  const res = await backend.post<LearningUnitAttempt>(`/api/v1/modulos/${slug}/attempts/start`);
  return res.data;
};

export const apiGetAttempt = async (slug: string): Promise<LearningUnitAttempt> => {
  const res = await backend.get<LearningUnitAttempt>(`/api/v1/modulos/${slug}/attempt`);
  return res.data;
};

export const apiCompleteBlock = async (
  slug: string,
  blockId: string,
): Promise<BlockProgressOut> => {
  const res = await backend.post<BlockProgressOut>(
    `/api/v1/modulos/${slug}/blocks/${blockId}/complete`,
  );
  return res.data;
};

export const apiSubmitQuiz = async (
  slug: string,
  blockId: string,
  responses: QuizSubmitPayload[],
): Promise<QuizSubmitResponse> => {
  const res = await backend.post<QuizSubmitResponse>(
    `/api/v1/modulos/${slug}/blocks/${blockId}/quiz/submit`,
    { responses },
  );
  return res.data;
};

export const apiSubmitReflection = async (
  slug: string,
  blockId: string,
  text: string,
): Promise<void> => {
  await backend.post(`/api/v1/modulos/${slug}/blocks/${blockId}/reflection/submit`, { text });
};

export const apiSubmitInteractive = async (
  slug: string,
  blockId: string,
  answer: object,
): Promise<InteractiveSubmitOut> => {
  const res = await backend.post<InteractiveSubmitOut>(
    `/api/v1/modulos/${slug}/blocks/${blockId}/interactive/submit`,
    { answer },
  );
  return res.data;
};

/** Última respuesta propia a una dinámica, o `null` si nunca respondió. */
export const apiGetLastInteractive = async (slug: string, blockId: string): Promise<InteractiveLast | null> => {
  const res = await backend.get<InteractiveLast | null>(`/api/v1/modulos/${slug}/blocks/${blockId}/interactive`);
  return res.data;
};

// ─────────────────────────── Onboarding ("capa 0") ───────────────────────────

export const apiGetOnboardingStatus = async (): Promise<OnboardingStatus> => {
  const res = await backend.get<OnboardingStatus>("/api/v1/me/onboarding");
  return res.data;
};

// ─────────────────────────── Asignaciones de módulos (TASK 3) ───────────────────────────

export const apiListAssignableUnits = async (): Promise<AssignableUnit[]> => {
  const res = await backend.get<AssignableUnit[]>("/api/v1/admin/assignable-units");
  return res.data;
};

export const apiListUserAssignments = async (userId: string): Promise<ModuleAssignment[]> => {
  const res = await backend.get<ModuleAssignment[]>(`/api/v1/admin/users/${userId}/assignments`);
  return res.data;
};

export const apiAssignModules = async (
  userId: string,
  unitIds: string[],
  dueDate?: string | null,
  note?: string | null,
): Promise<ModuleAssignment[]> => {
  const res = await backend.post<ModuleAssignment[]>(`/api/v1/admin/users/${userId}/assignments`, {
    unit_ids: unitIds,
    due_date: dueDate ?? null,
    note: note ?? null,
  });
  return res.data;
};

/** Módulos de una ORGANIZACIÓN: los reciben los miembros actuales y todo el que se sume. */
export const apiAssignModulesToOrg = async (
  orgId: string,
  unitIds: string[],
  dueDate: string | null,
  note: string | null,
  companyId?: string,
): Promise<{ members_targeted: number; assignments_created: number }> => {
  const res = await backend.post(
    `/api/v1/admin/organizations/${orgId}/assignments`,
    { unit_ids: unitIds, due_date: dueDate, note },
    { params: companyId ? { company_id: companyId } : undefined },
  );
  return res.data;
};

export const apiListOrgModules = async (orgId: string, companyId?: string): Promise<OrgModule[]> => {
  const res = await backend.get<OrgModule[]>(`/api/v1/admin/organizations/${orgId}/modules`, {
    params: companyId ? { company_id: companyId } : undefined,
  });
  return res.data;
};

export const apiRemoveOrgModule = async (
  orgId: string,
  unitId: string,
  companyId?: string,
): Promise<void> => {
  await backend.delete(`/api/v1/admin/organizations/${orgId}/modules/${unitId}`, {
    params: companyId ? { company_id: companyId } : undefined,
  });
};

export const apiUpdateAssignment = async (
  id: string,
  body: { due_date?: string | null; note?: string | null },
): Promise<ModuleAssignment> => {
  const res = await backend.patch<ModuleAssignment>(`/api/v1/admin/assignments/${id}`, body);
  return res.data;
};

export const apiDeleteAssignment = async (id: string): Promise<void> => {
  await backend.delete(`/api/v1/admin/assignments/${id}`);
};

export const apiMyAssignments = async (): Promise<ModuleAssignment[]> => {
  const res = await backend.get<ModuleAssignment[]>("/api/v1/me/assignments");
  return res.data;
};

/** Mi Ruta — motor de recomendación (TASK 1). */
export const apiGetMyPath = async (): Promise<MyPath> => {
  const res = await backend.get<MyPath>("/api/v1/me/path");
  return res.data;
};

// ─────────────────────────── Feedback de contenido (UR-05) ───────────────────────────

export const apiGetContentFeedback = async (unitId: string): Promise<ContentFeedbackOut | null> => {
  const res = await backend.get<ContentFeedbackOut | null>(`/api/v1/me/units/${unitId}/content-feedback`);
  return res.data;
};

export const apiPutContentFeedback = async (
  unitId: string,
  body: ContentFeedbackIn,
): Promise<ContentFeedbackOut> => {
  const res = await backend.put<ContentFeedbackOut>(`/api/v1/me/units/${unitId}/content-feedback`, body);
  return res.data;
};

/** Solo superadmin: agregado por unit, peor % útil primero. */
export const apiAdminContentFeedbackSummary = async (params: {
  dimension_code?: string;
  level_code?: string;
  date_from?: string;
  date_to?: string;
}): Promise<ContentFeedbackSummaryItem[]> => {
  const res = await backend.get<ContentFeedbackSummaryItem[]>("/api/v1/admin/learning-units/content-feedback", {
    params,
  });
  return res.data;
};

/** Solo superadmin: textos de la unit que se editan a mano (UR-07). */
export const apiAdminUpdateUnitTexts = async (
  unitId: string,
  body: { closing_message: string | null; title_emphasis: string | null },
): Promise<LearningUnitDetail> => {
  const res = await backend.patch<LearningUnitDetail>(`/api/v1/admin/learning-units/${unitId}`, body);
  return res.data;
};

// ─────────────────────────── Plan de Acción · tips (TASK 5) ───────────────────────────

export const apiSaveTip = async (body: {
  tip_text: string;
  source?: "solution" | "reflection" | "custom";
  unit_id?: string | null;
  block_id?: string | null;
  dimension_code?: string | null;
}): Promise<SavedTip> => {
  const res = await backend.post<SavedTip>("/api/v1/me/tips", body);
  return res.data;
};

export const apiListTips = async (dimension?: string, completed?: boolean): Promise<SavedTip[]> => {
  const res = await backend.get<SavedTip[]>("/api/v1/me/tips", {
    params: { dimension: dimension || undefined, completed },
  });
  return res.data;
};

export const apiUpdateTip = async (
  id: string,
  body: { is_completed?: boolean; order_index?: number },
): Promise<SavedTip> => {
  const res = await backend.patch<SavedTip>(`/api/v1/me/tips/${id}`, body);
  return res.data;
};

export const apiDeleteTip = async (id: string): Promise<void> => {
  await backend.delete(`/api/v1/me/tips/${id}`);
};

export const apiAiSummary = async (): Promise<{ enabled: boolean; suggestions: string[]; generated_at: string | null }> => {
  const res = await backend.post("/api/v1/me/plan-accion/ai-summary");
  return res.data;
};

// ─────────────────────────── Perspectivas CMS ───────────────────────────

export const apiListPerspectives = async (params?: {
  content_type?: string;
  dimension?: string;
  q?: string;
  offset?: number;
  limit?: number;
}): Promise<{ items: PerspectiveSummary[]; total: number }> => {
  const res = await backend.get("/api/v1/perspectives", { params });
  return res.data;
};

export const apiGetPerspective = async (slug: string): Promise<Perspective> => {
  const res = await backend.get<Perspective>(`/api/v1/perspectives/${slug}`);
  return res.data;
};

export const apiAdminListPerspectives = async (): Promise<Perspective[]> => {
  const res = await backend.get<Perspective[]>("/api/v1/admin/perspectives");
  return res.data;
};

export const apiAdminGetPerspective = async (id: string): Promise<Perspective> => {
  const res = await backend.get<Perspective>(`/api/v1/admin/perspectives/${id}`);
  return res.data;
};

export const apiCreatePerspective = async (
  content_type: PerspectiveContentType,
  input: PerspectiveInput & { title: string },
): Promise<Perspective> => {
  const res = await backend.post<Perspective>("/api/v1/admin/perspectives", { content_type, ...input });
  return res.data;
};

export const apiUpdatePerspective = async (id: string, input: PerspectiveInput): Promise<Perspective> => {
  const res = await backend.patch<Perspective>(`/api/v1/admin/perspectives/${id}`, input);
  return res.data;
};

export const apiPublishPerspective = async (id: string, publish: boolean): Promise<Perspective> => {
  const res = await backend.post<Perspective>(`/api/v1/admin/perspectives/${id}/${publish ? "publish" : "unpublish"}`);
  return res.data;
};

export const apiDeletePerspective = async (id: string): Promise<void> => {
  await backend.delete(`/api/v1/admin/perspectives/${id}`);
};

// ─────────────────────────── Consentimiento de privacidad (Capa Empresa · TASK 5) ───────────────────────────

/** Consentimiento granular (docx v1.0). null=pendiente, true=autorizó, false=declinó/revocó. */
export interface ConsentStatus {
  consent_manager: boolean | null;
  consent_hr: boolean | null;
  updated_at: string | null;
}

export const apiGetConsent = async (): Promise<ConsentStatus> => {
  const res = await backend.get<ConsentStatus>("/api/v1/me/consent");
  return res.data;
};

/** Setea ambos scopes (aceptar / "Ahora no"=ambos false / revocar). */
export const apiSetConsent = async (
  consentManager: boolean,
  consentHr: boolean,
): Promise<ConsentStatus> => {
  const res = await backend.post<ConsentStatus>("/api/v1/me/consent", {
    consent_manager: consentManager,
    consent_hr: consentHr,
  });
  return res.data;
};

// ─────────────────────────── Preferencias de notificación (NT-02) ───────────────────────────

export const apiGetNotificationPreferences = async (): Promise<NotificationPreferences> => {
  const res = await backend.get<NotificationPreferences>("/api/v1/me/notification-preferences");
  return res.data;
};

/** Setea ambas preferencias a la vez (mismo patrón que apiSetConsent). */
export const apiSetNotificationPreferences = async (
  payload: SetNotificationPreferencesPayload,
): Promise<NotificationPreferences> => {
  const res = await backend.put<NotificationPreferences>(
    "/api/v1/me/notification-preferences",
    payload,
  );
  return res.data;
};

// ─────────────────────────── Capa Empresa · RRHH (company_admin + superadmin) ───────────────────────────

/** Empresa del actor (billing/licencias). company_admin ve la suya. */
export const apiGetMyCompany = async (companyId?: string): Promise<Company> => {
  const res = await backend.get<Company>("/api/v1/company/info", {
    params: companyId ? { company_id: companyId } : undefined,
  });
  return res.data;
};

export const apiCompanyOrgs = async (companyId?: string): Promise<CompanyOrg[]> => {
  const res = await backend.get<CompanyOrg[]>("/api/v1/company/organizations", {
    params: companyId ? { company_id: companyId } : undefined,
  });
  return res.data;
};

export const apiCreateCompanyOrg = async (
  body: {
    name: string;
    slug: string;
    country?: string | null;
    license_quota?: number;
  },
  companyId?: string,
): Promise<CompanyOrg> => {
  const res = await backend.post<CompanyOrg>("/api/v1/company/organizations", body, {
    params: companyId ? { company_id: companyId } : undefined,
  });
  return res.data;
};

export const apiRenameCompanyOrg = async (
  orgId: string,
  name: string,
  companyId?: string,
): Promise<CompanyOrg> => {
  const res = await backend.patch<CompanyOrg>(
    `/api/v1/company/organizations/${orgId}`,
    { name },
    { params: companyId ? { company_id: companyId } : undefined },
  );
  return res.data;
};

export const apiDeleteCompanyOrg = async (orgId: string, companyId?: string): Promise<void> => {
  await backend.delete(`/api/v1/company/organizations/${orgId}`, {
    params: companyId ? { company_id: companyId } : undefined,
  });
};

/** Superadmin: ajusta el pool de licencias de una Empresa. */
export const apiSetCompanyLicenses = async (
  companyId: string,
  licensesTotal: number,
): Promise<Company> => {
  const res = await backend.patch<Company>(`/api/v1/admin/companies/${companyId}/licenses`, {
    licenses_total: licensesTotal,
  });
  return res.data;
};

/** Asigna el cupo de licencias de una org (valida suma ≤ pool de la empresa). */
export const apiSetOrgQuota = async (
  orgId: string,
  licenseQuota: number,
  companyId?: string,
): Promise<CompanyOrg> => {
  const res = await backend.patch<CompanyOrg>(
    `/api/v1/company/organizations/${orgId}/quota`,
    { license_quota: licenseQuota },
    { params: companyId ? { company_id: companyId } : undefined },
  );
  return res.data;
};

export const apiCompanyMembers = async (companyId?: string): Promise<CompanyMember[]> => {
  const res = await backend.get<CompanyMember[]>("/api/v1/company/members", {
    params: companyId ? { company_id: companyId } : undefined,
  });
  return res.data;
};

export const apiCompanyInvite = async (
  orgId: string,
  body: { email: string; role?: string; name?: string },
  companyId?: string,
): Promise<{ invitation_id: string; email: string; role: UserRole; invite_url: string; expires_at: string }> => {
  const res = await backend.post(`/api/v1/company/organizations/${orgId}/invite`, body, {
    params: companyId ? { company_id: companyId } : undefined,
  });
  return res.data;
};

export const apiUpdateCompanyMember = async (
  userId: string,
  body: {
    org_id?: string | null;
    manager_id?: string | null;
    is_active?: boolean | null;
    role?: string;
  },
  companyId?: string,
): Promise<Me> => {
  const res = await backend.patch<Me>(`/api/v1/company/members/${userId}`, body, {
    params: companyId ? { company_id: companyId } : undefined,
  });
  return res.data;
};

/** Descarga la plantilla .xlsx de bulk import (blob). */
export const apiBulkImportTemplate = async (): Promise<Blob> => {
  const res = await backend.get("/api/v1/company/members/bulk-import/template", {
    responseType: "blob",
  });
  return res.data as Blob;
};

export const apiBulkImport = async (
  file: File,
  companyId?: string,
  opts: { validateOnly?: boolean; sendInvitations?: boolean; acknowledgeOverage?: boolean } = {},
): Promise<BulkImportResponse> => {
  const fd = new FormData();
  fd.append("file", file);
  const res = await backend.post<BulkImportResponse>("/api/v1/company/members/bulk-import", fd, {
    params: {
      ...(companyId ? { company_id: companyId } : {}),
      ...(opts.validateOnly ? { validate_only: true } : {}),
      ...(opts.sendInvitations ? { send_invitations: true } : {}),
      ...(opts.acknowledgeOverage ? { acknowledge_overage: true } : {}),
    },
  });
  return res.data;
};

/** Manda las invitaciones de los invitados ya configurados (sin filtros: todos los que
 * no tienen correo enviado + los de invitación vencida). */
export const apiSendInvitations = async (
  body: {
    org_id?: string;
    user_ids?: string[];
    include_expired?: boolean;
    /** Reconoce que el envío supera las licencias (si no, el backend responde 409). */
    acknowledge_overage?: boolean;
  } = {},
  companyId?: string,
): Promise<SendInvitationsResponse> => {
  const res = await backend.post<SendInvitationsResponse>("/api/v1/company/invitations/send", body, {
    params: companyId ? { company_id: companyId } : undefined,
  });
  return res.data;
};

/** Reenvía la invitación de una persona (token nuevo; el enlace anterior deja de valer). */
export const apiResendInvite = async (userId: string, companyId?: string): Promise<void> => {
  await backend.post(`/api/v1/company/members/${userId}/resend-invite`, null, {
    params: companyId ? { company_id: companyId } : undefined,
  });
};

/** Descarta a un invitado que todavía no aceptó (revoca su invitación y elimina la cuenta). */
export const apiDiscardInvite = async (userId: string, companyId?: string): Promise<void> => {
  await backend.delete(`/api/v1/company/members/${userId}/invite`, {
    params: companyId ? { company_id: companyId } : undefined,
  });
};

// ─────────────────────────── Capa Empresa · superadmin (companies + áreas) ───────────────────────────

export const apiListCompanies = async (): Promise<Company[]> => {
  const res = await backend.get<Company[]>("/api/v1/admin/companies");
  return res.data;
};

/** Superadmin: cambia el estado de una Empresa (ADR-0016). `dry_run` = vista previa. */
export const apiChangeCompanyStatus = async (
  companyId: string,
  body: CompanyStatusChange,
): Promise<CompanyStatusChangeResult> => {
  const res = await backend.post<CompanyStatusChangeResult>(
    `/api/v1/admin/companies/${companyId}/status`,
    body,
  );
  return res.data;
};

/** Superadmin: historial de ciclo de vida de una Empresa (más reciente primero). */
export const apiListCompanyEvents = async (
  companyId: string,
  params: { limit?: number; offset?: number } = {},
): Promise<CompanyLifecycleEventsPage> => {
  const res = await backend.get<CompanyLifecycleEventsPage>(
    `/api/v1/admin/companies/${companyId}/events`,
    { params },
  );
  return res.data;
};

export const apiCreateCompany = async (body: {
  name: string;
  slug: string;
  tier?: string;
  licenses_total?: number;
  billing_status?: string;
}): Promise<Company> => {
  const res = await backend.post<Company>("/api/v1/admin/companies", body);
  return res.data;
};

export const apiListAreas = async (): Promise<Area[]> => {
  const res = await backend.get<Area[]>("/api/v1/admin/areas");
  return res.data;
};

export const apiCreateArea = async (body: {
  code: string;
  name: string;
  description?: string | null;
}): Promise<Area> => {
  const res = await backend.post<Area>("/api/v1/admin/areas", body);
  return res.data;
};

export const apiUpdateArea = async (
  code: string,
  body: { name?: string; description?: string | null; is_active?: boolean },
): Promise<Area> => {
  const res = await backend.patch<Area>(`/api/v1/admin/areas/${code}`, body);
  return res.data;
};

export const apiGetCompanyAccess = async (companyId: string): Promise<CompanyAccess> => {
  const res = await backend.get<CompanyAccess>(`/api/v1/admin/companies/${companyId}/access`);
  return res.data;
};

export const apiSetCompanyAccess = async (
  companyId: string,
  areaCodes: string[],
  content?: { dimensionCodes: string[]; disabledPillars: string[] },
): Promise<CompanyAccess> => {
  const res = await backend.put<CompanyAccess>(`/api/v1/admin/companies/${companyId}/access`, {
    area_codes: areaCodes,
    ...(content
      ? { dimension_codes: content.dimensionCodes, disabled_pillars: content.disabledPillars }
      : {}),
  });
  return res.data;
};

// ─────────────────────────── Progresión por dimensión (TASK 6) ───────────────────────────

/** Progreso por dimensión: nivel actual + completion 0-100 (aprendizaje+assessment). */
export const apiGetProgression = async (): Promise<DimensionProgression[]> => {
  const res = await backend.get<DimensionProgression[]>("/api/v1/me/progression");
  return res.data;
};

/** Mismo progreso, visto por el manager de un reporte. Sin consentimiento del
 * colaborador el % es solo de aprendizaje (`includes_assessment: false`). */
export const apiGetTeamMemberProgression = async (
  userId: string,
): Promise<DimensionProgression[]> => {
  const res = await backend.get<DimensionProgression[]>(
    `/api/v1/manager/users/${userId}/progression`,
  );
  return res.data;
};

// ─────────────── Soporte (ADR-0015) ───────────────

/** Ticket del formulario público (sin auth): POST directo al backend. 429 = límite de tasa. */
export const apiSubmitPublicSupportTicket = async (
  payload: PublicSupportTicketCreate,
  files: File[] = [],
): Promise<void> => {
  // multipart: el JSON va en `payload` y los adjuntos en `files` (el navegador pone el boundary).
  const res = await fetch(`${BACKEND}/api/v1/support/tickets`, {
    method: "POST",
    body: supportFormData(payload, files),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new ApiError(typeof data?.detail === "string" ? data.detail : "request failed", res.status);
  }
};

function supportFormData(payload: object, files: File[]): FormData {
  const form = new FormData();
  form.append("payload", JSON.stringify(payload));
  for (const f of files) form.append("files", f, f.name);
  return form;
}

export const apiCreateSupportTicket = async (
  payload: SupportTicketCreate,
  files: File[] = [],
): Promise<SupportTicketDetail> => {
  const res = await backend.post<SupportTicketDetail>(
    "/api/v1/me/support/tickets",
    supportFormData(payload, files),
    { timeout: 60_000 },
  );
  return res.data;
};

/** Descarga un adjunto con el Bearer de la sesión (no existe URL pública). */
export const apiDownloadSupportAttachment = async (
  scope: "me" | "admin",
  ticketId: string,
  attachmentId: string,
): Promise<Blob> => {
  const base = scope === "admin" ? "/api/v1/admin/support/tickets" : "/api/v1/me/support/tickets";
  const res = await backend.get<Blob>(`${base}/${ticketId}/attachments/${attachmentId}`, {
    responseType: "blob",
    timeout: 60_000,
  });
  return res.data;
};

export const apiListMySupportTickets = async (): Promise<SupportTicketList> => {
  const res = await backend.get<SupportTicketList>("/api/v1/me/support/tickets");
  return res.data;
};

export const apiGetMySupportTicket = async (id: string): Promise<SupportTicketDetail> => {
  const res = await backend.get<SupportTicketDetail>(`/api/v1/me/support/tickets/${id}`);
  return res.data;
};

export const apiReplyMySupportTicket = async (
  id: string,
  body: string,
): Promise<SupportTicketDetail> => {
  const res = await backend.post<SupportTicketDetail>(`/api/v1/me/support/tickets/${id}/reply`, {
    body,
  });
  return res.data;
};

export interface AdminSupportFilters {
  status?: SupportStatus;
  category?: SupportCategory;
  q?: string;
}

export const apiAdminListSupportTickets = async (
  filters: AdminSupportFilters = {},
): Promise<AdminSupportTicketList> => {
  const res = await backend.get<AdminSupportTicketList>("/api/v1/admin/support/tickets", {
    params: { ...filters, limit: 100 },
  });
  return res.data;
};

export const apiAdminGetSupportTicket = async (id: string): Promise<AdminSupportTicketDetail> => {
  const res = await backend.get<AdminSupportTicketDetail>(`/api/v1/admin/support/tickets/${id}`);
  return res.data;
};

export const apiAdminReplySupportTicket = async (
  id: string,
  body: string,
  sendEmail: boolean,
): Promise<AdminSupportTicketDetail> => {
  const res = await backend.post<AdminSupportTicketDetail>(
    `/api/v1/admin/support/tickets/${id}/reply`,
    { body, send_email: sendEmail },
  );
  return res.data;
};

export const apiAdminNoteSupportTicket = async (
  id: string,
  body: string,
): Promise<AdminSupportTicketDetail> => {
  const res = await backend.post<AdminSupportTicketDetail>(
    `/api/v1/admin/support/tickets/${id}/note`,
    { body },
  );
  return res.data;
};

export const apiAdminPatchSupportTicket = async (
  id: string,
  patch: AdminSupportTicketPatch,
): Promise<AdminSupportTicketDetail> => {
  const res = await backend.patch<AdminSupportTicketDetail>(
    `/api/v1/admin/support/tickets/${id}`,
    patch,
  );
  return res.data;
};
