import "server-only";

import { currentUser } from "./server";

/**
 * Segunda tranca das Server Actions. O middleware já barra quem não está
 * logado, mas uma action é um endpoint POST como outro qualquer — se o matcher
 * do middleware mudar, elas ficariam abertas sem ninguém perceber.
 *
 * Devolve a mensagem de erro, ou null quando há sessão válida.
 */
export async function semSessao(): Promise<string | null> {
  return (await currentUser()) ? null : "Sessão expirada. Entre novamente.";
}
