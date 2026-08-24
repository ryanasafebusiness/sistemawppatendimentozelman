import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { publicEnv } from "@/lib/auth/public-env";

// "/api/n8n" não é pública de verdade: a autenticação é o header x-api-key
// conferido dentro da própria rota (ver src/app/api/n8n/pausa/route.ts). Só
// precisa ficar fora daqui para não ser redirecionada para /login, já que
// quem chama é o workflow da Layla, sem cookie de sessão.
// "/api/health" é pública de propósito: um monitor externo precisa alcançá-la
// sem cookie, e ela não devolve nada sensível (ver src/app/api/health/route.ts).
// "/manifest.webmanifest" precisa ficar aberta porque o navegador busca o
// manifest SEM credenciais — é o padrão da especificação, e o `<link rel="manifest">`
// que o Next injeta não usa `crossorigin="use-credentials"`. Protegida, ela
// respondia 307 para /login e o navegador não oferecia instalar o app. Também
// não tem o que proteger: nome, cores e ícones já são públicos no HTML.
const PUBLICAS = [
  "/login",
  "/auth",
  "/api/n8n",
  "/api/health",
  "/manifest.webmanifest",
];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(publicEnv.supabaseUrl, publicEnv.supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // Importante: getUser() valida o token no servidor do Supabase. Não troque
  // por getSession(), que confia no cookie sem verificar.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const publica = PUBLICAS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!user && !publica) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("proximo", pathname);
    return NextResponse.redirect(url);
  }

  if (user && pathname === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: [
    // Tudo, menos estáticos e imagens.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
