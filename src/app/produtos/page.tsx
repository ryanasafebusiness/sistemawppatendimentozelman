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
      <ProductsClient initialProducts={products} initialError={error} />
    </div>
  );
}
