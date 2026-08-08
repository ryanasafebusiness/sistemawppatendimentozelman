"use server";

import { redirect } from "next/navigation";

import { authClient } from "@/lib/auth/server";

export type LoginResult = { ok: false; error: string };

export async function loginAction(
  email: string,
  password: string,
  proximo: string,
): Promise<LoginResult> {
  if (!email.trim() || !password) {
    return { ok: false, error: "Informe e-mail e senha." };
  }

  const supabase = await authClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error) {
    console.error("[login]", error.message);
    // Mensagem genérica de propósito: não revela se o e-mail existe.
    return { ok: false, error: "E-mail ou senha incorretos." };
  }

  redirect(proximo && proximo.startsWith("/") ? proximo : "/");
}

export async function logoutAction() {
  const supabase = await authClient();
  await supabase.auth.signOut();
  redirect("/login");
}
