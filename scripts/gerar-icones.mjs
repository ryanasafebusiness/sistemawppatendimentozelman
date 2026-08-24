#!/usr/bin/env node
/**
 * Rasteriza os ícones do PWA a partir dos SVGs em `public/`.
 *
 * Por que um script e não uma dependência: gerar PNG em build exigiria sharp
 * ou canvas, e o painel roda com 9 dependências. Os ícones mudam quando a arte
 * muda — uma vez a cada muito tempo. Então rasteriza-se aqui, à mão, e os PNGs
 * entram versionados no repositório. O build não depende deste script.
 *
 * `qlmanage` é o rasterizador do Quick Look, que já vem no macOS. Isso torna
 * este script macOS-only de propósito: é a máquina onde a arte é trocada, e
 * pagar uma dependência para cobrir Linux num script que roda uma vez por
 * semestre não se paga. Em outro sistema, gere os PNGs como preferir e mantenha
 * os nomes de arquivo — nada além deles é contrato.
 *
 * Uso: node scripts/gerar-icones.mjs
 */

import { execFileSync } from "node:child_process";
import { mkdtempSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const raiz = resolve(import.meta.dirname, "..");

/** Cada saída: SVG de origem, tamanho em px e onde o PNG deve parar. */
const ALVOS = [
  { origem: "public/icon.svg", tamanho: 192, destino: "public/icon-192.png" },
  { origem: "public/icon.svg", tamanho: 512, destino: "public/icon-512.png" },
  {
    origem: "public/icon-maskable.svg",
    tamanho: 512,
    destino: "public/icon-maskable-512.png",
  },
  // 180px é o que o iOS pede no apple-touch-icon. Fica em `src/app/` porque lá
  // o nome `apple-icon.png` é convenção do Next: ele injeta a <link> sozinho.
  { origem: "public/icon.svg", tamanho: 180, destino: "src/app/apple-icon.png" },
];

const temporario = mkdtempSync(join(tmpdir(), "icones-"));

try {
  for (const { origem, tamanho, destino } of ALVOS) {
    execFileSync(
      "qlmanage",
      ["-t", "-s", String(tamanho), "-o", temporario, join(raiz, origem)],
      { stdio: "ignore" },
    );

    // qlmanage nomeia a saída como "<arquivo de entrada>.png" e não deixa
    // escolher — daí o rename.
    const gerado = join(temporario, `${origem.split("/").pop()}.png`);
    renameSync(gerado, join(raiz, destino));
    console.log(`${destino}  ${tamanho}x${tamanho}`);
  }
} finally {
  rmSync(temporario, { recursive: true, force: true });
}
