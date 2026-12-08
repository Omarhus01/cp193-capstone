import "server-only";
import type {
  ProviderOutcome,
  QuestionToRead,
  ReaderQuestion,
  ReadQuestion,
} from "@/lib/domain/qa";

/**
 * Turns a reader's question into a draft answer from the sources, or says why there is none, in
 * two steps (ADR 0033): `read` gives the English for the search and the verses the question names,
 * so lib/services/ask can load those verses and their approved explanation; `answer` searches and
 * drafts. It doesn't judge the draft: lib/services/ask checks it before a reader sees anything
 * (ADR 0031).
 */
export interface RetrievalProvider {
  read(question: QuestionToRead): Promise<ReadQuestion>;
  answer(question: ReaderQuestion): Promise<ProviderOutcome>;
}
