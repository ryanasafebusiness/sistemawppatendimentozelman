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
          <label className="mb-1 block text-sm font-medium text-neutral-700">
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
            className="w-full text-sm file:mr-3 file:rounded-md file:border file:border-neutral-300 file:bg-white dark:bg-slate-950 file:px-3 file:py-1.5 file:text-sm file:text-neutral-700 hover:file:bg-neutral-50"
          />
          <p className="mt-1 text-xs text-neutral-500">
            Formatos aceitos: <code>.txt</code>, <code>.md</code> (máx. 5 MB).
            O conteúdo é salvo como texto puro.
          </p>
        </div>

        {file && (
          <div className="rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-700">
            <strong>{file.name}</strong>{" "}
            <span className="text-neutral-500">
              ({(file.size / 1024).toFixed(1)} KB)
            </span>
          </div>
        )}

        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button onClick={onCancel} disabled={pending}>
            Cancelar
          </Button>
          <button
            type="submit"
            disabled={pending || !file}
            className="rounded-md border border-neutral-900 bg-neutral-900 px-3 py-1.5 text-sm text-white transition-colors hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {pending ? "Enviando..." : "Enviar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
