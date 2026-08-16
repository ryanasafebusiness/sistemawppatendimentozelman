export type Product = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  stock: number;
  active: boolean;
  created_at: string;
  updated_at: string;
};

export type Conversation = {
  sender: string;
  customer_name: string | null;
  paused: boolean;
  assumed_by: string | null;
  last_receipt_url: string | null;
  needs_attention: boolean;
  attention_resolved_at: string | null;
  last_message_at: string | null;
  updated_at: string;
};

export type KnowledgeRule = {
  id: string;
  title: string;
  content: string;
  active: boolean;
  created_at: string;
  updated_at: string;
};

export type KnowledgeDocument = {
  id: string;
  filename: string;
  content: string;
  active: boolean;
  uploaded_at: string;
};

export type Order = {
  id: string;
  sender: string;
  customer_name: string | null;
  /** Texto livre que a Layla ouviu do cliente — pode não bater com o catálogo. */
  product_name: string | null;
  quantity: number | null;
  /** Preenchido só quando `product_name` casou com exatamente um produto ativo. */
  product_id: string | null;
  /** Preço congelado no momento da venda: mexer no catálogo não reescreve o histórico. */
  unit_price: number | null;
  shopee_order_id: string | null;
  receipt_image_url: string | null;
  /** Unidades que faltaram no estoque quando o pedido foi criado (0 = venda coberta). */
  stock_shortfall: number;
  created_at: string;
};
