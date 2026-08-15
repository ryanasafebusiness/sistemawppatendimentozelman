"use client";

import {
  AlertTriangle,
  Bot,
  Check,
  QrCode,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Unplug,
} from "lucide-react";
import { useCallback, useEffect, useState, useTransition } from "react";

import { Avatar } from "@/components/avatar";
import { useToast } from "@/components/toast";
import { Button, Field, inputClass } from "@/components/ui";
import type { InstanciaPublica } from "@/lib/uazapi/client";

import {
  ativarAutomacaoAction,
  carregarEstadoAction,
  conectarAction,
  desconectarAction,
  desconectarDoPainelAction,
  selecionarInstanciaAction,
  trocarInstanciaAction,
  validarTokenAction,
  type ConexaoEstado,
  type ConexaoResult,
} from "./actions";

const POLL_MS = 5000;

export function ConexaoClient({
  estadoInicial,
  erroInicial,
}: {
  estadoInicial: ConexaoEstado | null;
  erroInicial: string | null;
}) {
  const [estado, setEstado] = useState(estadoInicial);
  const [error, setError] = useState(erroInicial);
  const [token, setToken] = useState("");
  const [previa, setPrevia] = useState<InstanciaPublica | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const conectada = estado?.ativa?.conectada ?? false;
  const pareando = Boolean(estado?.qrcode || estado?.paircode);

  const aplicar = useCallback(
    (result: ConexaoResult, sucesso?: string) => {
      if (result.ok) {
        setEstado(result.estado);
        setError(null);
        if (sucesso) toast.success(sucesso);
      } else {
        setError(result.error);
        toast.error(result.error);
      }
    },
    [toast],
  );

  const recarregar = useCallback(async () => {
    const r = await carregarEstadoAction();
    if (r.ok) {
      setEstado(r.estado);
      setError(null);
    }
  }, []);

  // O QR expira rápido; enquanto está na tela vale reconsultar até parear.
  // `conectada` está nas deps, então o intervalo é reassinado quando ela muda
  // e o `return` acima já desliga o polling — não precisa de ref espelhando o
  // estado (que além de redundante, era leitura de ref durante o render).
  useEffect(() => {
    if (!pareando || conectada) return;
    const id = setInterval(recarregar, POLL_MS);
    return () => clearInterval(id);
  }, [pareando, conectada, recarregar]);

  function validar() {
    setPrevia(null);
    startTransition(async () => {
      const r = await validarTokenAction(token);
      if (!r.ok) {
        setError(r.error);
        return toast.error(r.error);
      }
        setError(null);
      setPrevia(r.previa);
    });
  }

  function confirmar() {
    startTransition(async () => {
      const r = await trocarInstanciaAction(token);
      if (!r.ok) {
        setError(r.error);
        return toast.error(r.error);
      }
      setEstado(r.estado);
      setPrevia(null);
      setToken("");
      setError(null);
      toast.success("Instância trocada.");
    });
  }

  function selecionar(id: string, nome: string) {
    startTransition(async () => {
      const r = await selecionarInstanciaAction(id);
      if (!r.ok) {
        setError(r.error);
        return toast.error(r.error);
      }
      setEstado(r.estado);
      setPrevia(null);
      setError(null);
      toast.success(`Conectado a "${nome}". A Layla foi ligada só nesta instância.`);
    });
  }

  function desconectarDoPainel() {
    startTransition(async () => {
      const r = await desconectarDoPainelAction();
      if (!r.ok) {
        setError(r.error);
        return toast.error(r.error);
      }
      setEstado(r.estado);
      setPrevia(null);
      setError(null);
      toast.success("Instância solta. O painel não está operando nenhuma.");
    });
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          {error}
        </div>
      )}

      <div className="rounded-[1.5rem] bg-white dark:bg-slate-950 p-6 shadow-sm ring-1 ring-slate-900/5 dark:ring-slate-100/10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            {estado?.ativa?.profilePicUrl ? (
              <Avatar
                nome={estado.ativa.profileName || estado.ativa.name}
                url={estado.ativa.profilePicUrl}
                className="size-12"
              />
            ) : (
              <div className="flex size-12 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                <Smartphone className="size-6" />
              </div>
            )}

            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {estado?.ativa?.name ?? "Nenhuma instância conectada"}
              </div>
              {estado?.ativa ? (
                <div className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {estado.ativa.profileName || "sem perfil"}
                  {estado.ativa.owner && ` · ${estado.ativa.owner}`}
                </div>
              ) : (
                <div className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Escolha abaixo qual WhatsApp o painel deve operar.
                </div>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                    conectada
                      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                      : "bg-amber-50 text-amber-700 ring-amber-200"
                  }`}
                >
                  {conectada ? "Conectado" : (estado?.ativa?.status ?? "sem conexão")}
                </span>
                {estado?.ativa && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                      estado.automacaoLigada
                        ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                        : "bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700"
                    }`}
                  >
                    <Bot className="size-3.5" />
                    {estado.automacaoLigada ? "Layla ligada" : "Layla desligada"}
                  </span>
                )}
                {estado?.tokenMascarado && (
                  <span className="font-mono text-xs text-slate-400">
                    {estado.tokenMascarado}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {estado?.ativa && (
              <Button onClick={desconectarDoPainel} disabled={pending} className="rounded-xl">
                <RotateCcw className="mr-2 size-4" /> Soltar instância
              </Button>
            )}
            <Button onClick={recarregar} disabled={pending} className="rounded-xl">
              <RefreshCw className="mr-2 size-4" /> Atualizar
            </Button>
            {estado?.ativa && !estado.automacaoLigada && (
              <Button
                variant="primary"
                disabled={pending}
                className="rounded-xl"
                onClick={() =>
                  startTransition(async () =>
                    aplicar(await ativarAutomacaoAction(), "Layla ligada nesta instância."),
                  )
                }
              >
                <Bot className="mr-2 size-4" /> Ligar Layla nesta instância
              </Button>
            )}
            {estado?.ativa && !conectada && (
              <Button
                variant="primary"
                disabled={pending}
                className="rounded-xl"
                onClick={() => startTransition(async () => aplicar(await conectarAction()))}
              >
                <QrCode className="mr-2 size-4" /> Gerar QR code
              </Button>
            )}
            {conectada && (
              <Button
                variant="danger"
                disabled={pending}
                className="rounded-xl"
                onClick={() =>
                  startTransition(async () =>
                    aplicar(await desconectarAction(), "Instância desconectada."),
                  )
                }
              >
                <Unplug className="mr-2 size-4" /> Desconectar
              </Button>
            )}
          </div>
        </div>

        {!conectada && (estado?.qrcode || estado?.paircode) && (
          <div className="mt-6 flex flex-col items-center gap-3 border-t border-slate-100 dark:border-slate-800/60 pt-6">
            {estado.qrcode && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={
                  estado.qrcode.startsWith("data:")
                    ? estado.qrcode
                    : `data:image/png;base64,${estado.qrcode}`
                }
                alt="QR code para conectar o WhatsApp"
                className="size-64 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-2"
              />
            )}
            {estado.paircode && (
              <div className="text-center">
                <div className="text-xs text-slate-500 dark:text-slate-400">Código de pareamento</div>
                <div className="font-mono text-2xl tracking-widest text-slate-900 dark:text-slate-100">
                  {estado.paircode}
                </div>
              </div>
            )}
            <p className="max-w-sm text-center text-sm text-slate-500 dark:text-slate-400">
              No WhatsApp do celular: Configurações → Aparelhos conectados → Conectar
              aparelho. A tela atualiza sozinha quando o pareamento terminar.
            </p>
          </div>
        )}
      </div>

      {estado?.podeListar && (
        <section className="rounded-[1.5rem] bg-white p-6 shadow-sm ring-1 ring-slate-900/5 dark:bg-slate-950 dark:ring-slate-100/10">
          <h2 className="mb-1 font-medium text-slate-900 dark:text-slate-100">
            Escolher instância
          </h2>
          <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
            Instâncias da sua conta na UazAPI. O painel opera uma por vez — ao escolher,
            a Layla é ligada nela e <strong>desligada em todas as outras</strong>.
          </p>

          <ul className="space-y-2">
            {estado.instancias.map((i) => {
              const ativa = estado.ativa?.id === i.id;
              return (
                <li
                  key={i.id}
                  className={`flex flex-wrap items-center gap-3 rounded-2xl p-3 ring-1 ring-inset ${
                    ativa
                      ? "bg-emerald-50 ring-emerald-200 dark:bg-emerald-950/40 dark:ring-emerald-900/60"
                      : "bg-slate-50 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
                  }`}
                >
                  <Avatar
                    nome={i.profileName || i.name}
                    url={i.profilePicUrl || null}
                    className="size-9"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {i.name}
                    </div>
                    <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {i.profileName || "sem perfil"}
                      {i.owner && ` · ${i.owner}`}
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                      i.conectada
                        ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                        : "bg-amber-50 text-amber-700 ring-amber-200"
                    }`}
                  >
                    {i.conectada ? "Conectado" : i.status}
                  </span>

                  {ativa ? (
                    <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      <Check className="size-4" /> em uso
                    </span>
                  ) : (
                    <Button
                      variant="primary"
                      disabled={pending}
                      className="shrink-0 rounded-xl"
                      onClick={() => selecionar(i.id, i.name)}
                    >
                      Usar esta
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="rounded-[1.5rem] bg-white p-6 shadow-sm ring-1 ring-slate-900/5 dark:bg-slate-950 dark:ring-slate-100/10">
        <h2 className="mb-1 font-medium text-slate-900 dark:text-slate-100">
          {estado?.podeListar ? "Ou informe um token manualmente" : "Conectar por token"}
        </h2>
        <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
          {estado?.podeListar
            ? "Para uma instância que não esteja na lista acima. O painel confere de qual WhatsApp o token é antes de trocar."
            : "Sem UAZAPI_ADMIN_TOKEN configurado não dá para listar as instâncias da conta, então a escolha é colando o token. O painel confere de qual WhatsApp ele é antes de trocar."}
        </p>

        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-64 flex-1">
            <Field label="Token da instância">
              <input
                value={token}
                onChange={(e) => {
                  setToken(e.target.value);
                  setPrevia(null);
                }}
                placeholder="00000000-0000-0000-0000-000000000000"
                disabled={pending}
                className={`${inputClass} font-mono`}
              />
            </Field>
          </div>
          <Button
            variant="primary"
            onClick={validar}
            disabled={pending || !token.trim()}
            className="rounded-xl"
          >
            {pending && !previa ? "Verificando..." : "Verificar"}
          </Button>
        </div>

        {previa && (
          <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-amber-900">
                  Este token é do WhatsApp <strong>{previa.profileName || previa.name}</strong>
                  {previa.owner && (
                    <>
                      {" "}
                      (<span className="font-mono">{previa.owner}</span>)
                    </>
                  )}
                  , atualmente <strong>{previa.status}</strong>.
                </p>
                <p className="mt-1 text-xs text-amber-800">
                  Ao confirmar, todas as conversas do painel passam a ser deste número — e
                  as mensagens que você enviar sairão por ele.
                </p>
                <div className="mt-3 flex gap-2">
                  <Button
                    variant="primary"
                    onClick={confirmar}
                    disabled={pending}
                    className="rounded-xl"
                  >
                    <Check className="mr-2 size-4" />
                    {pending ? "Trocando..." : "Confirmar troca"}
                  </Button>
                  <Button onClick={() => setPrevia(null)} disabled={pending} className="rounded-xl">
                    Cancelar
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        O token fica guardado na tabela <code>app_settings</code> do Supabase, acessível
        apenas pelo servidor. O painel operará apenas a instância do token atual.
      </p>

    </div>
  );
}
