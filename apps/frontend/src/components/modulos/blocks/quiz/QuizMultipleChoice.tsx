import { Check, X } from "lucide-react";

import type { QuizQuestionMultipleChoice, QuizSubmitResult } from "@/lib/types";
import { cn } from "@/lib/utils";

import { QuizExplanation } from "./QuizExplanation";
import { QuizPrompt } from "./QuizPrompt";

export function QuizMultipleChoice({
  question,
  value,
  onChange,
  result,
  disabled,
}: {
  question: QuizQuestionMultipleChoice;
  value: string[];
  onChange: (value: string[]) => void;
  result?: QuizSubmitResult;
  disabled: boolean;
}) {
  const correctIds = new Set((result?.correct_answer?.option_ids as string[] | undefined) ?? []);

  function toggle(id: string) {
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  }

  return (
    <fieldset className="flex flex-col gap-3">
      <QuizPrompt>{question.prompt}</QuizPrompt>
      <p className="text-xs text-fg-muted">Elegí todas las que correspondan.</p>
      <div className="flex flex-col gap-2">
        {question.options.map((opt) => {
          const selected = value.includes(opt.id);
          const isCorrectOpt = result && correctIds.has(opt.id);
          const isWrongPick = result && selected && !isCorrectOpt;
          const missed = result && !selected && isCorrectOpt;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={disabled}
              onClick={() => toggle(opt.id)}
              aria-pressed={selected}
              className={cn(
                "flex items-center justify-between gap-3 rounded-md border px-4 py-3 text-left font-sans text-sm transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 disabled:cursor-default",
                result
                  ? isCorrectOpt
                    ? "border-success bg-success-bg text-success motion-safe:animate-star-glow"
                    : isWrongPick
                      ? // TASK polish-06: incorrecta en neutro, no rojo.
                        "border-border-strong bg-bg-sunken text-fg-muted"
                      : "border-border text-fg-muted"
                  : selected
                    ? "border-primary bg-hg-green-100 text-hg-green-700"
                    : "border-border text-fg hover:bg-bg-sunken",
              )}
            >
              <span>{opt.text}</span>
              {(isCorrectOpt || missed) && <Check size={16} strokeWidth={2} />}
              {isWrongPick && <X size={16} strokeWidth={2} />}
            </button>
          );
        })}
      </div>
      {result?.explanation && <QuizExplanation text={result.explanation} className="text-sm text-fg-muted" />}
    </fieldset>
  );
}
