"use client";

import { motion } from "framer-motion";
import { ThumbsDown, ThumbsUp, type LucideIcon } from "lucide-react";
import * as React from "react";

import { GLASS_SURFACE } from "@/components/modulos/stage/surface";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Input } from "@/components/ui/input";
import { apiGetContentFeedback, apiPutContentFeedback } from "@/lib/api";
import { getCopy, type Lang } from "@/lib/i18n";
import { useShouldAnimate } from "@/lib/motion/useShouldAnimate";
import type { ContentFeedbackIn } from "@/lib/types";
import { cn } from "@/lib/utils";

const SAVE_DELAY_MS = 600;
const COMMENT_MAX = 500;
const EMPTY: ContentFeedbackIn = { understood: null, useful: null, comment: null };

const needsComment = (v: ContentFeedbackIn) => v.understood === false || v.useful === false;

/**
 * «¿Se entendió?» y «¿Te sirve para tu trabajo?» al cerrar una unit (UR-06). Opcional y
 * anónimo. Estado optimista: los toques se agrupan en un solo PUT y un error no bloquea
 * nada. Decir que algo no sirvió no es un error, por eso nunca va en rojo ni naranja.
 */
export function ContentFeedback({ unitId, lang }: { unitId: string; lang?: Lang }) {
  const c = getCopy(lang).unitClosing.feedback;
  const shouldAnimate = useShouldAnimate();
  const [value, setValue] = React.useState<ContentFeedbackIn>(EMPTY);
  const [failed, setFailed] = React.useState(false);

  const latest = React.useRef(value);
  const touched = React.useRef(false);
  const timer = React.useRef<number | null>(null);
  const queue = React.useRef<Promise<void>>(Promise.resolve());

  React.useEffect(() => {
    let active = true;
    apiGetContentFeedback(unitId)
      .then((saved) => {
        if (!active || !saved || touched.current) return;
        latest.current = { understood: saved.understood, useful: saved.useful, comment: saved.comment };
        setValue(latest.current);
      })
      .catch(() => {}); // sin precarga, los botones arrancan vacíos
    return () => {
      active = false;
    };
  }, [unitId]);

  const save = React.useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    const v = latest.current;
    // El comentario solo viaja si el campo está visible. En cola: nunca se cruzan dos PUT.
    const body = { ...v, comment: needsComment(v) ? v.comment?.trim() || null : null };
    queue.current = queue.current
      .then(() => apiPutContentFeedback(unitId, body))
      .then(() => setFailed(false))
      .catch(() => setFailed(true));
  }, [unitId]);

  // Si la persona sigue a la próxima unit antes del debounce, se guarda igual.
  React.useEffect(
    () => () => {
      if (timer.current !== null) save();
    },
    [save],
  );

  function update(patch: Partial<ContentFeedbackIn>) {
    touched.current = true;
    latest.current = { ...latest.current, ...patch };
    setValue(latest.current);
  }

  function toggle(key: "understood" | "useful", answer: boolean) {
    update({ [key]: latest.current[key] === answer ? null : answer });
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(save, SAVE_DELAY_MS);
  }

  return (
    <section aria-labelledby="content-feedback-title" className="flex flex-col gap-2">
      <div className={cn(GLASS_SURFACE, "flex flex-col px-4 py-3.5")}>
        <Eyebrow as="h2" id="content-feedback-title" className="mb-2">
          {c.title}
        </Eyebrow>
        <Question id="fb-understood" label={c.understood} c={c} value={value.understood} onPick={(a) => toggle("understood", a)} />
        <div aria-hidden className="my-2 h-px bg-border" />
        <Question id="fb-useful" label={c.useful} c={c} value={value.useful} onPick={(a) => toggle("useful", a)} />
        {needsComment(value) && (
          <motion.div
            initial={shouldAnimate ? { opacity: 0, y: 6 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="mt-3 flex flex-col gap-1.5"
          >
            <label htmlFor="fb-comment" className="font-sans text-sm font-medium text-fg">
              {c.comment}
            </label>
            <Input
              id="fb-comment"
              value={value.comment ?? ""}
              maxLength={COMMENT_MAX}
              placeholder={c.commentPlaceholder}
              onChange={(e) => update({ comment: e.target.value })}
              onBlur={save}
              aria-describedby="fb-comment-hint"
            />
            <p id="fb-comment-hint" className="font-sans text-xs text-fg-muted">
              {c.commentNoNames}
            </p>
          </motion.div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <p className="font-sans text-xs text-fg-muted">{c.anonymous}</p>
        <p role="status" className="font-sans text-xs text-fg-muted">
          {failed && (
            <>
              {c.error}{" "}
              <button
                type="button"
                onClick={save}
                className="min-h-11 rounded-md font-semibold text-link underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                {c.retry}
              </button>
            </>
          )}
        </p>
      </div>
    </section>
  );
}

function Question({
  id,
  label,
  c,
  value,
  onPick,
}: {
  id: string;
  label: string;
  c: { yes: string; no: string };
  value: boolean | null;
  onPick: (answer: boolean) => void;
}) {
  return (
    <div role="group" aria-labelledby={id} className="flex items-center justify-between gap-3">
      <p id={id} className="font-heading text-[15px] leading-snug text-fg">
        {label}
      </p>
      <div className="flex shrink-0 gap-2">
        <Thumb
          icon={ThumbsUp}
          label={c.yes}
          pressed={value === true}
          pressedClassName="border-hg-green bg-hg-green-100 text-hg-green-700"
          onClick={() => onPick(true)}
        />
        <Thumb
          icon={ThumbsDown}
          label={c.no}
          pressed={value === false}
          pressedClassName="border-hg-olive-gray bg-hg-linen text-fg"
          onClick={() => onPick(false)}
        />
      </div>
    </div>
  );
}

function Thumb({
  icon: Icon,
  label,
  pressed,
  pressedClassName,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  pressed: boolean;
  pressedClassName: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "flex h-12 w-12 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2",
        pressed ? cn("border-[1.5px]", pressedClassName) : "glass-inset text-fg-muted",
      )}
    >
      <Icon size={20} strokeWidth={1.8} aria-hidden />
    </button>
  );
}
