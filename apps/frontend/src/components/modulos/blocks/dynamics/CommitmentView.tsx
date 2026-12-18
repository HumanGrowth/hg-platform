"use client";

import { Check } from "lucide-react";
import * as React from "react";

import { Input } from "@/components/ui/input";
import { getCopy } from "@/lib/i18n";
import type { CommitmentConfig } from "@/lib/types";

import { DynamicFrame, FIELD_BORDER, OptionButton, Reveal, useSaver } from "./parts";
import type { DynamicViewProps } from "./registry";

const CUSTOM_MAX = 300;

/** Opción elegida por índice, o texto propio. */
type Choice = { index: number } | { custom: string } | null;

function textOf(choice: Choice, options: string[]): string {
  if (!choice) return "";
  return "custom" in choice ? choice.custom.trim() : options[choice.index];
}

/** `commitment`: «si pasa esto, hago esto». Se guarda en el plan de acción. */
export function CommitmentView({ config, dimensionCode, save }: DynamicViewProps<CommitmentConfig>) {
  const c = getCopy().dynamics.commitment;
  const saver = useSaver(save);
  const [when, setWhen] = React.useState<Choice>(null);
  const [then, setThen] = React.useState<Choice>(null);
  const situation = textOf(when, config.if_options);
  const action = textOf(then, config.then_options);
  const saved = saver.state === "saved";

  return (
    <DynamicFrame
      eyebrow={config.eyebrow}
      dimensionCode={dimensionCode}
      saver={saver}
      action={
        saved
          ? null
          : { label: c.submit, disabled: !situation || !action, run: () => void saver.run({ situation, action }) }
      }
    >
      {saved ? (
        <Reveal>
          <p>
            <span className="font-semibold">{c.if}</span> {situation}
          </p>
          <p>
            <span className="font-semibold">{c.then}</span> {action}
          </p>
          <p className="flex items-center gap-2 font-semibold text-success">
            <Check size={18} strokeWidth={2} aria-hidden /> {c.saved}
          </p>
        </Reveal>
      ) : (
        <>
          <Choices title={c.if} options={config.if_options} custom={config.allow_custom} value={when} onChange={setWhen} />
          <Choices title={c.then} options={config.then_options} custom={config.allow_custom} value={then} onChange={setThen} />
        </>
      )}
    </DynamicFrame>
  );
}

function Choices({
  title,
  options,
  custom,
  value,
  onChange,
}: {
  title: string;
  options: string[];
  custom: boolean;
  value: Choice;
  onChange: (value: Choice) => void;
}) {
  const c = getCopy().dynamics.commitment;
  const id = React.useId();
  const isCustom = value !== null && "custom" in value;
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-2">
      <h3 id={id} className="font-heading text-base font-semibold text-fg">
        {title}
      </h3>
      {options.map((option, i) => (
        <OptionButton
          key={i}
          selected={value !== null && "index" in value && value.index === i}
          onClick={() => onChange({ index: i })}
        >
          {option}
        </OptionButton>
      ))}
      {custom && !isCustom && (
        <OptionButton selected={false} onClick={() => onChange({ custom: "" })}>
          {c.custom}
        </OptionButton>
      )}
      {isCustom && (
        <Input
          autoFocus
          aria-label={`${title} ${c.custom}`}
          value={value.custom}
          maxLength={CUSTOM_MAX}
          className={FIELD_BORDER}
          onChange={(e) => onChange({ custom: e.target.value })}
        />
      )}
    </div>
  );
}
