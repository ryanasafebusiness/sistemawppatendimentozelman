import "server-only";

import { supabase } from "@/lib/supabase";
import type { KnowledgeDocument, KnowledgeRule } from "@/lib/types";

const RULE_COLUMNS = "id, title, content, active, created_at, updated_at";
const DOC_COLUMNS = "id, filename, content, active, uploaded_at";

/* ---------------------------------- regras --------------------------------- */

export type RuleInput = { title: string; content: string; active: boolean };

export async function listRules(): Promise<KnowledgeRule[]> {
  const { data, error } = await supabase()
    .from("knowledge_rules")
    .select(RULE_COLUMNS)
    .order("title", { ascending: true });

  if (error) throw new Error(`Erro ao listar as regras: ${error.message}`);
  return (data ?? []) as KnowledgeRule[];
}

export async function createRule(input: RuleInput): Promise<KnowledgeRule> {
  const { data, error } = await supabase()
    .from("knowledge_rules")
    .insert(input)
    .select(RULE_COLUMNS)
    .single();

  if (error) throw new Error(`Erro ao criar a regra: ${error.message}`);
  return data as KnowledgeRule;
}

export async function updateRule(
  id: string,
  input: Partial<RuleInput>,
): Promise<KnowledgeRule> {
  const { data, error } = await supabase()
    .from("knowledge_rules")
    .update({ ...input, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select(RULE_COLUMNS)
    .single();

  if (error) throw new Error(`Erro ao editar a regra: ${error.message}`);
  return data as KnowledgeRule;
}

export async function deleteRule(id: string): Promise<void> {
  const { error } = await supabase().from("knowledge_rules").delete().eq("id", id);
  if (error) throw new Error(`Erro ao excluir a regra: ${error.message}`);
}

/* -------------------------------- documentos ------------------------------- */

export async function listDocuments(): Promise<KnowledgeDocument[]> {
  const { data, error } = await supabase()
    .from("knowledge_documents")
    .select(DOC_COLUMNS)
    .order("uploaded_at", { ascending: false });

  if (error) throw new Error(`Erro ao listar os documentos: ${error.message}`);
  return (data ?? []) as KnowledgeDocument[];
}

export async function createDocument(
  filename: string,
  content: string,
): Promise<KnowledgeDocument> {
  const { data, error } = await supabase()
    .from("knowledge_documents")
    .insert({ filename, content, active: true })
    .select(DOC_COLUMNS)
    .single();

  if (error) throw new Error(`Erro ao salvar o documento: ${error.message}`);
  return data as KnowledgeDocument;
}

export async function setDocumentActive(
  id: string,
  active: boolean,
): Promise<KnowledgeDocument> {
  const { data, error } = await supabase()
    .from("knowledge_documents")
    .update({ active })
    .eq("id", id)
    .select(DOC_COLUMNS)
    .single();

  if (error) throw new Error(`Erro ao atualizar o documento: ${error.message}`);
  return data as KnowledgeDocument;
}

export async function deleteDocument(id: string): Promise<void> {
  const { error } = await supabase().from("knowledge_documents").delete().eq("id", id);
  if (error) throw new Error(`Erro ao excluir o documento: ${error.message}`);
}
