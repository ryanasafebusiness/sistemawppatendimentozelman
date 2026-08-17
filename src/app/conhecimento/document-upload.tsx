"use client";

import { useRef, useState, useTransition } from "react";

import { Button, Modal } from "@/components/ui";
import type { KnowledgeDocument } from "@/lib/types";

import { uploadDocumentAction } from "./actions";

type Props = {
  onCancel: () => void;
  onUploaded: (doc: KnowledgeDocument) => void;
};

export function DocumentUpload({ onCancel, onUploaded }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Selecione um arquivo.");
      return;
    }

    setError(null);
    const formData = new FormData();
    formData.set("file", file);

    startTransition(async () => {
      const result = await uploadDocumentAction(formData);
      if (result.ok) {
        onUploaded(result.document);
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <Modal title="Upload de documento" onClose={onCancel}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Arquivo
          </label>
          <input
            ref={inputRef}
            type="file"
            accept=".txt,.md"
            disabled={pending}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setError(null);
            }}
            className="w-full text-sm file:mr-3 file:rounded-2xl file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-sm file:text-slate-700 hover:file:bg-slate-50 dark:bg-slate-950 dark:file:border-slate-700 dark:file:bg-slate-900 dark:file:text-slate-200 dark:hover:file:bg-slate-800"
          />
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Formatos aceitos: <code>.txt</code>, <code>.md</code> (máx. 5 MB).
            O conteúdo é salvo como texto puro.
          </p>
        </div>

        {file && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-200">
            <strong>{file.name}</strong>{" "}
            <span className="text-slate-500 dark:text-slate-400">
              ({(file.size / 1024).toFixed(1)} KB)
            </span>
          </div>
        )}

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
            disabled={pending || !file}
            className="rounded-2xl"
          >
            {pending ? "Enviando..." : "Enviar"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
