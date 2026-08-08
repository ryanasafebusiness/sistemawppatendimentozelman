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
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          {error}
        </div>
      )}

      <div className="rounded-[1.5rem] bg-white dark:bg-slate-950 p-6 shadow-sm ring-1 ring-slate-900/5 dark:ring-slate-100/10 space-y-4">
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
          <Button variant="primary" onClick={salvar} disabled={pending} className="rounded-xl">
            <Save className="mr-2 size-4" />
            {pending ? "Salvando..." : "Salvar"}
          </Button>
        </div>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Fica guardado na tabela <code>app_settings</code> do Supabase. A Layla lê esses
        valores antes de responder — trocar aqui já vale na próxima mensagem, sem precisar
        editar o workflow no n8n.
      </p>
    </div>
  );
}
