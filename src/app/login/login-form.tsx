"use client";

import { LogIn } from "lucide-react";
import { useState, useTransition } from "react";

import { Button, Field, inputClass } from "@/components/ui";

import { loginAction } from "./actions";

export function LoginForm({ proximo }: { proximo: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      // Em caso de sucesso a action redireciona e nada volta pra cá.
      const result = await loginAction(email, password, proximo);
      if (result && !result.ok) setError(result.error);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <Field label="E-mail">
        <input
          type="email"
          autoComplete="username"
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={pending}
          className={inputClass}
        />
      </Field>

      <Field label="Senha">
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={pending}
          className={inputClass}
        />
      </Field>

      {error && (
        // `role="alert"` para o leitor de tela anunciar a falha de login sem
        // que o usuário precise reencontrar o texto; as variantes escuras
        // faltavam e a caixa clara destoava do resto do painel no tema dark.
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200"
        >
          {error}
        </div>
      )}

      <Button
        type="submit"
        variant="primary"
        disabled={pending}
        className="flex w-full items-center justify-center gap-2 rounded-2xl py-2.5"
      >
        <LogIn className="size-4" />
        {pending ? "Entrando..." : "Entrar"}
      </Button>
    </form>
  );
}
