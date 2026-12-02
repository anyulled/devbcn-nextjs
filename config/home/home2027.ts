export interface AgenticConcept {
  id: string;
  title: string;
  detail?: string;
}

export const AGENTIC_THESIS = "AI across the entire software lifecycle";

export const agenticConcepts: readonly AgenticConcept[] = [
  { id: "coding-process", title: "Coding Process", detail: "Java · JavaScript · TypeScript · Python · …" },
  { id: "harness", title: "Harness" },
  { id: "cloud", title: "Cloud" },
  { id: "product-building", title: "Product Building" },
  { id: "leadership", title: "Leadership" },
];
