export const metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <div className="shell max-w-[680px] py-14">
      <h1 className="page-title">Privacy</h1>
      <p className="lede mt-4">
        Chat messages are processed to retrieve scheme records and generate an answer. We do not sell
        personal data. Do not send Aadhaar numbers, bank details, or passwords in chat.
      </p>
      <h2 className="mt-10 text-xl font-semibold">Voice and forms</h2>
      <p className="mt-4 text-base leading-[1.65] text-[var(--ink-2)]">
        Voice features send audio to the configured speech provider only when you use the microphone.
        Eligibility forms stay in your browser until you submit them to the API.
      </p>
    </div>
  );
}
