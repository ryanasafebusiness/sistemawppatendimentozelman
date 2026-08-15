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
    <div className="flex flex-col h-full space-y-10">
      {initialError && (
        <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 shadow-sm">
          {initialError}
        </div>
      )}

      {/* Regras Section */}
      <section>
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Regras de negócio</h2>
            <ReindexIndicator active={reindexing} status={reindexStatus} />
          </div>
          
          <Button variant="primary" onClick={() => setEditing(null)} className="flex items-center gap-2 rounded-xl">
            <Plus className="size-4" />
            Nova regra
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {rules.length === 0 && (
            <div className="col-span-full flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 py-12">
              <div className="rounded-full bg-slate-50 dark:bg-slate-900 p-4 mb-4">
                <Lightbulb className="size-8 text-slate-300" />
              </div>
              <p className="text-slate-500 dark:text-slate-400 dark:text-slate-500 font-medium">Nenhuma regra cadastrada.</p>
            </div>
          )}
          
          {rules.map((rule) => (
            <div 
              key={rule.id} 
              className={`flex flex-col justify-between rounded-[1.5rem] bg-white dark:bg-slate-950 p-5 shadow-sm ring-1 transition-all hover:shadow-md ${rule.active ? 'ring-slate-900/5 dark:ring-slate-100/10' : 'ring-slate-200 dark:ring-slate-800 bg-slate-50 dark:bg-slate-900/50'}`}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{rule.title}</div>
                  <div className="mt-1 line-clamp-2 text-sm text-slate-500 dark:text-slate-400 dark:text-slate-500">
                    {rule.content}
                  </div>
                </div>
                <Toggle
                  checked={rule.active}
                  disabled={busyId === rule.id}
                  onChange={() => toggleRule(rule)}
                  label=""
                />
              </div>

              <div className="mt-5 pt-4 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800/60">
                <Button className="rounded-xl px-3" onClick={() => setEditing(rule)}>
                  <Edit2 className="size-4 text-slate-500 dark:text-slate-400 dark:text-slate-500" />
                </Button>
                <Button variant="danger" className="rounded-xl px-3" onClick={() => setDeleting({ kind: "rule", id: rule.id, label: rule.title })}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Documentos Section */}
      <section>
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Documentos</h2>
            {uploading && <span className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full"><Loader2 className="size-3 animate-spin"/> Enviando...</span>}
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
            className="flex items-center gap-2 rounded-xl"
          >
            <Upload className="size-4" />
            Enviar arquivo
          </Button>
        </div>

        <div className="flex flex-col gap-3">
          {documents.length === 0 && (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 py-12">
              <div className="rounded-full bg-slate-50 dark:bg-slate-900 p-4 mb-4">
                <BookOpen className="size-8 text-slate-300" />
              </div>
              <p className="text-slate-500 dark:text-slate-400 dark:text-slate-500 font-medium">Nenhum documento enviado.</p>
            </div>
          )}
          
          {documents.map((doc) => (
            <div 
              key={doc.id} 
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-[1.5rem] bg-white dark:bg-slate-950 p-5 shadow-sm ring-1 transition-all hover:shadow-md ${doc.active ? 'ring-slate-900/5 dark:ring-slate-100/10' : 'ring-slate-200 dark:ring-slate-800 bg-slate-50 dark:bg-slate-900/50'}`}
            >
              <div className="flex items-center gap-4">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-slate-50 dark:bg-slate-900 text-slate-400 dark:text-slate-500">
                  <FileText className="size-5" />
                </div>
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{doc.filename}</div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 dark:text-slate-500 mt-1">
                    <Clock className="size-3" />
                    Enviado em {formatDateTime(doc.uploaded_at)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <Toggle
                  checked={doc.active}
                  disabled={busyId === doc.id}
                  onChange={() => toggleDocument(doc)}
                  label={doc.active ? "Ativo" : "Inativo"}
                />
                <div className="h-6 w-px bg-slate-200 hidden sm:block"></div>
                <Button
                  variant="danger"
                  className="rounded-xl px-3"
                  onClick={() => setDeleting({ kind: "document", id: doc.id, label: doc.filename })}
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
