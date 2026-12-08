import "server-only";
import type { ProviderOutcome, ReaderQuestion } from "@/lib/domain/qa";

/**
 * Turns a reader's question into a draft answer from the sources, or says why there is none.
 * It doesn't judge the draft: lib/services/ask checks it before a reader sees anything (ADR 0031).
 */
export interface RetrievalProvider {
  answer(question: ReaderQuestion): Promise<ProviderOutcome>;
}
