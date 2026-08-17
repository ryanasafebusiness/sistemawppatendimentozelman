"use client";

import { useState, useTransition } from "react";

import { Button, Field, Modal, Toggle, inputClass } from "@/components/ui";
import type { KnowledgeRule } from "@/lib/types";

import { saveRuleAction } from "./actions";

type Props = {
  rule: KnowledgeRule | null;
  onCancel: () => void;
  onSaved: (rule: KnowledgeRule, created: boolean) => void;
};

export function RuleForm({ rule, onCancel, onSaved }: Props) {
  const [title, setTitle] = useState(rule?.title ?? "");
  const [content, setContent] = useState(rule?.content ?? "");
  const [active, setActive] = useState(rule?.active ?? true);
  const [error, setError] = useState<string | null>(null);
  const [field, setField] = useState<"title" | "content" | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setField(null);
    startTransition(async () => {
      const result = await saveRuleAction(rule?.id ?? null, { title, content, active });
      if (result.ok) {
        onSaved(result.rule, !rule);
      } else {
        setError(result.error);
        setField(result.field ?? null);
      }
    });
  }

  return (
    <Modal title={rule ? "Editar regra" : "Nova regra"} onClose={onCancel}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Título" hint="Curto, só para você identificar na lista.">
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={pending}
            maxLength={120}
            className={inputClass + (field === "title" ? " border-rose-400" : "")}
          />
        </Field>

        <Field
          label="Conteúdo"
          hint="Este é o texto que vira conhecimento da Zelman System. Escreva como se estivesse explicando a regra para um atendente novo."
        >
          <textarea
            rows={12}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            disabled={pending}
            className={inputClass + (field === "content" ? " border-rose-400" : "")}
          />
        </Field>

        <Toggle
          checked={active}
          onChange={setActive}
          disabled={pending}
          label="Ativa (entra na base de conhecimento)"
        />

        {error && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button onClick={onCancel} disabled={pending}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={pending}
            className="rounded-2xl"
          >
            {pending ? "Salvando..." : "Salvar"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
