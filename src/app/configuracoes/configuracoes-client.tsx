"use client";

import { useState, useTransition } from "react";
import { Save } from "lucide-react";

import { useToast } from "@/components/toast";
import { Button, Field, inputClass } from "@/components/ui";

import { salvarConfigAction, type ConfigEstado } from "./actions";

export function ConfiguracoesClient({
  estadoInicial,
  erroInicial,
}: {
  estadoInicial: ConfigEstado;
  erroInicial: string | null;
}) {
  const [pixKey, setPixKey] = useState(estadoInicial.pixKey ?? "");
  const [shopeeFreteUrl, setShopeeFreteUrl] = useState(estadoInicial.shopeeFreteUrl ?? "");
  const [error, setError] = useState(erroInicial);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  function salvar() {
    startTransition(async () => {
      const r = await salvarConfigAction(pixKey, shopeeFreteUrl);
      if (!r.ok) {
        setError(r.error);
        return toast.error(r.error);
      }
      setError(null);
      toast.success("Configurações salvas.");
    });
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 shadow-sm dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </div>
      )}

      <div className="rounded-[2rem] border border-white/60 bg-white/80 p-6 shadow-[0_20px_50px_-24px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/5 backdrop-blur dark:border-slate-800/70 dark:bg-slate-950/80 dark:ring-slate-100/10 space-y-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-sky-700 ring-1 ring-inset ring-sky-200 dark:bg-sky-950/30 dark:text-sky-300 dark:ring-sky-900/60">
            Parâmetros da operação
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Configurações
          </h1>
          <p className="max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            Ajustes que a Layla usa para orientar o atendimento e o fluxo de compra sem depender de deploy.
          </p>
        </div>

        <Field
          label="Chave PIX"
          hint="A Layla manda essa chave quando o cliente topa a compra."
        >
          <input
            value={pixKey}
            onChange={(e) => setPixKey(e.target.value)}
            disabled={pending}
            placeholder="CPF, e-mail, telefone ou chave aleatória"
            className={`${inputClass} font-mono`}
          />
        </Field>

        <Field
          label="Link de frete (Shopee)"
          hint="A Layla manda esse link depois de receber o comprovante do PIX, pra o cliente comprar o frete."
        >
          <input
            value={shopeeFreteUrl}
            onChange={(e) => setShopeeFreteUrl(e.target.value)}
            disabled={pending}
            placeholder="https://shopee.com.br/..."
            className={inputClass}
          />
        </Field>

        <div className="flex justify-end pt-2">
          <Button variant="primary" onClick={salvar} disabled={pending} className="rounded-2xl">
            <Save className="mr-2 size-4" />
            {pending ? "Salvando..." : "Salvar"}
          </Button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 text-xs text-slate-500 shadow-sm ring-1 ring-inset ring-slate-200/70 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400 dark:ring-slate-800">
        Fica guardado na tabela <code>app_settings</code> do Supabase. A Layla lê esses
        valores antes de responder, então a alteração entra na próxima mensagem sem mexer no workflow do n8n.
      </div>
    </div>
  );
}
