import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { publicEnv } from "./public-env";

/**
 * Client de autenticação ligado aos cookies da request. Usa a chave pública —
 * serve só para saber QUEM está logado. A leitura/escrita dos dados do painel
 * continua indo por `src/lib/supabase.ts` (service role).
 */
export async function authClient() {
  const store = await cookies();

  return createServerClient(publicEnv.supabaseUrl, publicEnv.supabaseKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (cookiesToSet) => {
        try {
          for (const { name, value, options } of cookiesToSet) {
            store.set(name, value, options);
          }
        } catch {
          // Chamado de um Server Component: o middleware já cuida de renovar
          // a sessão, então dá para ignorar.
        }
      },
    },
  });
}

/** Usuário logado, ou null. */
export async function currentUser() {
  const supabase = await authClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
}
