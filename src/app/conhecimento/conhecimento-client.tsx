"use client";

import { useRef, useState, useTransition } from "react";
import { Plus, Upload, Trash2, Edit2, FileText, BookOpen, Clock, Loader2, Lightbulb } from "lucide-react";

import { useToast } from "@/components/toast";
import { Button, ConfirmDialog, Toggle } from "@/components/ui";
import { ReindexIndicator, useReindex } from "@/components/use-reindex";
import { formatDateTime } from "@/lib/format";
import type { KnowledgeDocument, KnowledgeRule } from "@/lib/types";

import {
  deleteDocumentAction,
  deleteRuleAction,
  setDocumentActiveAction,
  setRuleActiveAction,
  uploadDocumentAction,
} from "./actions";
import { RuleForm } from "./rule-form";

type Props = {
  initialRules: KnowledgeRule[];
  initialDocuments: KnowledgeDocument[];
  initialError: string | null;
};

type Pending = { kind: "rule" | "document"; id: string; label: string } | null;

const byTitle = (a: KnowledgeRule, b: KnowledgeRule) =>
  a.title.localeCompare(b.title, "pt-BR");

export function ConhecimentoClient({
  initialRules,
  initialDocuments,
  initialError,
}: Props) {
  const [rules, setRules] = useState(initialRules);
  const [documents, setDocuments] = useState(initialDocuments);
  const [editing, setEditing] = useState<KnowledgeRule | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<Pending>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [uploading, startUpload] = useTransition();
  const [pendingDelete, startDelete] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const { reindexing, runReindex, status: reindexStatus } = useReindex("conhecimento");
  const toast = useToast();
  const regrasAtivas = rules.filter((rule) => rule.active).length;
  const documentosAtivos = documents.filter((doc) => doc.active).length;

  /* --------------------------------- regras -------------------------------- */

  function onRuleSaved(rule: KnowledgeRule, created: boolean) {
    setRules((prev) =>
      created
        ? [...prev, rule].sort(byTitle)
        : prev.map((r) => (r.id === rule.id ? rule : r)).sort(byTitle),
    );
    setEditing(undefined);
    toast.success(created ? "Regra criada." : "Regra atualizada.");
    runReindex();
  }

  function toggleRule(rule: KnowledgeRule) {
    setBusyId(rule.id);
    startDelete(async () => {
      const result = await setRuleActiveAction(rule.id, !rule.active);
      setBusyId(null);
      if (!result.ok) return toast.error(result.error);
      setRules((prev) => prev.map((r) => (r.id === rule.id ? result.rule : r)));
      toast.success(result.rule.active ? "Regra ativada." : "Regra desativada.");
      runReindex();
    });
  }

  /* ------------------------------- documentos ------------------------------ */

  function onFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.set("file", file);
    e.target.value = "";

    startUpload(async () => {
      const result = await uploadDocumentAction(form);
      if (!result.ok) return toast.error(result.error);
      setDocuments((prev) => [result.document, ...prev]);
      toast.success(`"${result.document.filename}" enviado.`);
      runReindex();
    });
  }

  function toggleDocument(doc: KnowledgeDocument) {
    setBusyId(doc.id);
    startDelete(async () => {
      const result = await setDocumentActiveAction(doc.id, !doc.active);
      setBusyId(null);
      if (!result.ok) return toast.error(result.error);
      setDocuments((prev) => prev.map((d) => (d.id === doc.id ? result.document : d)));
      toast.success(result.document.active ? "Documento ativado." : "Documento desativado.");
      runReindex();
    });
  }

  /* --------------------------------- exclusão ------------------------------- */

  function confirmDelete() {
    const target = deleting;
    if (!target) return;
    startDelete(async () => {
      const result =
        target.kind === "rule"
          ? await deleteRuleAction(target.id)
          : await deleteDocumentAction(target.id);

      if (!result.ok) return toast.error(result.error);

      if (target.kind === "rule") {
        setRules((prev) => prev.filter((r) => r.id !== target.id));
      } else {
        setDocuments((prev) => prev.filter((d) => d.id !== target.id));
      }
      setDeleting(null);
      toast.success(target.kind === "rule" ? "Regra excluída." : "Documento excluído.");
      runReindex();
    });
  }

  return (
    <div className="@container flex flex-col gap-10">
      {initialError && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 shadow-sm dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
          {initialError}
        </div>
      )}

      {/* Regras Section */}
      <section className="rounded-[2rem] border border-white/60 bg-white/80 p-5 shadow-[0_20px_50px_-24px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/5 backdrop-blur dark:border-slate-800/70 dark:bg-slate-950/80 dark:ring-slate-100/10 sm:p-6">
        <div className="mb-6 flex flex-col gap-4 @2xl:flex-row @2xl:items-end @2xl:justify-between">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-violet-700 ring-1 ring-inset ring-violet-200 dark:bg-violet-950/30 dark:text-violet-300 dark:ring-violet-900/60">
              Base de resposta
            </div>
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Regras de negócio
              </h2>
              <ReindexIndicator active={reindexing} status={reindexStatus} />
            </div>
            <p className="max-w-2xl text-sm text-slate-500 dark:text-slate-400">
              Regras curtas e diretas para orientar respostas, com ativação visual rápida e revisão simples.
            </p>
          </div>
          
          <Button
            variant="primary"
            onClick={() => setEditing(null)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl @2xl:w-auto"
          >
            <Plus className="size-4" />
            Nova regra
          </Button>
        </div>

        {/* Mesmo cálculo dos produtos: 7rem cobre o maior rótulo ("Documentos",
            ~78px) mais o px-4. Em 336px úteis dá 2 colunas, em 360+ dá 3. */}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-3">
          <div className="rounded-2xl bg-slate-50 px-4 py-3 ring-1 ring-inset ring-slate-200/70 dark:bg-slate-900/70 dark:ring-slate-800">
            <div className="text-xs font-medium uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
              Regras
            </div>
            <div className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100">
              {rules.length}
            </div>
          </div>
          <div className="rounded-2xl bg-violet-50 px-4 py-3 ring-1 ring-inset ring-violet-200/70 dark:bg-violet-950/30 dark:ring-violet-900/60">
            <div className="text-xs font-medium uppercase tracking-[0.18em] text-violet-700 dark:text-violet-300">
              Ativas
            </div>
            <div className="mt-1 text-xl font-semibold text-violet-900 dark:text-violet-100">
              {regrasAtivas}
            </div>
          </div>
          <div className="rounded-2xl bg-emerald-50 px-4 py-3 ring-1 ring-inset ring-emerald-200/70 dark:bg-emerald-950/30 dark:ring-emerald-900/60">
            <div className="text-xs font-medium uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
              Documentos
            </div>
            {/* O sufixo em text-sm: em text-xl "12 · 8 ativos" media ~143px e
                não cabia num tile de 7rem junto com o px-4. */}
            <div className="mt-1 text-xl font-semibold text-emerald-900 dark:text-emerald-100">
              {documents.length}{" "}
              <span className="text-sm font-medium">· {documentosAtivos} ativos</span>
            </div>
          </div>
        </div>

        {/* 18rem (288px) por card de regra: título + trecho de 2 linhas ficam
            ilegíveis abaixo disso. 2 colunas só a partir de 596px de área do
            grid — `md:grid-cols-2` dava 182px por card em 768px de viewport. */}
        <div className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(18rem,1fr))] gap-5">
          {rules.length === 0 && (
            <div className="col-span-full flex flex-col items-center justify-center rounded-[2rem] border border-dashed border-slate-200 bg-white/70 py-12 shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
              <div className="mb-4 rounded-full bg-violet-50 p-4 dark:bg-violet-950/30">
                <Lightbulb className="size-8 text-slate-300" />
              </div>
              <p className="font-medium text-slate-500 dark:text-slate-400">
                Nenhuma regra cadastrada.
              </p>
            </div>
          )}
          
          {rules.map((rule) => (
            <div 
              key={rule.id} 
              className={`flex flex-col justify-between rounded-[1.75rem] border p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg ${
                rule.active
                  ? "border-white/70 bg-white/90 ring-1 ring-slate-900/5 dark:border-slate-800/70 dark:bg-slate-950/90 dark:ring-slate-100/10"
                  : "border-slate-200/80 bg-slate-50/90 ring-1 ring-slate-200/60 dark:border-slate-800 dark:bg-slate-900/70 dark:ring-slate-800"
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                {/* `min-w-0`: um título sem espaços (link, código) alargava o
                    item flex além da coluna e vazava para fora do card. */}
                <div className="min-w-0">
                  <div className="break-words font-semibold text-slate-900 dark:text-slate-100">
                    {rule.title}
                  </div>
                  <div className="mt-1 line-clamp-2 text-sm text-slate-500 dark:text-slate-400">
                    {rule.content}
                  </div>
                </div>
                <Toggle
                  checked={rule.active}
                  disabled={busyId === rule.id}
                  onChange={() => toggleRule(rule)}
                  label=""
                  ariaLabel={`Regra ativa: ${rule.title}`}
                />
              </div>

              <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800/60">
                <Button
                  className="flex items-center justify-center rounded-2xl px-3"
                  onClick={() => setEditing(rule)}
                  aria-label={`Editar regra ${rule.title}`}
                >
                  <Edit2 className="size-4 text-slate-500 dark:text-slate-400" />
                </Button>
                <Button
                  variant="danger"
                  className="flex items-center justify-center rounded-2xl px-3"
                  onClick={() => setDeleting({ kind: "rule", id: rule.id, label: rule.title })}
                  aria-label={`Excluir regra ${rule.title}`}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Documentos Section */}
      <section className="rounded-[2rem] border border-white/60 bg-white/80 p-5 shadow-[0_20px_50px_-24px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/5 backdrop-blur dark:border-slate-800/70 dark:bg-slate-950/80 dark:ring-slate-100/10 sm:p-6">
        <div className="mb-6 flex flex-col gap-4 @2xl:flex-row @2xl:items-end @2xl:justify-between">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:ring-emerald-900/60">
              Conteúdo de apoio
            </div>
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Documentos
              </h2>
              {uploading && (
                <span className="flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:ring-emerald-900/60">
                  <Loader2 className="size-3 animate-spin" /> Enviando...
                </span>
              )}
            </div>
            <p className="max-w-2xl text-sm text-slate-500 dark:text-slate-400">
              Arquivos curtos para alimentar a base de conhecimento com leitura direta e atualização rápida.
            </p>
          </div>
          
          <input
            ref={fileInput}
            type="file"
            accept=".txt,.md,.markdown,text/plain,text/markdown"
            onChange={onFileSelected}
            className="hidden"
          />
          <Button
            variant="primary"
            disabled={uploading}
            onClick={() => fileInput.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded-2xl @2xl:w-auto"
          >
            <Upload className="size-4" />
            Enviar arquivo
          </Button>
        </div>

        <div className="@container/docs flex flex-col gap-3">
          {documents.length === 0 && (
            <div className="flex flex-col items-center justify-center rounded-[2rem] border border-dashed border-slate-200 bg-white/70 py-12 shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
              <div className="mb-4 rounded-full bg-emerald-50 p-4 dark:bg-emerald-950/30">
                <BookOpen className="size-8 text-slate-300" />
              </div>
              <p className="font-medium text-slate-500 dark:text-slate-400">
                Nenhum documento enviado.
              </p>
            </div>
          )}
          
          {documents.map((doc) => (
            <div 
              key={doc.id} 
              // `@md/docs` (448px de lista) e não `sm:`: em 768px de viewport o
              // `sm:` já estava ligado, mas o conteúdo tinha 384px e a linha
              // (ícone 40 + nome + toggle 93 + divisória + lixeira 56) não
              // cabia nos 344px internos. Em 448px sobram ~170px para o nome.
              className={`flex flex-col justify-between gap-4 rounded-[1.75rem] border p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg @md/docs:flex-row @md/docs:items-center ${
                doc.active
                  ? "border-white/70 bg-white/90 ring-1 ring-slate-900/5 dark:border-slate-800/70 dark:bg-slate-950/90 dark:ring-slate-100/10"
                  : "border-slate-200/80 bg-slate-50/90 ring-1 ring-slate-200/60 dark:border-slate-800 dark:bg-slate-900/70 dark:ring-slate-800"
              }`}
            >
              <div className="flex min-w-0 items-center gap-4">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-slate-50 text-slate-400 ring-1 ring-inset ring-slate-200/70 dark:bg-slate-900 dark:text-slate-500 dark:ring-slate-800">
                  <FileText className="size-5" />
                </div>
                {/* `min-w-0` + `break-words`: nome de arquivo é uma palavra só
                    ("politica-de-trocas-2026-v3.md") e sem isso empurra o
                    toggle e a lixeira para fora do card. */}
                <div className="min-w-0">
                  <div className="break-words font-semibold text-slate-900 dark:text-slate-100">
                    {doc.filename}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <Clock className="size-3 shrink-0" />
                    Enviado em {formatDateTime(doc.uploaded_at)}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-4">
                <Toggle
                  checked={doc.active}
                  disabled={busyId === doc.id}
                  onChange={() => toggleDocument(doc)}
                  label={doc.active ? "Ativo" : "Inativo"}
                />
                <div className="hidden h-6 w-px bg-slate-200 @md/docs:block dark:bg-slate-800"></div>
                <Button
                  variant="danger"
                  className="flex items-center justify-center rounded-2xl px-3"
                  onClick={() => setDeleting({ kind: "document", id: doc.id, label: doc.filename })}
                  aria-label={`Excluir documento ${doc.filename}`}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>

        <p className="mt-4 text-xs text-slate-400 dark:text-slate-500">
          Aceita <code className="bg-slate-100 dark:bg-slate-800 px-1 rounded">.txt</code> e <code className="bg-slate-100 dark:bg-slate-800 px-1 rounded">.md</code> (até 2 MB). PDF e DOCX ainda não são suportados.
        </p>
      </section>

      {editing !== undefined && (
        <RuleForm
          rule={editing}
          onCancel={() => setEditing(undefined)}
          onSaved={onRuleSaved}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title={deleting.kind === "rule" ? "Excluir regra" : "Excluir documento"}
          confirmLabel="Excluir definitivamente"
          busy={pendingDelete}
          message={
            <>
              Excluir <strong>{deleting.label}</strong> permanentemente? Para tirar da base
              de conhecimento sem perder o conteúdo, use o botão Inativo.
            </>
          }
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
