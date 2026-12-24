import { useState } from "react";
import { appendQuote } from "~/lib/comments.ts";

/** Entwurf des neuen Kommentars; `quote` zitiert hinein, `quotes` zählt mit, damit das Feld danach den Fokus holt */
export function useCommentDraft() {
  const [body, setBody] = useState("");
  const [quotes, setQuotes] = useState(0);
  const quote = (text: string) => {
    setBody((draft) => appendQuote(draft, text));
    setQuotes((count) => count + 1);
  };
  return { body, setBody, quotes, quote };
}

export type CommentDraft = ReturnType<typeof useCommentDraft>;
