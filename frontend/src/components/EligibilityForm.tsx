"use client";

import { FormEvent } from "react";
import { ArrowRight, Check } from "@phosphor-icons/react";

export const ELIGIBILITY_STEPS = ["Contact", "You", "Household", "Work"] as const;

export type EligibilityFormData = {
  full_name: string;
  mobile: string;
  age: string;
  income: string;
  state: string;
  district: string;
  occupation: string;
  gender: string;
  is_bpl: boolean;
  has_land: boolean;
};

export const emptyEligibilityForm = (): EligibilityFormData => ({
  full_name: "",
  mobile: "",
  age: "",
  income: "",
  state: "Rajasthan",
  district: "",
  occupation: "",
  gender: "",
  is_bpl: false,
  has_land: false,
});

export function contactError(formData: EligibilityFormData): string {
  if (formData.full_name.trim().length < 2) {
    return "Enter your full name.";
  }
  const digits = formData.mobile.replace(/\D/g, "");
  const mobile = digits.startsWith("91") && digits.length === 12 ? digits.slice(2) : digits;
  if (!/^[6-9]\d{9}$/.test(mobile)) {
    return "Enter a 10-digit Indian mobile number.";
  }
  return "";
}

type Props = {
  step: number;
  formData: EligibilityFormData;
  indianStates: string[];
  loading?: boolean;
  error?: string;
  onChange: (next: EligibilityFormData) => void;
  onBack: () => void;
  onContinue: () => void;
  submitLabel?: string;
};

export function EligibilityForm({
  step,
  formData,
  indianStates,
  loading,
  error,
  onChange,
  onBack,
  onContinue,
  submitLabel = "See matches",
}: Props) {
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onContinue();
  };

  return (
    <>
      <div className="stepper mt-8 max-w-xl">
        {ELIGIBILITY_STEPS.map((label, index) => (
          <div
            key={label}
            className="step"
            data-state={index < step ? "done" : index === step ? "active" : "idle"}
          >
            <span className="grid h-6 w-6 place-items-center rounded-full border border-current text-[11px]">
              {index < step ? <Check size={12} /> : index + 1}
            </span>
            {label}
          </div>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="glass mt-8 max-w-xl p-6 md:p-8">
        {step === 0 && (
          <div className="space-y-5 msg-enter">
            <div className="field">
              <label htmlFor="full_name">Full name</label>
              <input
                id="full_name"
                autoComplete="name"
                value={formData.full_name}
                onChange={(event) => onChange({ ...formData, full_name: event.target.value })}
                placeholder="Shahid Khan"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="mobile">Mobile number</label>
              <input
                id="mobile"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                value={formData.mobile}
                onChange={(event) => onChange({ ...formData, mobile: event.target.value })}
                placeholder="9876543210"
                required
              />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5 msg-enter">
            <div className="field">
              <label htmlFor="age">Age</label>
              <input
                id="age"
                type="number"
                min={1}
                max={120}
                value={formData.age}
                onChange={(event) => onChange({ ...formData, age: event.target.value })}
                placeholder="42"
              />
            </div>
            <div>
              <p className="mb-2 text-[0.8125rem] font-semibold text-[var(--ink-2)]">Gender</p>
              <div className="segmented glass-thin">
                {[
                  ["", "Skip"],
                  ["female", "Female"],
                  ["male", "Male"],
                ].map(([value, label]) => (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={formData.gender === value}
                    onClick={() => onChange({ ...formData, gender: value })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5 msg-enter">
            <div className="field">
              <label htmlFor="income">Annual income (Rs.)</label>
              <input
                id="income"
                type="number"
                min={0}
                value={formData.income}
                onChange={(event) => onChange({ ...formData, income: event.target.value })}
                placeholder="180000"
              />
            </div>
            <div className="field">
              <label htmlFor="state">State</label>
              <select
                id="state"
                value={formData.state}
                onChange={(event) => onChange({ ...formData, state: event.target.value })}
              >
                <option value="">Select state</option>
                {indianStates.map((state) => (
                  <option key={state} value={state}>
                    {state}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="district">District</label>
              <input
                id="district"
                value={formData.district}
                onChange={(event) => onChange({ ...formData, district: event.target.value })}
                placeholder="Dausa"
              />
            </div>
            <div>
              <p className="mb-2 text-[0.8125rem] font-semibold text-[var(--ink-2)]">BPL / SECC household</p>
              <div className="segmented glass-thin">
                <button
                  type="button"
                  aria-pressed={!formData.is_bpl}
                  onClick={() => onChange({ ...formData, is_bpl: false })}
                >
                  No
                </button>
                <button
                  type="button"
                  aria-pressed={formData.is_bpl}
                  onClick={() => onChange({ ...formData, is_bpl: true })}
                >
                  Yes
                </button>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5 msg-enter">
            <div className="field">
              <label htmlFor="occupation">Occupation</label>
              <select
                id="occupation"
                value={formData.occupation}
                onChange={(event) => onChange({ ...formData, occupation: event.target.value })}
              >
                <option value="">Select occupation</option>
                <option value="farmer">Farmer</option>
                <option value="student">Student</option>
                <option value="employee">Salaried</option>
                <option value="self-employed">Self employed</option>
                <option value="unemployed">Unemployed</option>
              </select>
            </div>
            <div>
              <p className="mb-2 text-[0.8125rem] font-semibold text-[var(--ink-2)]">Own cultivable land</p>
              <div className="segmented glass-thin">
                <button
                  type="button"
                  aria-pressed={!formData.has_land}
                  onClick={() => onChange({ ...formData, has_land: false })}
                >
                  No
                </button>
                <button
                  type="button"
                  aria-pressed={formData.has_land}
                  onClick={() => onChange({ ...formData, has_land: true })}
                >
                  Yes
                </button>
              </div>
            </div>
          </div>
        )}

        {error && (
          <p className="mt-4 text-sm" style={{ color: "var(--err)" }}>
            {error}
          </p>
        )}

        <div className="mt-8 flex gap-3">
          {step > 0 && (
            <button type="button" className="btn btn-ghost" onClick={onBack}>
              Back
            </button>
          )}
          <button type="submit" disabled={loading} className="btn btn-primary">
            {step < 3 ? "Continue" : loading ? "Matching records" : submitLabel}
            <span className="btn-icon">
              <ArrowRight size={16} />
            </span>
          </button>
        </div>
      </form>
    </>
  );
}
