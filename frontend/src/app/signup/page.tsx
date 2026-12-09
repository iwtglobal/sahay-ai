"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChatText, Check } from "@phosphor-icons/react";
import {
  EligibilityForm,
  EligibilityFormData,
  emptyEligibilityForm,
} from "@/components/EligibilityForm";
import { EligibilityResults } from "@/components/EligibilityResults";
import { SegmentedRadios } from "@/components/SegmentedRadios";
import { VoiceInputButton } from "@/components/VoiceInput";
import {
  getBhashiniStatus,
  getVoiceStatus,
  getCurrentUser,
  getStates,
  requestOtp,
  saveOnboardingEligibility,
  saveWizard,
  getAuthToken,
  setAuthToken,
  updateProfile,
  uploadCitizenDocument,
  verifyAadhaar,
  verifyJanaadhaar,
  verifyOtp,
} from "@/lib/api";
import { CitizenUser, EligibleScheme, KycRecord } from "@/types";
import { useLanguage } from "@/components/LanguageProvider";
import { wizardCopy } from "@/lib/wizardCopy";
type Screen =
  | "mobile"
  | "otp"
  | "profile"
  | "aadhaar"
  | "janaadhaar"
  | "documents"
  | "eligibility"
  | "done";

const SCREEN_ORDER: Screen[] = [
  "mobile",
  "otp",
  "profile",
  "aadhaar",
  "janaadhaar",
  "documents",
  "eligibility",
  "done",
];

const DOC_TYPES = [
  { id: "aadhaar", label: "Aadhaar" },
  { id: "janaadhaar", label: "Jan Aadhaar" },
  { id: "bank_passbook", label: "Bank passbook" },
  { id: "photo", label: "Photo" },
  { id: "ration_card", label: "Ration card" },
  { id: "income_certificate", label: "Income certificate" },
];

function stageIndex(screen: Screen) {
  if (screen === "mobile" || screen === "otp") return 0;
  if (screen === "profile") return 1;
  if (screen === "aadhaar" || screen === "janaadhaar") return 2;
  if (screen === "documents") return 3;
  return 4;
}

function userToEligibility(user: CitizenUser, fallbackMobile = ""): EligibilityFormData {
  return {
    ...emptyEligibilityForm(),
    full_name: user.full_name || "",
    mobile: user.mobile || fallbackMobile,
    age: user.age ? String(user.age) : "",
    income: user.income ? String(user.income) : "",
    state: user.state || "",
    district: user.district || "",
    occupation: user.occupation || "",
    gender: user.gender || "",
    is_bpl: Boolean(user.is_bpl),
    has_land: Boolean(user.has_land),
  };
}

export default function SignupPage() {
  const [screen, setScreen] = useState<Screen>("mobile");
  const [mobile, setMobile] = useState("");
  const [otp, setOtp] = useState("");
  const [shownOtp, setShownOtp] = useState("");
  const [user, setUser] = useState<CitizenUser | null>(null);
  const [profile, setProfile] = useState({
    full_name: "",
    father_name: "",
    dob: "",
    gender: "",
    email: "",
    state: "Rajasthan",
    district: "",
    pincode: "",
  });
  const [aadhaar, setAadhaar] = useState("");
  const [janaadhaar, setJanaadhaar] = useState("");
  const [consentAadhaar, setConsentAadhaar] = useState(false);
  const [consentJan, setConsentJan] = useState(false);
  const [kycPreview, setKycPreview] = useState<KycRecord | null>(null);
  const [docType, setDocType] = useState("bank_passbook");
  const [uploads, setUploads] = useState<string[]>([]);
  const [eligStep, setEligStep] = useState(0);
  const [eligForm, setEligForm] = useState<EligibilityFormData>(emptyEligibilityForm());
  const [indianStates, setIndianStates] = useState<string[]>([]);
  const [matches, setMatches] = useState<EligibleScheme[] | null>(null);
  const [voiceProvider, setVoiceProvider] = useState<"browser" | "sarvam" | "bhashini">(
    "browser",
  );
  const [voiceLang, setVoiceLang] = useState<"hi" | "en">("hi");
  const [voiceTarget, setVoiceTarget] = useState<
    "full_name" | "father_name" | "district" | "pincode"
  >("full_name");
  const [voiceHint, setVoiceHint] = useState("");
  const [bhashiniMode, setBhashiniMode] = useState("prototype");
  const [cloudStt, setCloudStt] = useState(false);
  const [furthest, setFurthest] = useState<Screen>("mobile");
  const [savedAt, setSavedAt] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { language, setLanguage } = useLanguage();
  const copy = wizardCopy(language);

  useEffect(() => {
    getStates()
      .then((data) => setIndianStates((data as { states: string[] }).states))
      .catch(() => setIndianStates(["Rajasthan", "Delhi", "Uttar Pradesh"]));
    getBhashiniStatus()
      .then((data) => setBhashiniMode(data.mode))
      .catch(() => setBhashiniMode("prototype"));
    getVoiceStatus()
      .then((data) => setCloudStt(Boolean(data.cloud)))
      .catch(() => setCloudStt(false));
    const token = typeof window !== "undefined" ? localStorage.getItem("sahay_token") : null;
    if (!token) return;
    getCurrentUser()
      .then((data) => {
        setUser(data.user);
        if (data.user.mobile) setMobile(data.user.mobile);
        setProfile((current) => ({
          ...current,
          full_name: data.user.full_name || "",
          father_name: data.user.father_name || "",
          dob: data.user.dob || "",
          gender: data.user.gender || "",
          email: data.user.email || "",
          state: data.user.state || "Rajasthan",
          district: data.user.district || "",
          pincode: data.user.pincode || "",
        }));
        setEligForm(userToEligibility(data.user, data.user.mobile || ""));
        const wizard = data.user.wizard;
        if (wizard?.profile) {
          setProfile((current) => ({ ...current, ...wizard.profile }));
        }
        if (wizard?.elig_form) {
          setEligForm((current) => ({
            ...current,
            ...(wizard.elig_form as EligibilityFormData),
            // Always keep the verified signup mobile
            mobile: data.user.mobile || current.mobile,
            full_name:
              (wizard.elig_form as EligibilityFormData).full_name ||
              data.user.full_name ||
              current.full_name,
          }));
        }
        if (typeof wizard?.elig_step === "number") setEligStep(wizard.elig_step);
        if (data.user.preferred_language) setLanguage(data.user.preferred_language);
        const raw = wizard?.screen || data.user.onboarding_step;
        const nextScreen: Screen =
          raw === "complete"
            ? "done"
            : SCREEN_ORDER.includes(raw as Screen)
              ? (raw as Screen)
              : "profile";
        setScreen(nextScreen === "otp" || nextScreen === "mobile" ? "profile" : nextScreen);
        const far = (wizard?.furthest as Screen) || nextScreen;
        setFurthest(SCREEN_ORDER.includes(far) ? far : nextScreen);
        if (wizard?.saved_at) setSavedAt(wizard.saved_at);
        if (data.documents?.length) {
          setUploads(data.documents.map((doc) => `${doc.doc_type}: ${doc.original_name}`));
        }
      })
      .catch(() => setAuthToken(null));
  }, []);

  const bhashiniLive = bhashiniMode === "live";

  useEffect(() => {
    if (!bhashiniLive && voiceProvider === "bhashini") {
      setVoiceProvider("browser");
    }
    if (!cloudStt && voiceProvider === "sarvam") {
      setVoiceProvider("browser");
    }
  }, [bhashiniLive, cloudStt, voiceProvider]);

  const activeStage = stageIndex(screen);

  const applyVoice = (text: string) => {
    const spoken = text.trim();
    if (!spoken || screen !== "profile") return;
    setProfile((current) => ({ ...current, [voiceTarget]: spoken }));
    setVoiceHint(`Filled ${voiceTarget.replace("_", " ")}.`);
    setError("");
  };

  const advanceFurthest = (next: Screen) => {
    setFurthest((current) =>
      SCREEN_ORDER.indexOf(next) > SCREEN_ORDER.indexOf(current) ? next : current,
    );
  };

  const persist = async (next: Screen, step = eligStep) => {
    if (!getAuthToken()) return;
    const far =
      SCREEN_ORDER.indexOf(next) > SCREEN_ORDER.indexOf(furthest) ? next : furthest;
    const data = await saveWizard({
      screen: next,
      elig_step: step,
      profile,
      elig_form: eligForm,
      language,
      furthest: far,
    });
    setUser(data.user);
    setFurthest(far);
    setSavedAt(data.user.wizard?.saved_at || new Date().toISOString());
  };

  const goTo = (next: Screen) => {
    if (SCREEN_ORDER.indexOf(next) > SCREEN_ORDER.indexOf(furthest)) return;
    setScreen(next);
  };

  const run = async (task: () => Promise<void>) => {
    setLoading(true);
    setError("");
    try {
      await task();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const sendOtp = (event: FormEvent) => {
    event.preventDefault();
    if (!/^[6-9]\d{9}$/.test(mobile.replace(/\D/g, "").slice(-10))) {
      setError("Enter a valid 10-digit mobile number.");
      return;
    }
    void run(async () => {
      const data = await requestOtp(mobile);
      setShownOtp(data.otp || "");
      setScreen("otp");
      advanceFurthest("otp");
    });
  };

  const confirmOtp = (event: FormEvent) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) {
      setError("Enter the 6-digit OTP shown on screen.");
      return;
    }
    void run(async () => {
      const data = await verifyOtp(mobile, otp);
      setAuthToken(data.access_token);
      setUser(data.user);
      setEligForm((current) => ({
        ...current,
        mobile: data.user.mobile || mobile,
        full_name: data.user.full_name || current.full_name,
      }));
      setScreen("profile");
      advanceFurthest("profile");
      await persist("profile");
    });
  };

  const saveDetails = (event: FormEvent) => {
    event.preventDefault();
    if (profile.full_name.trim().length < 2) {
      setError("Full name is required.");
      return;
    }
    if (!profile.father_name.trim()) {
      setError("Father or husband name is required.");
      return;
    }
    if (!profile.dob) {
      setError("Date of birth is required.");
      return;
    }
    if (!profile.gender) {
      setError("Select gender.");
      return;
    }
    if (!profile.district.trim()) {
      setError("District is required.");
      return;
    }
    if (!/^\d{6}$/.test(profile.pincode.trim())) {
      setError("Enter a 6-digit PIN code.");
      return;
    }
    void run(async () => {
      const data = await updateProfile({
        ...profile,
        onboarding_step: "aadhaar",
        preferred_language: language,
      });
      setUser(data.user);
      setEligForm((current) => ({
        ...userToEligibility(data.user, mobile),
        mobile: data.user.mobile || mobile || current.mobile,
        full_name: data.user.full_name || profile.full_name || current.full_name,
        occupation: current.occupation,
      }));
      setScreen("aadhaar");
      advanceFurthest("aadhaar");
      await persist("aadhaar");
    });
  };

  const submitAadhaar = (event: FormEvent) => {
    event.preventDefault();
    if (!/^\d{12}$/.test(aadhaar.replace(/\D/g, ""))) {
      setError("Aadhaar must be 12 digits.");
      return;
    }
    if (!consentAadhaar) {
      setError("Consent is required for the Aadhaar lookup.");
      return;
    }
    void run(async () => {
      const data = await verifyAadhaar(aadhaar, consentAadhaar);
      setUser(data.user);
      setKycPreview(data.kyc);
      setEligForm((current) => ({
        ...userToEligibility(data.user, mobile),
        mobile: data.user.mobile || mobile || current.mobile,
        full_name: data.user.full_name || profile.full_name || current.full_name,
        occupation: current.occupation,
      }));
      setScreen("janaadhaar");
      advanceFurthest("janaadhaar");
      await persist("janaadhaar");
    });
  };

  const submitJan = (event: FormEvent) => {
    event.preventDefault();
    if (!/^[A-Za-z0-9]{8,16}$/.test(janaadhaar.trim())) {
      setError("Enter a valid Jan Aadhaar ID.");
      return;
    }
    if (!consentJan) {
      setError("Consent is required for the Jan Aadhaar lookup.");
      return;
    }
    void run(async () => {
      const data = await verifyJanaadhaar(janaadhaar, consentJan);
      setUser(data.user);
      setKycPreview(data.kyc);
      setEligForm((current) => ({
        ...userToEligibility(data.user, mobile),
        mobile: data.user.mobile || mobile || current.mobile,
        full_name: data.user.full_name || profile.full_name || current.full_name,
        occupation: current.occupation,
      }));
      setScreen("documents");
      advanceFurthest("documents");
      await persist("documents");
    });
  };

  const seedEligibilityContact = () => {
    setEligForm((current) => ({
      ...current,
      full_name: current.full_name || profile.full_name || user?.full_name || "",
      mobile: user?.mobile || mobile || current.mobile,
    }));
  };

  const skipIdentity = (next: Screen, step: string) => {
    void run(async () => {
      const data = await updateProfile({ onboarding_step: step });
      setUser(data.user);
      setScreen(next);
      advanceFurthest(next);
      await persist(next);
    });
  };

  const uploadFile = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const input = event.currentTarget.elements.namedItem("file") as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      setError("Choose a PDF or image first.");
      return;
    }
    void run(async () => {
      await uploadCitizenDocument(file, docType);
      setUploads((current) => [...current, `${docType}: ${file.name}`]);
      input.value = "";
      advanceFurthest("documents");
      // Persist wizard in the background so upload feels instant
      void persist("documents").catch(() => undefined);
    });
  };

  const finishEligibility = () => {
    if (!eligForm.age) {
      setError("Age is required.");
      return;
    }
    if (!eligForm.occupation) {
      setError("Occupation is required.");
      return;
    }
    void run(async () => {
      const data = await saveOnboardingEligibility({
        age: eligForm.age ? parseInt(eligForm.age, 10) : undefined,
        income: eligForm.income ? parseFloat(eligForm.income) : undefined,
        state: eligForm.state || undefined,
        district: eligForm.district || undefined,
        occupation: eligForm.occupation || undefined,
        gender: eligForm.gender || undefined,
        is_bpl: eligForm.is_bpl,
        has_land: eligForm.has_land,
      });
      setUser(data.user);
      setMatches(data.eligibility.schemes);
      setScreen("done");
      advanceFurthest("done");
      await persist("done");
    });
  };

  const kycJson = useMemo(() => {
    if (!kycPreview) return "";
    return JSON.stringify(kycPreview.response, null, 2);
  }, [kycPreview]);

  const stageScreens: Screen[] = ["mobile", "profile", "aadhaar", "documents", "eligibility"];

  return (
    <div className="shell py-10 md:py-14">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="page-title">{copy.title}</h1>
          <p className="lede mt-3 max-w-xl">{copy.lede}</p>
          {savedAt && (
            <p className="mt-2 text-xs text-[var(--ink-2)]">
              {copy.saved} · {new Date(savedAt).toLocaleString()}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/chat" className="btn btn-primary">
            <ChatText size={16} />
            {copy.chat}
          </Link>
          <Link href="/dashboard" className="btn btn-ghost">
            {copy.dashboard}
          </Link>
        </div>
      </div>

      <div className="stepper stepper-flow mt-8">
        {copy.stages.map((label, index) => {
          const target = stageScreens[index];
          const reachable = SCREEN_ORDER.indexOf(target) <= SCREEN_ORDER.indexOf(furthest);
          return (
          <button
            key={label}
            type="button"
            className="step"
            data-state={index < activeStage ? "done" : index === activeStage ? "active" : "idle"}
            disabled={!reachable}
            onClick={() => reachable && goTo(target === "mobile" && user ? "profile" : target)}
            title={reachable ? copy.edit : undefined}
          >
            <span className="grid h-6 w-6 place-items-center rounded-full border border-current text-[11px]">
              {index < activeStage ? <Check size={12} /> : index + 1}
            </span>
            {label}
          </button>
          );
        })}
      </div>

      {screen === "mobile" && (
        <form onSubmit={sendOtp} className="glass mt-8 max-w-xl space-y-5 p-6 md:p-8">
          <div className="field">
            <label htmlFor="mobile">Mobile number</label>
            <input
              id="mobile"
              inputMode="numeric"
              autoComplete="tel"
              value={mobile}
              onChange={(event) => setMobile(event.target.value)}
              placeholder="9876543210"
              required
            />
          </div>
          {error && <p className="text-sm" style={{ color: "var(--err)" }}>{error}</p>}
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? "Sending" : "Get OTP"}
            <span className="btn-icon">
              <ArrowRight size={16} />
            </span>
          </button>
        </form>
      )}

      {screen === "otp" && (
        <form onSubmit={confirmOtp} className="glass mt-8 max-w-xl space-y-5 p-6 md:p-8">
          <p className="text-sm text-[var(--ink-2)]">
            SMS is not connected in this POC. Use the code shown below.
          </p>
          {shownOtp && (
            <p className="glass-thin rounded-2xl px-4 py-3 font-mono text-2xl tracking-[0.4em]">
              {shownOtp}
            </p>
          )}
          <div className="field">
            <label htmlFor="otp">Enter OTP</label>
            <input
              id="otp"
              inputMode="numeric"
              value={otp}
              onChange={(event) => setOtp(event.target.value)}
              placeholder="000000"
              required
            />
          </div>
          {error && <p className="text-sm" style={{ color: "var(--err)" }}>{error}</p>}
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? "Checking" : "Verify"}
            <span className="btn-icon">
              <ArrowRight size={16} />
            </span>
          </button>
        </form>
      )}

      {screen === "profile" && (
        <form onSubmit={saveDetails} className="glass mt-8 max-w-xl space-y-5 p-6 md:p-8">
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-[var(--ink-2)]">
              Tap a field, then tap the microphone and speak. Your words will fill that field.
            </p>
            <div className="field">
              <span
                id="voice-engine-label"
                className="mb-2 block text-[0.8125rem] font-semibold text-[var(--ink-2)]"
              >
                Speak with
              </span>
              <SegmentedRadios
                labelId="voice-engine-label"
                describedBy="voice-engine-hint"
                className="segmented-engine"
                value={voiceProvider}
                onChange={setVoiceProvider}
                options={[
                  { value: "browser", label: "This phone", ariaLabel: "This phone" },
                  { value: "sarvam", label: "Sarvam", disabled: !cloudStt },
                  {
                    value: "bhashini",
                    label: "Bhashini",
                    disabled: !bhashiniLive,
                  },
                ]}
              />
              <p id="voice-engine-hint" className="mt-1.5 text-xs text-[var(--ink-3)]">
                {!cloudStt
                  ? "Sarvam needs a valid SARVAM_API_KEY or GROQ_API_KEY. This phone works without keys."
                  : !bhashiniLive
                    ? "Bhashini is coming soon and cannot be used yet."
                    : "This phone works in Chrome or Edge. Sarvam uses your server keys."}
              </p>
            </div>
            <div className="flex items-end justify-between gap-3">
              <div className="field min-w-0 flex-1">
                <span
                  id="voice-lang-label"
                  className="mb-2 block text-[0.8125rem] font-semibold text-[var(--ink-2)]"
                >
                  Language
                </span>
                <SegmentedRadios
                  labelId="voice-lang-label"
                  className="segmented-lang"
                  value={voiceLang}
                  onChange={setVoiceLang}
                  options={[
                    { value: "hi", label: "हिन्दी", ariaLabel: "Hindi" },
                    { value: "en", label: "English", ariaLabel: "English" },
                  ]}
                />
              </div>
              <div className="flex shrink-0 pb-0.5">
                <VoiceInputButton
                  language={voiceLang}
                  engine={voiceProvider === "browser" ? "browser" : "cloud"}
                  endpoint={
                    voiceProvider === "bhashini"
                      ? "/voice/bhashini/transcribe"
                      : "/voice/transcribe"
                  }
                  onTranscription={applyVoice}
                  onError={setError}
                  onStateChange={(state) => {
                    if (state === "recording") {
                      setVoiceHint(
                        voiceProvider === "browser"
                          ? "Listening… speak, then pause."
                          : "Recording… tap the microphone again to stop.",
                      );
                      setError("");
                    }
                    if (state === "transcribing") setVoiceHint("Writing your words…");
                    if (state === "idle") setVoiceHint("");
                  }}
                />
              </div>
            </div>
            {voiceHint && (
              <p className="text-xs text-[var(--ink-2)]" role="status" aria-live="polite">
                {voiceHint}
              </p>
            )}
          </div>
          <div className="field">
            <label htmlFor="full_name">Full name</label>
            <input
              id="full_name"
              value={profile.full_name}
              onChange={(event) => setProfile({ ...profile, full_name: event.target.value })}
              onFocus={() => setVoiceTarget("full_name")}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="father_name">Father / husband name</label>
            <input
              id="father_name"
              value={profile.father_name}
              onChange={(event) => setProfile({ ...profile, father_name: event.target.value })}
              onFocus={() => setVoiceTarget("father_name")}
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="field">
              <label htmlFor="dob">Date of birth</label>
              <input
                id="dob"
                type="date"
                value={profile.dob}
                onChange={(event) => setProfile({ ...profile, dob: event.target.value })}
              />
            </div>
            <div>
              <p className="mb-2 text-[0.8125rem] font-semibold text-[var(--ink-2)]">Gender</p>
              <div className="segmented glass-thin">
                {["female", "male", "other"].map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={profile.gender === value}
                    onClick={() => setProfile({ ...profile, gender: value })}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="field">
            <label htmlFor="district">District</label>
            <input
              id="district"
              value={profile.district}
              onChange={(event) => setProfile({ ...profile, district: event.target.value })}
              onFocus={() => setVoiceTarget("district")}
              placeholder="Dausa"
            />
          </div>
          <div className="field">
            <label htmlFor="pincode">PIN code</label>
            <input
              id="pincode"
              value={profile.pincode}
              onChange={(event) => setProfile({ ...profile, pincode: event.target.value })}
              onFocus={() => setVoiceTarget("pincode")}
            />
          </div>
          {error && <p className="text-sm" style={{ color: "var(--err)" }}>{error}</p>}
          <button type="submit" className="btn btn-primary" disabled={loading}>
            Continue
            <span className="btn-icon">
              <ArrowRight size={16} />
            </span>
          </button>
        </form>
      )}

      {screen === "aadhaar" && (
        <form onSubmit={submitAadhaar} className="glass mt-8 max-w-xl space-y-5 p-6 md:p-8">
          <p className="text-sm text-[var(--ink-2)]">
            Prototype UIDAI response. Live eKYC is not connected. Any 12-digit number works.
          </p>
          <div className="field">
            <label htmlFor="aadhaar">Aadhaar number</label>
            <input
              id="aadhaar"
              inputMode="numeric"
              value={aadhaar}
              onChange={(event) => setAadhaar(event.target.value)}
              placeholder="234567890123"
              required
            />
          </div>
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              checked={consentAadhaar}
              onChange={(event) => setConsentAadhaar(event.target.checked)}
            />
            I consent to a prototype Aadhaar lookup for this demo. This is not a UIDAI verification.
          </label>
          {error && <p className="text-sm" style={{ color: "var(--err)" }}>{error}</p>}
          <div className="flex flex-wrap gap-3">
            <button type="submit" className="btn btn-primary" disabled={loading}>
              Fetch sample eKYC
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => skipIdentity("janaadhaar", "janaadhaar")}
            >
              Skip for now
            </button>
          </div>
        </form>
      )}

      {screen === "janaadhaar" && (
        <form onSubmit={submitJan} className="glass mt-8 max-w-xl space-y-5 p-6 md:p-8">
          <p className="text-sm text-[var(--ink-2)]">
            Prototype Jan Aadhaar family record (Raj Sewa Dwaar is not live). Age, district, and BPL
            flags pre-fill eligibility.
          </p>
          <div className="field">
            <label htmlFor="janaadhaar">Jan Aadhaar ID</label>
            <input
              id="janaadhaar"
              value={janaadhaar}
              onChange={(event) => setJanaadhaar(event.target.value)}
              placeholder="RJDAUSA001"
              required
            />
          </div>
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              checked={consentJan}
              onChange={(event) => setConsentJan(event.target.checked)}
            />
            I consent to a prototype Jan Aadhaar lookup. Government systems remain the source of truth.
          </label>
          {kycJson && (
            <pre className="max-h-48 overflow-auto rounded-xl bg-[var(--bg)] p-4 text-xs">{kycJson}</pre>
          )}
          {error && <p className="text-sm" style={{ color: "var(--err)" }}>{error}</p>}
          <div className="flex flex-wrap gap-3">
            <button type="submit" className="btn btn-primary" disabled={loading}>
              Fetch sample family record
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => skipIdentity("documents", "documents")}
            >
              Skip for now
            </button>
          </div>
        </form>
      )}

      {screen === "documents" && (
        <div className="glass mt-8 max-w-xl space-y-5 p-6 md:p-8">
          <p className="text-sm text-[var(--ink-2)]">
            Upload checklist papers (PDF or image, 5 MB). Stored locally for the demo.
          </p>
          <form onSubmit={uploadFile} className="space-y-4">
            <div className="field">
              <label htmlFor="doc_type">Document type</label>
              <select id="doc_type" value={docType} onChange={(event) => setDocType(event.target.value)}>
                {DOC_TYPES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="file">File</label>
              <input id="file" name="file" type="file" accept=".pdf,image/jpeg,image/png,image/webp" />
            </div>
            {error && <p className="text-sm" style={{ color: "var(--err)" }}>{error}</p>}
            <button type="submit" className="btn btn-ghost" disabled={loading}>
              {loading ? "Uploading" : "Upload"}
            </button>
          </form>
          {uploads.length > 0 && (
            <ul className="space-y-1 text-sm text-[var(--ink-2)]">
              {uploads.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              if (uploads.length === 0) {
                setError("Upload at least one document to continue.");
                return;
              }
              seedEligibilityContact();
              void run(async () => {
                setScreen("eligibility");
                advanceFurthest("eligibility");
                await persist("eligibility");
              });
            }}
          >
            Continue to eligibility
            <span className="btn-icon">
              <ArrowRight size={16} />
            </span>
          </button>
        </div>
      )}

      {screen === "eligibility" && (
        <>
          <p className="mt-8 max-w-xl text-sm text-[var(--ink-2)]">
            Same You / Household / Work flow as the public eligibility page. Values from KYC are already
            filled where available.
          </p>
          <EligibilityForm
            step={eligStep}
            formData={eligForm}
            indianStates={indianStates}
            loading={loading}
            error={error}
            submitLabel="Save and match"
            onChange={setEligForm}
            onBack={() => setEligStep((value) => value - 1)}
            onContinue={() => {
              if (eligStep === 0) {
                const name = (eligForm.full_name || profile.full_name || user?.full_name || "").trim();
                const phone = user?.mobile || mobile || eligForm.mobile;
                if (name.length < 2) {
                  setError("Enter your full name.");
                  return;
                }
                const digits = phone.replace(/\D/g, "");
                const normalized =
                  digits.startsWith("91") && digits.length === 12 ? digits.slice(2) : digits.slice(-10);
                if (!/^[6-9]\d{9}$/.test(normalized)) {
                  setError("Enter a 10-digit Indian mobile number.");
                  return;
                }
                setEligForm((current) => ({
                  ...current,
                  full_name: name,
                  mobile: normalized,
                }));
              }
              if (eligStep < 3) {
                const next = eligStep + 1;
                setEligStep(next);
                setError("");
                void persist("eligibility", next);
              } else finishEligibility();
            }}
          />
        </>
      )}

      {screen === "done" && (
        <div className="mt-8 max-w-xl">
          <div className="glass p-6">
            <h2 className="text-lg font-semibold">Account ready</h2>
            <p className="mt-2 text-sm text-[var(--ink-2)]">
              {user?.full_name || "Citizen"} · {user?.mobile}. Open your account anytime to review KYC and
              papers.
            </p>
            <Link href="/account" className="btn btn-primary mt-5">
              Go to account
            </Link>
          </div>
          {matches && <EligibilityResults results={matches} />}
        </div>
      )}
    </div>
  );
}
