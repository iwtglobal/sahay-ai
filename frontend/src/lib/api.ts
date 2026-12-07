// API client for RAJSAARTHI AI backend

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.VERCEL
    ? "/api/v1"
    : "http://localhost:8000/api/v1");

export const AUTH_TOKEN_KEY = "sahay_token";

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

export function setAuthToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
  else localStorage.removeItem(AUTH_TOKEN_KEY);
}

interface FetchOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
}

type ApiErrorBody = {
  detail?: unknown;
  error?: unknown;
  message?: unknown;
};

function errorMessage(error: ApiErrorBody) {
  const { detail } = error;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail)) {
    const parts = detail.map((item) => {
      if (item && typeof item === "object" && "msg" in item) {
        return String((item as { msg: unknown }).msg);
      }
      return String(item);
    });
    if (parts.length) return parts.join(", ");
  }
  if (typeof error.message === "string" && error.message.trim()) {
    return error.message;
  }
  if (typeof error.error === "string" && error.error.trim()) {
    return error.error;
  }
  return "An error occurred";
}

async function fetchAPI<T>(
  endpoint: string,
  options: FetchOptions = {},
): Promise<T> {
  const { params, ...fetchOptions } = options;

  let url = `${API_BASE_URL}${endpoint}`;

  // Add query params
  if (params) {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) {
        searchParams.append(key, String(value));
      }
    });
    const queryString = searchParams.toString();
    if (queryString) {
      url += `?${queryString}`;
    }
  }

  const headers: Record<string, string> = {
    ...(fetchOptions.headers as Record<string, string> | undefined),
  };
  if (!headers["Content-Type"] && !(fetchOptions.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }
  const token = getAuthToken();
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    ...fetchOptions,
    headers,
  });

  if (!response.ok) {
    const error = await response
      .json()
      .catch(() => ({ detail: "An error occurred" }));
    throw new Error(errorMessage(error) || `HTTP ${response.status}`);
  }

  return response.json();
}

// Chat API
export async function sendMessage(
  message: string,
  sessionId?: string,
  language: string = "auto",
  userProfile?: Record<string, unknown>,
) {
  return fetchAPI("/chat", {
    method: "POST",
    body: JSON.stringify({
      message,
      session_id: sessionId,
      language,
      user_profile: userProfile,
    }),
  });
}

export async function getChatHistory(sessionId: string) {
  return fetchAPI(`/chat/history/${sessionId}`);
}

export async function submitFeedback(
  sessionId: string,
  messageId: string,
  rating: number,
  feedbackText?: string,
) {
  return fetchAPI("/chat/feedback", {
    method: "POST",
    body: JSON.stringify({
      session_id: sessionId,
      message_id: messageId,
      rating,
      feedback_text: feedbackText,
    }),
  });
}

export async function getSupportedLanguages() {
  return fetchAPI("/chat/languages");
}

// Schemes API
export async function getSchemes(
  page: number = 1,
  pageSize: number = 10,
  category?: string,
  schemeType?: string,
  search?: string,
) {
  return fetchAPI("/schemes", {
    params: {
      page,
      page_size: pageSize,
      category,
      scheme_type: schemeType,
      search,
    },
  });
}

export async function getSchemeDetails(schemeId: string) {
  return fetchAPI(`/schemes/${schemeId}`);
}

export async function checkEligibility(userProfile: Record<string, unknown>) {
  return fetchAPI("/schemes/eligibility", {
    method: "POST",
    body: JSON.stringify(userProfile),
  });
}

export async function quickSearch(query: string) {
  return fetchAPI("/schemes/search/quick", {
    params: { q: query },
  });
}

export async function getCategories() {
  return fetchAPI("/schemes/categories");
}

export async function getStates() {
  return fetchAPI("/schemes/states");
}

// Admin API
export async function uploadDocument(
  file: File,
  category: string,
  schemeName?: string,
) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("category", category);
  if (schemeName) {
    formData.append("scheme_name", schemeName);
  }

  // Special case for FormData as we need to omit Content-Type header to let browser set boundary
  const url = `${API_BASE_URL}/admin/upload`;
  const response = await fetch(url, {
    method: "POST",
    body: formData,
    headers: {
      // No Content-Type header here
    },
  });

  if (!response.ok) {
    const error = await response
      .json()
      .catch(() => ({ detail: "Upload failed" }));
    throw new Error(error.detail || "Upload failed");
  }

  return response.json();
}

export async function getJobStatus(jobId: string) {
  return fetchAPI(`/admin/jobs/${jobId}`);
}

export async function getAnalytics() {
  return fetchAPI("/admin/analytics");
}

// Health check
export async function healthCheck() {
  return fetchAPI("/health", {});
}

// Voice API
export async function transcribeAudio(file: File, language?: string) {
  const formData = new FormData();
  formData.append('file', file);
  if (language) {
    formData.append('language', language);
  }

  const url = `${API_BASE_URL}/voice/transcribe`;
  const response = await fetch(url, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Transcription failed' }));
    throw new Error(error.detail || 'Transcription failed');
  }

  return response.json();
}

export async function translateText(
  text: string,
  sourceLanguage: string,
  targetLanguage: string
) {
  return fetchAPI("/voice/translate", {
    method: 'POST',
    body: JSON.stringify({
      text,
      source_language: sourceLanguage,
      target_language: targetLanguage,
    }),
  });
}

export async function synthesizeSpeech(text: string, language: string) {
  const formData = new FormData();
  formData.append('text', text);
  formData.append('language', language);

  const url = `${API_BASE_URL}/voice/speak`;
  const response = await fetch(url, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error('Speech synthesis failed');
  }

  return response.blob();
}

export async function getVoiceLanguages() {
  return fetchAPI("/voice/languages");
}

export async function requestOtp(mobile: string) {
  return fetchAPI<{
    success: boolean;
    mobile: string;
    otp?: string;
    delivery: string;
    expires_at: string;
    message: string;
  }>("/users/otp/request", {
    method: "POST",
    body: JSON.stringify({ mobile }),
  });
}

export async function verifyOtp(mobile: string, otp: string) {
  return fetchAPI<{
    success: boolean;
    created: boolean;
    access_token: string;
    user: import("@/types").CitizenUser;
  }>("/users/otp/verify", {
    method: "POST",
    body: JSON.stringify({ mobile, otp }),
  });
}

export async function getCurrentUser() {
  return fetchAPI<{
    success: boolean;
    user: import("@/types").CitizenUser;
    kyc: import("@/types").KycRecord[];
    documents: import("@/types").CitizenDocument[];
  }>("/users/me");
}

export async function updateProfile(payload: Record<string, unknown>) {
  return fetchAPI<{ success: boolean; user: import("@/types").CitizenUser }>(
    "/users/profile",
    { method: "PATCH", body: JSON.stringify(payload) },
  );
}

export async function verifyAadhaar(aadhaarNumber: string, consent: boolean) {
  return fetchAPI<{
    success: boolean;
    user: import("@/types").CitizenUser;
    kyc: import("@/types").KycRecord;
  }>("/users/kyc/aadhaar", {
    method: "POST",
    body: JSON.stringify({ aadhaar_number: aadhaarNumber, consent }),
  });
}

export async function verifyJanaadhaar(janaadhaarId: string, consent: boolean) {
  return fetchAPI<{
    success: boolean;
    user: import("@/types").CitizenUser;
    kyc: import("@/types").KycRecord;
  }>("/users/kyc/janaadhaar", {
    method: "POST",
    body: JSON.stringify({ janaadhaar_id: janaadhaarId, consent }),
  });
}

export async function uploadCitizenDocument(file: File, docType: string) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("doc_type", docType);
  const url = `${API_BASE_URL}/users/documents`;
  const headers: Record<string, string> = {};
  const token = getAuthToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(url, { method: "POST", body: formData, headers });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Upload failed" }));
    throw new Error(errorMessage(error));
  }
  return response.json();
}

export async function saveOnboardingEligibility(payload: Record<string, unknown>) {
  return fetchAPI<{
    success: boolean;
    user: import("@/types").CitizenUser;
    eligibility: import("@/types").EligibilityCheckResponse;
  }>("/users/onboarding/eligibility", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function completeOnboarding() {
  return fetchAPI<{ success: boolean; user: import("@/types").CitizenUser }>(
    "/users/onboarding/complete",
    { method: "POST" },
  );
}

export async function saveWizard(payload: {
  screen: string;
  elig_step?: number;
  profile?: Record<string, unknown>;
  elig_form?: Record<string, unknown>;
  language?: string;
  furthest?: string;
}) {
  return fetchAPI<{ success: boolean; user: import("@/types").CitizenUser }>(
    "/users/wizard",
    { method: "PUT", body: JSON.stringify(payload) },
  );
}

export async function trackActivity(payload: {
  kind: "search" | "chat" | "application" | "wizard";
  title: string;
  detail?: string;
  ref?: string;
}) {
  if (!getAuthToken()) return null;
  try {
    return await fetchAPI("/users/activity", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  } catch {
    return null;
  }
}

export async function getDashboard() {
  return fetchAPI<{
    success: boolean;
    user: import("@/types").CitizenUser;
    kyc: import("@/types").KycRecord[];
    documents: import("@/types").CitizenDocument[];
    eligibility: { result: import("@/types").EligibilityCheckResponse; created_at: string } | null;
    activity: import("@/types").ActivityEvent[];
    counts: { search: number; chat: number; application: number; wizard: number };
  }>("/users/dashboard");
}

export async function getBhashiniStatus() {
  return fetchAPI<{ provider: string; mode: string; note?: string }>(
    "/voice/bhashini/status",
  );
}

export async function getVoiceStatus() {
  return fetchAPI<{ sarvam: boolean; groq: boolean; cloud: boolean }>(
    "/voice/status",
  );
}
