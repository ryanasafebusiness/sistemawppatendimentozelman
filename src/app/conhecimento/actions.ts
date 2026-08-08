"use server";

import { semSessao } from "@/lib/auth/guard";

import {
  createDocument,
  createRule,
  deleteDocument,
  deleteRule,
  setDocumentActive,
  updateRule,
  type RuleInput,
} from "@/lib/data/knowledge";
import type { KnowledgeDocument, KnowledgeRule } from "@/lib/types";

export type RuleResult =
  | { ok: true; rule: KnowledgeRule }
  | { ok: false; error: string; field?: "title" | "content" };

export type DocumentResult =
  | { ok: true; document: KnowledgeDocument }
  | { ok: false; error: string };

export type DeleteResult = { ok: true } | { ok: false; error: string };

function fail(err: unknown): { ok: false; error: string } {
  const error = err instanceof Error ? err.message : String(err);
  console.error("[conhecimento]", error);
  return { ok: false, error };
}

/* ---------------------------------- regras --------------------------------- */

export async function saveRuleAction(
  id: string | null,
  values: { title: string; content: string; active: boolean },
): Promise<RuleResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  const title = values.title.trim();
  if (!title) return { ok: false, error: "O título é obrigatório.", field: "title" };
  if (title.length > 120) {
    return { ok: false, error: "O título deve ter no máximo 120 caracteres.", field: "title" };
  }

  const content = values.content.trim();
  if (!content) return { ok: false, error: "O conteúdo é obrigatório.", field: "content" };

  const input: RuleInput = { title, content, active: values.active };

  try {
    const rule = id ? await updateRule(id, input) : await createRule(input);
    return { ok: true, rule };
  } catch (err) {
    return fail(err);
  }
}

export async function setRuleActiveAction(
  id: string,
  active: boolean,
): Promise<RuleResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  try {
    return { ok: true, rule: await updateRule(id, { active }) };
  } catch (err) {
    return fail(err);
  }
}

export async function deleteRuleAction(id: string): Promise<DeleteResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  try {
    await deleteRule(id);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

/* -------------------------------- documentos ------------------------------- */

// Só texto puro por enquanto: .pdf/.docx exigiriam extração no servidor.
const EXTENSOES = [".txt", ".md", ".markdown"];
const MAX_BYTES = 2 * 1024 * 1024;

export async function uploadDocumentAction(formData: FormData): Promise<DocumentResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "Selecione um arquivo." };
  }

  const filename = file.name;
  const ext = filename.slice(filename.lastIndexOf(".")).toLowerCase();
  if (!EXTENSOES.includes(ext)) {
    return {
      ok: false,
      error: `Formato não suportado (${ext || "sem extensão"}). Por enquanto o painel aceita apenas .txt e .md.`,
    };
  }

  if (file.size > MAX_BYTES) {
    return { ok: false, error: "Arquivo muito grande (limite de 2 MB)." };
  }

  let content: string;
  try {
    content = (await file.text()).trim();
  } catch (err) {
    return fail(err);
  }

  if (!content) return { ok: false, error: "O arquivo está vazio." };

  try {
    return { ok: true, document: await createDocument(filename, content) };
  } catch (err) {
    return fail(err);
  }
}

export async function setDocumentActiveAction(
  id: string,
  active: boolean,
): Promise<DocumentResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  try {
    return { ok: true, document: await setDocumentActive(id, active) };
  } catch (err) {
    return fail(err);
  }
}

export async function deleteDocumentAction(id: string): Promise<DeleteResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  try {
    await deleteDocument(id);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}
