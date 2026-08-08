import { listProducts } from "@/lib/data/products";
import type { Product } from "@/lib/types";

import { ProductsClient } from "./products-client";

export const dynamic = "force-dynamic";

export default async function ProdutosPage() {
  let products: Product[] = [];
  let error: string | null = null;

  try {
    products = await listProducts();
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-semibold tracking-tight">Produtos</h1>
      <p className="mt-1 mb-6 text-sm text-neutral-600">
        Catálogo que a Zelman System usa para vender. Toda alteração reindexa a busca semântica.
      </p>

      <ProductsClient initialProducts={products} initialError={error} />
    </div>
  );
}
