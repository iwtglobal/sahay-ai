"use client";

import { useEffect, useState } from "react";
import { checkEligibility, getStates, trackActivity } from "@/lib/api";
import {
  EligibilityForm,
  EligibilityFormData,
  contactError,
  emptyEligibilityForm,
} from "@/components/EligibilityForm";
import { EligibilityResults } from "@/components/EligibilityResults";
import { EligibleScheme } from "@/types";

export default function EligibilityPage() {
  const [step, setStep] = useState(0);
  const [formData, setFormData] = useState<EligibilityFormData>(emptyEligibilityForm());
  const [indianStates, setIndianStates] = useState<string[]>([]);
  const [results, setResults] = useState<EligibleScheme[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getStates()
      .then((data) => setIndianStates((data as { states: string[] }).states))
      .catch(() => {
        setIndianStates(["Andhra Pradesh", "Maharashtra", "Rajasthan", "Tamil Nadu", "Uttar Pradesh", "Delhi"]);
      });
  }, []);

  const handleSubmit = async () => {
    setLoading(true);
    setError("");
    try {
      const data = (await checkEligibility({
        full_name: formData.full_name.trim(),
        mobile: formData.mobile.trim(),
        age: formData.age ? parseInt(formData.age, 10) : undefined,
        income: formData.income ? parseFloat(formData.income) : undefined,
        state: formData.state || undefined,
        district: formData.district || undefined,
        occupation: formData.occupation || undefined,
        gender: formData.gender || undefined,
        is_bpl: formData.is_bpl,
        has_land: formData.has_land,
      })) as { schemes: EligibleScheme[] };
      setResults(data.schemes);
      void trackActivity({
        kind: "search",
        title: "Eligibility check",
        detail: `${data.schemes.length} matches`,
      });
    } catch {
      setError("Could not run the eligibility check. Confirm the API is running.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="shell py-10 md:py-14">
      <h1 className="page-title">Likely eligibility</h1>
      <p className="lede mt-3">
        This is a first-pass match against scheme rules. The ministry portal is still the source of truth.
      </p>

      <EligibilityForm
        step={step}
        formData={formData}
        indianStates={indianStates}
        loading={loading}
        error={error}
        onChange={setFormData}
        onBack={() => setStep((value) => value - 1)}
        onContinue={() => {
          if (step === 0) {
            const problem = contactError(formData);
            if (problem) {
              setError(problem);
              return;
            }
          }
          setError("");
          if (step < 3) setStep((value) => value + 1);
          else handleSubmit();
        }}
      />

      {results && <EligibilityResults results={results} onClear={() => setResults(null)} />}
    </div>
  );
}
