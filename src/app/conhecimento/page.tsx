import { listRules, listDocuments } from "@/lib/data/knowledge";
import type { KnowledgeRule, KnowledgeDocument } from "@/lib/types";

import { ConhecimentoClient } from "./conhecimento-client";

export const dynamic = "force-dynamic";

export default async function ConhecimentoPage() {
  let rules: KnowledgeRule[] = [];
  let documents: KnowledgeDocument[] = [];
  let error: string | null = null;

  try {
    [rules, documents] = await Promise.all([listRules(), listDocuments()]);
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-semibold tracking-tight">Conhecimento</h1>
      <p className="mt-1 mb-6 text-sm text-neutral-600">
        Regras de negócio e documentos que formam a base de conhecimento da Zelman System.
        Toda alteração reindexa a busca semântica.
      </p>

      <ConhecimentoClient
        initialRules={rules}
        initialDocuments={documents}
        initialError={error}
      />
    </div>
  );
}
