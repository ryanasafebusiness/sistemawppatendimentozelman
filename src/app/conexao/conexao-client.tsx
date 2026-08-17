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
  salvarServidorAction,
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
  const [servidor, setServidor] = useState(estadoInicial?.servidor ?? "");
  // Vazio = mantém o que já está salvo. Nunca recebemos o token atual do
  // servidor, então não dá para pré-preencher — e nem se deve.
  const [adminToken, setAdminToken] = useState("");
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

  const servidorMudou =
    servidor.trim().replace(/\/+$/, "") !== (estado?.servidor ?? "").replace(/\/+$/, "");

  function salvarServidor() {
    startTransition(async () => {
      const r = await salvarServidorAction(servidor, adminToken);
      if (!r.ok) {
        setError(r.error);
        return toast.error(r.error);
      }
      setEstado(r.estado);
      setServidor(r.estado.servidor ?? "");
      setAdminToken("");
      setError(null);
      toast.success("Servidor salvo.");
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
    <div className="@container space-y-6">
      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 shadow-sm dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </div>
      )}

      <div className="rounded-[2rem] border border-white/60 bg-white/80 p-6 shadow-[0_20px_50px_-24px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/5 backdrop-blur dark:border-slate-800/70 dark:bg-slate-950/80 dark:ring-slate-100/10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-1 items-start gap-4">
            {estado?.ativa?.profilePicUrl ? (
              <Avatar
                nome={estado.ativa.profileName || estado.ativa.name}
                url={estado.ativa.profilePicUrl}
                className="size-12"
              />
            ) : (
              <div className="flex size-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-200/70 dark:bg-emerald-950/30 dark:text-emerald-300 dark:ring-emerald-900/60">
                <Smartphone className="size-6" />
              </div>
            )}

            {/* `min-w-0` + `break-words`: nome de instância e `owner` (número
                do WhatsApp) vêm sem espaço e alargavam o item flex além do
                card, empurrando os botões de ação para fora. */}
            <div className="min-w-0">
              <div className="break-words font-semibold text-slate-900 dark:text-slate-100">
                {estado?.ativa?.name ?? "Nenhuma instância conectada"}
              </div>
              {estado?.ativa ? (
                <div className="mt-1 break-words text-sm text-slate-500 dark:text-slate-400">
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
                  <span className="break-all font-mono text-xs text-slate-400">
                    {estado.tokenMascarado}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {estado?.ativa && (
              <Button onClick={desconectarDoPainel} disabled={pending} className="rounded-2xl">
                <RotateCcw className="mr-2 size-4" /> Soltar instância
              </Button>
            )}
            <Button onClick={recarregar} disabled={pending} className="rounded-2xl">
              <RefreshCw className="mr-2 size-4" /> Atualizar
            </Button>
            {estado?.ativa && !estado.automacaoLigada && (
              <Button
                variant="primary"
                disabled={pending}
                className="rounded-2xl"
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
                className="rounded-2xl"
                onClick={() => startTransition(async () => aplicar(await conectarAction()))}
              >
                <QrCode className="mr-2 size-4" /> Gerar QR code
              </Button>
            )}
            {conectada && (
              <Button
                variant="danger"
                disabled={pending}
                className="rounded-2xl"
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
          <div className="mt-6 flex flex-col items-center gap-3 border-t border-slate-100 pt-6 dark:border-slate-800/60">
            {estado.qrcode && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={
                  estado.qrcode.startsWith("data:")
                    ? estado.qrcode
                    : `data:image/png;base64,${estado.qrcode}`
                }
                alt="QR code para conectar o WhatsApp"
                // 256px cabem nos 280px internos do card em 360px de tela
                // (360 − 32 do main − 48 do p-6); `max-w-full` protege caso a
                // sidebar mude e sobre menos.
                className="size-64 max-w-full rounded-[1.5rem] border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-800 dark:bg-slate-950"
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

      <section className="rounded-[2rem] border border-white/60 bg-white/80 p-6 shadow-[0_20px_50px_-24px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/5 backdrop-blur dark:border-slate-800/70 dark:bg-slate-950/80 dark:ring-slate-100/10">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-sky-700 ring-1 ring-inset ring-sky-200 dark:bg-sky-950/30 dark:text-sky-300 dark:ring-sky-900/60">
            Infraestrutura
          </div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Servidor UazAPI
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Onde suas instâncias estão hospedadas. Troque aqui para apontar o painel
            para outro provedor — as instâncias listadas abaixo vêm deste servidor.
          </p>
        </div>

        {/* 15rem (240px) por campo: abaixo disso a URL do servidor não mostra
            nem metade do que foi digitado. Em 336px úteis (384 de conteúdo −
            48 do p-6) vira uma coluna; duas só a partir de 492px de grid.
            `sm:grid-cols-2` estava ligado em 768px de viewport, onde cada
            campo ficava com 162px. */}
        <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] gap-3">
          <Field label="URL do servidor">
            <input
              value={servidor}
              onChange={(e) => setServidor(e.target.value)}
              disabled={pending}
              className={inputClass}
              placeholder="https://seu-servidor.uazapi.com"
            />
          </Field>
          <Field label="Admin token (opcional)">
            <input
              value={adminToken}
              onChange={(e) => setAdminToken(e.target.value)}
              disabled={pending}
              className={inputClass}
              type="password"
              placeholder={estado?.temAdminToken ? "••••••••  (já configurado)" : "sem admin token"}
            />
          </Field>
        </div>

        <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
          O admin token é o que permite listar as instâncias deste servidor. Sem ele,
          a escolha é colando o token da instância.
        </p>

        {servidorMudou && (
          <div className="mt-3 flex items-start gap-2 rounded-2xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-inset ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900/60">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>
              Trocar de servidor solta a instância conectada — o token dela só vale no
              servidor onde ela vive. Você escolhe uma nova na lista depois de salvar.
              {estado?.ativa && (
                <>
                  {" "}
                  Se <strong>{estado.ativa.name}</strong> ainda estiver com a Layla ligada,
                  desligue o webhook dela direto no servidor antigo — daqui o painel não
                  alcança mais.
                </>
              )}
            </span>
          </div>
        )}

        <div className="mt-4">
          <Button
            variant="primary"
            disabled={pending || !servidor.trim()}
            className="rounded-2xl"
            onClick={salvarServidor}
          >
            Salvar servidor
          </Button>
        </div>
      </section>

      {estado?.podeListar && (
        <section className="rounded-[2rem] border border-white/60 bg-white/80 p-6 shadow-[0_20px_50px_-24px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/5 backdrop-blur dark:border-slate-800/70 dark:bg-slate-950/80 dark:ring-slate-100/10">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:ring-emerald-900/60">
              Operação atual
            </div>
            <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Escolher instância
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Instâncias da sua conta na UazAPI. O painel opera uma por vez — ao escolher,
              a Layla é ligada nela e <strong>desligada em todas as outras</strong>.
            </p>
          </div>

          <ul className="mt-4 space-y-2">
            {estado.instancias.map((i) => {
              const ativa = estado.ativa?.id === i.id;
              return (
                <li
                  key={i.id}
                  className={`flex flex-wrap items-center gap-3 rounded-[1.25rem] p-3 ring-1 ring-inset ${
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
                  {/* O `flex-wrap` da linha era decorativo: com `min-w-0` e
                      `flex-1` o nome encolhia até zero e nada quebrava. Em
                      384px de conteúdo o item tem 312px internos e a linha
                      pede avatar 36 + nome + selo 83 + botão 100 + 3 gaps de
                      12 = 255 fixos, sobrando 57px para o nome (~7 letras).
                      Com 10rem de piso, 36 + 12 + 160 + 12 + 83 = 303 ≤ 312:
                      o selo fica na primeira linha e o botão desce inteiro.
                      Em 552px internos (1024px de viewport) tudo volta para
                      uma linha e o nome fica com ~297px. */}
                  <div className="min-w-[10rem] flex-1">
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
                      className="shrink-0 rounded-2xl"
                      aria-label={`Usar a instância ${i.name}`}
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

      <section className="rounded-[2rem] border border-white/60 bg-white/80 p-6 shadow-[0_20px_50px_-24px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/5 backdrop-blur dark:border-slate-800/70 dark:bg-slate-950/80 dark:ring-slate-100/10">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-violet-700 ring-1 ring-inset ring-violet-200 dark:bg-violet-950/30 dark:text-violet-300 dark:ring-violet-900/60">
            Conexão direta
          </div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {estado?.podeListar ? "Ou informe um token manualmente" : "Conectar por token"}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {estado?.podeListar
              ? "Para uma instância que não esteja na lista acima. O painel confere de qual WhatsApp o token é antes de trocar."
              : "Sem UAZAPI_ADMIN_TOKEN configurado não dá para listar as instâncias da conta, então a escolha é colando o token. O painel confere de qual WhatsApp ele é antes de trocar."}
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-3">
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
            className="rounded-2xl"
          >
            {pending && !previa ? "Verificando..." : "Verificar"}
          </Button>
        </div>

        {previa && (
          <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-sm dark:border-amber-900/60 dark:bg-amber-950/30">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" />
              <div className="min-w-0 flex-1">
                {/* Sem a variante escura o texto âmbar-900 ficava quase preto
                    sobre o fundo âmbar-950 do modo escuro. */}
                <p className="text-sm text-amber-900 dark:text-amber-100">
                  Este token é do WhatsApp <strong>{previa.profileName || previa.name}</strong>
                  {previa.owner && (
                    <>
                      {" "}
                      (<span className="font-mono">{previa.owner}</span>)
                    </>
                  )}
                  , atualmente <strong>{previa.status}</strong>.
                </p>
                <p className="mt-1 text-xs text-amber-800 dark:text-amber-200/90">
                  Ao confirmar, todas as conversas do painel passam a ser deste número — e
                  as mensagens que você enviar sairão por ele.
                </p>
                {/* `flex-wrap`: "Confirmar troca" (169px) + "Cancelar" (92px)
                    somam 269px e a coluna do alerta em 360px de tela tem
                    216px — sem quebrar, o Cancelar saía do card. */}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    variant="primary"
                    onClick={confirmar}
                    disabled={pending}
                    className="rounded-2xl"
                  >
                    <Check className="mr-2 size-4" />
                    {pending ? "Trocando..." : "Confirmar troca"}
                  </Button>
                  <Button onClick={() => setPrevia(null)} disabled={pending} className="rounded-2xl">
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
