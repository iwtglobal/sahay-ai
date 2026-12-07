import { ChatInterface } from "@/components/ChatInterface";

export const metadata = {
  title: "Ask RAJSAARTHI AI",
  description: "Ask about government schemes in English or an Indian language.",
};

export default function ChatPage() {
  return (
    <div className="mx-auto w-full max-w-[800px] px-4 py-6 md:py-8">
      <ChatInterface />
    </div>
  );
}
