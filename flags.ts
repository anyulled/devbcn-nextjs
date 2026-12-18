import { vercelAdapter } from "@flags-sdk/vercel";
import { flag } from "flags/next";

export type SocialPlannerAiProviderChoice = "openai" | "gemini";

export const devbcnTicketEdition = flag<"devbcn-2025" | "devbcn-2027">({
  key: "devbcn-ticket-edition",
  description: "Active DevBcn ticket edition",
  defaultValue: "devbcn-2025",
  options: [
    { value: "devbcn-2025", label: "2025" },
    { value: "devbcn-2027", label: "2027" },
  ],
  adapter: vercelAdapter,
});

export const socialPlannerFallbackAiProvider = flag<SocialPlannerAiProviderChoice>({
  key: "social-planner-fallback-ai-provider",
  description: "Fallback AI provider for social planner copy generation when Groq fails",
  defaultValue: "openai",
  options: [
    { value: "openai", label: "OpenAI" },
    { value: "gemini", label: "Gemini" },
  ],
  adapter: vercelAdapter,
});

export const socialPlannerImageProvider = flag<SocialPlannerAiProviderChoice>({
  key: "social-planner-image-provider",
  description: "AI image generation provider for social planner milestone composites",
  defaultValue: "openai",
  options: [
    { value: "openai", label: "OpenAI" },
    { value: "gemini", label: "Gemini" },
  ],
  adapter: vercelAdapter,
});
