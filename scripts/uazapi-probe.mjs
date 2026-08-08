/**
 * Descobre quais endpoints de chat/mensagem a instância UazAPI expõe e qual o
 * formato da resposta. Uso: node scripts/uazapi-probe.mjs
 *
 * Só faz leitura — nenhum endpoint aqui envia mensagem.
 */
import { readFileSync } from "node:fs";

for (const line of readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n")) {
  const i = line.indexOf("=");
  if (i > 0) process.env[line.slice(0, i).trim()] = line.slice(i + 1).trim();
}

const BASE = (process.env.UAZAPI_BASE_URL || "").replace(/\/+$/, "");
const TOKEN = process.env.UAZAPI_TOKEN;

if (!BASE || !TOKEN) {
  console.error("Preencha UAZAPI_BASE_URL e UAZAPI_TOKEN no .env.local antes de rodar.");
  process.exit(1);
}

const CANDIDATOS = [
  ["GET", "/instance/status", null],
  ["POST", "/chat/find", { limit: 3 }],
  ["POST", "/chat/findChats", { limit: 3 }],
  ["GET", "/chat/list", null],
  ["POST", "/chats", { limit: 3 }],
  ["POST", "/message/find", { limit: 3 }],
  ["POST", "/message/findMessages", { limit: 3 }],
  ["POST", "/messages", { limit: 3 }],
];

function resumo(valor, prof = 0) {
  if (Array.isArray(valor)) {
    return prof > 1 ? `array(${valor.length})` : [resumo(valor[0], prof + 1), `... ${valor.length} itens`];
  }
  if (valor && typeof valor === "object") {
    if (prof > 2) return "objeto";
    return Object.fromEntries(
      Object.entries(valor).slice(0, 25).map(([k, v]) => [k, resumo(v, prof + 1)]),
    );
  }
  if (typeof valor === "string") return valor.length > 60 ? `${valor.slice(0, 60)}…` : valor;
  return valor;
}

for (const [method, path, body] of CANDIDATOS) {
  try {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: { token: TOKEN, "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
    const texto = await res.text();
    let dados;
    try {
      dados = JSON.parse(texto);
    } catch {
      dados = texto.slice(0, 150);
    }
    const marca = res.ok ? "✓" : "·";
    console.log(`${marca} ${method} ${path} -> ${res.status}`);
    if (res.ok) console.log(JSON.stringify(resumo(dados), null, 2), "\n");
  } catch (err) {
    console.log(`✗ ${method} ${path} -> ${err.message}`);
  }
}
