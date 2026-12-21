// ==UserScript==
// @name         PokeIdle — Auto Hunt
// @namespace    pokeidle-autohunt
// @version      2.19.4
// @description  Calcula a melhor hunt (XP/h, abates/h, risco, ouro/h) com os dados do próprio jogo, troca sozinho e repõe bolas, poções e revives.
// @match        https://pokeidle.io/app*
// @run-at       document-start
// @grant        none
// ==/UserScript==

/*
 * Como funciona
 * - Escuta (só leitura) a conexão do jogo: lista de hunts, tabela de tipos e o estado da sua conta.
 * - Monta o catálogo de espécies e golpes com os módulos públicos do jogo (/shared/*.mjs).
 * - Calcula, para cada hunt liberada, o tempo de abate com as fórmulas da Pokepédia
 *   (Combate / Stats) e daí abates/h, XP/h, ouro/h e risco.
 * - Troca de hunt pelo Mapa quando outra rende mais (XP ou Gold, você escolhe no painel 🎯).
 *
 * Este mesmo arquivo serve de userscript (Tampermonkey) e de content script da extensão
 * (pasta pokeidle-autohunt-extensao/). Na extensão ele roda direto no contexto da página;
 * no userscript, a página usa CSP com nonce, então o código é injetado como <script nonce>
 * reaproveitando o nonce dos scripts do próprio jogo.
 */

(() => {
  'use strict';

  function principal() {
    'use strict';
    // marca no DOM (visível em qualquer contexto) para nunca rodar duas cópias
    if (window.__autoHunt || document.documentElement.dataset.autohunt) return;
    document.documentElement.dataset.autohunt = '1';
    const VERSAO = '2.19.4';
    // Link de gorjeta do autor (Livepix, Ko-fi, Buy Me a Coffee…). Vazio = não mostra nada.
    // Aparece só como um link discreto no rodapé dos painéis 📊 e 🛒.
    const LINK_APOIO = 'https://nubank.com.br/cobrar/1g18xr/6b10a001-a9f7-4320-8d7c-a9b50bbac777';
    // Alternativa: chave PIX aleatória (o painel mostra um botão "copiar"). Vazio = não mostra.
    const CHAVE_PIX = '';
    // QR Code do LINK_APOIO (imagem pronta, gerada a partir do link; troque junto se trocar o link).
    const QR_APOIO_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h45v45H0z"/><path fill="#000" d="M4 4h1v1h-1zM5 4h1v1h-1zM6 4h1v1h-1zM7 4h1v1h-1zM8 4h1v1h-1zM9 4h1v1h-1zM10 4h1v1h-1zM15 4h1v1h-1zM16 4h1v1h-1zM21 4h1v1h-1zM25 4h1v1h-1zM27 4h1v1h-1zM32 4h1v1h-1zM34 4h1v1h-1zM35 4h1v1h-1zM36 4h1v1h-1zM37 4h1v1h-1zM38 4h1v1h-1zM39 4h1v1h-1zM40 4h1v1h-1zM4 5h1v1h-1zM10 5h1v1h-1zM13 5h1v1h-1zM14 5h1v1h-1zM15 5h1v1h-1zM16 5h1v1h-1zM17 5h1v1h-1zM19 5h1v1h-1zM20 5h1v1h-1zM22 5h1v1h-1zM24 5h1v1h-1zM28 5h1v1h-1zM29 5h1v1h-1zM31 5h1v1h-1zM32 5h1v1h-1zM34 5h1v1h-1zM40 5h1v1h-1zM4 6h1v1h-1zM6 6h1v1h-1zM7 6h1v1h-1zM8 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM13 6h1v1h-1zM15 6h1v1h-1zM16 6h1v1h-1zM17 6h1v1h-1zM18 6h1v1h-1zM19 6h1v1h-1zM20 6h1v1h-1zM22 6h1v1h-1zM25 6h1v1h-1zM27 6h1v1h-1zM28 6h1v1h-1zM30 6h1v1h-1zM32 6h1v1h-1zM34 6h1v1h-1zM36 6h1v1h-1zM37 6h1v1h-1zM38 6h1v1h-1zM40 6h1v1h-1zM4 7h1v1h-1zM6 7h1v1h-1zM7 7h1v1h-1zM8 7h1v1h-1zM10 7h1v1h-1zM12 7h1v1h-1zM14 7h1v1h-1zM16 7h1v1h-1zM17 7h1v1h-1zM18 7h1v1h-1zM19 7h1v1h-1zM20 7h1v1h-1zM21 7h1v1h-1zM24 7h1v1h-1zM26 7h1v1h-1zM28 7h1v1h-1zM29 7h1v1h-1zM30 7h1v1h-1zM31 7h1v1h-1zM34 7h1v1h-1zM36 7h1v1h-1zM37 7h1v1h-1zM38 7h1v1h-1zM40 7h1v1h-1zM4 8h1v1h-1zM6 8h1v1h-1zM7 8h1v1h-1zM8 8h1v1h-1zM10 8h1v1h-1zM12 8h1v1h-1zM14 8h1v1h-1zM16 8h1v1h-1zM17 8h1v1h-1zM19 8h1v1h-1zM20 8h1v1h-1zM21 8h1v1h-1zM23 8h1v1h-1zM24 8h1v1h-1zM25 8h1v1h-1zM26 8h1v1h-1zM27 8h1v1h-1zM32 8h1v1h-1zM34 8h1v1h-1zM36 8h1v1h-1zM37 8h1v1h-1zM38 8h1v1h-1zM40 8h1v1h-1zM4 9h1v1h-1zM10 9h1v1h-1zM12 9h1v1h-1zM14 9h1v1h-1zM19 9h1v1h-1zM20 9h1v1h-1zM21 9h1v1h-1zM25 9h1v1h-1zM29 9h1v1h-1zM31 9h1v1h-1zM34 9h1v1h-1zM40 9h1v1h-1zM4 10h1v1h-1zM5 10h1v1h-1zM6 10h1v1h-1zM7 10h1v1h-1zM8 10h1v1h-1zM9 10h1v1h-1zM10 10h1v1h-1zM12 10h1v1h-1zM14 10h1v1h-1zM16 10h1v1h-1zM18 10h1v1h-1zM20 10h1v1h-1zM22 10h1v1h-1zM24 10h1v1h-1zM26 10h1v1h-1zM28 10h1v1h-1zM30 10h1v1h-1zM32 10h1v1h-1zM34 10h1v1h-1zM35 10h1v1h-1zM36 10h1v1h-1zM37 10h1v1h-1zM38 10h1v1h-1zM39 10h1v1h-1zM40 10h1v1h-1zM12 11h1v1h-1zM14 11h1v1h-1zM19 11h1v1h-1zM21 11h1v1h-1zM22 11h1v1h-1zM25 11h1v1h-1zM26 11h1v1h-1zM27 11h1v1h-1zM30 11h1v1h-1zM32 11h1v1h-1zM4 12h1v1h-1zM6 12h1v1h-1zM7 12h1v1h-1zM8 12h1v1h-1zM9 12h1v1h-1zM10 12h1v1h-1zM13 12h1v1h-1zM18 12h1v1h-1zM20 12h1v1h-1zM23 12h1v1h-1zM26 12h1v1h-1zM27 12h1v1h-1zM28 12h1v1h-1zM29 12h1v1h-1zM32 12h1v1h-1zM34 12h1v1h-1zM35 12h1v1h-1zM36 12h1v1h-1zM37 12h1v1h-1zM38 12h1v1h-1zM4 13h1v1h-1zM7 13h1v1h-1zM8 13h1v1h-1zM9 13h1v1h-1zM12 13h1v1h-1zM14 13h1v1h-1zM16 13h1v1h-1zM17 13h1v1h-1zM19 13h1v1h-1zM22 13h1v1h-1zM24 13h1v1h-1zM25 13h1v1h-1zM27 13h1v1h-1zM29 13h1v1h-1zM33 13h1v1h-1zM38 13h1v1h-1zM39 13h1v1h-1zM4 14h1v1h-1zM10 14h1v1h-1zM11 14h1v1h-1zM13 14h1v1h-1zM14 14h1v1h-1zM19 14h1v1h-1zM20 14h1v1h-1zM21 14h1v1h-1zM22 14h1v1h-1zM23 14h1v1h-1zM28 14h1v1h-1zM29 14h1v1h-1zM30 14h1v1h-1zM31 14h1v1h-1zM33 14h1v1h-1zM39 14h1v1h-1zM40 14h1v1h-1zM4 15h1v1h-1zM6 15h1v1h-1zM8 15h1v1h-1zM9 15h1v1h-1zM13 15h1v1h-1zM14 15h1v1h-1zM15 15h1v1h-1zM17 15h1v1h-1zM19 15h1v1h-1zM22 15h1v1h-1zM23 15h1v1h-1zM24 15h1v1h-1zM25 15h1v1h-1zM27 15h1v1h-1zM28 15h1v1h-1zM30 15h1v1h-1zM31 15h1v1h-1zM32 15h1v1h-1zM35 15h1v1h-1zM40 15h1v1h-1zM5 16h1v1h-1zM10 16h1v1h-1zM13 16h1v1h-1zM17 16h1v1h-1zM19 16h1v1h-1zM20 16h1v1h-1zM21 16h1v1h-1zM22 16h1v1h-1zM23 16h1v1h-1zM24 16h1v1h-1zM26 16h1v1h-1zM28 16h1v1h-1zM29 16h1v1h-1zM30 16h1v1h-1zM31 16h1v1h-1zM33 16h1v1h-1zM34 16h1v1h-1zM36 16h1v1h-1zM37 16h1v1h-1zM38 16h1v1h-1zM39 16h1v1h-1zM40 16h1v1h-1zM5 17h1v1h-1zM6 17h1v1h-1zM7 17h1v1h-1zM11 17h1v1h-1zM14 17h1v1h-1zM15 17h1v1h-1zM18 17h1v1h-1zM22 17h1v1h-1zM23 17h1v1h-1zM25 17h1v1h-1zM27 17h1v1h-1zM29 17h1v1h-1zM33 17h1v1h-1zM35 17h1v1h-1zM4 18h1v1h-1zM7 18h1v1h-1zM10 18h1v1h-1zM11 18h1v1h-1zM12 18h1v1h-1zM13 18h1v1h-1zM15 18h1v1h-1zM16 18h1v1h-1zM17 18h1v1h-1zM19 18h1v1h-1zM20 18h1v1h-1zM22 18h1v1h-1zM24 18h1v1h-1zM30 18h1v1h-1zM31 18h1v1h-1zM32 18h1v1h-1zM34 18h1v1h-1zM35 18h1v1h-1zM36 18h1v1h-1zM37 18h1v1h-1zM40 18h1v1h-1zM4 19h1v1h-1zM6 19h1v1h-1zM7 19h1v1h-1zM9 19h1v1h-1zM11 19h1v1h-1zM12 19h1v1h-1zM13 19h1v1h-1zM14 19h1v1h-1zM15 19h1v1h-1zM16 19h1v1h-1zM17 19h1v1h-1zM18 19h1v1h-1zM19 19h1v1h-1zM25 19h1v1h-1zM26 19h1v1h-1zM27 19h1v1h-1zM28 19h1v1h-1zM30 19h1v1h-1zM33 19h1v1h-1zM35 19h1v1h-1zM36 19h1v1h-1zM39 19h1v1h-1zM40 19h1v1h-1zM5 20h1v1h-1zM10 20h1v1h-1zM13 20h1v1h-1zM15 20h1v1h-1zM17 20h1v1h-1zM19 20h1v1h-1zM22 20h1v1h-1zM24 20h1v1h-1zM28 20h1v1h-1zM29 20h1v1h-1zM30 20h1v1h-1zM34 20h1v1h-1zM35 20h1v1h-1zM36 20h1v1h-1zM38 20h1v1h-1zM40 20h1v1h-1zM5 21h1v1h-1zM12 21h1v1h-1zM14 21h1v1h-1zM17 21h1v1h-1zM18 21h1v1h-1zM19 21h1v1h-1zM20 21h1v1h-1zM21 21h1v1h-1zM25 21h1v1h-1zM26 21h1v1h-1zM27 21h1v1h-1zM29 21h1v1h-1zM32 21h1v1h-1zM33 21h1v1h-1zM37 21h1v1h-1zM39 21h1v1h-1zM4 22h1v1h-1zM6 22h1v1h-1zM7 22h1v1h-1zM10 22h1v1h-1zM12 22h1v1h-1zM13 22h1v1h-1zM18 22h1v1h-1zM21 22h1v1h-1zM24 22h1v1h-1zM25 22h1v1h-1zM28 22h1v1h-1zM30 22h1v1h-1zM31 22h1v1h-1zM33 22h1v1h-1zM34 22h1v1h-1zM35 22h1v1h-1zM39 22h1v1h-1zM40 22h1v1h-1zM4 23h1v1h-1zM6 23h1v1h-1zM8 23h1v1h-1zM9 23h1v1h-1zM11 23h1v1h-1zM12 23h1v1h-1zM15 23h1v1h-1zM16 23h1v1h-1zM17 23h1v1h-1zM20 23h1v1h-1zM25 23h1v1h-1zM26 23h1v1h-1zM28 23h1v1h-1zM30 23h1v1h-1zM31 23h1v1h-1zM33 23h1v1h-1zM34 23h1v1h-1zM35 23h1v1h-1zM36 23h1v1h-1zM37 23h1v1h-1zM40 23h1v1h-1zM7 24h1v1h-1zM10 24h1v1h-1zM11 24h1v1h-1zM15 24h1v1h-1zM17 24h1v1h-1zM18 24h1v1h-1zM21 24h1v1h-1zM22 24h1v1h-1zM24 24h1v1h-1zM26 24h1v1h-1zM28 24h1v1h-1zM29 24h1v1h-1zM33 24h1v1h-1zM34 24h1v1h-1zM36 24h1v1h-1zM38 24h1v1h-1zM4 25h1v1h-1zM6 25h1v1h-1zM7 25h1v1h-1zM9 25h1v1h-1zM13 25h1v1h-1zM15 25h1v1h-1zM20 25h1v1h-1zM21 25h1v1h-1zM23 25h1v1h-1zM25 25h1v1h-1zM26 25h1v1h-1zM27 25h1v1h-1zM32 25h1v1h-1zM37 25h1v1h-1zM39 25h1v1h-1zM4 26h1v1h-1zM5 26h1v1h-1zM6 26h1v1h-1zM9 26h1v1h-1zM10 26h1v1h-1zM11 26h1v1h-1zM13 26h1v1h-1zM17 26h1v1h-1zM18 26h1v1h-1zM19 26h1v1h-1zM21 26h1v1h-1zM24 26h1v1h-1zM26 26h1v1h-1zM31 26h1v1h-1zM34 26h1v1h-1zM35 26h1v1h-1zM36 26h1v1h-1zM37 26h1v1h-1zM40 26h1v1h-1zM4 27h1v1h-1zM6 27h1v1h-1zM7 27h1v1h-1zM9 27h1v1h-1zM13 27h1v1h-1zM15 27h1v1h-1zM17 27h1v1h-1zM19 27h1v1h-1zM21 27h1v1h-1zM22 27h1v1h-1zM23 27h1v1h-1zM24 27h1v1h-1zM25 27h1v1h-1zM26 27h1v1h-1zM27 27h1v1h-1zM30 27h1v1h-1zM32 27h1v1h-1zM35 27h1v1h-1zM36 27h1v1h-1zM40 27h1v1h-1zM5 28h1v1h-1zM6 28h1v1h-1zM8 28h1v1h-1zM9 28h1v1h-1zM10 28h1v1h-1zM11 28h1v1h-1zM12 28h1v1h-1zM13 28h1v1h-1zM14 28h1v1h-1zM15 28h1v1h-1zM16 28h1v1h-1zM17 28h1v1h-1zM19 28h1v1h-1zM20 28h1v1h-1zM27 28h1v1h-1zM29 28h1v1h-1zM32 28h1v1h-1zM34 28h1v1h-1zM36 28h1v1h-1zM38 28h1v1h-1zM40 28h1v1h-1zM4 29h1v1h-1zM8 29h1v1h-1zM11 29h1v1h-1zM12 29h1v1h-1zM13 29h1v1h-1zM15 29h1v1h-1zM17 29h1v1h-1zM19 29h1v1h-1zM22 29h1v1h-1zM24 29h1v1h-1zM25 29h1v1h-1zM26 29h1v1h-1zM27 29h1v1h-1zM28 29h1v1h-1zM29 29h1v1h-1zM30 29h1v1h-1zM33 29h1v1h-1zM37 29h1v1h-1zM38 29h1v1h-1zM4 30h1v1h-1zM7 30h1v1h-1zM8 30h1v1h-1zM9 30h1v1h-1zM10 30h1v1h-1zM14 30h1v1h-1zM15 30h1v1h-1zM18 30h1v1h-1zM19 30h1v1h-1zM20 30h1v1h-1zM21 30h1v1h-1zM23 30h1v1h-1zM29 30h1v1h-1zM30 30h1v1h-1zM31 30h1v1h-1zM32 30h1v1h-1zM34 30h1v1h-1zM35 30h1v1h-1zM36 30h1v1h-1zM39 30h1v1h-1zM40 30h1v1h-1zM4 31h1v1h-1zM9 31h1v1h-1zM11 31h1v1h-1zM12 31h1v1h-1zM14 31h1v1h-1zM16 31h1v1h-1zM17 31h1v1h-1zM19 31h1v1h-1zM22 31h1v1h-1zM23 31h1v1h-1zM24 31h1v1h-1zM25 31h1v1h-1zM31 31h1v1h-1zM32 31h1v1h-1zM35 31h1v1h-1zM40 31h1v1h-1zM4 32h1v1h-1zM6 32h1v1h-1zM7 32h1v1h-1zM8 32h1v1h-1zM9 32h1v1h-1zM10 32h1v1h-1zM11 32h1v1h-1zM12 32h1v1h-1zM13 32h1v1h-1zM14 32h1v1h-1zM16 32h1v1h-1zM19 32h1v1h-1zM20 32h1v1h-1zM21 32h1v1h-1zM23 32h1v1h-1zM28 32h1v1h-1zM29 32h1v1h-1zM30 32h1v1h-1zM32 32h1v1h-1zM33 32h1v1h-1zM34 32h1v1h-1zM35 32h1v1h-1zM36 32h1v1h-1zM37 32h1v1h-1zM38 32h1v1h-1zM12 33h1v1h-1zM13 33h1v1h-1zM16 33h1v1h-1zM17 33h1v1h-1zM18 33h1v1h-1zM22 33h1v1h-1zM23 33h1v1h-1zM24 33h1v1h-1zM25 33h1v1h-1zM27 33h1v1h-1zM28 33h1v1h-1zM29 33h1v1h-1zM31 33h1v1h-1zM32 33h1v1h-1zM36 33h1v1h-1zM37 33h1v1h-1zM39 33h1v1h-1zM4 34h1v1h-1zM5 34h1v1h-1zM6 34h1v1h-1zM7 34h1v1h-1zM8 34h1v1h-1zM9 34h1v1h-1zM10 34h1v1h-1zM13 34h1v1h-1zM14 34h1v1h-1zM15 34h1v1h-1zM17 34h1v1h-1zM18 34h1v1h-1zM19 34h1v1h-1zM20 34h1v1h-1zM22 34h1v1h-1zM24 34h1v1h-1zM26 34h1v1h-1zM28 34h1v1h-1zM32 34h1v1h-1zM34 34h1v1h-1zM36 34h1v1h-1zM38 34h1v1h-1zM40 34h1v1h-1zM4 35h1v1h-1zM10 35h1v1h-1zM12 35h1v1h-1zM13 35h1v1h-1zM14 35h1v1h-1zM15 35h1v1h-1zM16 35h1v1h-1zM19 35h1v1h-1zM25 35h1v1h-1zM26 35h1v1h-1zM27 35h1v1h-1zM28 35h1v1h-1zM30 35h1v1h-1zM32 35h1v1h-1zM36 35h1v1h-1zM37 35h1v1h-1zM40 35h1v1h-1zM4 36h1v1h-1zM6 36h1v1h-1zM7 36h1v1h-1zM8 36h1v1h-1zM10 36h1v1h-1zM12 36h1v1h-1zM13 36h1v1h-1zM14 36h1v1h-1zM15 36h1v1h-1zM17 36h1v1h-1zM19 36h1v1h-1zM22 36h1v1h-1zM29 36h1v1h-1zM30 36h1v1h-1zM31 36h1v1h-1zM32 36h1v1h-1zM33 36h1v1h-1zM34 36h1v1h-1zM35 36h1v1h-1zM36 36h1v1h-1zM38 36h1v1h-1zM40 36h1v1h-1zM4 37h1v1h-1zM6 37h1v1h-1zM7 37h1v1h-1zM8 37h1v1h-1zM10 37h1v1h-1zM12 37h1v1h-1zM18 37h1v1h-1zM19 37h1v1h-1zM20 37h1v1h-1zM26 37h1v1h-1zM27 37h1v1h-1zM28 37h1v1h-1zM33 37h1v1h-1zM34 37h1v1h-1zM36 37h1v1h-1zM40 37h1v1h-1zM4 38h1v1h-1zM6 38h1v1h-1zM7 38h1v1h-1zM8 38h1v1h-1zM10 38h1v1h-1zM12 38h1v1h-1zM14 38h1v1h-1zM15 38h1v1h-1zM21 38h1v1h-1zM22 38h1v1h-1zM24 38h1v1h-1zM26 38h1v1h-1zM28 38h1v1h-1zM29 38h1v1h-1zM31 38h1v1h-1zM37 38h1v1h-1zM38 38h1v1h-1zM39 38h1v1h-1zM40 38h1v1h-1zM4 39h1v1h-1zM10 39h1v1h-1zM13 39h1v1h-1zM16 39h1v1h-1zM17 39h1v1h-1zM20 39h1v1h-1zM22 39h1v1h-1zM23 39h1v1h-1zM24 39h1v1h-1zM25 39h1v1h-1zM26 39h1v1h-1zM27 39h1v1h-1zM28 39h1v1h-1zM31 39h1v1h-1zM32 39h1v1h-1zM34 39h1v1h-1zM36 39h1v1h-1zM37 39h1v1h-1zM40 39h1v1h-1zM4 40h1v1h-1zM5 40h1v1h-1zM6 40h1v1h-1zM7 40h1v1h-1zM8 40h1v1h-1zM9 40h1v1h-1zM10 40h1v1h-1zM12 40h1v1h-1zM18 40h1v1h-1zM20 40h1v1h-1zM21 40h1v1h-1zM22 40h1v1h-1zM24 40h1v1h-1zM29 40h1v1h-1zM30 40h1v1h-1zM31 40h1v1h-1zM34 40h1v1h-1zM36 40h1v1h-1zM38 40h1v1h-1zM39 40h1v1h-1zM40 40h1v1h-1z"/></svg>';
    const apoioHtml = () => {
      if (/^https:\/\//.test(LINK_APOIO))
        return ` · <button type="button" data-apoio title="Mostrar o QR Code para apoiar o autor" style="border:0;background:none;padding:0;cursor:pointer;color:#d8b4fe;font:inherit;text-decoration:underline">☕ apoie o autor (opcional)</button>`;
      if (CHAVE_PIX)
        return ` · ☕ apoie o autor (opcional): PIX <button type="button" data-copiar-pix title="Copiar a chave PIX" style="border:0;border-radius:4px;padding:1px 6px;cursor:pointer;background:#3b2a4a;color:#e9d5ff;font:inherit">copiar chave</button>`;
      return '';
    };
    // "☕ apoie o autor": abre/fecha, logo abaixo do rodapé, uma caixinha com o QR Code e o link.
    document.addEventListener('click', (e) => {
      const b = e.target.closest?.('[data-apoio]');
      if (!b) return;
      const rodape = b.parentElement;
      const aberta = rodape.nextElementSibling?.matches?.('[data-qr-apoio]') ? rodape.nextElementSibling : null;
      if (aberta) return aberta.remove();
      const qr = QR_APOIO_SVG.startsWith('<svg') ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(QR_APOIO_SVG)}` : '';
      const caixa = document.createElement('div');
      caixa.dataset.qrApoio = '';
      caixa.style.cssText = 'display:flex;align-items:center;gap:12px;padding:10px;border-top:1px solid #ffffff14;color:#e9d5ff;font:12px system-ui,sans-serif';
      caixa.innerHTML =
        (qr ? `<img src="${qr}" alt="QR Code para apoiar o autor" width="132" height="132" style="background:#fff;border-radius:6px;padding:4px;flex:none">` : '') +
        `<div><b>Obrigado! ☕</b><br><span style="color:#b9a5cc">Aponte a câmera do celular para o QR Code e pague pelo app do seu banco (PIX, qualquer valor).</span><br>` +
        `<a href="${LINK_APOIO.replace(/"/g, '&quot;')}" target="_blank" rel="noopener noreferrer" style="color:#d8b4fe">ou abra a página de pagamento ↗</a></div>`;
      rodape.after(caixa);
    });
    // Liga o botão "copiar chave" de qualquer painel (delegação, funciona após redesenhar).
    document.addEventListener('click', (e) => {
      const b = e.target.closest?.('[data-copiar-pix]');
      if (!b || !CHAVE_PIX) return;
      navigator.clipboard?.writeText(CHAVE_PIX).then(
        () => (b.textContent = 'copiada ✓'),
        () => prompt('Copie a chave PIX:', CHAVE_PIX)
      );
    });

    // ───────────────────────── CONFIG ─────────────────────────
    const lerPref = (k, padrao) => {
      try {
        const v = localStorage.getItem('autohunt.' + k);
        return v === null ? padrao : JSON.parse(v);
      } catch {
        return padrao;
      }
    };
    const salvarPref = (k, v) => {
      try {
        localStorage.setItem('autohunt.' + k, JSON.stringify(v));
      } catch {}
    };
    const CONFIG = {
      // Reavalia quando o nível do treinador muda e, além disso, a cada X minutos.
      checarACadaMin: 30,
      // Só troca se a nova hunt render pelo menos X% a mais que a atual.
      ganhoMinimoPct: 3,
      // Foco: 'xp' ou 'ouro' (botões do painel 🎯).
      criterio: lerPref('criterio', 'xp'),
      // De onde vem o ranking: 'proprio' (cálculo deste script) ou 'extensao' (painel /hunt).
      fonte: lerPref('fonte', 'proprio'),
      // Trocar de hunt: tentativas esperando uma brecha sem combate (~3s cada) antes de
      // partir para "desistir do combate". Ajustável no painel 📊 (fica salvo).
      tentativasTroca: lerPref('tentativasTroca', 5),
      // Se nada der certo: desistir do combate (−10% do XP do nível), curar e entrar.
      desistirSeTravar: lerPref('desistirSeTravar', true),
      // Pokémon principal (id): o AutoHunt só troca de hunt com ele ativo. null = o de maior nível da equipe.
      principal: lerPref('principal', null),
      // Não recomendar hunt cujo golpe mais forte do selvagem tire mais que X% do seu HP.
      riscoMaxPct: 100,
      pausado: lerPref('pausado', false),
      // Auto compra (painel 🛒): desligada por padrão porque gasta ouro.
      autoCompra: lerPref('autoCompra', false),
      // Ouro que a auto compra nunca gasta.
      reservaOuro: lerPref('reservaOuro', 0),
      // Regras por item: { 'b4': {ativo, min, alvo}, 'i201': {...} } — b = bola, i = item.
      regrasCompra: lerPref('regrasCompra', {}),
      // De quanto em quanto tempo conferir o estoque.
      checarCompraSeg: 60,
      // Poções por custo-benefício: compra só a que custa menos ouro por HP curado de verdade no ativo.
      pocaoCB: lerPref('pocaoCB', false),
      // Põe essa poção em 1º na fila do "Usar Poções" do jogo (muda as suas Automações).
      pocaoPrimeira: lerPref('pocaoPrimeira', false),
      // Menos animações: o jogo passa a ver o "reduzir movimento" ligado.
      menosAnimacoes: lerPref('menosAnimacoes', false),
    };

    // ───────────── 0. Menos animações ─────────────
    // Adaptado do PokeIdle Deck (github.com/darlanhms/pokeidleDeck, MIT, © Darlan H.): o jogo lê o
    // "prefers-reduced-motion" pelo matchMedia e por regras @media do CSS; as duas coisas são trocadas.
    const MOVIMENTO = (() => {
      const REDUZ = /prefers-reduced-motion\s*:\s*reduce/;
      const SEM_PREF = /prefers-reduced-motion\s*:\s*no-preference/;
      const original = new WeakMap();
      const mmNativo = window.matchMedia.bind(window);
      window.matchMedia = function matchMedia(q) {
        const lista = mmNativo(q);
        const txt = String(q);
        const querReduz = REDUZ.test(txt);
        if (!querReduz && !SEM_PREF.test(txt)) return lista;
        return new Proxy(lista, {
          get(alvo, prop) {
            const on = CONFIG.menosAnimacoes;
            if (prop === 'matches') return querReduz ? on || alvo.matches : !on && alvo.matches;
            const v = Reflect.get(alvo, prop, alvo);
            return typeof v === 'function' ? v.bind(alvo) : v;
          },
        });
      };
      function reescrever(regras) {
        for (const r of regras) {
          if (typeof CSSMediaRule !== 'undefined' && r instanceof CSSMediaRule) {
            const txt = original.has(r) ? original.get(r) : r.media.mediaText;
            if (REDUZ.test(txt) || SEM_PREF.test(txt)) {
              original.set(r, txt);
              const quer = CONFIG.menosAnimacoes ? (REDUZ.test(txt) ? 'all' : 'not all') : txt;
              if (r.media.mediaText !== quer) r.media.mediaText = quer;
            }
          }
          if (r.cssRules) reescrever(r.cssRules);
        }
      }
      function aplicar() {
        for (const f of document.styleSheets) {
          let regras;
          try {
            regras = f.cssRules;
          } catch {
            continue;
          }
          reescrever(regras);
        }
      }
      document.addEventListener('load', (e) => {
        if (e.target instanceof HTMLLinkElement || e.target instanceof HTMLStyleElement) aplicar();
      }, true);
      document.addEventListener('DOMContentLoaded', aplicar);
      addEventListener('load', aplicar);
      aplicar();
      return {
        definir(on) {
          CONFIG.menosAnimacoes = !!on;
          salvarPref('menosAnimacoes', CONFIG.menosAnimacoes);
          aplicar();
        },
      };
    })();

    // ───────────────────────── utilitários ─────────────────────────
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const $ = (s, el = document) => el.querySelector(s);
    const $$ = (s, el = document) => [...el.querySelectorAll(s)];
    const visivel = (el) =>
      !!(el && el.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden');
    const num = (s) => Number(String(s || '0').replace(/\./g, '').replace(',', '.')) || 0;
    const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
    // Log: vai para o console e fica guardado (as últimas 500 linhas) para a aba 🧾 Log do 📊.
    const LOG = (() => {
      try {
        const v = JSON.parse(localStorage.getItem('autohunt.log') || '[]');
        return Array.isArray(v) ? v : [];
      } catch {
        return [];
      }
    })();
    let logSalvarTimer = null;
    const log = (...a) => {
      console.log('%c[AutoHunt]', 'color:#c06bff;font-weight:bold', ...a);
      const txt = a
        .map((x) => (x instanceof Error ? x.message : typeof x === 'object' && x !== null ? (() => { try { return JSON.stringify(x).slice(0, 200); } catch { return String(x); } })() : String(x)))
        .join(' ');
      LOG.push([Date.now(), txt.slice(0, 400)]);
      if (LOG.length > 500) LOG.splice(0, LOG.length - 500);
      clearTimeout(logSalvarTimer);
      logSalvarTimer = setTimeout(() => {
        try {
          localStorage.setItem('autohunt.log', JSON.stringify(LOG));
        } catch {}
      }, 2000);
    };
    const fmt = (n) => {
      if (!Number.isFinite(n)) return '—';
      if (n >= 1e9) return (n / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' bi';
      if (n >= 1e6) return (n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' mi';
      if (n >= 1e3) return (n / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
      return Math.round(n).toLocaleString('pt-BR');
    };
    const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    async function esperar(cond, ms = 5000) {
      const fim = Date.now() + ms;
      while (Date.now() < fim) {
        if (cond()) return true;
        await sleep(200);
      }
      return !!cond();
    }

    // ───────────── 1. Escuta da conexão do jogo (só leitura) ─────────────
    const D = { welcome: null, estado: null, abates: [], amostras: [], novosPk: [] };
    // Amostras de XP/ouro do treinador (1 a cada ~15 s) para medir o ritmo real da sessão.
    function registrarAmostra() {
      const E = D.estado;
      const xp = Number(E?.xp);
      if (!Number.isFinite(xp)) return;
      const agora = Date.now();
      const ult = D.amostras.at(-1);
      const pk = (E.pokemons || []).find((p) => p.id === E.activeId);
      const a = {
        ts: agora,
        xp,
        ouro: Number(E.gold) || 0,
        slug: (!E.noCentro && E.huntSlug) || null,
        pkId: pk?.id ?? null,
        pkXp: Number.isFinite(Number(pk?.xp)) ? Number(pk.xp) : null,
        pkNivel: Number(pk?.level) || 0,
      };
      if (ult && agora - ult.ts < 15_000 && ult.slug === a.slug && ult.pkId === a.pkId) D.amostras[D.amostras.length - 1] = { ...a, ts: ult.ts, tsFim: agora };
      else D.amostras.push(a);
      while (D.amostras.length && agora - D.amostras[0].ts > 60 * 60_000) D.amostras.shift();
    }
    let campos = null;
    let pokemons = new Map();
    // Mesma lógica de mesclagem que o jogo usa para as atualizações parciais de estado.
    function mesclar(parcial) {
      if (!parcial) return null;
      const { cheio, pokemons: lista, pkMud, pkFora, dexMud, dexFora, ...resto } = parcial;
      if (cheio || !campos) {
        campos = resto;
        pokemons = new Map((lista ?? []).map((k) => [k.id, k]));
      } else {
        Object.assign(campos, resto);
        if (lista) pokemons = new Map(lista.map((k) => [k.id, k]));
        for (const k of pkMud ?? []) {
          if (!pokemons.has(k.id)) D.novosPk.push(k);
          pokemons.set(k.id, k);
        }
        for (const id of pkFora ?? []) pokemons.delete(id);
      }
      return { ...campos, pokemons: [...pokemons.values()] };
    }
    // Vigia o que acontece no jogo e anota no log: troca do pokémon ativo, desmaio, ida ao Centro
    // e volta, e quando as poções ou os revives acabam (o que faz o jogo parar de voltar à hunt).
    const VIG = { ativo: undefined, centro: undefined, cura: undefined, revive: undefined, hp0: false };
    function contarCura(E) {
      const mapa = typeof ITENS_NPC !== 'undefined' && ITENS_NPC ? ITENS_NPC : null;
      let cura = 0;
      let revive = 0;
      for (const [k, v] of Object.entries(E.items || {})) {
        const id = Number(k);
        const cat = mapa?.get(id)?.category || (id >= 200 && id <= 204 || id === 70070 ? 'heal' : id === 205 || id === 206 ? 'revive' : '');
        if (cat === 'heal') cura += Number(v) || 0;
        else if (cat === 'revive') revive += Number(v) || 0;
      }
      return { cura, revive };
    }
    function vigiarJogo(E) {
      if (!E) return;
      const pk = (E.pokemons || []).find((p) => p.id === E.activeId);
      const nome = (p) => (p ? `${p.especie || p.nome || '#' + p.id} Nv ${p.level}` : '—');
      if (VIG.ativo !== undefined && E.activeId !== VIG.ativo) {
        const antes = (E.pokemons || []).find((p) => p.id === VIG.ativo);
        const pr = principalPk();
        log(`🔄 pokémon ativo mudou: ${nome(antes)} → ${nome(pk)}${pr && pk && pr.id !== pk.id ? ` — não é o principal (${nome(pr)}): o AutoHunt para de trocar de hunt` : ''}`);
      }
      VIG.ativo = E.activeId;
      const hp0 = !!pk && Number(pk.hp) <= 0;
      if (hp0 && !VIG.hp0) log(`💀 ${nome(pk)} desmaiou${E.huntSlug ? ' em ' + E.huntSlug : ''}`);
      VIG.hp0 = hp0;
      const centro = !!E.noCentro;
      if (VIG.centro !== undefined && centro !== VIG.centro) {
        if (centro) log(`🏥 foi para o Centro Pokémon (motivo: ${E.centroMotivo || '?'})`);
        else log(`▶ saiu do Centro, caçando ${E.huntSlug || '?'}`);
      }
      VIG.centro = centro;
      const { cura, revive } = contarCura(E);
      const auto = E.automation || {};
      if (VIG.cura !== undefined && cura === 0 && VIG.cura > 0) log(`⚠ as poções acabaram${auto.autoPotion ? ' (o "Usar Poções" está ligado)' : ''}${CONFIG.autoCompra ? '' : ' — a 🛒 Auto compra está desligada'}`);
      if (VIG.revive !== undefined && revive === 0 && VIG.revive > 0) log(`⚠ os revives acabaram${CONFIG.autoCompra ? '' : ' — a 🛒 Auto compra está desligada'}`);
      VIG.cura = cura;
      VIG.revive = revive;
      const emUso = auto.ballIds || [];
      const bolas = emUso.length ? emUso.reduce((n, id) => n + (Number(E.balls?.[id]) || 0), 0) : undefined;
      if (bolas === 0 && VIG.bolas !== 0) {
        const marcada = emUso.some((id) => CONFIG.regrasCompra['b' + id]?.ativo);
        log(`⚠ sem as bolas em uso no jogo${!CONFIG.autoCompra ? ' — a 🛒 Auto compra está desligada' : marcada ? '' : ' — nenhuma delas está marcada na 🛒 Auto compra'}`);
      }
      VIG.bolas = bolas;
    }
    // Pokémon principal: o escolhido no 📊 ou, sem escolha, o de maior nível da equipe.
    function principalPk() {
      const lista = D.estado?.pokemons || [];
      const escolhido = CONFIG.principal != null && lista.find((p) => Number(p.id) === Number(CONFIG.principal));
      if (escolhido) return escolhido;
      return lista.filter((p) => p.slot != null).sort((a, b) => (Number(b.level) || 0) - (Number(a.level) || 0))[0] || null;
    }
    const nomeNv = (p) => (p ? `${p.especie || p.nome || '#' + p.id} Nv ${p.level}` : '—');
    // O ativo não é o principal (o jogo troca sozinho pelo próximo da equipe quando o ativo desmaia).
    function ativoNaoPrincipal() {
      const E = D.estado;
      const pr = principalPk();
      if (!E || !pr || Number(E.activeId) === Number(pr.id)) return null;
      const at = (E.pokemons || []).find((p) => p.id === E.activeId);
      return { pr, at };
    }
    // Situação que deixa a conta parada e o AutoHunt não resolve sozinho (aparece na barra).
    function alertaParado() {
      const np = ativoNaoPrincipal();
      if (np) return `⚠ o ativo é ${nomeNv(np.at)}, não o ${nomeNv(np.pr)}: ative o ${np.pr.especie || np.pr.nome} no jogo`;
      const E = D.estado;
      if (!E || !E.noCentro || E.centroMotivo !== 'morte') return null;
      const { cura, revive } = contarCura(E);
      if (cura > 0 || revive > 0) return null;
      return CONFIG.autoCompra ? '⚠ no Centro sem poção nem revive (esperando a Auto compra)' : '⚠ parado no Centro: sem poção nem revive (ligue a 🛒 Auto compra)';
    }

    function aoMsg(txt) {
      if (typeof txt !== 'string' || txt.length < 8) return;
      let m;
      try {
        m = JSON.parse(txt);
      } catch {
        return;
      }
      if (m.t === 'welcome') {
        D.welcome = m;
        D.estado = mesclar({ ...(m.estado || {}), cheio: true });
        D.novosPk.length = 0;
        CACHE_RANK = null;
        registrarAmostra();
        log(`dados do jogo recebidos: ${m.hunts?.length ?? 0} hunts`);
      } else if (m.t === 'estado' && m.estado) {
        D.estado = mesclar(m.estado);
        try {
          vigiarJogo(D.estado);
        } catch (e) {
          console.warn('[AutoHunt] vigia', e);
        }
        CACHE_RANK = null;
        registrarAmostra();
        try {
          registrarHist(D.estado);
          if (D.novosPk.length) histNovos(D.novosPk.splice(0));
        } catch (e) {
          log('histórico falhou', e);
        }
      } else if (m.t === 'batalha') {
        for (const ev of m.ev || []) {
          try { rastEvento(ev); } catch (e) { log('rastreio falhou', e); }
          if (ev.k === 'morte' && ev.quem === 'selvagem') {
            D.abates.push({ ts: Date.now(), slug: D.estado?.huntSlug, pkId: D.estado?.activeId ?? null });
            try { histAbate(D.estado?.huntSlug); } catch {}
            if (Date.now() - ultimaMedida > 60_000) setTimeout(() => { try { registrarMedida(); } catch (e) { log('medida falhou', e); } }, 0);
            if (D.abates.length > 3000) D.abates.splice(0, 1000);
          }
        }
      } else if (m.t === 'market' && m.aba === 'historicoGlobal' && Number(m.seq) >= 987650000) {
        try {
          aoHistShiny(m);
        } catch (e) {
          log('vendas de shiny falharam', e);
        }
      } else if (m.t === 'market' && m.aba === 'especies') {
        try {
          aoEspeciesShiny(m);
        } catch (e) {
          log('preços de shiny por espécie falharam', e);
        }
      } else if (m.t === 'market' && Array.isArray(m.linhas)) {
        guardarAnuncios(m.linhas, m);
      } else if (m.t === 'market' && m.aba === 'itens' && m.resumo) {
        try {
          registrarCotacao(m.resumo);
        } catch {}
      }
    }
    // Anúncios de pokémon vistos no Mercado do jogo (só lê o que o jogo já mostrou; não pede nada ao servidor).
    D.anuncios = new Map();
    function guardarAnuncios(linhas, m = {}) {
      const agora = Date.now();
      let novos = 0;
      // Página da vitrine de anúncios (usada pela varredura automática)
      const fora = ['especies', 'leilao', 'meus', 'favoritos', 'historico', 'historicoCompras', 'historicoGlobal'];
      if (!fora.includes(m.aba) && m.pagina != null && Number.isFinite(Number(m.pagina))) {
        const porPagina = Number(m.porPagina) || 24;
        D.mercadoPag = { pagina: Number(m.pagina), paginas: Math.max(1, Math.ceil((Number(m.total) || 0) / porPagina)), total: Number(m.total) || 0, em: agora };
      }
      for (const a of linhas) {
        if (a?.tipo !== 'pokemon' || !a.ficha || a.ficha.leilao === true || !(Number(a.preco) > 0)) continue;
        if (!D.anuncios.has(a.id)) novos++;
        D.anuncios.set(a.id, { id: a.id, preco: Number(a.preco), moeda: a.moeda === 'orb' ? 'orb' : 'gold', ficha: a.ficha, vendedor: a.vendedor, visto: agora });
        try {
          registrarPrecoShiny(D.anuncios.get(a.id));
        } catch {}
      }
      for (const [id, a] of D.anuncios) if (agora - a.visto > 60 * 60_000) D.anuncios.delete(id);
      if (D.anuncios.size > 6000) [...D.anuncios.keys()].slice(0, D.anuncios.size - 6000).forEach((id) => D.anuncios.delete(id));
      if (novos && typeof aoNovosAnuncios === 'function') aoNovosAnuncios();
    }
    const WS0 = window.WebSocket;
    class WSEscuta extends WS0 {
      constructor(...a) {
        super(...a);
        D.ws = this;
        this.addEventListener('message', (e) => aoMsg(e.data));
      }
    }
    window.WebSocket = WSEscuta;

    // Se o script entrou depois de o jogo conectar, reconecta uma vez para ler os dados de entrada.
    let garantindo = null;
    function garantirDados() {
      if (D.welcome) return Promise.resolve(true);
      if (!garantindo) garantindo = garantirDados_().finally(() => (garantindo = null));
      return garantindo;
    }
    async function garantirDados_() {
      if (D.welcome) return true;
      if (await esperar(() => !!D.welcome, 15000)) return true;
      let velho = null;
      const sendOrig = WS0.prototype.send;
      WS0.prototype.send = function (d) {
        if (!velho && !(this instanceof WSEscuta)) velho = this;
        return sendOrig.call(this, d);
      };
      await esperar(() => !!velho || !!D.welcome, 60000);
      WS0.prototype.send = sendOrig;
      if (D.welcome) return true;
      if (!velho) return false;
      log('reconectando uma vez para ler os dados do jogo…');
      velho.close();
      return esperar(() => !!D.welcome, 20000);
    }

    // ───────────── 2. Catálogo de espécies e golpes (módulos do jogo) ─────────────
    let CAT = null; // { esp: Map, mods }
    let carregandoCat = null;
    const versaoJogo = () => {
      const s = $$('script[src]').find((x) => /\/app\.js/.test(x.src));
      return s?.src.match(/[?&]v=([^&]+)/)?.[1] || '';
    };
    // import() normal; se a CSP da página barrar (caso possível na extensão), importa por um
    // <script type="module"> com o nonce do próprio jogo e devolve o módulo por um evento.
    let modoImport = 'direto';
    async function importar(url) {
      if (modoImport === 'direto') {
        try {
          return await import(url);
        } catch (e) {
          modoImport = 'nonce';
          log('import direto bloqueado pela página — usando o nonce do jogo para carregar os módulos');
        }
      }
      return importarComNonce(url);
    }
    function importarComNonce(url) {
      return new Promise((ok, falha) => {
        const nonce = $$('script').map((s) => s.nonce || s.getAttribute('nonce')).find(Boolean);
        if (!nonce) return falha(new Error('sem nonce na página para carregar ' + url));
        const id = 'autohunt-mod-' + Math.random().toString(36).slice(2);
        window.__autoHuntMods = window.__autoHuntMods || {};
        const t = setTimeout(() => falha(new Error('tempo esgotado carregando ' + url)), 20000);
        addEventListener(
          id,
          () => {
            clearTimeout(t);
            ok(window.__autoHuntMods[id]);
            delete window.__autoHuntMods[id];
          },
          { once: true }
        );
        const s = document.createElement('script');
        s.type = 'module';
        s.nonce = nonce;
        // módulo inexistente (404) ou com erro: falha na hora em vez de esperar os 20 s
        s.addEventListener('error', () => {
          clearTimeout(t);
          delete window.__autoHuntMods[id];
          falha(new Error('não consegui carregar ' + url));
        }, { once: true });
        s.textContent =
          `import * as m from ${JSON.stringify(url)};` +
          `window.__autoHuntMods[${JSON.stringify(id)}] = m; dispatchEvent(new Event(${JSON.stringify(id)}));`;
        document.head.appendChild(s);
        s.remove();
      });
    }
    async function catalogo() {
      if (CAT) return CAT;
      if (!carregandoCat) {
        carregandoCat = (async () => {
          const v = versaoJogo();
          const q = v ? `?v=${encodeURIComponent(v)}` : '';
          // o primeiro import descobre se precisa do nonce; os demais seguem o mesmo caminho
          await importar(`/shared/tipo-efetividade.mjs${q}`);
          const imp = (p) => importar(`/shared/${p}.mjs${q}`);
          const [outl, ajust, plan, golEsp, herdOrre, herdBase, megas, ef, cdm, rec, ha, prey, diaSaz, gin, cap, teto, ovo, tmEl, evoRam, evoCruz, refSt, refPd] = await Promise.all([
            imp('outland'),
            imp('ajustes-especie-espelho'),
            imp('golpes-planilhas'),
            imp('golpes-especiais'),
            // o jogo tirou este módulo na v1.519.0 (404); se voltar, ainda é usado
            imp('herdar-golpes-orre').catch(() => null),
            imp('herdar-base-outland'),
            imp('megas').catch(() => null),
            imp('tipo-efetividade'),
            imp('cooldown-golpes'),
            imp('recompensa-hunt'),
            importar(`/hunt-analyser.mjs${q}`).catch(() => null),
            imp('prey').catch(() => null),
            imp('dia-sazonal').catch(() => null),
            imp('ginasios').catch(() => null),
            imp('captura-degrau').catch(() => null),
            imp('teto-captura').catch(() => null),
            // chance do Fragmento de Ovo Shiny por hunt (mesma regra que o jogo mostra na bancada do Ovo Shiny)
            imp('ovo-shiny').catch(() => null),
            // evolução, Z-Move (TM Elemental) e refino: para o 💸 Onde investir? e para contar o Z-Move no combate
            imp('tm-elemental').catch(() => null),
            imp('evolucoes-ramificadas').catch(() => null),
            imp('evolucoes-cruzadas').catch(() => null),
            imp('refino-stats').catch(() => null),
            imp('refino-pedras').catch(() => null),
          ]);
          const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
          const base = await get('/assets/creatures.json');
          const lista = [...(base?.creatures ?? [])];
          for (const u of ['creatures-novos', 'creatures-outland-novos', 'creatures-formas']) {
            const x = await get(`/assets/${u}.json`);
            if (x?.creatures?.length) lista.push(...x.creatures);
          }
          outl.aplicarRemapOutlandLista(lista);
          const ovr = await get('/assets/creatures-audit-overrides.json');
          for (const o of ovr?.overrides ?? []) {
            const c = lista.find((x) => x.pokeId === o.pokeId);
            if (!c) continue;
            for (const k of ['baseHp', 'baseAtk', 'baseDef', 'baseSpAtk', 'baseSpDef', 'baseSpeed']) {
              if (typeof o[k] === 'number') c[k] = o[k];
            }
            if (Array.isArray(o.attacks)) c.attacks = o.attacks.map((a) => ({ ...a }));
          }
          ajust.aplicarAjustesTipos((id) => lista.filter((c) => c.pokeId === id));
          plan.aplicarGolpesDasPlanilhas((id) => lista.filter((c) => c.pokeId === id));
          herdBase.herdarBaseOutland(lista);
          // como o jogo: liga cadeias evolutivas truncadas e troca o nível de evolução 600 por 100 (só mexe em evolvesToId/evolveLevel)
          try {
            evoCruz?.aplicarCadeiasTruncadas?.(lista);
            evoCruz?.normalizarEvolveLevel600?.(lista);
            for (const c of lista) if (outl.isOutlandPokeId?.(c.pokeId)) { c.evolvesToId = 0; c.evolveLevel = 0; }
          } catch {}
          for (const c of lista) golEsp.injetarGolpesEspeciais(c);
          herdOrre?.herdarGolpesOrre?.(lista);
          const esp = new Map(lista.map((c) => [c.pokeId, c]));
          try {
            for (const m of megas?.criarEspeciesMega?.(lista) ?? []) esp.set(m.pokeId, m);
          } catch {}
          // teto de captura de cada espécie (entra no fator de captura do shiny); não altera a lista
          const tetos = new Map();
          try {
            const est = teto?.montarEstagiosEvolutivos?.(lista, (id) => esp.get(id));
            if (est) for (const c of lista) if (c?.pokeId) tetos.set(c.pokeId, teto.tetoDeCaptura(c.pokeId, est));
          } catch {}
          CAT = { esp, mods: { ef, cdm, rec, ha, prey, diaSaz, gin, cap, outl, ovo, tmEl, evoRam, refSt, refPd }, tetos, versao: v };
          log(`catálogo montado: ${esp.size} espécies (jogo v${v || '?'})`);
          return CAT;
        })().catch((e) => {
          carregandoCat = null;
          throw e;
        });
      }
      return carregandoCat;
    }

    // ───────────── 3. Modelo de combate (fórmulas da Pokepédia) ─────────────
    // dano  = (((2×nível/5 + 2) × power × atk/def) / 50 + 2) × STAB × efetividade × aleatório(0,85–1)
    // stat  = (base + 2×IV) × nível/100 (selvagem: qualidade 1, IV sorteado 1–32)
    // HP    = stat × 12 × multHpSelvagem; dano do selvagem × multDanoSelvagem
    const IV_GRADE = [4, 12, 20, 28]; // média sobre o sorteio de IV do selvagem
    const ALEATORIO_MEDIO = 0.925;
    let CACHE_RANK = null;

    // pkFora: simula outro pokémon (ex.: um anúncio do mercado) no lugar do ativo.
    function contexto(pkFora) {
      const W = D.welcome;
      const E = D.estado;
      if (!W || !E || !CAT) return null;
      const pk = pkFora || (E.pokemons || []).find((p) => p.id === E.activeId);
      if (!pk?.stats) return null;
      const espPk = CAT.esp.get(pk.speciesId);
      const { ef, cdm } = CAT.mods;
      const amp = Number(W.ampliacaoHunt) || 1.5;
      const tab = W.tabelaTipos || {};
      const efAmp = (atq, t1, t2) => {
        const v = ef.efetividade(atq, t1, t2 || null, tab);
        return v <= 0 ? 0 : 1 + (v - 1) * amp;
      };
      // Dia Sazonal: pokemon do tipo do dia fica 2× mais forte (o seu sempre; o selvagem, só sem o Shield do Novato).
      const diaTipo = E.diaSazonal?.fim > Date.now() ? E.diaSazonal?.tipo : null;
      const escudo = /escudo/i.test($('#cena-dia-tipo')?.dataset.marca || '');
      const tipos = pk.tipos || [espPk?.type1, espPk?.type2].filter(Boolean);
      const fDia = diaTipo && tipos.includes(diaTipo) ? 2 : 1;
      const ivSpd = pk.ivs?.speed ?? 16;
      const speedBase = espPk?.baseSpeed ?? 50;
      const golpes = (espPk?.attacks || [])
        .filter((a) => (a.learnLevel || 1) <= pk.level && Number(a.power) > 0)
        .map((a) => ({ ...a, cd: cdm.cooldownGolpeComSpeed(a.cooldownMs || cdm.cooldownDoPoder(a.power), speedBase, ivSpd) / 1000 }));
      // Z-Move do TM Elemental: o jogo põe na lista de golpes do pokémon (mesmo cooldown ajustado pelo Speed)
      const tmGolpe = pk.tmElemental && CAT.mods.tmEl?.golpeTmElemental ? CAT.mods.tmEl.golpeTmElemental(pk.tmElemental, pk.tmFisico) : null;
      if (tmGolpe) golpes.push({ ...tmGolpe, cd: cdm.cooldownGolpeComSpeed(tmGolpe.cooldownMs, speedBase, ivSpd) / 1000 });
      else if (pk.tmElemental) {
        // sem o módulo do jogo: Z-Move aplicado no pokémon (Professor Carvalho), poder 2800, recarga 60 s
        const tz = String(pk.tmElemental).toUpperCase();
        golpes.push({ name: `Z-Move ${tz}`, power: 2800, type: tz, category: pk.tmFisico ? 'PHYSICAL' : 'SPECIAL', cd: 60, tmElemental: tz });
      }
      return {
        W,
        E,
        pk,
        espPk,
        tipos,
        golpes,
        efAmp,
        diaTipo,
        escudo,
        st: {
          atk: pk.stats.atk * fDia,
          spAtk: pk.stats.spAtk * fDia,
          def: pk.stats.def * fDia,
          spDef: pk.stats.spDef * fDia,
          hp: (pk.maxHp || pk.stats.hp * 12) * fDia,
        },
        T_INT: Math.max(0.4, 0.9 - ivSpd * 0.01),
        T_INV: Math.max(0.4, 2 - ivSpd * 0.01),
        multHp: Number(W.multHpSelvagem) || 5,
        multDano: Number(W.multDanoSelvagem) || 1.8,
        bonusTr: Number(E.bonusXp?.tr) || 1,
        bonusPk: Number(E.bonusXp?.pk) || 1,
        bonusLoot: CAT.mods.ha?.bonusLootPct ? CAT.mods.ha.bonusLootPct(E, Date.now(), W.tiposBoost) : 0,
        prey: efeitosPrey(E),
        shiny: infoShiny(W, E),
        aoe: !!pk.tmAoe,
      };
    }

    // Cartelas de Prey completas de hoje: [{ pk, bonus: 'dano'|'defesa'|'captura'|'spawn', est, valor }].
    function efeitosPrey(E) {
      const { prey, diaSaz } = CAT?.mods || {};
      if (!prey?.efeitosDoPrey || !diaSaz?.chaveDoDiaSazonal || !E?.automation) return [];
      try {
        return prey.efeitosDoPrey(E.automation, diaSaz.chaveDoDiaSazonal(Date.now())) || [];
      } catch {
        return [];
      }
    }
    // Efeito do Prey numa espécie: dano ×, dano recebido ×, selvagens extras por onda.
    function preyNaEspecie(ctx, pokeId) {
      let dano = 1;
      let defesa = 1;
      let spawn = 0;
      for (const e of ctx.prey || []) {
        if (Number(e.pk) !== Number(pokeId)) continue;
        if (e.bonus === 'dano') dano *= 1 + e.valor / 100;
        else if (e.bonus === 'defesa') defesa *= 1 - e.valor / 100;
        else if (e.bonus === 'spawn') spawn += e.valor;
      }
      return { dano, defesa, spawn: Math.min(5, spawn) };
    }
    const MAX_MOBS_ONDA = 16;
    const PAUSA_ONDA_S = 2.6;

    const danoBase = (nivel, power, atk, def) => ((2 * nivel / 5 + 2) * power * atk / Math.max(1, def)) / 50 + 2;
    const statSel = (base, nivel, iv) => (base + 2 * iv) * nivel / 100;

    function dpsContra(ctx, s, nivel, ivDef, fSel) {
      const def = statSel(s.baseDef, nivel, ivDef) * fSel;
      const sdef = statSel(s.baseSpDef, nivel, ivDef) * fSel;
      const t1 = s.type1;
      const t2 = s.type2;
      const eInv = ctx.efAmp(ctx.tipos[0], t1, t2) || ctx.efAmp(ctx.tipos[1] || ctx.tipos[0], t1, t2);
      const dInv = danoBase(ctx.pk.level, 30, ctx.st.atk, def) * 1.5 * eInv * ALEATORIO_MEDIO;
      let dps = dInv / ctx.T_INV;
      let melhor = { nome: 'Investida', d: dInv, cat: 'PHYSICAL' };
      let tmD = 0;
      for (const g of ctx.golpes) {
        const esp = g.category === 'SPECIAL';
        const d =
          danoBase(ctx.pk.level, g.power, esp ? ctx.st.spAtk : ctx.st.atk, esp ? sdef : def) *
          (ctx.tipos.includes(g.type) ? 1.5 : 1) *
          ctx.efAmp(g.type, t1, t2) *
          ALEATORIO_MEDIO;
        // Z-Move (TM): 1 golpe enorme a cada ~60 s; não entra na média de dano: é tratado no tempo de abate (avaliar)
        if (g.tmElemental) {
          tmD = Math.max(tmD, d);
          continue;
        }
        if (d <= dInv) continue; // o pokemon prefere a Investida a um golpe pior
        dps += d / g.cd - (dInv / ctx.T_INV) * (ctx.T_INT / g.cd);
        if (d > melhor.d) melhor = { nome: g.name, d, cat: g.category };
      }
      return { dps: Math.max(dps, 0.001), melhor: melhor.nome, melhorCat: melhor.cat, mult: Math.max(eInv, 0), tmD };
    }

    // ── Shiny: o brilho é sorteado a cada arremesso (1 em 24.000; ×2 com Shiny Boost), uma bola por selvagem
    // derrubado, e o shiny que escapa vai embora. Por abate: chance shiny × chance da bola (a mesma conta da
    // coluna "Capturar shiny" da Pokedex). Chance da bola = base × eficiência ÷ fator da espécie.
    let CHAVES_CAP = null;
    function chanceDeCaptura(W, s, catchRate) {
      const c = W.captura || { base: 0.0075, piso: 0.003, teto: 0.1, raridadeDiv: 17 };
      if (catchRate >= 255) return 1;
      const preco = s.priceNpc > 0 ? s.priceNpc : Number(c.precoSemPreco) || 6.5e9;
      const cap = CAT.mods.cap;
      let fator;
      if (cap?.fatorDeCaptura) {
        if (!CHAVES_CAP || CHAVES_CAP.h !== W.hunts) CHAVES_CAP = { h: W.hunts, c: cap.chavesEmHunt(W.hunts) };
        fator = cap.fatorDeCaptura({
          tetoCaptura: CAT.tetos?.get(s.pokeId) ?? s.tetoCaptura,
          peloDegrau: cap.capturaPeloDegrau(s.pokeId, CHAVES_CAP.c),
          preco,
          raridadeDiv: c.raridadeDiv ?? 17,
          porDegrau: c.porDegrau ?? cap.FATOR_CAPTURA_DO_DEGRAU,
        });
      } else fator = 1 + (Math.log10(Math.max(100, preco)) - 1) ** 3 / (c.raridadeDiv ?? 17);
      return Math.max(Number(c.piso) || 0, Math.min(Number(c.teto) || 1, c.base * (catchRate / fator) * 1.4));
    }
    function infoShiny(W, E) {
      const base = Number(W.chanceShiny) || 0;
      if (!(base > 0)) return null;
      // Boosts: Loja (Shiny ×2, Capture ×2) e pontos de canal da Kick/Twitch (+15% cada), todos multiplicam
      const agora = Date.now();
      const tb = (k) => Number((W.tiposBoost || []).find((b) => b.chave === k)?.mult) || 2;
      const fontes = [];
      const add = (nome, tipo, mult, ate) => fontes.push({ nome, tipo, mult, ate: Number(ate) || 0 });
      add('Shiny Boost', 'shiny', tb('shiny'), E.loja?.boosts?.shiny);
      add('Capture Boost', 'captura', tb('captura'), E.loja?.boosts?.captura);
      for (const [nome, o] of [['Kick', E.kick], ['Twitch', E.twitch]]) {
        if (!o?.vinculado && !o?.bonus) continue;
        const m = 1 + (Number(o.pct) || 15) / 100;
        add(`${nome} shiny`, 'shiny', m, o.bonus?.shiny);
        add(`${nome} captura`, 'captura', m, o.bonus?.captura);
      }
      const multDe = (tipo) => fontes.filter((f) => f.tipo === tipo && f.ate > agora).reduce((m, f) => m * f.mult, 1);
      const boost = multDe('shiny');
      const boostCap = multDe('captura');
      const boostLoja = fontes[0].ate > agora ? fontes[0].mult : 1;
      const boostCapLoja = fontes[1].ate > agora ? fontes[1].mult : 1;
      const a = E.automation || {};
      const temBola = (b) => (Number(E.balls?.[b.id]) || 0) > 0;
      const melhorDe = (l) => l.sort((x, y) => (Number(y.catchRate) || 0) - (Number(x.catchRate) || 0))[0] || null;
      // auto-ball (VIP) ligado e com bola marcada: usa a melhor marcada; senão, a melhor da mochila (arremesso na mão)
      const vip = Date.now() < (Number(E.loja?.vipAte) || 0) || !!E.loja?.vip;
      const autoLigado = vip && !!(a.autoBallSemParar || a.autoBallAteCapturar || a.autoBall);
      const marcada = melhorDe((W.catalogoBolas || []).filter((b) => (a.ballIds || []).includes(b.id) && temBola(b)));
      const auto = autoLigado && !!marcada;
      const bola = auto ? marcada : melhorDe((W.catalogoBolas || []).filter(temBola));
      const looks = W.shinyLooks || {};
      const isOut = CAT.mods.outl?.isOutlandPokeId;
      const memo = new Map();
      return {
        base,
        boost,
        boostCap,
        boostLoja,
        boostCapLoja,
        fontes,
        chance: base * boost,
        bola,
        auto,
        tem(id) {
          id = Number(id);
          if (isOut?.(id)) return false;
          const dex = id <= 1025 || looks[id] != null ? id : id % 1000;
          return looks[dex] != null;
        },
        pCap(s) {
          if (!bola) return 0;
          if (!memo.has(s.pokeId)) memo.set(s.pokeId, Math.min(1, chanceDeCaptura(W, s, Number(bola.catchRate) || 1) * boostCap));
          return memo.get(s.pokeId);
        },
      };
    }

    function avaliar(ctx, h) {
      const tot = h.especies.reduce((s, e) => s + (e.pontos || 0), 0) || 1;
      // Prey: spawn põe selvagens extras daquela espécie em cada onda (muda a mistura e dilui a pausa da onda).
      const porOnda = Math.min(MAX_MOBS_ONDA, tot);
      const efeitos = new Map(h.especies.map((se) => [se.pokeId, preyNaEspecie(ctx, se.pokeId)]));
      const extrasOnda = [...efeitos.values()].reduce((s, e) => s + e.spawn, 0);
      const pesoDe = (se) => (((se.pontos || 0) / tot) * porOnda + efeitos.get(se.pokeId).spawn) / (porOnda + extrasOnda);
      const preyAqui = [];
      for (const se of h.especies) {
        const e = efeitos.get(se.pokeId);
        if (e.dano > 1) preyAqui.push(`+${Math.round((e.dano - 1) * 100)}% dano`);
        if (e.defesa < 1) preyAqui.push(`−${Math.round((1 - e.defesa) * 100)}% dano recebido`);
        if (e.spawn) preyAqui.push(`+${e.spawn} spawn`);
      }
      let tKill = 0;
      let tKillTm = 0;
      let risco = 0;
      let melhor = '';
      let melhorCat = 'PHYSICAL';
      let mult = 0;
      let conhecidas = 0;
      for (const se of h.especies) {
        const s = CAT.esp.get(se.pokeId);
        if (!s) continue;
        conhecidas++;
        const peso = pesoDe(se);
        const pr = efeitos.get(se.pokeId);
        const L = h.nivel;
        const fSel = ctx.diaTipo && !ctx.escudo && [s.type1, s.type2].includes(ctx.diaTipo) ? 2 : 1;
        let t = 0;
        let tTm = 0;
        let r = null;
        for (const ivHp of IV_GRADE) {
          const hp = Math.round(statSel(s.baseHp, L, ivHp) * fSel) * 12 * ctx.multHp;
          for (const ivD of IV_GRADE) {
            r = dpsContra(ctx, s, L, ivD, fSel);
            // o 1º golpe sai na hora: o abate leva (golpes − 1) intervalos, não HP ÷ dps inteiro
            const tt = Math.max(0, hp / (r.dps * pr.dano) - ctx.T_INT);
            t += tt / (IV_GRADE.length * IV_GRADE.length);
            // abate em que o Z-Move abre a luta: o resto do HP sai no ritmo normal
            tTm += (r.tmD > 0 ? Math.min(tt, Math.max(0, (hp - r.tmD * pr.dano) / (r.dps * pr.dano))) : tt) / (IV_GRADE.length * IV_GRADE.length);
          }
        }
        tKill += t * peso;
        tKillTm += tTm * peso;
        melhor = r.melhor;
        melhorCat = r.melhorCat || melhorCat;
        mult = Math.max(mult, r.mult);
        // risco: golpe mais forte de um selvagem forte (IV 28, aleatório no máximo) no seu pokemon
        for (const g of s.attacks || []) {
          if (!(Number(g.power) > 0)) continue;
          const esp = g.category === 'SPECIAL';
          const a = statSel(esp ? s.baseSpAtk : s.baseAtk, L, 28) * fSel;
          const d =
            danoBase(L, g.power, a, esp ? ctx.st.spDef : ctx.st.def) *
            ([s.type1, s.type2].includes(g.type) ? 1.5 : 1) *
            ctx.efAmp(g.type, ctx.tipos[0], ctx.tipos[1]) *
            ctx.multDano *
            pr.defesa;
          risco = Math.max(risco, d / ctx.st.hp);
        }
      }
      if (!conhecidas) return null;
      // disco AoE: cada golpe acerta vários selvagens juntos (estimativa de AOE_ALVOS por golpe)
      if (ctx.aoe) {
        tKill /= Math.min(AOE_ALVOS, porOnda);
        tKillTm /= Math.min(AOE_ALVOS, porOnda);
      }
      // tempo entre um abate e o próximo (andar até o selvagem, nova onda): calibrado em abates/h medidos no jogo
      // (v2.11: Onix 975, Rhydon 711, Ancient Pupitar 543 abates/h com o mesmo pokémon)
      const diluicao = extrasOnda ? PAUSA_ONDA_S / porOnda - PAUSA_ONDA_S / (porOnda + extrasOnda) : 0;
      // Z-Move: sai 1 vez a cada cooldown; a fração dos abates que começa com ele fica mais curta
      const gTm = ctx.golpes.find((g) => g.tmElemental);
      if (gTm && gTm.cd > 0 && tKillTm < tKill) {
        const ciclo = tKill + 2.07 + 1.6 * Math.exp(-tKill / 2.5) - diluicao;
        tKill -= Math.min(1, ciclo / gTm.cd) * (tKill - tKillTm);
      }
      const extra = 2.07 + 1.6 * Math.exp(-tKill / 2.5) - diluicao;
      const kph = 3600 / (tKill + extra);
      const { rec } = CAT.mods;
      let xpK = 0;
      let ouroK = 0;
      for (const se of h.especies) {
        const s = CAT.esp.get(se.pokeId);
        const peso = pesoDe(se);
        xpK += rec.xpPorDerrota(h, h.nivel, s) * peso;
        ouroK += rec.ouroPorDerrotaHunt(h, h.nivel, s, ctx.bonusLoot) * peso;
      }
      let shK = 0;
      let shEnc = 0;
      const shEsp = [];
      if (ctx.shiny) {
        for (const se of h.especies) {
          const s = CAT.esp.get(se.pokeId);
          if (!s || !ctx.shiny.tem(se.pokeId)) continue;
          const pS = ctx.shiny.chance * pesoDe(se);
          shEnc += pS;
          const pc = pS * ctx.shiny.pCap(s);
          shK += pc;
          shEsp.push({ sp: Number(se.pokeId), k: pc });
        }
      }
      return {
        slug: h.slug,
        nome: h.nome,
        area: h.area,
        nivel: h.nivel,
        tKill,
        kph,
        xph: xpK * ctx.bonusTr * kph,
        xphPk: xpK * ctx.bonusPk * kph,
        ouroh: ouroK * kph,
        risco,
        melhor,
        melhorCat,
        mult,
        prey: preyAqui,
        shinyh: shK * kph,
        shinyEnc: shEnc * kph,
        shinyEsp: shEsp.map((x) => ({ sp: x.sp, h: x.k * kph })),
      };
    }

    function abatesMedidos(slug, pkId = null, minAbates = 8, minSeg = 120) {
      const agora = Date.now();
      const lista = D.abates.filter((a) => a.slug === slug && (pkId == null || a.pkId === pkId) && agora - a.ts < 20 * 60_000);
      if (lista.length < minAbates) return null;
      const span = (lista.at(-1).ts - lista[0].ts) / 1000;
      if (span < minSeg) return null;
      return { kph: ((lista.length - 1) / span) * 3600, abates: lista.length, min: Math.round(span / 60) };
    }

    // ── Abates/h medidos por hunt (ficam salvos) ──
    // Onde você já caçou com este pokémon, o ranking usa o ritmo real em vez da estimativa.
    // Guarda a razão medido ÷ modelo, então continua valendo quando o pokémon sobe de nível.
    let MEDIDAS = lerPref('medidasHunt', {}) || {};
    const MEDIDA_VALIDADE_MS = 14 * 86_400_000;
    function medidaDe(slug, pkId) {
      const m = MEDIDAS[slug];
      return m && m.pkId === pkId && Date.now() - m.em < MEDIDA_VALIDADE_MS ? m : null;
    }
    function aplicarMedida(r, pkId) {
      const m = medidaDe(r.slug, pkId);
      const base = { ...r, kphModelo: r.kph };
      if (!m) return base;
      const f = m.fator;
      return { ...base, kph: r.kph * f, xph: r.xph * f, xphPk: r.xphPk * f, ouroh: r.ouroh * f, shinyh: (r.shinyh || 0) * f, shinyEnc: (r.shinyEnc || 0) * f, shinyEsp: (r.shinyEsp || []).map((x) => ({ ...x, h: x.h * f })), medida: m };
    }
    let ultimaMedida = 0;
    function registrarMedida() {
      ultimaMedida = Date.now();
      const E = D.estado;
      const slug = E?.huntSlug;
      const pk = (E?.pokemons || []).find((p) => p.id === E.activeId);
      if (!slug || !pk) return;
      // precisa de pelo menos 30 abates em 5 min ou mais, na mesma hunt e com o mesmo pokémon
      const med = abatesMedidos(slug, pk.id, 30, 300);
      if (!med) return;
      const r = (ranking() || []).find((x) => x.slug === slug);
      if (!(r?.kphModelo > 0)) return;
      MEDIDAS[slug] = {
        pkId: pk.id,
        pkNivel: pk.level,
        fator: Math.max(0.5, Math.min(1.6, med.kph / r.kphModelo)),
        kph: Math.round(med.kph),
        abates: med.abates,
        min: med.min,
        em: Date.now(),
      };
      // mantém só as 300 medidas mais recentes
      const chaves = Object.keys(MEDIDAS).sort((a, b) => MEDIDAS[b].em - MEDIDAS[a].em);
      for (const k of chaves.slice(300)) delete MEDIDAS[k];
      salvarPref('medidasHunt', MEDIDAS);
      CACHE_RANK = null;
    }

    function ranking() {
      if (CACHE_RANK && Date.now() - CACHE_RANK.em < 20_000 && CACHE_RANK.criterio === CONFIG.criterio) return CACHE_RANK.lista;
      const ctx = contexto();
      if (!ctx) return null;
      const nivelTr = ctx.E.level || 1;
      const lista = (ctx.W.hunts || [])
        .filter((h) => h.nivel <= nivelTr && h.especies?.length)
        .map((h) => avaliar(ctx, h))
        .filter(Boolean)
        .map((r) => aplicarMedida(r, ctx.pk.id));
      const chave = CONFIG.criterio === 'ouro' ? 'ouroh' : 'xph';
      lista.sort((a, b) => b[chave] - a[chave]);
      CACHE_RANK = { em: Date.now(), criterio: CONFIG.criterio, lista, ctx };
      return lista;
    }

    // ───────────── 3c. Mercado: vale comprar? ─────────────
    // Soma de IV → IVs por stat (mesma regra do jogo, shared/nota-pokemon.mjs → ivsDeSoma).
    function ivsDeSoma(soma) {
      const CH = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'];
      const s = Math.max(6, Math.min(192, Math.round(Number(soma) || 6)));
      const med = Math.floor(s / 6);
      const ivs = Object.fromEntries(CH.map((k) => [k, med]));
      for (let i = 0; i < s - med * 6; i++) ivs[CH[i % 6]]++;
      return ivs;
    }
    // Monta um pokémon (anúncio ou o seu) com os stats pela fórmula do jogo (shared/ginasios.mjs → statsNoNivel).
    function pkPelaFormula(f) {
      const gin = CAT?.mods?.gin;
      const esp = CAT?.esp.get(Number(f?.speciesId));
      if (!gin?.statsNoNivel || !esp) return null;
      const ivTot = Number(f.iv ?? f.ivTotal);
      const ivs = f.ivs || (Number.isFinite(ivTot) && ivTot > 0 ? ivsDeSoma(ivTot) : null);
      if (!ivs) return null;
      const base = {
        speciesId: esp.pokeId,
        level: Math.max(1, Number(f.level) || 1),
        quality: Number(f.quality ?? f.qualidade) || 1,
        potencia: Number(f.potencia) || 1,
        shiny: !!f.shiny,
        ivs,
        refino: f.refino ?? null,
      };
      let stats = null;
      try {
        stats = gin.statsNoNivel(base, esp, base.level);
      } catch {}
      if (!stats) return null;
      return {
        ...base,
        id: f.id ?? 'anuncio',
        nome: esp.name || f.nome || `#${esp.pokeId}`,
        ivTotal: Object.values(ivs).reduce((s, v) => s + (Number(v) || 0), 0),
        stats,
        maxHp: Math.max(24, Math.round(stats.hp * 12)),
        tipos: f.tipos?.length ? f.tipos : [esp.type1, esp.type2].filter(Boolean),
      };
    }
    // Melhor hunt liberada para um contexto (respeita o risco máximo e o foco XP/Ouro).
    function melhorHuntDo(ctx) {
      const nivelTr = ctx.E.level || 1;
      const chave = CONFIG.criterio === 'ouro' ? 'ouroh' : 'xph';
      let melhor = null;
      for (const h of ctx.W.hunts || []) {
        if (h.nivel > nivelTr || !h.especies?.length) continue;
        const r = avaliar(ctx, h);
        if (!r || r.risco * 100 > CONFIG.riscoMaxPct) continue;
        if (!melhor || r[chave] > melhor[chave]) melhor = r;
      }
      return melhor;
    }
    // O seu pokémon ativo medido com a mesma régua (fórmula) dos anúncios.
    let CACHE_BASE = null;
    function baseDoMercado() {
      const E = D.estado;
      const atual = (E?.pokemons || []).find((p) => p.id === E.activeId);
      if (!atual || !CAT) return null;
      const chave = `${atual.id}:${atual.level}:${E.level}:${CONFIG.criterio}`;
      if (CACHE_BASE?.chave === chave && Date.now() - CACHE_BASE.em < 60_000) return CACHE_BASE.r;
      const pkF = pkPelaFormula(atual);
      const ctx = contexto(pkF || undefined);
      const melhor = ctx ? melhorHuntDo(ctx) : null;
      const r = melhor ? { pk: pkF || ctx.pk, nome: atual.nome || pkF?.nome, level: atual.level, melhor, formula: !!pkF } : null;
      CACHE_BASE = { chave, em: Date.now(), r };
      return r;
    }
    const CACHE_ANUNCIO = new Map();
    function avaliarAnuncio(a, base) {
      const E = D.estado;
      const chave = `${a.id}:${a.preco}:${CONFIG.criterio}:${E.level}:${base.pk.id}:${base.level}`;
      const c = CACHE_ANUNCIO.get(a.id);
      if (c?.chave === chave) return c.r;
      const pk = pkPelaFormula(a.ficha);
      let r = null;
      if (pk) {
        const ctx = contexto(pk);
        const melhor = ctx ? melhorHuntDo(ctx) : null;
        if (melhor) {
          const dXp = melhor.xph - base.melhor.xph;
          const dOuro = melhor.ouroh - base.melhor.ouroh;
          r = {
            a,
            pk,
            melhor,
            usavel: pk.level <= (Number(E.level) || 0) + 5,
            dXp,
            dOuro,
            paga: a.moeda === 'gold' && dOuro > 0 ? a.preco / dOuro : null,
          };
        }
      }
      CACHE_ANUNCIO.set(a.id, { chave, r });
      return r;
    }

    // ───────────── 3d. Decisão de compra: espera para juntar + os dois pokémon subindo de nível ─────────────
    // Simula hora a hora dois cenários até o horizonte:
    //  A) fica com o seu pokémon (ele ganha XP e fica mais forte);
    //  B) continua com o seu até juntar o ouro, compra, e daí caça com o novo (que também sobe de nível).
    // Ganho = ouro de B (já descontado o preço) − ouro de A. Pokémon usa a mesma curva de XP do treinador.
    const nivelDoXpTotal = (xp, de = 1) => {
      let L = Math.max(1, Math.floor(de));
      while (L < 9999 && xpTotalDoNivel(L + 1) <= xp) L++;
      return L;
    };
    let HUNTS_POR_SLUG = null;
    const huntPorSlug = (slug) => {
      const hs = D.welcome?.hunts || [];
      if (HUNTS_POR_SLUG?.hs !== hs) HUNTS_POR_SLUG = { hs, m: new Map(hs.map((h) => [h.slug, h])) };
      return HUNTS_POR_SLUG.m.get(slug);
    };
    // Melhores hunts para um contexto, no foco escolhido (é a hunt em que você vai caçar de verdade).
    function topHuntsDo(ctx, hunts, n = 8) {
      const chave = CONFIG.criterio === 'ouro' ? 'ouroh' : 'xph';
      const nivelTr = ctx.E.level || 1;
      const out = [];
      for (const h of hunts || ctx.W.hunts || []) {
        if (h.nivel > nivelTr || !h.especies?.length) continue;
        const r = avaliar(ctx, h);
        if (!r || r.risco * 100 > CONFIG.riscoMaxPct) continue;
        out.push(r);
      }
      return out.sort((a, b) => b[chave] - a[chave]).slice(0, n);
    }
    function taxasNoNivel(fonte, L, hunts) {
      const pk = pkPelaFormula({ ...fonte, level: L });
      const ctx = pk && contexto(pk);
      if (!ctx) return null;
      const top = topHuntsDo(ctx, hunts);
      return top.length ? { ouroh: top[0].ouroh, xph: top[0].xph, xphPk: top[0].xphPk, hunt: top[0].nome, top } : null;
    }
    // Taxas no nível atual e no nível projetado no fim do horizonte (interpolação linear no meio).
    function curvaDe(fonte, horasJogo, cap) {
      const L0 = Math.max(1, Math.floor(Number(fonte.level) || 1));
      const r0 = taxasNoNivel(fonte, L0);
      if (!r0) return null;
      const xp0 = Math.max(xpTotalDoNivel(L0), Number(fonte.xp) || 0);
      const LH = Math.max(L0, Math.min(Math.max(cap, L0), nivelDoXpTotal(xp0 + r0.xphPk * horasJogo, L0)));
      let rH = r0;
      if (LH > L0) {
        const hs = r0.top.map((r) => huntPorSlug(r.slug)).filter(Boolean);
        rH = taxasNoNivel(fonte, LH, hs.length ? hs : undefined) || r0;
      }
      return { L0, LH, r0, rH, xp0, cap: Math.max(cap, L0) };
    }
    function taxaEm(c, L) {
      const t = c.LH > c.L0 ? Math.min(1, Math.max(0, (L - c.L0) / (c.LH - c.L0))) : 0;
      const mix = (k) => c.r0[k] + (c.rH[k] - c.r0[k]) * t;
      return { ouroh: mix('ouroh'), xph: mix('xph'), xphPk: mix('xphPk') };
    }
    // Configuração da decisão: horizonte, horas jogadas por dia e o ajuste pelo ritmo real medido.
    function cfgDecisao(base) {
      const E = D.estado;
      const dias = Math.max(1, Math.min(60, Number(lerPref('mkHorizonte', null)) || 7));
      const horasDia = Math.max(1, Math.min(24, Number(lerPref('mkHorasDia', null)) || 24));
      const rt = ritmoAtual(ranking());
      const cap = (Number(E.level) || 1) + 5;
      // Ritmo real ÷ modelo da hunt atual: gastos com poção/bola, tempo morto, erro do modelo etc. (só quando medido).
      const fator = (medido, modelo, min, max) => (medido > 0 && modelo > 0 ? Math.max(min, Math.min(max, medido / modelo)) : 1);
      const c = rt.calc;
      const k = rt.ouroMedido ? fator(rt.ouroh, c?.ouroh, 0.3, 1.5) : 1;
      const kXp = rt.xpMedido ? fator(rt.xph, c?.xph, 0.3, 2) : 1;
      // XP do pokémon: só dá para medir se ele não estiver travado no limite de nível
      const kPk = rt.pkxph > 0 && rt.pkNivel < cap ? fator(rt.pkxph, c?.xphPk, 0.2, 3) : 1;
      return {
        dias,
        horasDia,
        f: horasDia / 24,
        k,
        kXp,
        kPk,
        medOuro: rt.ouroMedido && k !== 1,
        medXp: rt.xpMedido && kXp !== 1,
        medPk: kPk !== 1,
        min: rt.min,
        ouroTem: Number(E.gold) || 0,
        cap,
      };
    }
    let CACHE_CURVA_MEU = null;
    function curvaDoMeu(base, cfg) {
      const E = D.estado;
      const atual = (E.pokemons || []).find((p) => p.id === E.activeId);
      if (!atual) return null;
      const chave = `${atual.id}:${atual.level}:${E.level}:${cfg.dias}:${cfg.horasDia}:${CONFIG.criterio}:${cfg.kPk.toFixed(2)}`;
      if (CACHE_CURVA_MEU?.chave === chave && Date.now() - CACHE_CURVA_MEU.em < 120_000) return CACHE_CURVA_MEU.c;
      const c = curvaDe(atual, cfg.dias * 24 * cfg.f * cfg.kPk, cfg.cap);
      CACHE_CURVA_MEU = { chave, em: Date.now(), c };
      return c;
    }
    const CACHE_DECISAO = new Map();
    function decidirCompra(r, base, cfg) {
      if (r.a.moeda !== 'gold') return { tipo: 'gemas' };
      if (!r.usavel) return { tipo: 'bloqueado' };
      const chave = `${r.a.id}:${r.a.preco}:${D.estado.level}:${base.level}:${cfg.dias}:${cfg.horasDia}:${cfg.k.toFixed(2)}:${cfg.kXp.toFixed(2)}:${cfg.kPk.toFixed(2)}:${CONFIG.criterio}:${Math.round(cfg.ouroTem / 1e5)}`;
      const c = CACHE_DECISAO.get(r.a.id);
      if (c?.chave === chave) return c.d;
      const H = cfg.dias * 24;
      const cMeu = curvaDoMeu(base, cfg);
      const cNovo = curvaDe(r.a.ficha, H * cfg.f * cfg.kPk, cfg.cap);
      let d = null;
      if (cMeu && cNovo) {
        const preco = r.a.preco;
        let ouroA = 0;
        let ouroB = 0;
        let xpA = 0;
        let xpB = 0;
        let xpMeu = cMeu.xp0;
        let Lmeu = cMeu.L0;
        let xpNovo = cNovo.xp0;
        let Lnovo = cNovo.L0;
        let LmeuNaCompra = null;
        let tCompra = cfg.ouroTem >= preco ? 0 : null;
        if (tCompra === 0) {
          ouroB = -preco;
          LmeuNaCompra = Lmeu;
        }
        let tPaga = null;
        for (let h = 1; h <= H; h++) {
          const ta = taxaEm(cMeu, Lmeu);
          ouroA += ta.ouroh * cfg.k * cfg.f;
          xpA += ta.xph * cfg.kXp * cfg.f;
          xpMeu += ta.xphPk * cfg.kPk * cfg.f;
          Lmeu = Math.min(cMeu.cap, nivelDoXpTotal(xpMeu, Lmeu));
          if (tCompra === null) {
            ouroB = ouroA;
            xpB = xpA;
            if (cfg.ouroTem + ouroB >= preco) {
              tCompra = h;
              ouroB -= preco;
              LmeuNaCompra = Lmeu;
            }
            continue;
          }
          const tb = taxaEm(cNovo, Lnovo);
          ouroB += tb.ouroh * cfg.k * cfg.f;
          xpB += tb.xph * cfg.kXp * cfg.f;
          xpNovo += tb.xphPk * cfg.kPk * cfg.f;
          Lnovo = Math.min(cNovo.cap, nivelDoXpTotal(xpNovo, Lnovo));
          if (tPaga === null && ouroB >= ouroA) tPaga = h;
        }
        const ganho = ouroB - ouroA;
        // Se não se pagou no horizonte, estima quanto mais precisa no ritmo do fim
        let tPagaExtra = null;
        if (tCompra !== null && tPaga === null) {
          const dif = (taxaEm(cNovo, Lnovo).ouroh - taxaEm(cMeu, Lmeu).ouroh) * cfg.k * cfg.f;
          if (dif > 0) tPagaExtra = H + -ganho / dif;
        }
        const pct = ganho / preco;
        // Foco XP: quanto XP a mais no horizonte, em "horas de XP adiantadas" no seu ritmo sem comprar.
        const xpPorHoraA = xpA / (H * cfg.f || 1);
        const horasAdiantadas = xpPorHoraA > 0 ? (xpB - xpA) / xpPorHoraA : 0;
        const pctXp = xpA > 0 ? (xpB - xpA) / xpA : 0;
        const tipo =
          tCompra === null
            ? 'sem-ouro'
            : CONFIG.criterio !== 'ouro'
              ? pctXp >= 0.1 ? 'boa' : pctXp >= 0.03 ? 'marginal' : 'nao'
              : tPaga !== null && pct >= 0.1 ? 'boa' : tPaga !== null ? 'marginal' : tPagaExtra != null && tPagaExtra <= H * 3 ? 'longe' : 'nao';
        d = {
          tipo,
          ganho,
          ganhoXp: xpB - xpA,
          pctXp,
          horasAdiantadas,
          tCompra,
          tPaga,
          tPagaExtra,
          meu: { de: cMeu.L0, naCompra: LmeuNaCompra, fim: Lmeu },
          novo: { de: cNovo.L0, fim: tCompra === null ? cNovo.L0 : Lnovo },
          huntNovo: cNovo.r0.hunt,
        };
      }
      CACHE_DECISAO.set(r.a.id, { chave, d });
      return d;
    }

    // ───────────── 3e. Meu time e conselheiro de Prey ─────────────
    // Melhor hunt de um contexto num conjunto de hunts (com as medidas salvas, no foco escolhido).
    function melhorEm(ctx, hunts) {
      const chave = CONFIG.criterio === 'ouro' ? 'ouroh' : 'xph';
      const nivelTr = ctx.E.level || 1;
      let m = null;
      for (const h of hunts) {
        if (h.nivel > nivelTr || !h.especies?.length) continue;
        const r0 = avaliar(ctx, h);
        if (!r0 || r0.risco * 100 > CONFIG.riscoMaxPct) continue;
        const r = aplicarMedida(r0, ctx.pk.id);
        if (!m || r[chave] > m[chave]) m = r;
      }
      return m;
    }
    const forcaPk = (pk) =>
      (Number(pk.level) || 1) * (1 + ([0, 0.05, 0.1, 0.25, 1][(Math.round(pk.potencia) || 1) - 1] ?? 0)) * (pk.shiny ? 3 : 1) * (Number(pk.quality) || 1) ** 0.8;

    // 🔁 Meu time: simula cada pokémon seu (os 40 mais fortes que você pode usar) em todas as hunts.
    const CACHE_TIME = new Map();
    function avaliarTime() {
      const E = D.estado;
      const W = D.welcome;
      if (!E || !W || !CAT) return null;
      const nivelTr = Number(E.level) || 1;
      const chave = CONFIG.criterio === 'ouro' ? 'ouroh' : 'xph';
      const assinatura = `${chave}:${nivelTr}:${CAT.mods.diaSaz?.chaveDoDiaSazonal?.(Date.now()) || ''}:${efeitosPrey(E).map((e) => e.pk + e.bonus + e.est).join(',')}`;
      const usaveis = (E.pokemons || []).filter((p) => p?.stats && (p.starter || (Number(p.level) || 0) <= nivelTr + 5));
      const escolhidos = usaveis.sort((a, b) => forcaPk(b) - forcaPk(a)).slice(0, 40);
      const ativo = usaveis.find((p) => p.id === E.activeId);
      if (ativo && !escolhidos.includes(ativo)) escolhidos.push(ativo);
      const hAtual = huntPorSlug(slugAtual());
      const out = [];
      for (const pk of escolhidos) {
        const k = `${pk.id}:${pk.level}:${assinatura}:${hAtual?.slug || ''}`;
        let c = CACHE_TIME.get(pk.id);
        if (!c || c.k !== k || Date.now() - c.em > 300_000) {
          const ctx = contexto(pk);
          const melhor = ctx ? melhorEm(ctx, W.hunts || []) : null;
          const aqui = ctx && hAtual ? melhorEm(ctx, [hAtual]) : null;
          c = { k, em: Date.now(), r: melhor ? { pk, melhor, aqui } : null };
          CACHE_TIME.set(pk.id, c);
        }
        if (c.r) out.push(c.r);
      }
      out.sort((a, b) => b.melhor[chave] - a.melhor[chave]);
      return { lista: out, chave, ativoId: E.activeId, hAtual, total: usaveis.length };
    }

    // ★ Conselheiro de Prey: qual das 9 espécies escolher e se vale roletar de novo (pelo resto do dia).
    function analisarPrey() {
      const E = D.estado;
      const W = D.welcome;
      const P = CAT?.mods?.prey;
      const diaSaz = CAT?.mods?.diaSaz;
      if (!E || !W || !P?.preyDoMomento || !diaSaz?.fimDoDiaSazonal) return null;
      const ctx0 = contexto();
      if (!ctx0) return null;
      const agora = Date.now();
      const chave = CONFIG.criterio === 'ouro' ? 'ouroh' : 'xph';
      const hoje = P.preyDoMomento(E.automation, agora);
      const liberadas = P.cartelasLiberadas(E.automation);
      const fim = diaSaz.fimDoDiaSazonal(agora);
      const horasRest = Math.max(0, (fim - agora) / 3_600_000);
      const hunts = W.hunts || [];
      const comEspecie = (id) => hunts.filter((h) => h.especies?.some((e) => Number(e.pokeId) === Number(id)));
      const efeitosAtuais = ctx0.prey || [];
      const cartelas = hoje.cartelas.slice(0, P.PREY_CARTELAS ?? 2).map((c, i) => {
        if (i >= liberadas) return { i, travada: true };
        if (!c?.lista?.length || !c.bonus) return { i, vazia: true };
        // referência: o melhor sem esta cartela
        const base = efeitosAtuais.filter((e) => e.cartela !== i);
        const B0 = melhorEm({ ...ctx0, prey: base }, hunts);
        const v0 = B0?.[chave] || 0;
        const memo = new Map();
        // ganho por hora (no foco) de ter esta cartela com (espécie, bônus, estrelas)
        const ganhoDe = (pk, bonus, est) => {
          const k = `${pk}:${bonus}:${est}`;
          if (memo.has(k)) return memo.get(k);
          const ef = [...base, { cartela: i, pk, bonus, est, valor: P.valorDoPrey(bonus, est) }];
          const m = bonus === 'captura' ? null : melhorEm({ ...ctx0, prey: ef }, comEspecie(pk));
          const res = m && m[chave] > v0 ? { g: m[chave] - v0, hunt: m.nome } : { g: 0, hunt: null };
          memo.set(k, res);
          return res;
        };
        const candidatos = c.pk != null ? [c.pk] : c.lista;
        const melhorDe = (bonus, est) => Math.max(0, ...candidatos.map((pk) => ganhoDe(pk, bonus, est).g));
        const opcoes = c.lista
          .map((pk) => ({ pk, nome: CAT.esp.get(Number(pk))?.name || `#${pk}`, ...ganhoDe(pk, c.bonus, c.est), escolhida: c.pk === pk }))
          .sort((a, b) => b.g - a.g);
        const gAtual = melhorDe(c.bonus, c.est);
        const chances = (P.PREY_CHANCE_ESTRELAS_MIL || [550, 300, 100, 45, 5]).map((x) => x / 1000);
        const evEstrelas = chances.reduce((s, p, k) => s + p * melhorDe(c.bonus, k + 1), 0);
        const bonusTodos = P.PREY_BONUS || ['dano', 'defesa', 'captura', 'spawn'];
        const evBonus = bonusTodos.reduce((s, b) => s + melhorDe(b, c.est), 0) / bonusTodos.length;
        const n = c.n || [0, 0, 0];
        const roleta = (nome, idx, ev) => {
          const custo = P.custoDaRoletada(n[idx]);
          const ganhoTotal = (ev - gAtual) * horasRest;
          return { nome, custo, ev, delta: ev - gAtual, ganhoTotal, vale: chave === 'ouroh' ? ganhoTotal > custo : ev > gAtual };
        };
        return {
          i,
          bonus: c.bonus,
          est: c.est,
          pk: c.pk,
          v0,
          huntBase: B0?.nome,
          // espécies da sua melhor hunt: são as que mais renderiam se aparecessem na roleta
          alvos: (huntPorSlug(B0?.slug)?.especies || []).map((e) => CAT.esp.get(Number(e.pokeId))?.name).filter(Boolean),
          opcoes,
          gAtual,
          roletas: [
            roleta('estrelas', 2, evEstrelas),
            roleta('bônus', 1, evBonus),
            { nome: 'pokémon', custo: P.custoDaRoletada(n[0]), imprevisivel: true },
          ],
        };
      });
      return { cartelas, chave, horasRest, fim, cartela2Diamantes: P.PREY_CARTELA2_DIAMANTES };
    }

    // ───────────── 3h. 🔧 Upgrades: o que deixa o pokémon ativo mais forte (Mega, Z-Move, AoE, refino) ─────────────
    const AOE_ALVOS = 3; // estimativa: selvagens atingidos por golpe com o disco AoE (área 11×11)
    const Z_POWER = 2800;
    const Z_CD_S = 60;
    const REFINO_BASE = 500; // custo total de +N num stat = 500 × N³ pedras (shared/refino-stats.mjs)
    // pedra de cada tipo (o pokemon do tipo larga a pedra: 0,2% a 0,5% por abate; também se compra no Mercado)
    const STONE_TIPO = {
      WATER: 'Water Stone', FIRE: 'Fire Stone', GRASS: 'Leaf Stone', ELECTRIC: 'Thunder Stone', ICE: 'Ice Stone',
    };
    const NOME_TIPO = {
      WATER: 'Água', FIRE: 'Fogo', GRASS: 'Planta', ELECTRIC: 'Elétrico', ICE: 'Gelo', FIGHTING: 'Lutador', POISON: 'Veneno',
      GROUND: 'Terra', FLYING: 'Voador', PSYCHIC: 'Psíquico', BUG: 'Inseto', ROCK: 'Pedra', GHOST: 'Fantasma', DRAGON: 'Dragão',
      DARK: 'Sombrio', STEEL: 'Aço', FAIRY: 'Fada', NORMAL: 'Normal',
    };
    // Recalcula os stats do pokémon com outra espécie (mega) ou outro refino, pela fórmula do jogo,
    // mantendo a proporção sobre os stats que o jogo mandou (assim não perde nada que o jogo já soma).
    function pkComStats(pk, espNova, refinoNovo) {
      const g = CAT.mods.gin;
      const esp = CAT.esp.get(pk.speciesId);
      if (!g?.statsNoNivel || !esp || !pk.ivs) return null;
      const s0 = g.statsNoNivel(pk, esp, pk.level);
      const s1 = g.statsNoNivel({ ...pk, refino: refinoNovo ?? pk.refino }, espNova || esp, pk.level);
      if (!s0 || !s1) return null;
      const st = {};
      for (const k of ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed']) st[k] = (Number(pk.stats[k]) || 0) * (s1[k] / Math.max(1, s0[k]));
      return { ...pk, stats: st, maxHp: pk.maxHp ? pk.maxHp * (s1.hp / Math.max(1, s0.hp)) : undefined };
    }
    function megasDe(pk) {
      if (Number(pk.speciesId) >= 3000) return [];
      const dex = Number(pk.speciesId);
      return [...CAT.esp.values()].filter((e) => Number(e.pokeId) >= 3000 && Number(e.pokeId) < 5000 && Number(e.pokeId) % 1000 === dex && /^Mega /.test(e.name || ''));
    }
    // O que você tem na mochila para cada upgrade (ids e custos vêm do próprio jogo: welcome.mega, welcome.tmResearcher,
    // welcome.pedrasEvolucao). Fragmentos de Mega e peças de Z-Move/AoE são genéricos: viram a pedra/disco que você escolher.
    const BOSS_TOKEN_ID = 70000;
    function recursosUpgrade(pk, tipos) {
      const W = D.welcome || {};
      const it = D.estado?.items || {};
      const q = (id) => (id == null ? 0 : Math.max(0, Math.floor(Number(it[id]) || 0)));
      const mg = W.mega || {};
      const tm = W.tmResearcher || {};
      const shiny = !!pk.shiny;
      const pedrasMega = (mg.pedras || []).filter((x) => Number(x.dex) === Number(pk.speciesId) && (!shiny || x.itemShinyId != null));
      const pe = W.pedrasEvolucao || {};
      const pedrasRef = [...new Set(tipos.map((t) => pe[t]?.itemId ?? pe.NORMAL?.itemId).filter((x) => x != null))];
      return {
        mega: {
          frag: q(shiny ? mg.fragmentoShinyId : mg.fragmentoId),
          custo: Number(shiny ? mg.custoShiny : mg.custo) || 10,
          shiny,
          pedras: pedrasMega.map((x) => ({ megaPokeId: Number(x.megaPokeId), nome: x.nome, pedra: x.pedra, tem: q(shiny ? x.itemShinyId : x.itemId) })),
        },
        z: { pecas: q(tm.pieceElemental), custo: Number(tm.custoElemental) || 10, discos: Object.fromEntries((tm.discos || []).map((d) => [d.tipo, q(d.itemId)])) },
        aoe: { pecas: q(tm.pieceAoe), custo: Number(tm.custoAoe) || 10, disco: q(tm.diskAoe) },
        pedras: pedrasRef.reduce((a, id) => a + q(id), 0),
        nomePedras: [...new Set(tipos.map((t) => pe[t]?.nome).filter(Boolean))].join(' ou ') || 'pedras do tipo',
        tokens: q(BOSS_TOKEN_ID),
        temDados: !!(W.mega || W.tmResearcher),
        ouro: Number(D.estado?.gold) || 0,
        preco: {
          mega: Number(PRECO_ITEM[shiny ? mg.fragmentoShinyId : mg.fragmentoId]) || 0,
          z: Number(PRECO_ITEM[tm.pieceElemental]) || 0,
          aoe: Number(PRECO_ITEM[tm.pieceAoe]) || 0,
          pedra: Math.min(...pedrasRef.map((id) => Number(PRECO_ITEM[id]) || Infinity)),
          token: Number(PRECO_ITEM[BOSS_TOKEN_ID]) || 0,
          pedraMega: Object.fromEntries(pedrasMega.map((x) => [x.megaPokeId, Number(PRECO_ITEM[shiny ? x.itemShinyId : x.itemId]) || 0])),
          discoAoe: Number(PRECO_ITEM[tm.diskAoe]) || 0,
          discos: Object.fromEntries((tm.discos || []).map((d) => [d.tipo, Number(PRECO_ITEM[d.itemId]) || 0])),
        },
      };
    }
    // ✅ dá agora / ❌ falta: para uma linha de upgrade
    function statusUpgrade(l, rec) {
      if (!rec.temDados) return { pode: null, txt: 'sem dados da mochila' };
      const st = statusUpgrade0(l, rec);
      if (st.pode !== false) return st;
      // quanto custa comprar o que falta no Mercado (o mais barato entre peças/fragmentos e o item pronto)
      const pr = rec.preco || {};
      const ops = [];
      if (l.grupo === 'mega') {
        if (pr.mega) ops.push(pr.mega * (rec.mega.custo - rec.mega.frag));
        if (pr.pedraMega?.[l.megaId]) ops.push(pr.pedraMega[l.megaId]);
      } else if (l.grupo === 'z') {
        if (pr.z) ops.push(pr.z * (rec.z.custo - rec.z.pecas));
        if (pr.discos?.[l.zTipo]) ops.push(pr.discos[l.zTipo]);
      } else if (l.grupo === 'aoe') {
        if (pr.aoe) ops.push(pr.aoe * (rec.aoe.custo - rec.aoe.pecas));
        if (pr.discoAoe) ops.push(pr.discoAoe);
      } else if (l.grupo === 'refino' && Number.isFinite(pr.pedra)) ops.push(pr.pedra * Math.max(0, l.custo - rec.pedras));
      if (!ops.length) return st;
      const custo = Math.min(...ops);
      st.custoOuro = custo;
      st.txt += ` · no Mercado: ~${fmt(custo)} de ouro${rec.ouro >= custo ? ' — ✅ seu ouro dá' : ` (você tem ${fmt(rec.ouro)})`}`;
      if (rec.ouro >= custo) st.compravel = true;
      return st;
    }
    function statusUpgrade0(l, rec) {
      if (l.grupo === 'mega') {
        const pd = rec.mega.pedras.find((x) => x.megaPokeId === l.megaId) || rec.mega.pedras[0];
        if (pd?.tem) return { pode: true, txt: `✅ você já tem a ${pd.pedra}: é só megaevoluir` };
        if (rec.mega.frag >= rec.mega.custo) return { pode: true, txt: `✅ dá para fabricar a ${pd?.pedra || 'pedra'} (${rec.mega.frag}/${rec.mega.custo} fragmentos)` };
        return { pode: false, txt: `❌ faltam ${rec.mega.custo - rec.mega.frag} fragmentos de Mega${rec.mega.shiny ? ' Shiny' : ''} Stone (${rec.mega.frag}/${rec.mega.custo})` };
      }
      if (l.grupo === 'z') {
        if (rec.z.discos[l.zTipo]) return { pode: true, txt: '✅ você já tem o disco: é só aplicar' };
        if (rec.z.pecas >= rec.z.custo) return { pode: true, txt: `✅ dá para fabricar (${rec.z.pecas}/${rec.z.custo} peças)` };
        return { pode: false, txt: `❌ faltam ${rec.z.custo - rec.z.pecas} peças de Z-Move (${rec.z.pecas}/${rec.z.custo})` };
      }
      if (l.grupo === 'aoe') {
        if (rec.aoe.disco) return { pode: true, txt: '✅ você já tem o disco AoE: é só aplicar' };
        if (rec.aoe.pecas >= rec.aoe.custo) return { pode: true, txt: `✅ dá para fabricar (${rec.aoe.pecas}/${rec.aoe.custo} peças)` };
        return { pode: false, txt: `❌ faltam ${rec.aoe.custo - rec.aoe.pecas} peças de AoE (${rec.aoe.pecas}/${rec.aoe.custo})` };
      }
      if (l.grupo === 'refino') {
        if (rec.pedras >= l.custo) return { pode: true, txt: `✅ você tem ${fmt(rec.pedras)} ${rec.nomePedras}` };
        return { pode: false, txt: `❌ tem ${fmt(rec.pedras)} de ${fmt(l.custo)} ${rec.nomePedras}` };
      }
      return { pode: null, txt: '' };
    }
    const CACHE_UPG = { k: '', em: 0, r: null };
    function simularUpgrades() {
      const E = D.estado;
      const W = D.welcome;
      if (!E || !W || !CAT) return null;
      const pk = (E.pokemons || []).find((p) => p.id === E.activeId);
      if (!pk?.stats) return null;
      const chave = CONFIG.criterio === 'ouro' ? 'ouroh' : 'xph';
      const k = `${pk.id}:${pk.level}:${chave}:${E.level}:${JSON.stringify(pk.refino || {})}:${pk.tmElemental || ''}:${pk.tmAoe ? 1 : 0}:${pk.speciesId}`;
      if (CACHE_UPG.k === k && Date.now() - CACHE_UPG.em < 300_000) return comRecursos(CACHE_UPG.r);
      const hunts = W.hunts || [];
      const esp = CAT.esp.get(pk.speciesId);
      const tipos = pk.tipos || [esp?.type1, esp?.type2].filter(Boolean);
      const rodar = (p) => {
        const ctx = p && contexto(p);
        return ctx ? melhorEm(ctx, hunts) : null;
      };
      const atual = rodar(pk);
      if (!atual) return null;
      const linhas = [];
      const add = (grupo, rot, p, como, extra = {}) => {
        const r = rodar(p);
        if (r) linhas.push({ grupo, rot, r, ganho: r[chave] / Math.max(1, atual[chave]) - 1, como, ...extra });
        return r;
      };
      const nomeEsp = esp?.name || pk.nome || 'pokémon';
      // Mega
      let pkMegaMelhor = null;
      let megaMelhor = null;
      for (const m of megasDe(pk)) {
        const pm = pkComStats(pk, m);
        if (!pm) continue;
        const p2 = { ...pm, speciesId: m.pokeId, tipos: [m.type1, m.type2].filter(Boolean) };
        const r = add('mega', m.name, p2, `${pk.shiny ? 'Mega Shiny Stone' : 'Mega Stone'} da espécie: junte os fragmentos nos bosses e fabrique no Professor Carvalho → Mega`, { tiposNovos: p2.tipos, megaId: Number(m.pokeId) });
        if (r && (!megaMelhor || r[chave] > megaMelhor[chave])) {
          megaMelhor = r;
          pkMegaMelhor = p2;
        }
      }
      // Z-Move (um por pokémon, do tipo dele; especial ou físico)
      let pkZ = null;
      if (!pk.tmElemental) {
        let best = null;
        for (const t of tipos) {
          for (const fisico of [false, true]) {
            const p2 = { ...pk, tmElemental: t, tmFisico: fisico };
            const r = rodar(p2);
            if (r && (!best || r[chave] > best.r[chave])) best = { r, p2, t, fisico };
          }
        }
        if (best) {
          pkZ = best.p2;
          linhas.push({
            grupo: 'z',
            zTipo: best.t,
            rot: `Z-Move ${NOME_TIPO[best.t] || best.t} (${best.fisico ? 'físico' : 'especial'})`,
            r: best.r,
            ganho: best.r[chave] / Math.max(1, atual[chave]) - 1,
            como: `Peças de Z-Move (bosses) → Professor Carvalho → Z-Move → Craftar (escolha ${NOME_TIPO[best.t] || best.t}) → Aplicar${best.fisico ? ' e marque físico' : ''}`,
          });
        }
      }
      // AoE
      if (!pk.tmAoe) add('aoe', 'Disco AoE (golpes em área)', { ...pk, tmAoe: true }, 'Peças de AoE (bosses) → Professor Carvalho → AoE → Craftar → Aplicar', { estimativa: true });
      // Refino no stat de ataque que mais rende
      const ref = pk.refino || {};
      const statAtq = (atual.melhorCat || (Number(pk.stats.spAtk) >= Number(pk.stats.atk) ? 'SPECIAL' : 'PHYSICAL')) === 'SPECIAL' ? 'spAtk' : 'atk';
      const nomeStat = statAtq === 'spAtk' ? 'SpAtk' : 'Atk';
      const n0 = Number(ref[statAtq]) || 0;
      for (const n of [3, 5, 10]) {
        const pr = pkComStats(pk, null, { ...ref, [statAtq]: n0 + n });
        if (!pr) continue;
        const custo = REFINO_BASE * ((n0 + n) ** 3 - n0 ** 3);
        add('refino', `Refino +${n} em ${nomeStat}`, pr, `${fmt(custo)} ${tipos.map((t) => STONE_TIPO[t] || 'pedras do tipo').join(' ou ')} (ficha do pokémon → Refinar stats-base)`, { custo });
      }
      // Tudo junto (o que ainda falta)
      let combo = pkMegaMelhor ? { ...pkMegaMelhor } : { ...pk };
      const partes = [];
      if (pkMegaMelhor) partes.push('Mega');
      if (pkZ) {
        combo = { ...combo, tmElemental: pkZ.tmElemental, tmFisico: pkZ.tmFisico };
        partes.push('Z-Move');
      }
      if (!pk.tmAoe) {
        combo = { ...combo, tmAoe: true };
        partes.push('AoE');
      }
      if (partes.length >= 2) add('combo', `Tudo junto: ${partes.join(' + ')}`, combo, 'a soma das melhorias acima', { estimativa: !pk.tmAoe });
      linhas.sort((a, b) => b.ganho - a.ganho);
      const res = {
        pk,
        nomeEsp,
        tipos,
        chave,
        atual,
        linhas,
        tem: { mega: Number(pk.speciesId) >= 3000, z: pk.tmElemental || null, zFisico: !!pk.tmFisico, aoe: !!pk.tmAoe, refino: ref },
        semMega: !megasDe(pk).length && Number(pk.speciesId) < 3000,
      };
      CACHE_UPG.k = k;
      CACHE_UPG.em = Date.now();
      CACHE_UPG.r = res;
      return comRecursos(res);
    }
    // a mochila muda o tempo todo: o "dá agora?" é refeito a cada vez (a simulação fica no cache)
    function comRecursos(res) {
      const rec = recursosUpgrade(res.pk, res.tipos);
      for (const l of res.linhas) Object.assign(l, statusUpgrade(l, rec));
      const combo1 = res.linhas.find((l) => l.grupo === 'combo');
      if (combo1) {
        const partes = res.linhas.filter((l) => ['mega', 'z', 'aoe'].includes(l.grupo));
        const mega = partes.filter((l) => l.grupo === 'mega');
        const precisa = [mega.length ? mega.some((l) => l.pode) : true, partes.find((l) => l.grupo === 'z')?.pode ?? true, partes.find((l) => l.grupo === 'aoe')?.pode ?? true];
        combo1.pode = precisa.every(Boolean);
        combo1.txt = combo1.pode ? '✅ dá para fazer tudo agora' : '❌ ainda falta material (veja cada linha)';
      }
      res.rec = rec;
      return res;
    }

    // ───────────── 3b. Metas: quanto tempo até tal nível / tal ouro ─────────────
    // XP total para chegar ao nível L (mesma curva do jogo, shared/boost-atrasados.mjs).
    const xpTotalDoNivel = (L) => (L <= 1 ? 0 : Math.round((50 / 3) * (L ** 3 - 6 * L ** 2 + 17 * L - 12)));
    // XP que falta até o nível alvo; ancorado no xpProximo do jogo caso a curva mude.
    function xpFaltaAte(alvo) {
      const E = D.estado;
      const nivel = Number(E?.level) || 0;
      const xp = Number(E?.xp);
      if (!nivel || !Number.isFinite(xp) || alvo <= nivel) return 0;
      const prox = Number(E.xpProximo);
      if (alvo === nivel + 1 && prox > 0) return Math.max(0, prox - xp);
      const ref = xpTotalDoNivel(nivel + 1);
      const escala = prox > 0 && ref > 0 ? prox / ref : 1;
      return Math.max(0, xpTotalDoNivel(alvo) * escala - xp);
    }
    // Ritmo medido desde que entrou na hunt atual (precisa de 5 min ou mais de amostras).
    function ritmoMedido() {
      const am = D.amostras;
      if (am.length < 2) return null;
      const slug = am.at(-1).slug;
      let i = am.length - 1;
      const pkId = am.at(-1).pkId;
      while (i > 0 && am[i - 1].slug === slug && am[i - 1].pkId === pkId) i--;
      const a = am[i];
      const b = am.at(-1);
      const horas = ((b.tsFim || b.ts) - a.ts) / 3_600_000;
      if (horas < 5 / 60) return null;
      const pkxph = a.pkXp != null && b.pkXp != null && b.pkXp >= a.pkXp ? (b.pkXp - a.pkXp) / horas : null;
      return { xph: Math.max(0, (b.xp - a.xp) / horas), ouroh: (b.ouro - a.ouro) / horas, pkxph, pkNivel: b.pkNivel, min: Math.round(horas * 60) };
    }
    // Ritmo usado na previsão: o medido, se houver; senão o calculado para a hunt atual.
    function ritmoAtual(lista) {
      const med = ritmoMedido();
      const calc = lista?.find((r) => r.slug === slugAtual()) || null;
      const xpMedido = !!(med && med.xph > 0);
      const ouroMedido = !!(med && med.ouroh > 0);
      return {
        xph: xpMedido ? med.xph : calc?.xph || 0,
        ouroh: ouroMedido ? med.ouroh : calc?.ouroh || 0,
        xpMedido,
        ouroMedido,
        pkxph: med?.pkxph ?? null,
        pkNivel: med?.pkNivel || 0,
        calc,
        min: med?.min || 0,
      };
    }
    function fmtTempo(h) {
      if (!Number.isFinite(h) || h < 0) return '—';
      const min = Math.round(h * 60);
      if (min < 1) return 'menos de 1 min';
      if (min < 60) return `${min} min`;
      if (min < 48 * 60) return `${Math.floor(min / 60)}h${min % 60 ? ' ' + String(min % 60).padStart(2, '0') + 'min' : ''}`;
      const d = Math.floor(min / 1440);
      const hr = Math.round((min % 1440) / 60);
      return `${d} dia${d > 1 ? 's' : ''}${hr ? ' ' + hr + 'h' : ''}`;
    }
    function fmtQuando(h) {
      if (!Number.isFinite(h) || h <= 0 || h > 24 * 14) return '';
      const d = new Date(Date.now() + h * 3_600_000);
      const hoje = new Date();
      const amanha = new Date(hoje.getTime() + 86_400_000);
      const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      const dia =
        d.toDateString() === hoje.toDateString()
          ? 'hoje'
          : d.toDateString() === amanha.toDateString()
            ? 'amanhã'
            : d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
      return `${dia} ${hora}`;
    }

    // ───────────── 3f. Histórico (XP, ouro e abates por dia e por hunt; fica salvo 30 dias) ─────────────
    let HIST = lerPref('historico', null) || { dias: {} };
    if (!HIST.dias) HIST = { dias: {} };
    let histUlt = null;
    // ganho por minuto da sessão (gráfico de 1 h; não fica salvo)
    const SERIE_MIN = new Map();
    let histSalvoEm = 0;
    const diaLocal = (ts = Date.now()) => {
      const d = new Date(ts);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    function histDia(ts = Date.now()) {
      const k = diaLocal(ts);
      let d = HIST.dias[k];
      if (!d) {
        d = HIST.dias[k] = { xp: 0, ouro: 0, pkxp: 0, seg: 0, abates: 0, novos: 0, shinies: 0, hunts: {} };
        const ks = Object.keys(HIST.dias).sort();
        for (const v of ks.slice(0, Math.max(0, ks.length - 30))) delete HIST.dias[v];
      }
      return d;
    }
    const histHunt = (d, slug) => d.hunts[slug] || (d.hunts[slug] = { xp: 0, ouro: 0, pkxp: 0, seg: 0, abates: 0 });
    function salvarHist(forcar) {
      if (!forcar && Date.now() - histSalvoEm < 60_000) return;
      histSalvoEm = Date.now();
      salvarPref('historico', HIST);
    }
    if (typeof addEventListener === 'function') addEventListener('pagehide', () => salvarHist(true));
    // A cada atualização de estado: soma o que entrou desde a anterior (lacunas de mais de 2 min não contam tempo).
    function registrarHist(E) {
      const agora = Date.now();
      const xp = Number(E?.xp);
      if (!Number.isFinite(xp)) return;
      const pk = (E.pokemons || []).find((p) => p.id === E.activeId);
      const cur = { ts: agora, xp, ouro: Number(E.gold) || 0, slug: (!E.noCentro && E.huntSlug) || null, pkId: pk?.id ?? null, pkXp: Number(pk?.xp) };
      const u = histUlt;
      histUlt = cur;
      if (!u) return;
      const dt = (agora - u.ts) / 1000;
      if (dt <= 0 || dt > 120) return;
      const dxp = Math.max(0, xp - u.xp);
      const dOuro = Math.max(0, cur.ouro - u.ouro);
      const dPk = u.pkId === cur.pkId && Number.isFinite(cur.pkXp) && Number.isFinite(u.pkXp) ? Math.max(0, cur.pkXp - u.pkXp) : 0;
      const cacando = !!(u.slug && u.slug === cur.slug);
      if (!dxp && !dOuro && !dPk && !cacando) return;
      const d = histDia(agora);
      d.xp += dxp;
      d.ouro += dOuro;
      d.pkxp += dPk;
      if (dxp || dOuro) {
        // blocos de 10 min do dia (gráfico "Hoje" e "7 dias")
        const dd = new Date(agora);
        const ib = dd.getHours() * 6 + Math.floor(dd.getMinutes() / 10);
        if (!d.b) d.b = {};
        const b = d.b[ib] || (d.b[ib] = [0, 0]);
        b[0] += dxp;
        b[1] += dOuro;
        const m = Math.floor(agora / 60_000);
        const sm = SERIE_MIN.get(m) || [0, 0];
        sm[0] += dxp;
        sm[1] += dOuro;
        SERIE_MIN.set(m, sm);
        for (const k of SERIE_MIN.keys()) if (k < m - 120) SERIE_MIN.delete(k);
      }
      if (cacando) {
        d.seg += dt;
        const h = histHunt(d, cur.slug);
        h.xp += dxp;
        h.ouro += dOuro;
        h.pkxp += dPk;
        h.seg += dt;
      }
      salvarHist();
    }
    // ── 📦 Rastreio real: abates, drops, arremessos e capturas por hunt (só lê os eventos de batalha) ──
    let RAST = lerPref('rastreio', null);
    if (!RAST || RAST.v !== 1) RAST = { v: 1, desde: Date.now(), hunts: {}, shinies: [], fugaInformada: false };
    let rastSalvoEm = 0;
    let rastMudou = false;
    function salvarRast(forcar) {
      if (!rastMudou || (!forcar && Date.now() - rastSalvoEm < 30_000)) return;
      rastSalvoEm = Date.now();
      rastMudou = false;
      salvarPref('rastreio', RAST);
    }
    if (typeof addEventListener === 'function') addEventListener('pagehide', () => salvarRast(true));
    const rastHunt = (slug) =>
      RAST.hunts[slug] || (RAST.hunts[slug] = { abates: 0, drops: {}, nomes: {}, bolas: {}, capt: 0, shinyCapt: 0, fugiu: 0, fugiuShiny: 0, desde: Date.now() });
    function rastEvento(ev) {
      const slug = ev.safari ? 'safari' : D.estado?.safari?.dentro ? 'safari' : D.estado?.huntSlug || null;
      if (!slug) return;
      const H = rastHunt(slug);
      if (ev.k === 'morte' && ev.quem === 'selvagem') {
        H.abates++;
        for (const d of Array.isArray(ev.drops) ? ev.drops : []) {
          const id = d?.itemId ?? d?.nome;
          if (id == null) continue;
          H.drops[id] = (H.drops[id] || 0) + (Number(d.qtd) || 1);
          if (d.nome && !H.nomes[id]) H.nomes[id] = String(d.nome).slice(0, 40);
        }
      } else if (ev.k === 'bola') {
        const id = ev.ballId ?? '?';
        const b = H.bolas[id] || (H.bolas[id] = [0, 0]);
        b[0]++;
        if (ev.sucesso) b[1]++;
      } else if (ev.k === 'capturado') {
        H.capt++;
        if (ev.pokemon?.shiny) {
          H.shinyCapt++;
          RAST.shinies.push({ ts: Date.now(), nome: String(ev.pokemon.nome || '?').slice(0, 40), nivel: ev.pokemon.level ?? null, slug });
          if (RAST.shinies.length > 100) RAST.shinies.splice(0, RAST.shinies.length - 100);
          log(`✨ shiny capturado: ${ev.pokemon.nome} (${slug})`);
          rastMudou = true;
          salvarRast(true);
          return;
        }
      } else if (ev.k === 'fugiu') {
        H.fugiu++;
        // o jogo hoje não diz se o que fugiu era shiny; se um dia disser, passa a contar aqui
        const sh = ev.shiny ?? ev.pokemon?.shiny;
        if (sh != null) RAST.fugaInformada = true;
        if (sh) {
          H.fugiuShiny++;
          log(`💨 um shiny fugiu (${ev.nome ?? '?'})`);
        }
      } else return;
      rastMudou = true;
      salvarRast();
    }
    function histAbate(slug) {
      const d = histDia();
      d.abates++;
      if (slug) histHunt(d, slug).abates++;
    }
    // pokémon que chegaram na conta (captura, ovo, compra)
    function histNovos(lista) {
      const d = histDia();
      d.novos += lista.length;
      d.shinies += lista.filter((p) => p?.shiny).length;
      salvarHist();
    }

    // ───────────── 3g. ✨ Shiny Hunt: vale caçar shiny ou farmar? ─────────────
    // Preço dos shinies no Mercado. O jogo só deixa anunciar shiny em Gemas; para comparar com ouro,
    // a cotação Gema → ouro sai do resumo de itens do Mercado (menor preço em ouro ÷ menor preço em gemas).
    let PRECOS_SHINY = (lerPref('precosShiny', []) || []).filter((x) => x.moeda === 'orb');
    let COTACAO = lerPref('cotacaoGema', null);
    let PRECO_SHINY_EM = Number(lerPref('precoShinyEm', 0)) || 0;
    let buscandoShiny = 0;
    function registrarPrecoShiny(a) {
      const f = a.ficha;
      if (!f?.shiny || a.moeda !== 'orb' || !(a.preco > 0)) return;
      const i = PRECOS_SHINY.findIndex((x) => x.id === a.id);
      if (i >= 0) PRECOS_SHINY.splice(i, 1);
      PRECOS_SHINY.push({ id: a.id, sp: Number(f.speciesId), preco: a.preco, moeda: 'orb', em: Date.now() });
      const lim = Date.now() - 14 * 86_400_000;
      PRECOS_SHINY = PRECOS_SHINY.filter((x) => x.em > lim).slice(-300);
      salvarPref('precosShiny', PRECOS_SHINY);
    }
    const mediana = (l) => {
      if (!l.length) return 0;
      const o = [...l].sort((a, b) => a - b);
      return o.length % 2 ? o[(o.length - 1) / 2] : (o[o.length / 2 - 1] + o[o.length / 2]) / 2;
    };
    let PRECO_ITEM = lerPref('precoItem', {}) || {};
    function registrarCotacao(resumo) {
      const pi = {};
      for (const [id, v] of Object.entries(resumo || {})) if (Number(v?.minGold) > 0) pi[id] = Number(v.minGold);
      if (Object.keys(pi).length) {
        PRECO_ITEM = { ...pi, _em: Date.now() };
        salvarPref('precoItem', PRECO_ITEM);
      }
      const r = [];
      for (const v of Object.values(resumo || {})) {
        const g = Number(v?.minGold);
        const o = Number(v?.minOrb);
        // itens baratos ficam no preço mínimo em gemas (2) e distorcem a conta: só os que valem 20+ gemas
        if (g > 0 && o >= 20) r.push(g / o);
      }
      if (r.length < 2) return;
      COTACAO = { ouroPorGema: mediana(r), n: r.length, em: Date.now() };
      salvarPref('cotacaoGema', COTACAO);
    }
    // Pede ao Mercado (só leitura, como abrir a tela): os shinies mais baratos em gemas e o resumo de itens.
    // No máximo 1 vez a cada 6 h, e nunca com uma janela do jogo aberta.
    function atualizarPrecosShiny(forcar) {
      const agora = Date.now();
      if (agora - buscandoShiny < 15_000) return 'recente';
      // leitura das vendas ainda em andamento: não recomeça
      if (HIST_SCAN.ativo && agora - HIST_SCAN.pedidoEm < 10_000) return 'recente';
      if (!forcar && agora - PRECO_SHINY_EM < 6 * 3_600_000 && VENDAS.n) return 'recente';
      if (visivel($('#modal-corpo'))) return 'ocupado';
      const ws = D.ws;
      if (!ws || ws.readyState !== 1) return 'ocupado';
      buscandoShiny = agora;
      PRECO_SHINY_EM = agora;
      salvarPref('precoShinyEm', agora);
      try {
        ws.send(JSON.stringify({ t: 'market.itens' }));
        ws.send(
          JSON.stringify({
            t: 'market.listar',
            tipo: 'pokemon',
            moeda: 'orb',
            busca: '',
            ordem: 'baratos',
            criterios: [],
            elementos: [],
            tiposUnidos: true,
            categoria: '',
            soShiny: true,
            soP5: false,
            soMega: false,
            soLendario: false,
            soTmElemental: false,
            soTmAoe: false,
            semOutland: false,
            pagina: 0,
            especieId: 0,
          })
        );
        log('✨ pedindo preços de shiny ao Mercado (só leitura)');
        setTimeout(() => {
          try {
            pedirHistShiny(0);
          } catch {}
        }, 1500);
      } catch (e) {
        log('não consegui pedir os preços de shiny', e);
        return 'ocupado';
      }
      setTimeout(() => {
        if (statsAberto && statsVista === 'shiny') desenharStats();
      }, 3500);
      return 'enviado';
    }
    function valorDeShiny(especiesIds) {
      const lim = Date.now() - 2 * 86_400_000;
      const recentes = PRECOS_SHINY.filter((x) => x.em > lim);
      const base = recentes.length >= 3 ? recentes : PRECOS_SHINY;
      const gemas = mediana(base.map((x) => x.preco));
      const daHunt = base.filter((x) => especiesIds?.includes(x.sp)).map((x) => x.preco);
      const gemasHunt = daHunt.length ? Math.min(...daHunt) : 0;
      const k = Number(COTACAO?.ouroPorGema) || 0;
      const ref = gemasHunt || gemas;
      return {
        gemas,
        n: base.length,
        gemasHunt,
        nHunt: daHunt.length,
        cotacao: k,
        nCotacao: COTACAO?.n || 0,
        em: Math.max(0, ...base.map((x) => x.em)),
        usadoGemas: ref,
        usado: ref && k ? ref * k : 0,
      };
    }
    // Preço do shiny de cada espécie (vitrine de espécies do Mercado com o filtro shiny, em gemas)
    let PRECO_ESP = lerPref('precoShinyEsp', {}) || {};
    const ESP_SCAN = { ativo: false, pagina: 0, pedidoEm: 0, lidas: 0 };
    const pedidoEspecies = (pagina) => ({
      t: 'market.especies',
      tipo: 'pokemon',
      moeda: 'orb',
      busca: '',
      ordem: 'baratos',
      criterios: [],
      elementos: [],
      tiposUnidos: true,
      categoria: '',
      soShiny: true,
      soP5: false,
      soMega: false,
      soLendario: false,
      soTmElemental: false,
      soTmAoe: false,
      semOutland: false,
      pagina,
    });
    function pedirEspeciesShiny(pagina) {
      const ws = D.ws;
      if (!ws || ws.readyState !== 1) return (ESP_SCAN.ativo = false);
      ESP_SCAN.ativo = true;
      ESP_SCAN.pagina = pagina;
      ESP_SCAN.pedidoEm = Date.now();
      ws.send(JSON.stringify(pedidoEspecies(pagina)));
      return true;
    }
    function aoEspeciesShiny(m) {
      if (!ESP_SCAN.ativo || Date.now() - ESP_SCAN.pedidoEm > 8000) return;
      if (ESP_SCAN.pagina === 0) {
        PRECO_ESP = {};
        ESP_SCAN.lidas = 0;
      }
      const agora = Date.now();
      for (const l of m.linhas || []) {
        const sp = Number(l?.speciesId);
        const g = Number(l?.minOrb);
        if (!sp || !(g > 0)) continue;
        PRECO_ESP[sp] = { gemas: g, n: Number(l.shinys ?? l.anuncios) || 0, em: agora };
        ESP_SCAN.lidas++;
      }
      const porPagina = Number(m.porPagina) || (m.linhas || []).length || 24;
      const total = Number(m.total) || 0;
      const proxima = ESP_SCAN.pagina + 1;
      if ((m.linhas || []).length && proxima * porPagina < total && proxima < 40) {
        setTimeout(() => pedirEspeciesShiny(proxima), 1500);
      } else {
        ESP_SCAN.ativo = false;
        salvarPref('precoShinyEsp', PRECO_ESP);
        log(`✨ preços de shiny lidos: ${Object.keys(PRECO_ESP).length} espécies`);
        if (statsAberto && statsVista === 'shiny') desenharStats();
      }
    }

    // Vendas reais de shiny (histórico global do Mercado, filtro shiny): o valor de cada espécie sai do que
    // as pessoas pagaram, não do preço pedido nos anúncios (espécie com 1 anúncio costuma ter preço inflado).
    let VENDAS = lerPref('vendasShiny', null) || { porEsp: {}, global: 0, n: 0, em: 0 };
    const HIST_SEQ = 987650000;
    const HIST_PAGINAS = 30;
    const HIST_SCAN = { ativo: false, pagina: 0, pedidoEm: 0, precos: [] };
    function pedirHistShiny(pagina) {
      const ws = D.ws;
      if (!ws || ws.readyState !== 1) return (HIST_SCAN.ativo = false);
      HIST_SCAN.ativo = true;
      HIST_SCAN.pagina = pagina;
      HIST_SCAN.pedidoEm = Date.now();
      if (pagina === 0) HIST_SCAN.precos = [];
      // seq alto: a tela do jogo ignora a resposta (ela só pinta o seq que ela mesma pediu)
      ws.send(JSON.stringify({ t: 'market.historicoGlobal', pagina, seq: HIST_SEQ + pagina, tipo: 'pokemon', soShiny: 1 }));
      return true;
    }
    function aoHistShiny(m) {
      if (!HIST_SCAN.ativo || Date.now() - HIST_SCAN.pedidoEm > 8000) return;
      for (const l of m.linhas || []) {
        const sp = Number(l?.ficha?.speciesId);
        const g = Number(l?.bruto);
        if (l?.moeda !== 'orb' || !sp || !(g > 0) || !l?.ficha?.shiny) continue;
        HIST_SCAN.precos.push([sp, g]);
      }
      const prox = HIST_SCAN.pagina + 1;
      if (m.temMais && (m.linhas || []).length && prox < HIST_PAGINAS) {
        setTimeout(() => pedirHistShiny(prox), 1500);
        return;
      }
      HIST_SCAN.ativo = false;
      const todos = HIST_SCAN.precos.map((x) => x[1]);
      if (todos.length < 5) return;
      const G = mediana(todos);
      const porEsp = {};
      for (const [sp, g] of HIST_SCAN.precos) (porEsp[sp] || (porEsp[sp] = [])).push(Math.min(g, G * 5));
      VENDAS = { porEsp, global: G, n: todos.length, em: Date.now() };
      salvarPref('vendasShiny', VENDAS);
      log(`✨ vendas de shiny lidas: ${todos.length} vendas, ${Object.keys(porEsp).length} espécies, típico ${G} gemas`);
      if (statsAberto && statsVista === 'shiny') desenharStats();
    }
    // valor de um shiny da espécie (gemas): média das vendas, puxada para o típico quando há poucas vendas
    function valorEsp(sp) {
      const G = VENDAS.global || 0;
      const l = VENDAS.porEsp?.[sp] || [];
      if (!G) return { gemas: 0, n: 0 };
      return { gemas: (l.reduce((a, b) => a + b, 0) + 2 * G) / (l.length + 2), n: l.length };
    }

    function analisarShiny() {
      const lista = ranking();
      const ctx = CACHE_RANK?.ctx;
      if (!lista || !ctx) return null;
      const sh = ctx.shiny;
      if (!sh) return { semShiny: true };
      const preco = Number(sh.bola?.priceGold) || 0;
      const valor = valorDeShiny();
      const k = valor.cotacao;
      // típico: mediana das vendas de shiny; "valioso" = vale pelo menos 2× o típico
      const piso = VENDAS.global || valor.gemas || 0;
      const limiar = piso * 2;
      // farm: a melhor hunt no foco, sem jogar bola (desligue o auto-ball para farmar)
      const ok = lista.filter((r) => r.risco < 1);
      const base = ok.length ? ok : lista;
      const topXp = base.reduce((m, r) => (r.xph > m.xph ? r : m), base[0]);
      const topOuro = base.reduce((m, r) => (r.ouroh > m.ouroh ? r : m), base[0]);
      const opcoes = base
        .filter((r) => r.shinyh > 0)
        .map((r) => {
          const horas = 1 / r.shinyh;
          const bolasH = r.kph * preco;
          const ouroLiq = r.ouroh - bolasH;
          const perdaOuroH = Math.max(0, topOuro.ouroh - ouroLiq);
          const perdaXpH = Math.max(0, topXp.xph - r.xph);
          const esp = (r.shinyEsp || [])
            .filter((x) => x.h > 0)
            .map((x) => {
              const p = valorEsp(x.sp);
              return { sp: x.sp, h: x.h, gemas: p.gemas, n: p.n, nome: CAT.esp.get(Number(x.sp))?.name || `#${x.sp}` };
            });
          const gemasH = esp.reduce((s, x) => s + x.h * (x.gemas || piso), 0);
          const valiosoH = limiar ? esp.filter((x) => x.gemas >= limiar).reduce((s, x) => s + x.h, 0) : 0;
          const top = esp.filter((x) => x.gemas).sort((a, b) => b.gemas - a.gemas)[0] || null;
          const valorOuroH = gemasH * k;
          return {
            r,
            horas,
            p24: 1 - Math.exp(-24 * r.shinyh),
            bolasH,
            ouroLiq,
            esp,
            gemasH,
            gemasMedio: r.shinyh ? gemasH / r.shinyh : 0,
            valiosoH,
            horasValioso: valiosoH > 0 ? 1 / valiosoH : Infinity,
            p24Valioso: 1 - Math.exp(-24 * valiosoH),
            top,
            valorOuroH,
            ganhoTotalH: ouroLiq + valorOuroH,
            ouroPorShiny: perdaOuroH * horas,
            xpPorShiny: perdaXpH * horas,
            horasXpPorShiny: topXp.xph > 0 ? (perdaXpH * horas) / topXp.xph : 0,
            perdaXpH,
          };
        })
        // o que mais rende em valor de shiny por hora; sem preços, o que dá shiny mais rápido
        .sort((a, b) => (b.gemasH - a.gemasH) || (b.r.shinyh - a.r.shinyh) || (a.ouroPorShiny - b.ouroPorShiny))
        .slice(0, 15);
      const melhor = opcoes[0] || null;
      const maisRapidoValioso = opcoes.filter((o) => o.valiosoH > 0).sort((a, b) => b.valiosoH - a.valiosoH)[0] || null;
      const cenarios = melhor
        ? [
            { rot: 'Agora', mult: 1 },
            { rot: '+ Shiny Boost', mult: sh.boostLoja > 1 ? 1 : 2 },
            { rot: '+ Capture Boost', mult: sh.boostCapLoja > 1 ? 1 : 2 },
            { rot: '+ os dois', mult: (sh.boostLoja > 1 ? 1 : 2) * (sh.boostCapLoja > 1 ? 1 : 2) },
          ].map((c) => ({
            ...c,
            horas: melhor.horas / c.mult,
            horasValioso: melhor.horasValioso / c.mult,
            valorOuroH: melhor.valorOuroH * c.mult,
            horasXp: melhor.horasXpPorShiny / c.mult,
          }))
        : [];
      return { sh, preco, opcoes, melhor, maisRapidoValioso, topXp, topOuro, cenarios, valor, piso, limiar, nEsp: Object.keys(VENDAS.porEsp || {}).length, nVendas: VENDAS.n, vendasEm: VENDAS.em };
    }

    // ───────────── 4. Ações no jogo ─────────────
    const nivelTreinador = () => D.estado?.level || num($('#tr-level')?.textContent);
    const huntAtual = () => ($('#hud-hunt')?.textContent || '').split('·')[0].trim();
    const slugAtual = () => (D.estado?.noCentro ? null : D.estado?.huntSlug || null);

    // Por que não dá para trocar de hunt agora (null = pode).
    function motivoBloqueio() {
      if (CONFIG.pausado) return 'pausado';
      if (visivel($('#sessao-tomada'))) return 'conta aberta em outro lugar';
      if (!$('#hud-hunt')) return 'jogo carregando';
      const bloqueios = $$('#hunt-saida *').filter((b) => visivel(b) && /Abandonar arena|Sair da Torre/i.test(b.textContent));
      if (bloqueios.length) return 'na arena/torre';
      if (visivel($('#modal-corpo'))) return 'feche a janela do jogo';
      if (visivel($('#confirmar'))) return 'feche a caixa de confirmação';
      // o jogo trocou o ativo (ex.: o principal desmaiou): não leva outro pokémon para hunt nenhuma
      const np = ativoNaoPrincipal();
      if (np) return `o ativo não é o ${np.pr.especie || np.pr.nome}`;
      // morreu e está no Centro sem poção nem revive: levar para uma hunt só mataria de novo
      if (alertaParado()) return 'sem poção nem revive';
      return null;
    }
    const podeAgir = () => !motivoBloqueio();

    async function abrirMapaEmLista() {
      $('button[data-modal="mapa"]')?.click();
      for (let i = 0; i < 20 && !$$('#ml-corpo .ml-linha').length; i++) {
        const lista = $('button.mapa-modo-bt[data-modo="lista"]');
        if (lista && lista.getAttribute('aria-checked') !== 'true') lista.click();
        await sleep(250);
      }
      return $$('#ml-corpo .ml-linha').length > 0;
    }
    const fecharMapa = () => $('#modal-fechar')?.click();
    const chegou = (alvo) => (alvo.slug && slugAtual() === alvo.slug) || norm(huntAtual()) === norm(alvo.nome);

    // Três passos, do mais barato ao mais caro: brecha natural → combate pausado pela
    // caixa "Desistir?" (cancelada) → desistência de verdade (só se desistirSeTravar).
    async function clicarNaArea(alvo) {
      const r1 = await tentarTrocar(alvo, CONFIG.tentativasTroca);
      if (r1 === true) return true;
      // hunt que não está no Mapa (ou Mapa que não abriu): não adianta pausar nem desistir do combate
      if (r1 === 'sem-hunt') return false;
      log(`sem brecha após ${CONFIG.tentativasTroca} tentativas — tentando trocar com o combate pausado`);
      if (await abrirCaixaDesistir()) {
        await sleep(3000);
        const ok = (await tentarTrocar(alvo, 2, true)) === true;
        if (visivel($('#confirmar'))) $('#confirmar-nao')?.click();
        await sleep(500);
        if (ok || chegou(alvo)) {
          log('troquei com o combate pausado, sem perder XP');
          return true;
        }
      }
      if (!CONFIG.desistirSeTravar) return false;
      log('não deu — desistindo do combate para trocar (−10% do XP do nível)');
      if (!(await desistirEIrAoCentro())) return false;
      return (await tentarTrocar(alvo, 5)) === true;
    }

    async function abrirCaixaDesistir() {
      fecharMapa();
      await sleep(300);
      const bt = $('#desistir-combate');
      if (!visivel(bt)) {
        log('botão "Desistir do Combate" não está na tela');
        return false;
      }
      bt.click();
      if (!(await esperar(() => visivel($('#confirmar')), 4000))) {
        log('a caixa de desistência não apareceu');
        return false;
      }
      const txt = ($('#confirmar-titulo')?.textContent || '') + ' ' + ($('#confirmar-texto')?.textContent || '');
      if (!/desistir do combate|centro pokemon/i.test(txt)) {
        log('a caixa aberta não é a de desistir — cancelando');
        $('#confirmar-nao')?.click();
        return false;
      }
      return true;
    }

    async function desistirEIrAoCentro() {
      if (!(await abrirCaixaDesistir())) return false;
      $('#confirmar-sim')?.click();
      await esperar(() => !visivel($('#confirmar')), 4000);
      if (!(await esperar(() => visivel($('#centro-curar')), 15000))) {
        log('não cheguei ao Centro Pokemon depois de desistir');
        return false;
      }
      await sleep(800);
      $('#centro-curar').click();
      await sleep(1500);
      if (visivel($('#confirmar'))) {
        log('a cura pediu uma confirmação — deixei para você decidir');
        return false;
      }
      log('equipe curada no Centro Pokemon');
      return true;
    }

    // Procura a hunt no Mapa (lista). A região do Mapa vem do nível da hunt (ex.: Slugma Nv 230 fica em
    // Johto), que nem sempre é a "area" dos dados: começa pela indicada e passa pelas outras.
    async function acharNoMapa(alvo) {
      const linha = () =>
        alvo.slug
          ? $(`#ml-corpo button.ml-linha[data-slug="${alvo.slug}"]`)
          : $$('#ml-corpo button.ml-linha').find(
              (r) => r.getAttribute('aria-disabled') !== 'true' && norm($('.ml-nome', r)?.textContent) === norm(alvo.nome)
            );
      const regs = $$('.mapa-reg-bt').map((b) => b.dataset.regiao);
      const ordem = [alvo.regiao, ...regs.filter((r) => r !== alvo.regiao)].filter(Boolean);
      for (const reg of ordem) {
        const bt = $(`.mapa-reg-bt[data-regiao="${reg}"]`);
        if (bt && !bt.classList.contains('on')) {
          bt.click();
          await sleep(800);
        }
        const row = linha();
        if (row) return row;
      }
      return null;
    }

    async function tentarTrocar(alvo, maxTentativas, caixaAberta = false) {
      if (!caixaAberta) {
        fecharMapa();
        await sleep(300);
      }
      for (let tentativa = 1; tentativa <= maxTentativas; tentativa++) {
        if (CONFIG.pausado || visivel($('#sessao-tomada'))) return false;
        if (!caixaAberta && visivel($('#confirmar'))) return false;
        if (!(await abrirMapaEmLista())) return 'sem-hunt';
        const row = await acharNoMapa(alvo);
        if (!row) {
          log(`não achei "${alvo.nome}" em nenhuma região do Mapa`);
          return 'sem-hunt';
        }
        // Desde a v1.528 do jogo, só dá para trocar depois de uns segundos sem dar nem tomar dano
        // ("em combate — espere 2.9s"): a brecha é o intervalo entre as levas de selvagens. Com o
        // Mapa aberto, clica na hunt a cada ~0,7 s por até 9 s (o jogo recusa sem mandar nada ao
        // servidor enquanto a trava está ligada). Em versões em que o clique só abre a ficha da
        // hunt, quem leva até lá é o "Caçar aqui".
        const fim = Date.now() + 9000;
        while (Date.now() < fim && !chegou(alvo)) {
          if (CONFIG.pausado || !row.isConnected) break;
          for (const t of ['pointerover', 'pointerenter', 'pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
            row.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerType: 'mouse', button: 0 }));
          }
          row.click();
          const cacar = $('.ha-cacar');
          if (visivel(cacar)) cacar.click();
          await esperar(() => chegou(alvo), 700);
        }
        if (await esperar(() => chegou(alvo), 1500)) return true;
        log(`em combate, tentando trocar de novo (${tentativa}/${maxTentativas})…`);
        fecharMapa();
        await sleep(1500);
      }
      return false;
    }

    // ───────────── 5. Fonte alternativa: extensão "Hunt for PokeIdle" ─────────────
    const numExt = (s) => {
      const m = String(s || '').replace(/ /g, ' ').match(/([\d.,]+)\s*(mil|mi|bi)?/i);
      if (!m) return 0;
      return num(m[1]) * ({ bi: 1e9, mi: 1e6, mil: 1e3 }[(m[2] || '').toLowerCase()] || 1);
    };
    async function rankingDaExtensao() {
      const abrir = $('button.pih-barra');
      if (!abrir) return null;
      const painel = () => $('.pih-painel');
      const jaAberto = visivel(painel());
      if (!jaAberto) {
        abrir.click();
        if (!(await esperar(() => visivel(painel()) && $('table.pih-tab tbody tr', painel()), 8000))) return null;
      }
      try {
        const lib = $('input[data-pref="soLiberadas"]', painel());
        if (lib && !lib.checked) {
          lib.click();
          await sleep(1500);
        }
        const todas = $('.pih-regioes button[data-regiao=""]', painel());
        if (todas && !todas.classList.contains('on')) {
          todas.click();
          await sleep(1200);
        }
        const ordem = CONFIG.criterio === 'ouro' ? 'ouro' : 'xp';
        const aba = $(`.pih-seg button[data-ordem="${ordem}"]`, painel());
        if (aba && !aba.classList.contains('on')) {
          aba.click();
          await sleep(1500);
        }
        const linhas = $$('table.pih-tab tbody tr', painel())
          .map((tr) => {
            const nome = $('.pih-hunt b', tr)?.textContent.trim();
            const sub = $('.pih-hunt small', tr)?.textContent || '';
            const c = tr.cells;
            if (!nome || c.length < 4) return null;
            return {
              nome,
              area: norm(sub.split('·')[0]).split(' ')[0],
              xph: numExt(c[2].textContent),
              ouroh: numExt(c[c.length - 1].textContent),
            };
          })
          .filter(Boolean);
        return linhas.length ? linhas : null;
      } finally {
        if (!jaAberto) $('.pih-fechar', painel())?.click();
      }
    }

    // ───────────── 6. Decidir e trocar ─────────────
    let rodando = false;
    let pendente = null;
    let ultimoNivel = null;
    let ultimaChecagem = 0;
    // checagem que ficou devendo (bloqueada ou troca que falhou): tenta de novo sozinha
    let aguardando = null;
    let proximaTentativa = 0;

    async function obterRanking() {
      if (CONFIG.fonte === 'extensao') {
        const ext = await rankingDaExtensao();
        if (ext) return { lista: ext, fonte: 'extensão' };
        log('extensão /hunt indisponível — usando o cálculo próprio');
      }
      try {
        await catalogo();
      } catch (e) {
        log('não consegui montar o catálogo do jogo', e);
      }
      const proprio = ranking();
      if (proprio?.length) {
        const ok = proprio.filter((r) => r.risco * 100 <= CONFIG.riscoMaxPct);
        return { lista: ok.length ? ok : proprio, fonte: 'cálculo próprio' };
      }
      const ext = await rankingDaExtensao();
      if (ext) return { lista: ext, fonte: 'extensão' };
      return null;
    }

    async function checar(motivo) {
      if (rodando) {
        pendente = motivo;
        return;
      }
      const bloqueio = motivoBloqueio();
      if (bloqueio) {
        if (aguardando !== motivo) log(`não dá para trocar agora (${bloqueio}) — tento de novo sozinho`);
        aguardando = motivo;
        proximaTentativa = 0;
        if (bloqueio !== 'pausado') atualizarBarra(`⏳ ${bloqueio}`);
        return;
      }
      aguardando = null;
      rodando = true;
      ultimaChecagem = Date.now();
      try {
        log(`checando melhor hunt (${motivo})…`);
        const r = await obterRanking();
        if (!r) return log('sem dados para decidir ainda');
        const chave = CONFIG.criterio === 'ouro' ? 'ouroh' : 'xph';
        const melhor = r.lista[0];
        const atual = r.lista.find((x) => (x.slug && x.slug === slugAtual()) || norm(x.nome) === norm(huntAtual()));
        const unidade = CONFIG.criterio === 'ouro' ? 'ouro/h' : 'xp/h';
        log(`[${r.fonte}] foco ${CONFIG.criterio} | atual: ${atual?.nome ?? huntAtual()} | melhor: ${melhor.nome} (${melhor.area}, ${fmt(melhor[chave])} ${unidade})`);
        atualizarBarra(`melhor: ${melhor.nome}`);
        if (atual && (atual.slug ? atual.slug === melhor.slug : norm(atual.nome) === norm(melhor.nome))) return;
        if (atual) {
          const ganho = ((melhor[chave] - atual[chave]) / Math.max(atual[chave], 1)) * 100;
          if (ganho < CONFIG.ganhoMinimoPct) return;
        }
        log(`trocando para ${melhor.nome}…`);
        const ok = await comUltraFora(() => clicarNaArea({ slug: melhor.slug, nome: melhor.nome, regiao: melhor.area }));
        log(ok ? `✓ agora caçando ${melhor.nome}` : '✗ não consegui trocar — tento de novo em 1 min');
        if (!ok) {
          fecharMapa();
          aguardando = 'nova tentativa';
          proximaTentativa = Date.now() + 60_000;
        }
      } catch (e) {
        log('erro', e);
        fecharMapa();
        aguardando = 'nova tentativa';
        proximaTentativa = Date.now() + 60_000;
      } finally {
        rodando = false;
        if (pendente) {
          const m = pendente;
          pendente = null;
          setTimeout(() => checar(m), 500);
        }
      }
    }

    // ───────────── 6b. Auto compra (bolas, poções, revives) ─────────────
    // Regra por item: se o estoque cair abaixo de "mínimo", compra até "alvo", sem gastar a reserva de ouro.
    const PADRAO_REGRA = { ball: { min: 300, alvo: 1500 }, heal: { min: 200, alvo: 1000 }, revive: { min: 20, alvo: 100 } };
    let ITENS_NPC = null;
    async function itensNpc() {
      if (ITENS_NPC) return ITENS_NPC;
      const j = await fetch('/assets/items.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const arr = Array.isArray(j) ? j : j?.items ?? [];
      const mapa = new Map(arr.map((i) => [i.id, i]));
      for (const i of D.welcome?.itensNossos ?? []) mapa.set(i.id, { ...(mapa.get(i.id) || {}), ...i });
      ITENS_NPC = mapa;
      return mapa;
    }
    const estoque = (c) => Number(c.kind === 'ball' ? D.estado?.balls?.[c.id] : D.estado?.items?.[c.id]) || 0;

    // Poções por custo-benefício (ideia do PokeIdle Deck): ouro por HP que a poção cura DE VERDADE no ativo.
    // O jogo usa a poção quando a vida cai abaixo do limiar (30% de fábrica), então falta no máximo
    // (100% − limiar) do HP; o que curar além disso se perde. A Golden Potion (cura por %, cara) fica de fora.
    const GOLDEN_POTION = 70070;
    function avaliarPocoes() {
      const E = D.estado;
      const mapa = ITENS_NPC;
      if (!E || !mapa) return null;
      const pk = (E.pokemons || []).find((p) => p.id === E.activeId);
      const hp = Number(pk?.maxHp) || 0;
      if (!(hp > 0)) return null;
      const limiar = Math.min(1, Math.max(0.1, Number(E.automation?.hpLimiar) || 0.3));
      const falta = Math.max(0.1, 1 - limiar) * hp;
      const lista = [];
      for (const it of mapa.values()) {
        if (it?.category !== 'heal' || !(it.npcPrice > 0) || it.id === GOLDEN_POTION) continue;
        const pct = Number(it.healPct) || 0;
        const cura = pct > 0 ? pct * hp : Number(it.healAmount) || 0;
        const util = Math.min(cura, falta);
        lista.push({ id: it.id, nome: it.name, preco: it.npcPrice, cura, util, custo: util > 0 ? it.npcPrice / util : Infinity, tem: Number(E.items?.[it.id]) || 0 });
      }
      lista.sort((a, b) => a.custo - b.custo || b.util - a.util);
      const melhor = lista.find((p) => Number.isFinite(p.custo)) || null;
      return { hp, limiar, falta, lista, melhor, total: lista.reduce((t, p) => t + p.tem, 0) };
    }
    // A melhor poção em 1º na fila do "Usar Poções" (a ordem da fila é a ordem de gasto). Muda as Automações do jogo.
    let filaPocaoEm = 0;
    function ajustarFilaPocao(av) {
      if (!CONFIG.pocaoCB || !CONFIG.pocaoPrimeira || !av?.melhor) return;
      const auto = D.estado?.automation;
      const ws = D.ws;
      if (!auto || typeof auto !== 'object' || !ws || ws.readyState !== 1 || Date.now() < filaPocaoEm) return;
      const fila = Array.isArray(auto.potionIds) ? auto.potionIds : [];
      if (fila[0] === av.melhor.id) return;
      filaPocaoEm = Date.now() + 30_000;
      // Fila vazia = "qualquer uma, da mais cara para a mais barata": as outras seguem valendo, nessa ordem.
      const resto = fila.length
        ? fila.filter((id) => id !== av.melhor.id)
        : av.lista.filter((p) => p.id !== av.melhor.id).sort((a, b) => b.preco - a.preco).map((p) => p.id);
      try {
        ws.send(JSON.stringify({ t: 'auto.set', ...auto, potionIds: [av.melhor.id, ...resto] }));
        log(`${av.melhor.nome} em 1º na fila do "Usar Poções"`);
      } catch (e) {
        log('não consegui mudar a fila de poções', e);
      }
    }

    // Itens que o jogo usa sozinho (chips ligados em Automações) + os que você já configurou.
    function candidatosCompra() {
      const E = D.estado;
      const W = D.welcome;
      if (!E || !W) return [];
      const a = E.automation || {};
      const regras = CONFIG.regrasCompra;
      const lista = [];
      for (const b of W.catalogoBolas ?? []) {
        if (!b.compravel) continue;
        const usado = (a.ballIds ?? []).includes(b.id);
        if (!usado && !regras['b' + b.id]?.ativo) continue;
        lista.push({ chave: 'b' + b.id, kind: 'ball', id: b.id, nome: b.nome, cat: 'bolas', preco: b.priceGold, usado, padrao: PADRAO_REGRA.ball });
      }
      const mapa = ITENS_NPC ?? new Map();
      for (const [ids, categoria, catMk] of [
        [a.potionIds, 'heal', 'potions'],
        [a.reviveIds, 'revive', 'revives'],
      ]) {
        const doRegra = Object.keys(regras)
          .filter((k) => k[0] === 'i' && regras[k]?.ativo)
          .map((k) => Number(k.slice(1)));
        for (const id of new Set([...(ids ?? []), ...doRegra])) {
          const it = mapa.get(id);
          if (!it || it.category !== categoria || !(it.npcPrice > 0)) continue;
          lista.push({ chave: 'i' + id, kind: 'item', id, nome: it.name, cat: catMk, preco: it.npcPrice, usado: (ids ?? []).includes(id), padrao: PADRAO_REGRA[categoria] });
        }
      }
      if (CONFIG.pocaoCB) {
        const av = avaliarPocoes();
        const fora = lista.filter((c) => c.cat === 'potions' && c.id !== GOLDEN_POTION);
        for (const c of fora) lista.splice(lista.indexOf(c), 1);
        if (av?.melhor) {
          const m = av.melhor;
          lista.push({ chave: 'i' + m.id, regra: 'pcb', kind: 'item', id: m.id, nome: m.nome, cat: 'potions', preco: m.preco, usado: true, cb: av, padrao: PADRAO_REGRA.heal });
        }
      }
      for (const c of lista) {
        c.tem = c.regra === 'pcb' ? c.cb.total : estoque(c);
        if (c.regra) continue;
        // Primeira vez que o item aparece: vem marcado só se você já tem estoque dele
        // (evita, por exemplo, encher 1.000 Golden Potions só porque o chip está ligado).
        // O valor fica gravado — não muda sozinho quando o estoque zerar.
        // Bola é barata e o chip é escolha sua: vem marcada mesmo com estoque zero (senão nunca era reposta).
        if (!('ativo' in (regras[c.chave] || {}))) salvarRegra(c.chave, { ativo: c.usado && (c.kind === 'ball' || c.tem > 0) });
      }
      return lista;
    }
    const regraDe = (c) => ({ ativo: c.regra === 'pcb', min: c.padrao.min, alvo: c.padrao.alvo, ...(CONFIG.regrasCompra[c.regra || c.chave] || {}) });
    function salvarRegra(chave, parcial) {
      CONFIG.regrasCompra = { ...CONFIG.regrasCompra, [chave]: { ...(CONFIG.regrasCompra[chave] || {}), ...parcial } };
      salvarPref('regrasCompra', CONFIG.regrasCompra);
    }

    // Compra pela própria tela do jogo: Market → Comprar → categoria → quantidade → Comprar.
    async function comprarNaLoja(c, qtd, ouroDisponivel) {
      fecharMapa();
      await sleep(300);
      if (visivel($('#modal-corpo'))) return 0;
      $('button[data-modal="market"]')?.click();
      if (!(await esperar(() => $('#mk-modos'), 5000))) return 0;
      try {
        const abaCompra = $('#mk-modos [data-aba="compra"]');
        if (abaCompra && !abaCompra.classList.contains('on')) {
          abaCompra.click();
          await sleep(500);
        }
        const seletor = `.mk-card[data-chave="${c.chave}"]`;
        if (!$(seletor)) {
          const idx = { bolas: 0, potions: 1, revives: 2 }[c.cat];
          $$('.mk-cat')[idx]?.click();
          await esperar(() => $(seletor), 3000);
        }
        const card = $(seletor);
        if (!card) {
          log(`auto compra: não achei ${c.nome} na loja`);
          return 0;
        }
        const campo = $('.mk-qtd input', card);
        const bt = $('.mk-pal-comprar', card);
        const preco = num($('.mk-pal-preco', card)?.textContent.match(/[\d.]+/)?.[0]) || c.preco;
        const q = Math.min(qtd, Number(campo.max) || 9999, 9999, Math.floor(ouroDisponivel / preco));
        if (q < 1) return 0;
        campo.value = q;
        campo.dispatchEvent(new Event('input', { bubbles: true }));
        await sleep(250);
        if (bt.disabled) {
          log(`auto compra: o jogo não deixou comprar ${q}× ${c.nome}`);
          return 0;
        }
        const antes = estoque(c);
        bt.click();
        const ok = await esperar(() => estoque(c) > antes, 6000);
        return ok ? { q, preco } : 0;
      } finally {
        fecharMapa();
      }
    }

    let comprando = false;
    async function verificarCompras(forcar = false) {
      if ((!CONFIG.autoCompra && !forcar) || comprando || rodando) return;
      // "sem poção nem revive" bloqueia a troca de hunt, não a compra: é a compra que destrava a conta
      const bloqueio = motivoBloqueio();
      if (!forcar && bloqueio && bloqueio !== 'sem poção nem revive') return;
      if (!D.welcome || !D.estado) return;
      await itensNpc();
      if (CONFIG.pocaoCB) ajustarFilaPocao(avaliarPocoes());
      let disponivel = (Number(D.estado.gold) || 0) - (Number(CONFIG.reservaOuro) || 0);
      // Primeiro o que mantém o pokémon de pé, se o ouro não der para tudo.
      const ordem = { potions: 0, revives: 1, bolas: 2 };
      const faltas = candidatosCompra()
        .map((c) => ({ c, r: regraDe(c) }))
        .filter(({ c, r }) => r.ativo && c.tem < r.min && r.alvo > c.tem)
        .sort((a, b) => ordem[a.c.cat] - ordem[b.c.cat]);
      if (!faltas.length) return;
      comprando = true;
      rodando = true;
      try {
        await comUltraFora(async () => {
        for (const { c, r } of faltas) {
          const qtd = r.alvo - c.tem;
          if (disponivel < c.preco) {
            log(`auto compra: ouro insuficiente para ${c.nome} (reserva de ${fmt(CONFIG.reservaOuro)} mantida)`);
            continue;
          }
          log(`auto compra: ${c.nome} ${c.tem} < ${r.min} → comprando até ${r.alvo}`);
          const res = await comprarNaLoja(c, qtd, disponivel);
          if (res && c.cb) c.cb.total += res.q;
          if (res) {
            disponivel -= res.q * res.preco;
            log(`✓ comprei ${res.q}× ${c.nome} por ${fmt(res.q * res.preco)} de ouro`);
          } else log(`✗ a compra de ${c.nome} não se confirmou`);
          await sleep(800);
        }
        });
      } finally {
        comprando = false;
        rodando = false;
        desenharCompras();
      }
    }

    // ───────────── 7. Interface ─────────────
    const COR = { fundo: '#1e1428', borda: '#a855f7', txt: '#e9d5ff', dim: '#b9a5cc', on: '#a855f7', off: '#3b2a4a' };
    let statusEl = null;

    function atualizarBarra(status) {
      const p = document.getElementById('autohunt-painel');
      if (!p) return;
      p.querySelectorAll('[data-foco]').forEach((b) => {
        const on = b.dataset.foco === CONFIG.criterio;
        b.style.background = on ? COR.on : COR.off;
        b.style.color = on ? '#fff' : '#cbb8dd';
      });
      const pausa = p.querySelector('[data-pausa]');
      pausa.textContent = CONFIG.pausado ? '▶' : '⏸';
      pausa.title = CONFIG.pausado ? 'Retomar o AutoHunt' : 'Pausar o AutoHunt';
      p.style.opacity = CONFIG.pausado ? '0.6' : '1';
      const liga = (b, on, dica) => {
        if (!b) return;
        b.style.background = on ? COR.on : COR.off;
        b.style.color = on ? '#fff' : COR.txt;
        b.title = dica + (on ? ' — ligado' : ' — desligado');
      };
      liga(p.querySelector('[data-ultra]'), ultraLigado(), 'Modo ULTRA Economia do jogo');
      liga(p.querySelector('[data-motion]'), CONFIG.menosAnimacoes, 'Menos animações');
      if (status !== undefined) statusEl.textContent = status;
      else if (CONFIG.pausado) statusEl.textContent = 'pausado';
    }

    // Modo ULTRA Economia do próprio jogo: a escolha fica em localStorage "cfg-ultra" e o jogo põe a
    // classe "modo-ultra" no <html>. Liga pelo mesmo caminho do jogador (Configurações → ULTRA) e
    // desliga pelo "Voltar ao jogo" da caixa do ULTRA (ideia do PokeIdle Deck).
    const ultraLigado = () => document.documentElement.classList.contains('modo-ultra');
    async function sairUltra() {
      $('#ultra-sair')?.click();
      try { localStorage.setItem('cfg-ultra', '0'); } catch {}
      await esperar(() => !ultraLigado(), 3000);
    }
    async function entrarUltra() {
      const sw = $('#cfg-ultra');
      if (!sw || !visivel(sw)) {
        $('#btn-config')?.click();
        await esperar(() => visivel($('#cfg-ultra')), 3000);
      }
      $('#cfg-ultra')?.click();
      await esperar(ultraLigado, 2000);
      if (!ultraLigado()) log('ULTRA: não achei o interruptor do jogo (Configurações → Desempenho → Modo ULTRA Economia)');
    }
    // No ULTRA o jogo esconde o Mapa e o Market: sai, faz o que precisa e volta.
    async function comUltraFora(fn) {
      if (!ultraLigado()) return fn();
      log('saindo do ULTRA por um instante…');
      await sairUltra();
      await sleep(500);
      try {
        return await fn();
      } finally {
        await sleep(500);
        await entrarUltra();
        atualizarBarra();
      }
    }
    async function alternarUltra() {
      if (ultraLigado()) await sairUltra();
      else await entrarUltra();
      await sleep(300);
      log(`ULTRA ${ultraLigado() ? 'ligado' : 'desligado'}`);
      atualizarBarra();
    }

    function mudarFoco(f) {
      if (CONFIG.criterio === f) return;
      CONFIG.criterio = f;
      salvarPref('criterio', f);
      CACHE_RANK = null;
      log(`foco alterado para ${f}`);
      atualizarBarra('foco alterado, checando…');
      desenharStats();
      desenharMercado();
      checar('mudou o foco');
    }

    // Componente único: a barra 🎯 com um dropdown preso a ela (📊 ou 🛒). Arrastar a barra
    // ou o título do dropdown move os dois juntos; o dropdown abre para o lado da tela que tem espaço.
    const raizEl = () => document.getElementById('autohunt-painel');
    let modoDrop = null; // 'stats' | 'compras' | null

    function criarBarra() {
      if (raizEl()) return;
      const raiz = document.createElement('div');
      raiz.id = 'autohunt-painel';
      raiz.style.cssText =
        `position:fixed;z-index:99999;display:flex;flex-direction:column;align-items:flex-end;gap:6px;` +
        `max-width:calc(100vw - 16px);color:${COR.txt};`;
      const p = document.createElement('div');
      p.dataset.barra = '';
      p.style.cssText =
        `display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:8px;background:${COR.fundo};` +
        `border:1px solid ${COR.borda};font:600 12px system-ui,sans-serif;box-shadow:0 4px 12px #0008;user-select:none;max-width:100%`;
      const drop = document.createElement('div');
      drop.id = 'autohunt-drop';
      drop.style.cssText =
        `display:none;flex-direction:column;overflow:hidden;max-width:100%;background:${COR.fundo};border:1px solid ${COR.borda};` +
        `border-radius:10px;box-shadow:0 8px 28px #000a;font:12px system-ui,sans-serif;color:${COR.txt}`;
      raiz.append(p, drop);
      // No AutoHunt Deck a conta é gerenciada pelo 📋 Painel do app: a barra só aparece se pedirem.
      if (window.__AUTOHUNT_DECK && !lerPref('barraDeck', false)) raiz.dataset.oculta = '1';
      // o ULTRA do jogo esconde tudo no <body> que não é dele; a barra continua à vista
      if (!document.getElementById('autohunt-ultra-css')) {
        const st = document.createElement('style');
        st.id = 'autohunt-ultra-css';
        st.textContent =
          'html.modo-ultra body > div#autohunt-painel{display:flex !important}' +
          'html body > div#autohunt-painel[data-oculta]{display:none !important}';
        const n = $$('script').map((x) => x.nonce || x.getAttribute('nonce')).find(Boolean);
        if (n) st.nonce = n;
        document.head.appendChild(st);
      }
      const bt = 'border:0;border-radius:5px;padding:4px 8px;cursor:pointer;font:inherit';
      p.innerHTML =
        '<span title="AutoHunt — arraste para mover">🎯</span>' +
        `<button data-foco="xp" style="${bt}" title="Focar em XP do treinador por hora">XP</button>` +
        `<button data-foco="ouro" style="${bt}" title="Focar em ouro por hora">Gold</button>` +
        `<button data-stats style="${bt};background:${COR.off};color:${COR.txt}" title="Onde caçar? — estatísticas de todas as hunts">📊</button>` +
        `<button data-compras style="${bt};background:${COR.off};color:${COR.txt}" title="Auto compra de bolas, poções e revives">🛒</button>` +
        `<button data-mercado style="${bt};background:${COR.off};color:${COR.txt}" title="Vale comprar? — pokémon do Mercado melhores que o seu e em quanto tempo se pagam">💰</button>` +
        `<button data-ultra style="${bt};background:${COR.off};color:${COR.txt}" title="Modo ULTRA Economia do jogo (o mesmo interruptor das Configurações)">🔋</button>` +
        `<button data-motion style="${bt};background:${COR.off};color:${COR.txt}" title="Menos animações: deixa o jogo mais leve">🐢</button>` +
        `<button data-pausa style="${bt};background:${COR.off};color:${COR.txt}"></button>` +
        '<span data-status style="font-weight:400;opacity:.8;max-width:170px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span>';
      statusEl = p.querySelector('[data-status]');
      p.querySelectorAll('[data-foco]').forEach((b) => b.addEventListener('click', () => mudarFoco(b.dataset.foco)));
      p.querySelector('[data-stats]').addEventListener('click', () => alternarStats());
      p.querySelector('[data-compras]').addEventListener('click', () => alternarCompras());
      p.querySelector('[data-mercado]').addEventListener('click', () => alternarMercado());
      p.querySelector('[data-ultra]').addEventListener('click', () => alternarUltra());
      p.querySelector('[data-motion]').addEventListener('click', () => {
        MOVIMENTO.definir(!CONFIG.menosAnimacoes);
        log(`menos animações ${CONFIG.menosAnimacoes ? 'ligado' : 'desligado'}`);
        atualizarBarra();
      });
      p.querySelector('[data-pausa]').addEventListener('click', () => {
        CONFIG.pausado = !CONFIG.pausado;
        salvarPref('pausado', CONFIG.pausado);
        log(CONFIG.pausado ? 'pausado' : 'retomado');
        atualizarBarra(CONFIG.pausado ? 'pausado' : 'ativo');
        if (!CONFIG.pausado) checar('retomado');
      });
      arrastavel(p); // a barra inteira (fora dos botões) serve de alça
      document.body.appendChild(raiz);
      posicionar();
      addEventListener('resize', () => posicionar());
      atualizarBarra(CONFIG.pausado ? 'pausado' : 'ativo');
    }

    // Posiciona o componente pela posição da BARRA (canto superior esquerdo salvo em 'pos').
    // Barra na metade de baixo → dropdown abre para cima; na metade direita → alinha pela direita.
    function posicionar(posTemp) {
      const raiz = raizEl();
      if (!raiz) return;
      const barra = $('[data-barra]', raiz);
      const b = barra.getBoundingClientRect();
      const pos = posTemp || lerPref('pos', null) || { x: innerWidth - b.width - 12, y: innerHeight - b.height - 12 };
      const x = Math.max(0, Math.min(innerWidth - b.width, pos.x));
      const y = Math.max(0, Math.min(innerHeight - b.height, pos.y));
      const embaixo = y + b.height / 2 > innerHeight / 2;
      const direita = x + b.width / 2 > innerWidth / 2;
      Object.assign(raiz.style, {
        top: embaixo ? 'auto' : `${y}px`,
        bottom: embaixo ? `${innerHeight - y - b.height}px` : 'auto',
        left: direita ? 'auto' : `${x}px`,
        right: direita ? `${innerWidth - x - b.width}px` : 'auto',
        flexDirection: embaixo ? 'column-reverse' : 'column',
        alignItems: direita ? 'flex-end' : 'flex-start',
      });
      const drop = $('#autohunt-drop', raiz);
      if (drop) drop.style.maxHeight = `${Math.max(160, (embaixo ? y : innerHeight - y - b.height) - 18)}px`;
    }

    // Arrasta o componente inteiro, seja pela barra ou pelo título do dropdown.
    function arrastavel(alca) {
      if (!alca) return;
      alca.style.cursor = 'move';
      alca.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button,input,label,select')) return;
        e.preventDefault();
        const b = $('[data-barra]', raizEl()).getBoundingClientRect();
        const dx = e.clientX - b.left;
        const dy = e.clientY - b.top;
        let ultima = null;
        const mover = (ev) => {
          ultima = { x: Math.round(ev.clientX - dx), y: Math.round(ev.clientY - dy) };
          posicionar(ultima);
        };
        const soltar = () => {
          removeEventListener('pointermove', mover);
          removeEventListener('pointerup', soltar);
          if (ultima) {
            const bb = $('[data-barra]', raizEl()).getBoundingClientRect();
            salvarPref('pos', { x: Math.round(bb.left), y: Math.round(bb.top) });
          }
        };
        addEventListener('pointermove', mover);
        addEventListener('pointerup', soltar);
      });
    }

    // Abre o dropdown no modo pedido e devolve o elemento onde o conteúdo é desenhado.
    function abrirDrop(modo) {
      const drop = $('#autohunt-drop');
      if (!drop) return null;
      if (modoDrop !== modo) {
        pararTimersDrop();
        modoDrop = modo;
        drop.innerHTML = `<div id="autohunt-${modo}" style="display:flex;flex-direction:column;min-height:0;flex:1"></div>`;
      }
      drop.style.width =
        modo === 'stats' ? 'min(780px, calc(100vw - 16px))' : modo === 'mercado' ? 'min(880px, calc(100vw - 16px))' : 'min(560px, calc(100vw - 16px))';
      drop.style.display = 'flex';
      marcarBotoesDrop();
      posicionar();
      return drop.firstElementChild;
    }
    function fecharDrop() {
      pararTimersDrop();
      modoDrop = null;
      statsAberto = false;
      comprasAberto = false;
      mercadoAberto = false;
      const drop = $('#autohunt-drop');
      if (drop) {
        drop.style.display = 'none';
        drop.innerHTML = '';
      }
      marcarBotoesDrop();
    }
    function pararTimersDrop() {
      clearInterval(statsTimer);
      clearInterval(comprasTimer);
    }
    function marcarBotoesDrop() {
      const raiz = raizEl();
      if (!raiz) return;
      for (const [sel, modo] of [['[data-stats]', 'stats'], ['[data-compras]', 'compras'], ['[data-mercado]', 'mercado']]) {
        const b = $(sel, raiz);
        if (b) b.style.background = modoDrop === modo ? COR.on : COR.off;
      }
    }

    // Painel "Onde caçar?" com as estatísticas calculadas
    let statsAberto = false;
    let mercadoAberto = false;
    let statsMostrar = 25;
    let statsTimer = null;

    async function alternarStats(forcar) {
      const abrir = forcar ?? modoDrop !== 'stats';
      if (!abrir) return fecharDrop();
      const el = abrirDrop('stats');
      if (!el) return;
      statsAberto = true;
      comprasAberto = false;
      mercadoAberto = false;
      el.innerHTML = `<div style="padding:16px;opacity:.8">carregando dados do jogo…</div>`;
      try {
        await garantirDados();
        await catalogo();
      } catch (e) {
        el.innerHTML = `<div style="padding:16px">não consegui carregar os dados do jogo: ${esc(e?.message || e)}</div>`;
        return;
      }
      desenharStats();
      clearInterval(statsTimer);
      statsTimer = setInterval(() => {
        const painel = document.getElementById('autohunt-stats');
        if (statsAberto && !painel?.contains(document.activeElement)) desenharStats(); // não atrapalha quem está digitando
      }, 30_000);
    }

    // Bloco ⏱ Metas do painel 📊: próximo nível, nível alvo e ouro alvo.
    function metasHtml(lista) {
      const E = D.estado || {};
      const nivel = Number(E.level) || 0;
      const r = ritmoAtual(lista);
      const inp = `padding:2px 4px;border-radius:4px;border:1px solid ${COR.borda};background:#120c18;color:${COR.txt};text-align:right`;
      const tempo = (falta, porH) => {
        if (falta <= 0) return '<span style="color:#7ee08a">✓ já chegou</span>';
        if (!(porH > 0)) return `<span style="color:${COR.dim}">sem ritmo ainda</span>`;
        const h = falta / porH;
        const q = fmtQuando(h);
        return `<b>~${fmtTempo(h)}</b>${q ? ` <small style="color:${COR.dim}">(${q})</small>` : ''}`;
      };
      const metaNivel = Number(lerPref('metaNivel', null)) || 0;
      const metaOuro = Number(lerPref('metaOuro', null)) || 0;
      const faltaProx = xpFaltaAte(nivel + 1);
      const faltaNivel = metaNivel > nivel ? xpFaltaAte(metaNivel) : 0;
      const faltaOuro = Math.max(0, metaOuro - (Number(E.gold) || 0));
      const fonteXp = r.xpMedido ? `medido nos últimos ${r.min} min` : 'calculado para a hunt atual';
      const fonteOuro = r.ouroMedido ? `medido nos últimos ${r.min} min, já descontando compras` : 'calculado para a hunt atual';
      return `
        <div style="padding:6px 10px;display:flex;flex-wrap:wrap;align-items:center;gap:6px 16px;border-bottom:1px solid #ffffff14">
          <b title="Previsão no ritmo atual. Subindo de nível você libera hunts melhores, então na prática tende a ser um pouco mais rápido.">⏱ Metas</b>
          <span title="XP/h ${fonteXp}: ${fmt(r.xph)}">Nv ${nivel + 1}: falta ${fmt(faltaProx)} xp · ${tempo(faltaProx, r.xph)}</span>
          <label title="XP/h ${fonteXp}: ${fmt(r.xph)}">Nível
            <input data-meta-nivel type="number" min="${nivel + 1}" max="999" step="1" placeholder="${nivel + 5}" value="${metaNivel || ''}" style="width:52px;${inp}">
            ${metaNivel ? (metaNivel > nivel ? `falta ${fmt(faltaNivel)} xp · ${tempo(faltaNivel, r.xph)}` : tempo(0, 1)) : ''}
          </label>
          <label title="Ouro/h ${fonteOuro}: ${fmt(r.ouroh)}. Aceita 500 mil, 2,5 mi, 1 bi…">Ouro
            <input data-meta-ouro type="text" placeholder="ex.: 10 mi" value="${metaOuro ? esc(fmt(metaOuro)) : ''}" style="width:72px;${inp}">
            ${metaOuro ? `falta ${fmt(faltaOuro)} · ${tempo(faltaOuro, r.ouroh)}` : ''}
          </label>
          <small style="color:${COR.dim}">ritmo: ${fmt(r.xph)} xp/h · ${fmt(r.ouroh)} ouro/h ${r.xpMedido ? '● medido' : '(calculado)'}</small>
        </div>`;
    }

    // Abas do 📊: Hunts | 🔁 Meu time | ★ Prey
    let statsVista = 'hunts';
    function abasStatsHtml() {
      const ab = (v, rot, dica) =>
        `<button data-vista="${v}" title="${esc(dica)}" style="border:0;border-radius:5px;padding:3px 10px;cursor:pointer;font:600 12px system-ui;background:${statsVista === v ? COR.on : COR.off};color:${statsVista === v ? '#fff' : COR.txt}">${rot}</button>`;
      return `
        <div style="padding:6px 10px;display:flex;flex-wrap:wrap;gap:6px;border-bottom:1px solid #ffffff14">
          ${ab('hunts', 'Hunts', 'Ranking das hunts para o pokémon ativo')}
          ${ab('time', '🔁 Meu time', 'Qual pokémon seu rende mais (e onde)')}
          ${ab('prey', '★ Prey', 'Qual espécie escolher nas cartelas e se vale roletar de novo')}
          ${ab('upg', '🔧 Upgrades', 'O que deixa o seu pokémon mais forte: Mega, Z-Move, AoE e refino')}
          ${ab('shiny', '✨ Shiny Hunt', 'Onde caçar shiny e se vale mais do que farmar XP/ouro')}
          ${ab('shinyfrag', '🥚 Shiny & Fragmentos', 'Chance de shiny e de Fragmento de Ovo Shiny numa hunt à sua escolha, e qual bola usar')}
          ${ab('medido', '📦 Medido', 'O que aconteceu de verdade: shinies, capturas, bolas e drops por hunt')}
          ${ab('triagem', '🧺 Manter ou vender?', 'Quais pokémon seus vale manter, evoluir, anunciar ou vender no NPC')}
          ${ab('refino', '💠 Plano de refino', 'Em qual status colocar as pedras de refino, para qualquer pokémon seu')}
          ${ab('investir', '💸 Onde investir?', 'O que mais rende por ouro gasto: trocas grátis, compras no Mercado e roletadas do Prey')}
          ${ab('hist', '📈 Histórico', 'XP, ouro e abates por dia e por hunt')}
          ${ab('lives', '📺 Lives', 'Quais streamers oficiais do jogo (Twitch e Kick) estão ao vivo agora')}
          ${ab('log', '🧾 Log', 'O que o AutoHunt fez e o que aconteceu no jogo (mortes, Centro, poções)')}
        </div>`;
    }
    function htmlTime() {
      const t = avaliarTime();
      if (!t) return `<div style="padding:16px">esperando os dados do jogo…</div>`;
      const { lista, chave, ativoId, hAtual } = t;
      const ativo = lista.find((r) => r.pk.id === ativoId);
      const th = `text-align:right;padding:4px 6px;font-weight:600;color:${COR.dim}`;
      const td = 'text-align:right;padding:4px 6px;white-space:nowrap';
      const delta = (v) => (v > 0 ? `<small style="color:#7ee08a">+${fmt(v)}</small>` : v < 0 ? `<small style="color:#ff8a8a">−${fmt(-v)}</small>` : '<small>=</small>');
      const linhas = lista
        .slice(0, 25)
        .map((r, i) => {
          const pk = r.pk;
          const eh = pk.id === ativoId;
          const nome = pk.nome || CAT.esp.get(pk.speciesId)?.name || `#${pk.speciesId}`;
          const q = String(Math.round((Number(pk.quality) || 1) * 100) / 100).replace('.', ',');
          const dif = ativo ? r.melhor[chave] - ativo.melhor[chave] : 0;
          return `<tr style="${eh ? 'background:#a855f733;' : ''}border-top:1px solid #ffffff14">
            <td style="${td};color:${COR.dim}">${i + 1}</td>
            <td style="padding:4px 6px"><b>${pk.shiny ? '✨ ' : ''}${esc(nome)}</b>${eh ? ' <span style="color:#d8b4fe">◀ ativo</span>' : ''}<br><small style="color:${COR.dim}">Nv ${pk.level}${Number(pk.potencia) > 1 ? ' · P' + pk.potencia : ''} · Q ${q}${(pk.tipos || []).length ? ' · ' + esc(pk.tipos.join('/')) : ''}</small></td>
            <td style="padding:4px 6px"><small>${esc(r.melhor.nome)}${r.melhor.medida ? ' ●' : ''}</small><br><small style="color:${COR.dim}">Nv ${r.melhor.nivel} · risco ${Math.round(r.melhor.risco * 100)}%</small></td>
            <td style="${td}${chave === 'xph' ? ';font-weight:700' : ''}">${fmt(r.melhor.xph)}</td>
            <td style="${td}${chave === 'ouroh' ? ';font-weight:700' : ''}">${fmt(r.melhor.ouroh)}</td>
            <td style="${td}">${eh ? '' : delta(dif)}</td>
            <td style="${td}">${r.aqui ? fmt(r.aqui[chave]) : '<small>—</small>'}</td>
          </tr>`;
        })
        .join('');
      const melhorOutro = lista.find((r) => r.pk.id !== ativoId);
      const dica =
        ativo && melhorOutro && melhorOutro.melhor[chave] > ativo.melhor[chave] * 1.03
          ? `💡 <b>${esc(melhorOutro.pk.nome || CAT.esp.get(melhorOutro.pk.speciesId)?.name)}</b> rende ${Math.round((melhorOutro.melhor[chave] / ativo.melhor[chave] - 1) * 100)}% mais (${esc(melhorOutro.melhor.nome)}). Para trocar, mude o pokémon ativo no próprio jogo.`
          : '✓ O seu pokémon ativo já é o que mais rende no foco escolhido.';
      return `
        <div style="padding:6px 10px;color:${COR.dim};border-bottom:1px solid #ffffff14">${dica}</div>
        <table style="width:100%;border-collapse:collapse">
          <thead><tr>
            <th style="${th}">#</th><th style="${th};text-align:left">Pokémon</th><th style="${th};text-align:left">Melhor hunt</th>
            <th style="${th}">XP/h</th><th style="${th}">Ouro/h</th><th style="${th}">vs ativo</th>
            <th style="${th}" title="O que ele faria na hunt em que você está agora">Na ${esc(hAtual?.nome || 'hunt atual')}</th>
          </tr></thead>
          <tbody>${linhas}</tbody>
        </table>
        <div style="padding:6px 10px;color:${COR.dim};font-size:11px">Simula os ${Math.min(40, t.total)} pokémon mais fortes que você pode usar (até o seu nível + 5), com o dia sazonal, o Prey e as medidas ● de cada um.</div>`;
    }
    function htmlPrey() {
      const a = analisarPrey();
      if (!a) return `<div style="padding:16px">esperando os dados do jogo…</div>`;
      const { chave, horasRest } = a;
      const un = chave === 'ouroh' ? 'ouro/h' : 'xp/h';
      const rotBonus = { dano: 'Dano', defesa: 'Defesa', captura: 'Captura', spawn: 'Spawn' };
      const cards = a.cartelas
        .map((c) => {
          const tit = `<b>Cartela ${c.i + 1}</b>`;
          if (c.travada) return `<div style="padding:8px 10px;border-bottom:1px solid #ffffff14">${tit} · 🔒 bloqueada (libera por ${a.cartela2Diamantes ?? 100} 💎 no jogo)</div>`;
          if (c.vazia) return `<div style="padding:8px 10px;border-bottom:1px solid #ffffff14">${tit} · ainda não roletada hoje: faça a roletada <b>grátis</b> no jogo (Bolsa → Prey) e volte aqui.</div>`;
          const top = c.opcoes[0];
          const ops = c.opcoes
            .map(
              (o) =>
                `<tr style="border-top:1px solid #ffffff10${o.escolhida ? ';background:#a855f733' : ''}"><td style="padding:2px 6px">${esc(o.nome)}${o.escolhida ? ' <span style="color:#d8b4fe">◀ escolhida</span>' : c.pk == null && o === top && o.g > 0 ? ' <span style="color:#7ee08a">◀ escolha esta</span>' : ''}</td><td style="padding:2px 6px;color:${COR.dim}"><small>${o.hunt ? esc(o.hunt) : 'não muda a sua melhor hunt'}</small></td><td style="padding:2px 6px;text-align:right">${o.g > 0 ? `<span style="color:#7ee08a">+${fmt(o.g)}</span>` : '<small>—</small>'}</td></tr>`
            )
            .join('');
          const rol = c.roletas
            .map((r) => {
              if (r.imprevisivel) return `<li>Roletar <b>pokémon</b> (${fmt(r.custo)} de ouro): sorteia 9 espécies novas — não dá para prever.</li>`;
              // |delta| minúsculo = nenhuma opção desta roletada mexe na sua melhor hunt
              const nada = Math.abs(r.delta) < 1 && r.ev < 1;
              const porque = nada ? ' (nenhum resultado muda a sua melhor hunt)' : r.delta < 0 ? ' (na média piora: o atual já está acima da média)' : '';
              const veredito =
                chave === 'ouroh'
                  ? r.vale
                    ? `<b style="color:#7ee08a">✅ vale</b> (ganho esperado ${fmt(r.ganhoTotal)} &gt; custo)`
                    : `<b style="color:#ff8a8a">❌ não vale</b>${porque || ` (ganho esperado ${fmt(Math.max(0, r.ganhoTotal))} &lt; custo)`}`
                  : r.delta > 0
                    ? `esperado <b>+${fmt(r.delta)} ${un}</b> = +${fmt(r.ganhoTotal)} xp até o fim do dia, por ${fmt(r.custo)} de ouro`
                    : `<b style="color:#ff8a8a">❌ não vale</b>${porque}`;
              return `<li>Roletar <b>${r.nome}</b> (${fmt(r.custo)} de ouro): ${veredito}</li>`;
            })
            .join('');
          return `
            <div style="padding:8px 10px;border-bottom:1px solid #ffffff14">
              ${tit} · ${rotBonus[c.bonus] || c.bonus} ${'★'.repeat(c.est)} ·
              ${c.pk != null ? `agora rende <b style="color:#7ee08a">+${fmt(c.gAtual)} ${un}</b>` : '<b style="color:#fcd34d">escolha a espécie no jogo</b>'}
              ${c.bonus === 'captura' ? `<br><small style="color:${COR.dim}">Captura não muda XP nem ouro (só ajuda a capturar).</small>` : ''}${c.bonus === 'spawn' ? `<br><small style="color:${COR.dim}">Spawn: no modelo o ganho é pequeno (mais selvagens por onda só diluem a pausa entre ondas). Confira com o ● medido depois de uns minutos na hunt.</small>` : ''}
              <table style="width:100%;border-collapse:collapse;margin:6px 0">${ops}</table>
              ${!(top?.g > 0) && c.bonus !== 'captura'
                ? `<div style="color:#fcd34d;margin-bottom:4px">${
                    c.bonus === 'spawn'
                      ? `Com Spawn, nenhuma opção muda o seu ganho de forma visível no modelo (nem as espécies da sua ${esc(c.huntBase || 'hunt')}). Para XP/ouro, Dano é o bônus que mais rende.`
                      : `Nenhuma destas espécies faz outra hunt passar a sua ${esc(c.huntBase || 'atual')}, então hoje esta cartela não rende nada no seu foco.${
                          c.alvos?.length && !c.opcoes.some((o) => c.alvos.includes(o.nome))
                            ? ` As que renderiam são as da ${esc(c.huntBase)}: <b>${esc(c.alvos.join(', '))}</b> (só a roletada de pokémon pode trazê-las).`
                            : ''
                        }`
                  }</div>`
                : ''}
              <ul style="margin:4px 0 0 18px;padding:0">${rol}</ul>
            </div>`;
        })
        .join('');
      const hora = new Date(a.fim).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      return `
        <div style="padding:6px 10px;color:${COR.dim};border-bottom:1px solid #ffffff14">
          O Prey vale até as <b style="color:${COR.txt}">${hora}</b> (faltam ${fmtTempo(horasRest)}). Ganhos em ${un} sobre a sua melhor hunt sem a cartela, no foco escolhido.
        </div>
        ${cards}
        <div style="padding:6px 10px;color:${COR.dim};font-size:11px">Estrelas: chances do jogo (55% 1★ · 30% 2★ · 10% 3★ · 4,5% 4★ · 0,5% 5★). Roletar troca o valor atual por um sorteio novo, então pode piorar. A extensão não roleta nem escolhe sozinha: faça no jogo.</div>`;
    }

    // ✨ Shiny/h: tempo médio para capturar um shiny
    function fmtIntervalo(h) {
      if (!Number.isFinite(h) || h <= 0) return '—';
      if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
      if (h < 48) return `${Math.round(h)} h`;
      if (h < 24 * 365) return `${(h / 24).toLocaleString('pt-BR', { maximumFractionDigits: h < 240 ? 1 : 0 })} dias`;
      return 'mais de 1 ano';
    }
    function celShiny(r, info) {
      if (!info || !info.bola) return '<small title="Sem pokebola: o brilho só é sorteado no arremesso">—</small>';
      if (!(r.shinyh > 0)) return '<small title="Nenhuma espécie desta hunt tem forma shiny">—</small>';
      const pc = r.shinyh / r.shinyEnc;
      const dica =
        `Arremessando ${info.bola.nome} em todo selvagem derrubado (${Math.round(r.kph)}/h): o shiny aparece em 1 a cada ${fmt(1 / (info.chance))} arremessos e a bola fecha em ${(pc * 100).toFixed(1).replace('.', ',')}% deles. ` +
        `Média — a sorte varia muito. ${info.boostCap > 1 ? "Com o Capture Boost. " : ""}Não conta o Prey de captura.${info.auto ? '' : ' Seu auto-ball (VIP) não está lançando: só vale se você arremessar na mão.'}`;
      return `<span title="${esc(dica)}">${info.auto ? '' : '👋 '}${fmtIntervalo(1 / r.shinyh)}</span>`;
    }
    function linhaShiny(info, lista) {
      if (!info) return '';
      const top = info.bola ? (lista || []).reduce((m, r) => (r.shinyh > (m?.shinyh || 0) ? r : m), null) : null;
      const melhor = top ? ` · melhor p/ shiny: <span title="Hunt liberada com mais shiny por hora">${esc(top.nome)} (1 a cada ${fmtIntervalo(1 / top.shinyh)})</span>` : '';
      const bola = info.bola ? `${esc(info.bola.nome)}${info.auto ? '' : ' (na mão)'}` : 'sem pokebola';
      return ` · ✨ 1 em ${fmt(1 / info.chance)}${info.boost > 1 ? ' (Shiny Boost)' : ''} · ${bola}${info.boostCap > 1 ? ' ×2 (Capture Boost)' : ''}${melhor}`;
    }

    // ── ✨ Aba "Shiny & Fragmentos": probabilidades numa hunt escolhida ──
    // Só conta, em cima dos dados que o jogo já mandou para a página: não envia nada ao servidor,
    // não clica em nada e não muda a hunt. Eventos raros e independentes por abate → processo de Poisson.
    const nvTxt = (n) => (Number(n) || 0).toLocaleString('pt-BR');
    let simSlug = lerPref('simHunt', null);
    let simHoras = Number(lerPref('simHoras', null)) || 24;
    const HORIZONTES = [1, 8, 24, 168, 720];
    const pctTxt = (p) => {
      if (!Number.isFinite(p) || p <= 0) return '0%';
      if (p >= 0.9995) return '&gt;99,9%';
      const v = p * 100;
      return v.toLocaleString('pt-BR', { maximumFractionDigits: v < 0.01 ? 4 : v < 0.1 ? 3 : v < 10 ? 2 : 1 }) + '%';
    };
    const umEmTxt = (p) => (p > 0 ? `1 em ${fmt(1 / p)}` : '—');
    const rotHoras = (h) => (h < 24 || h % 24 ? `${h}h` : `${h / 24} dia${h / 24 > 1 ? 's' : ''}`);
    const tempoTxt = (h) => (!Number.isFinite(h) ? '—' : h > 24 * 365 * 3 ? 'mais de 3 anos' : fmtTempo(h));
    // Poisson: chance de pelo menos k eventos quando a média esperada é mu.
    function pAoMenos(k, mu) {
      if (k <= 0) return 1;
      if (!(mu > 0)) return 0;
      let termo = Math.exp(-mu);
      let soma = termo;
      for (let i = 1; i < k; i++) {
        termo *= mu / i;
        soma += termo;
      }
      return Math.max(0, Math.min(1, 1 - soma));
    }
    // Horas até ter chance q de juntar k eventos, a lambda eventos por hora.
    function horasParaChance(k, lambda, q) {
      if (!(lambda > 0) || k <= 0) return k <= 0 ? 0 : Infinity;
      let lo = 0;
      let hi = k / lambda;
      while (pAoMenos(k, lambda * hi) < q && hi < 1e9) hi *= 2;
      for (let i = 0; i < 60; i++) {
        const m = (lo + hi) / 2;
        if (pAoMenos(k, lambda * m) < q) lo = m;
        else hi = m;
      }
      return hi;
    }
    // Fragmento de Ovo Shiny: chance por selvagem derrotado na hunt (regra de shared/ovo-shiny.mjs).
    const chanceFrag = (h) => {
      const ovo = CAT?.mods?.ovo;
      try {
        return h && ovo?.chanceFragmentoOvoShiny ? Number(ovo.chanceFragmentoOvoShiny(h)) || 0 : 0;
      } catch {
        return 0;
      }
    };
    function infoFragmento(h) {
      const ovo = CAT?.mods?.ovo;
      if (!ovo?.chanceFragmentoOvoShiny) return null;
      const E = D.estado || {};
      const degraus = ovo.DEGRAUS_FRAGMENTO_OVO_SHINY || [];
      const degrau = ovo.degrauFragmentoOvoShiny ? ovo.degrauFragmentoOvoShiny(h.nivel) : 0;
      const outland = h.area === 'outland';
      const prox = outland ? null : (degraus.find((n) => n > h.nivel) ?? null);
      const custo = Number(D.welcome?.ovoShiny?.custo) || Number(E.ovoShiny?.custo) || Number(ovo.CUSTO_FRAGMENTOS_OVO_SHINY) || 10;
      const tem = Number(E.items?.[ovo.FRAGMENTO_OVO_SHINY_ID]) || 0;
      return {
        chance: chanceFrag(h),
        degrau,
        degraus: degraus.length,
        outland,
        prox,
        chanceProx: prox != null && ovo.chanceDoDegrauOvoShiny ? Number(ovo.chanceDoDegrauOvoShiny(degrau + 1)) || 0 : 0,
        custo,
        tem,
        prontos: Math.floor(tem / custo),
        falta: custo - (tem % custo),
        nivelMin: Number(ovo.NIVEL_MIN_FRAGMENTO_OVO_SHINY) || 5000,
      };
    }
    function htmlShinyFrag(lista, ctx) {
      const nivelTr = Number(ctx.E.level) || 1;
      const hunts = (ctx.W.hunts || [])
        .filter((h) => h.especies?.length)
        .slice()
        .sort((a, b) => a.nivel - b.nivel || String(a.nome).localeCompare(String(b.nome)));
      if (!hunts.length) return `<div style="padding:16px">esperando a lista de hunts do jogo…</div>`;
      if (!simSlug || !hunts.some((h) => h.slug === simSlug)) {
        const aqui = slugAtual();
        simSlug = aqui && hunts.some((h) => h.slug === aqui) ? aqui : lista[0]?.slug || hunts[0].slug;
      }
      const h = hunts.find((x) => x.slug === simSlug);
      const liberada = h.nivel <= nivelTr;
      let r = lista.find((x) => x.slug === h.slug) || null;
      if (!r) {
        r = avaliar(ctx, h);
        if (r) r = aplicarMedida(r, ctx.pk.id);
      }
      const sh = ctx.shiny;
      const fr = infoFragmento(h);
      const inp = `padding:2px 4px;border-radius:4px;border:1px solid ${COR.borda};background:#120c18;color:${COR.txt}`;
      const th = 'text-align:right;padding:3px 6px;font-weight:600;color:' + COR.dim;
      const td = 'text-align:right;padding:3px 6px;white-space:nowrap';
      const opcoes = hunts
        .map(
          (x) =>
            `<option value="${esc(x.slug)}"${x.slug === h.slug ? ' selected' : ''}>Nv ${nvTxt(x.nivel)} · ${esc(x.nome)} (${esc(x.area)})${x.nivel > nivelTr ? ' 🔒' : ''}${chanceFrag(x) > 0 ? ' 🥚' : ''}</option>`
        )
        .join('');
      const topo = `
        <div data-sim-topo style="padding:8px 10px;display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;border-bottom:1px solid #ffffff14">
          <label>Simular hunt <select data-sim-hunt style="max-width:330px;${inp}">${opcoes}</select></label>
          <label title="Além de 1h, 8h, 1 dia, 7 dias e 30 dias">e também em <input data-sim-horas type="number" min="1" max="8760" step="1" value="${simHoras}" style="width:60px;text-align:right;${inp}"> horas</label>
          <small style="color:${COR.dim}">🔒 = ainda não liberada · 🥚 = cai Fragmento de Ovo Shiny</small>
        </div>`;
      if (!r) return topo + `<div style="padding:16px">não conheço as espécies desta hunt no catálogo do jogo.</div>`;

      const kph = r.kph;
      const fonteKph = r.medida ? `● ${Math.round(kph)} abates/h (medido)` : `${Math.round(kph)} abates/h (estimado)`;
      const aviso = !liberada
        ? `<div style="padding:6px 10px;color:#fcd34d">🔒 Esta hunt pede Nv ${nvTxt(h.nivel)} (você está no ${nvTxt(nivelTr)}). Os números abaixo supõem que você já caçasse lá com o pokémon ativo.</div>`
        : '';
      const riscoTxt = `<span style="color:${r.risco >= 1 ? '#ff5d5d' : r.risco >= 0.5 ? '#ffb74d' : '#7ee08a'}">risco ${Math.round(r.risco * 100)}%</span>`;
      const cab = `
        <div style="padding:8px 10px;border-bottom:1px solid #ffffff14">
          <b style="font-size:13px">${esc(h.nome)}</b> <span style="color:${COR.dim}">· ${esc(h.area)} · Nv ${nvTxt(h.nivel)}</span>${h.slug === slugAtual() ? ' <span style="color:#d8b4fe">◀ aqui</span>' : ''}<br>
          <small style="color:${COR.dim}">com ${esc(ctx.pk.nome)} Nv ${ctx.pk.level}: ${fonteKph} · ${riscoTxt}</small>
        </div>${aviso}`;

      // ── Shiny ──
      const temBola = !!sh?.bola;
      const lambdaVer = temBola ? r.shinyEnc || 0 : 0; // shinies que aparecem por hora (o brilho só é sorteado no arremesso)
      const lambdaCap = r.shinyh || 0; // shinies capturados por hora
      const porAbateVer = kph > 0 ? lambdaVer / kph : 0;
      const porAbateCap = kph > 0 ? lambdaCap / kph : 0;
      const fechaPct = lambdaVer > 0 ? lambdaCap / lambdaVer : 0;
      let blocoShiny;
      if (!sh) {
        blocoShiny = `<div style="padding:8px 10px;color:${COR.dim}">O jogo não mandou a chance de shiny nesta sessão.</div>`;
      } else {
        const totPts = h.especies.reduce((s, e) => s + (e.pontos || 0), 0) || 1;
        const linhasEsp = h.especies
          .map((se) => ({ se, s: CAT.esp.get(se.pokeId), parte: (se.pontos || 0) / totPts }))
          .filter((x) => x.s)
          .sort((a, b) => b.parte - a.parte)
          .map(({ se, s, parte }) => {
            const temSh = sh.tem(se.pokeId);
            const cap = temSh && temBola ? sh.pCap(s) : 0;
            return `<tr style="border-top:1px solid #ffffff10">
              <td style="padding:3px 6px">${esc(s.name || '#' + se.pokeId)}</td>
              <td style="${td}">${pctTxt(parte)}</td>
              <td style="${td}">${temSh ? '✨' : '<small style="color:' + COR.dim + '">sem shiny</small>'}</td>
              <td style="${td}">${temSh && temBola ? pctTxt(cap) : '—'}</td>
              <td style="${td}">${temSh && temBola ? umEmTxt(sh.chance * parte * cap) : '—'}</td>
            </tr>`;
          })
          .join('');
        const resumo = temBola
          ? `Brilho: <b>1 em ${fmt(1 / sh.chance)}</b> por arremesso${sh.boost > 1 ? ' (com Shiny Boost)' : ''} · bola: <b>${esc(sh.bola.nome)}</b>${sh.auto ? '' : ' <span style="color:#fcd34d">(👋 auto-ball desligado: conta como se você arremessasse em todos)</span>'}${sh.boostCap > 1 ? ' · Capture Boost ×2' : ''}<br>
             Por abate: aparece shiny <b>${umEmTxt(porAbateVer)}</b> · captura shiny <b>${umEmTxt(porAbateCap)}</b> · a bola fecha em <b>${pctTxt(fechaPct)}</b> dos shinies desta hunt`
          : `<span style="color:#fcd34d">Sem pokébola na mochila: o brilho só é sorteado quando você arremessa, então aqui não sai shiny.</span>`;
        blocoShiny = `
          <div style="${CARD}">
            <b>✨ Shiny nesta hunt</b><br><small style="color:${COR.dim}">${resumo}</small>
            <table style="width:100%;border-collapse:collapse;margin-top:6px">
              <thead><tr><th style="${th};text-align:left">Espécie</th><th style="${th}" title="Parte dos spawns (pontos da hunt; não conta o Prey de spawn)">Spawns</th><th style="${th}">Forma shiny</th><th style="${th}" title="Chance da sua bola fechar nesta espécie">Bola fecha</th><th style="${th}" title="Chance de capturar um shiny desta espécie a cada abate na hunt">Shiny capturado</th></tr></thead>
              <tbody>${linhasEsp}</tbody>
            </table>
          </div>`;
      }

      // ── 🎯 Qual bola usar: shiny capturado por hora e ouro gasto por shiny, bola a bola ──
      const blocoBolas = sh ? htmlBolas(ctx, h, r) : '';

      // ── Fragmentos ──
      let blocoFrag;
      const lambdaFrag = fr ? fr.chance * kph : 0;
      if (!fr) {
        blocoFrag = `<div style="${CARD};color:${COR.dim}">🥚 Não consegui carregar a regra dos fragmentos do jogo (shared/ovo-shiny.mjs).</div>`;
      } else {
        const posse = `Você tem <b>${fmt(fr.tem)}</b> fragmento${fr.tem === 1 ? '' : 's'}${fr.prontos ? ` · <span style="color:#7ee08a">já dá para fabricar ${fr.prontos} Ovo${fr.prontos > 1 ? 's' : ''} Shiny</span>` : ''} · faltam <b>${fr.falta}</b> para o ${fr.prontos ? 'próximo ' : ''}ovo (${fr.custo} por ovo)`;
        let porque;
        if (fr.chance > 0) {
          porque = `Por abate: <b>${umEmTxt(fr.chance)}</b> (${pctTxt(fr.chance)}) · faixa ${fr.degrau} de ${fr.degraus} · <b>${(lambdaFrag).toLocaleString('pt-BR', { maximumFractionDigits: 4 })}</b> fragmentos/h${
            fr.prox != null ? `<br>Na próxima faixa (hunts Nv ${nvTxt(fr.prox)}+) sobe para ${umEmTxt(fr.chanceProx)}.` : ''
          }`;
        } else if (fr.outland) {
          porque = 'Hunts de Outland não dão Fragmento de Ovo Shiny.';
        } else {
          porque = `Fragmento só cai em hunts de Nv ${nvTxt(fr.nivelMin)}+ (Unova em diante). Esta é Nv ${nvTxt(h.nivel)}.`;
        }
        blocoFrag = `
          <div style="${CARD}">
            <b>🥚 Fragmento de Ovo Shiny</b><br>
            <small style="color:${COR.dim}">${porque}<br>${posse}</small>
          </div>`;
      }

      // ── Chances por período ──
      const horizontes = [...new Set([...HORIZONTES, simHoras])].sort((a, b) => a - b);
      const linhasT = horizontes
        .map((t) => {
          const destaque = t === simHoras && !HORIZONTES.includes(t) ? 'background:#a855f722;' : '';
          return `<tr style="${destaque}border-top:1px solid #ffffff10">
            <td style="padding:3px 6px">${rotHoras(t)} <small style="color:${COR.dim}">(${fmt(kph * t)} abates)</small></td>
            <td style="${td}">${pctTxt(1 - Math.exp(-lambdaVer * t))}</td>
            <td style="${td}">${pctTxt(1 - Math.exp(-lambdaCap * t))}</td>
            <td style="${td}">${lambdaFrag > 0 ? (lambdaFrag * t).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : '—'}</td>
            <td style="${td}">${lambdaFrag > 0 ? pctTxt(pAoMenos(1, lambdaFrag * t)) : '—'}</td>
            <td style="${td}">${lambdaFrag > 0 && fr ? pctTxt(pAoMenos(fr.falta, lambdaFrag * t)) : '—'}</td>
          </tr>`;
        })
        .join('');
      const tempos = (k, lambda) =>
        lambda > 0
          ? `média <b>${tempoTxt(k / lambda)}</b> · 50% de chance em ${tempoTxt(horasParaChance(k, lambda, 0.5))} · 90% em ${tempoTxt(horasParaChance(k, lambda, 0.9))}`
          : '<span style="color:' + COR.dim + '">não acontece nesta hunt</span>';
      const blocoTempo = `
        <div style="${CARD}">
          <b>⏳ Chances caçando sem parar nesta hunt</b>
          <table style="width:100%;border-collapse:collapse;margin-top:6px">
            <thead><tr>
              <th style="${th};text-align:left">Período</th>
              <th style="${th}" title="Chance de aparecer pelo menos 1 shiny (arremessando em todos)">Ver ≥1 shiny</th>
              <th style="${th}" title="Chance de capturar pelo menos 1 shiny">Capturar ≥1 shiny</th>
              <th style="${th}" title="Fragmentos esperados (média)">Fragmentos (média)</th>
              <th style="${th}">≥1 fragmento</th>
              <th style="${th}" title="Chance de juntar os fragmentos que faltam para o próximo Ovo Shiny">Completar o ovo</th>
            </tr></thead>
            <tbody>${linhasT}</tbody>
          </table>
          <div style="margin-top:6px;line-height:1.6">
            ✨ Capturar 1 shiny: ${tempos(1, lambdaCap)}<br>
            🥚 Próximo Ovo Shiny (${fr ? fr.falta : '?'} fragmento${fr?.falta === 1 ? '' : 's'}): ${fr ? tempos(fr.falta, lambdaFrag) : '—'}
          </div>
        </div>`;

      // ── Melhores hunts liberadas ──
      const corR = (x) => (x >= 1 ? '#ff5d5d' : x >= 0.5 ? '#ffb74d' : '#7ee08a');
      const btnSim = (slug) =>
        slug === h.slug
          ? '<small style="color:#d8b4fe">◀</small>'
          : `<button data-sim-slug="${esc(slug)}" style="border:0;border-radius:5px;padding:1px 8px;cursor:pointer;background:${COR.off};color:${COR.txt}" title="Simular esta hunt aqui em cima">ver</button>`;
      const topFrag = lista
        .map((x) => ({ x, fh: chanceFrag(huntPorSlug(x.slug)) * x.kph }))
        .filter((o) => o.fh > 0)
        .sort((a, b) => b.fh - a.fh)
        .slice(0, 8);
      const topSh = lista
        .filter((x) => x.shinyh > 0)
        .slice()
        .sort((a, b) => b.shinyh - a.shinyh)
        .slice(0, 8);
      const tabTop = (rot, linhas, val) =>
        `<div style="flex:1;min-width:260px"><b>${rot}</b>
          <table style="width:100%;border-collapse:collapse;margin-top:4px">${
            linhas.length
              ? linhas.join('')
              : `<tr><td style="padding:3px 6px;color:${COR.dim}">${val}</td></tr>`
          }</table></div>`;
      const linhaTop = (x, txt) =>
        `<tr style="border-top:1px solid #ffffff10"><td style="padding:3px 6px">${esc(x.nome)} <small style="color:${COR.dim}">Nv ${nvTxt(x.nivel)}</small></td><td style="${td}">${txt}</td><td style="${td};color:${corR(x.risco)}"><small>${Math.round(x.risco * 100)}%</small></td><td style="${td}">${btnSim(x.slug)}</td></tr>`;
      const falta = fr?.falta || 10;
      const blocoTop = `
        <div style="${CARD};display:flex;flex-wrap:wrap;gap:10px 18px">
          ${tabTop('🥚 Mais fragmentos (suas hunts liberadas)', topFrag.map((o) => linhaTop(o.x, `ovo em ${tempoTxt(falta / o.fh)}`)), `Nenhuma hunt liberada dá fragmento ainda (precisa de hunt Nv ${nvTxt(fr?.nivelMin || 5000)}+).`)}
          ${tabTop('✨ Mais shiny capturado (suas hunts liberadas)', topSh.map((x) => linhaTop(x, `1 a cada ${tempoTxt(1 / x.shinyh)}`)), temBola ? 'Nenhuma hunt liberada com shiny.' : 'Sem pokébola: não sai shiny.')}
        </div>`;

      const nota = `
        <div style="padding:6px 10px;color:${COR.dim};font-size:11px">
          São médias e probabilidades: a sorte varia muito (dá para passar do tempo de 90% sem nada). Supõe caçar sem parar,
          um arremesso em cada selvagem derrubado e o fragmento sorteado a cada selvagem derrotado, como o jogo mostra na bancada do Ovo Shiny.
          Não conta o Prey de captura nem um possível bônus de loot no fragmento. A extensão só calcula: não muda nada no jogo.
        </div>`;
      return topo + cab + blocoShiny + blocoBolas + blocoFrag + blocoTempo + blocoTop + nota;
    }

    // Uma bola por selvagem derrubado (auto-ball). Para cada bola: chance média de fechar num shiny desta hunt,
    // shinies capturados por hora, ouro gasto por hora em bolas e ouro gasto por shiny capturado.
    function htmlBolas(ctx, h, r) {
      const B = bolasDaHunt(ctx, h, r);
      if (!B) return '';
      const { linhas, barata, atual, maisShiny } = B;
      const td = 'text-align:right;padding:3px 6px;white-space:nowrap';
      const th = 'text-align:right;padding:3px 6px;font-weight:600;color:' + COR.dim;
      const ouroHunt = Number(r.ouroh) || 0;
      const sh = ctx.shiny;
      return htmlBolasTabela({ linhas, barata, atual, maisShiny, td, th, ouroHunt, sh });
    }
    function bolasDaHunt(ctx, h, r) {
      const W = ctx.W;
      const sh = ctx.shiny;
      const kph = r.kph;
      const bolas = (W.catalogoBolas || []).filter((b) => Number(b.catchRate) > 0);
      if (!bolas.length || !(kph > 0)) return null;
      const totPts = h.especies.reduce((s, e) => s + (e.pontos || 0), 0) || 1;
      const esp = h.especies
        .map((se) => ({ s: CAT.esp.get(se.pokeId), parte: (se.pontos || 0) / totPts, temSh: sh.tem(se.pokeId) }))
        .filter((x) => x.s);
      const medidas = RAST.hunts[h.slug]?.bolas || {};
      const tem = (b) => Number(D.estado?.balls?.[b.id]) || 0;
      const linhas = bolas
        .map((b) => {
          const cr = Number(b.catchRate) || 1;
          let shK = 0; // shiny capturado por abate
          let capMedia = 0; // chance média de fechar (qualquer selvagem), para comparar com o medido
          for (const x of esp) {
            const p = Math.min(1, chanceDeCaptura(W, x.s, cr) * sh.boostCap);
            capMedia += p * x.parte;
            if (x.temSh) shK += sh.chance * x.parte * p;
          }
          const preco = b.compravel && Number(b.priceGold) > 0 ? Number(b.priceGold) : 0;
          const shH = shK * kph;
          const ouroH = preco * kph;
          const m = medidas[b.id];
          return { b, preco, shH, ouroH, porShiny: shH > 0 && preco ? ouroH / shH : Infinity, capMedia, m, tem: tem(b) };
        })
        .filter((x) => x.preco > 0 || x.tem > 0 || x.m)
        .sort((a, z) => a.porShiny - z.porShiny || z.shH - a.shH);
      if (!linhas.length) return null;
      const compraveis = linhas.filter((x) => x.preco > 0 && x.shH > 0);
      const barata = compraveis[0];
      const atual = sh.bola ? linhas.find((x) => x.b.id === sh.bola.id) : null;
      const maisShiny = compraveis.slice().sort((a, z) => z.shH - a.shH)[0];
      return { linhas, barata, atual, maisShiny };
    }
    function htmlBolasTabela({ linhas, barata, atual, maisShiny, td, th, ouroHunt, sh }) {
      const corpo = linhas
        .map((x) => {
          const ehAtual = atual && x.b.id === atual.b.id;
          const pctOuro = ouroHunt > 0 && x.ouroH > 0 ? ` <small style="color:${x.ouroH > ouroHunt ? '#ff8a8a' : COR.dim}">(${Math.round((x.ouroH / ouroHunt) * 100)}% do ouro/h)</small>` : '';
          const med = x.m && x.m[0] >= 20 ? `<br><small style="color:#d8b4fe" title="Medido nesta hunt: ${x.m[1]} de ${x.m[0]} arremessos fecharam">● ${pctTxt(x.m[1] / x.m[0])} medido</small>` : '';
          return `<tr style="${ehAtual ? 'background:#a855f733;' : ''}border-top:1px solid #ffffff10">
            <td style="padding:3px 6px">${esc(x.b.nome)}${ehAtual ? ' <span style="color:#d8b4fe">◀ sua</span>' : ''}${x === barata ? ' <span style="color:#7ee08a">mais barato</span>' : ''}${x === maisShiny && x !== barata ? ' <span style="color:#fcd34d">mais shiny</span>' : ''}<br><small style="color:${COR.dim}">${x.preco ? fmt(x.preco) + ' de ouro' : 'não vende por ouro'} · você tem ${fmt(x.tem)}</small></td>
            <td style="${td}" title="Chance média de a bola fechar num selvagem desta hunt (modelo)">${pctTxt(x.capMedia)}${med}</td>
            <td style="${td}">${x.shH > 0 ? `1 a cada ${tempoTxt(1 / x.shH)}` : '—'}</td>
            <td style="${td}">${x.ouroH > 0 ? fmt(x.ouroH) + pctOuro : '—'}</td>
            <td style="${td}${x === barata ? ';font-weight:700;color:#7ee08a' : ''}">${Number.isFinite(x.porShiny) ? fmt(x.porShiny) : '—'}</td>
          </tr>`;
        })
        .join('');
      let veredito = '';
      if (barata && atual && atual.b.id !== barata.b.id && Number.isFinite(atual.porShiny)) {
        veredito = `Trocar <b>${esc(atual.b.nome)}</b> por <b>${esc(barata.b.nome)}</b> gasta ${Math.round((1 - barata.porShiny / atual.porShiny) * 100)}% menos ouro por shiny${
          barata.shH < atual.shH ? `, mas o shiny demora mais (${tempoTxt(1 / barata.shH)} em vez de ${tempoTxt(1 / atual.shH)})` : ' e ainda sai mais rápido'
        }.`;
      } else if (barata && atual && atual.b.id === barata.b.id) {
        veredito = `A sua <b>${esc(atual.b.nome)}</b> já é a que gasta menos ouro por shiny nesta hunt.`;
      }
      if (maisShiny && barata && maisShiny !== barata) {
        veredito += ` Para o shiny sair mais rápido: <b>${esc(maisShiny.b.nome)}</b> (1 a cada ${tempoTxt(1 / maisShiny.shH)}, ${fmt(maisShiny.porShiny)} de ouro por shiny).`;
      }
      return `
        <div style="${CARD}">
          <b>🎯 Qual bola usar nesta hunt</b>${sh.boostCap > 1 ? ' <small style="color:#7ee08a">(com Capture Boost)</small>' : ''}
          ${veredito ? `<div style="margin:4px 0">${veredito}</div>` : ''}
          <table style="width:100%;border-collapse:collapse;margin-top:4px">
            <thead><tr><th style="${th};text-align:left">Bola</th><th style="${th}">Fecha (média)</th><th style="${th}">Shiny capturado</th><th style="${th}" title="Uma bola por selvagem derrubado">Ouro/h em bolas</th><th style="${th}">Ouro por shiny</th></tr></thead>
            <tbody>${corpo}</tbody>
          </table>
          <small style="color:${COR.dim}">Conta uma bola em cada selvagem derrubado, ao preço do Market. Não desconta o que você ganha com as capturas comuns (pokémon que vão para a conta). ● medido = arremessos reais desta hunt (a partir de 20).</small>
        </div>`;
    }

    // ── 📦 Aba Medido: o que aconteceu de verdade, por hunt ──
    let pedindoNomes = false;
    const fmtEsp = (x) => (x < 0.01 ? x.toLocaleString('pt-BR', { maximumSignificantDigits: 2 }) : x.toLocaleString('pt-BR', { maximumFractionDigits: 2 }));
    function htmlMedido(lista, ctx) {
      const hunts = Object.entries(RAST.hunts)
        .filter(([, H]) => H.abates > 0 || H.capt > 0)
        .sort((a, b) => b[1].abates - a[1].abates);
      const desde = new Date(RAST.desde).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      const ovo = CAT?.mods?.ovo;
      const FRAG = ovo?.FRAGMENTO_OVO_SHINY_ID ?? 70017;
      const td = 'text-align:right;padding:3px 6px;white-space:nowrap';
      const th = 'text-align:right;padding:3px 6px;font-weight:600;color:' + COR.dim;
      const nomeBola = (id) => (ctx.W.catalogoBolas || []).find((b) => String(b.id) === String(id))?.nome || `bola ${id}`;
      const nomeItem = (H, id) => H.nomes[id] || ITENS_NPC?.get(Number(id))?.name || `item ${id}`;
      if (!ITENS_NPC && !pedindoNomes) {
        pedindoNomes = true; // nomes dos itens (o mesmo arquivo público que a Auto compra usa)
        itensNpc().then(() => statsVista === 'medido' && desenharStats()).catch(() => null);
      }
      const topo = `
        <div style="padding:6px 10px;display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;border-bottom:1px solid #ffffff14;color:${COR.dim}">
          <span>Contando desde <b style="color:${COR.txt}">${desde}</b>, só enquanto o jogo fica aberto com a extensão.</span>
          <span style="flex:1"></span>
          <button data-rast-zerar style="border:0;border-radius:5px;padding:2px 10px;cursor:pointer;background:${COR.off};color:${COR.txt}">zerar contagem</button>
        </div>`;
      if (!hunts.length) return topo + `<div style="padding:16px">Ainda nada contado. Deixe o jogo caçando com a extensão ligada e volte aqui.</div>`;

      // ✨ shiny: real × esperado
      const shTot = hunts.reduce((s, [, H]) => s + H.shinyCapt, 0);
      let esperado = 0;
      for (const [slug, H] of hunts) {
        const h = huntPorSlug(slug);
        const rr = h ? lista.find((x) => x.slug === slug) || avaliar(ctx, h) : null;
        if (rr && rr.kph > 0) esperado += H.abates * (rr.shinyh / rr.kph);
      }
      let sorte = '';
      if (esperado > 0) {
        const pMenos = shTot === 0 ? Math.exp(-esperado) : 1 - pAoMenos(shTot, esperado); // P(ter tido menos que você)
        const pMais = pAoMenos(shTot + 1, esperado); // P(ter tido mais que você)
        sorte =
          shTot === 0
            ? `Com ${fmtEsp(esperado)} shiny esperado, <b>${pctTxt(Math.exp(-esperado))}</b> dos jogadores também estariam com 0. ${esperado < 1 ? 'Normal: ainda é cedo.' : 'Azar acima da média, mas acontece.'}`
            : `Esperado: ${fmtEsp(esperado)}. Você foi mais sortudo que <b>${pctTxt(pMenos)}</b> dos jogadores e só <b>${pctTxt(pMais)}</b> teriam mais.`;
      }
      const ultimos = RAST.shinies
        .slice(-8)
        .reverse()
        .map((s) => `<li>${esc(s.nome)}${s.nivel ? ` Nv ${s.nivel}` : ''} <small style="color:${COR.dim}">· ${esc(huntPorSlug(s.slug)?.nome || s.slug)} · ${new Date(s.ts).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</small></li>`)
        .join('');
      const fugas = hunts.reduce((s, [, H]) => s + H.fugiuShiny, 0);
      const blocoShiny = `
        <div style="${CARD}">
          <b>✨ Seus shinies</b> · capturados: <b>${shTot}</b>${RAST.fugaInformada ? ` · fugiram: <b>${fugas}</b>` : ''}<br>
          <small style="color:${COR.dim}">${sorte || 'Sem pokébola ou sem dados das hunts para calcular o esperado.'}${
            RAST.fugaInformada ? '' : ' O jogo não informa quando um shiny foge (o brilho só aparece se a bola fecha), então só dá para contar os capturados.'
          }</small>
          ${ultimos ? `<ul style="margin:6px 0 0 18px;padding:0">${ultimos}</ul>` : ''}
        </div>`;

      // por hunt: abates, capturas, bolas e drops
      const blocos = hunts
        .slice(0, 12)
        .map(([slug, H]) => {
          const h = huntPorSlug(slug);
          const nome = h?.nome || (slug === 'safari' ? 'Safari' : slug);
          const bolas = Object.entries(H.bolas)
            .map(([id, [n, ok]]) => `${esc(nomeBola(id))}: ${ok}/${n} (${pctTxt(n ? ok / n : 0)})`)
            .join(' · ');
          const chanceJogo = h ? chanceFrag(h) : 0;
          const drops = Object.entries(H.drops)
            .sort((a, b) => b[1] - a[1])
            .map(([id, q]) => {
              const ehFrag = String(id) === String(FRAG);
              const pk = q / Math.max(1, H.abates);
              const cmp = ehFrag && chanceJogo > 0 ? ` <small style="color:${COR.dim}">· jogo diz ${umEmTxt(chanceJogo)}</small>` : '';
              return `<tr style="border-top:1px solid #ffffff10${ehFrag ? ';background:#a855f722' : ''}"><td style="padding:3px 6px">${ehFrag ? '🥚 ' : ''}${esc(nomeItem(H, id))}</td><td style="${td}">${fmt(q)}</td><td style="${td}">${umEmTxt(pk)}${cmp}</td></tr>`;
            })
            .join('');
          const fragFalta =
            chanceJogo > 0 && !(H.drops[FRAG] > 0)
              ? `<tr style="border-top:1px solid #ffffff10"><td style="padding:3px 6px">🥚 ${esc(ITENS_NPC?.get(FRAG)?.name || 'Shiny Egg Fragment')}</td><td style="${td}">0</td><td style="${td}"><small style="color:${COR.dim}">jogo diz ${umEmTxt(chanceJogo)} · em ${fmt(H.abates)} abates o esperado era ${(chanceJogo * H.abates).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}</small></td></tr>`
              : '';
          return `
            <div style="${CARD}">
              <b>${esc(nome)}</b>${h ? ` <small style="color:${COR.dim}">Nv ${nvTxt(h.nivel)}</small>` : ''} · ${fmt(H.abates)} abates · ${fmt(H.capt)} capturas${H.shinyCapt ? ` · <b style="color:#fcd34d">✨ ${H.shinyCapt}</b>` : ''}${H.fugiu ? ` · ${fmt(H.fugiu)} fugiram` : ''}
              ${bolas ? `<br><small style="color:${COR.dim}">Bolas que fecharam: ${bolas}</small>` : ''}
              ${drops || fragFalta ? `<table style="width:100%;border-collapse:collapse;margin-top:6px"><thead><tr><th style="${th};text-align:left">Drop</th><th style="${th}">Qtd</th><th style="${th}">Medido por abate</th></tr></thead><tbody>${fragFalta}${drops}</tbody></table>` : `<br><small style="color:${COR.dim}">nenhum drop contado</small>`}
            </div>`;
        })
        .join('');
      const nota = `<div style="padding:6px 10px;color:${COR.dim};font-size:11px">Contado a partir dos eventos de batalha que o jogo já manda para a página (abate com drops, arremesso, captura, fuga). Poucos abates dão números instáveis: para itens raros, só confie depois de bem mais abates do que o "1 em N". Fica salvo neste navegador.</div>`;
      return topo + blocoShiny + blocos + nota;
    }

    // ── 💸 etapa 2: evoluir, refinar e TM Elemental (Z-Move), com as regras públicas do jogo ──
    // Evolução: nível mínimo + 1 pedra do tipo (shared/evolucoes-ramificadas). Refino: +1 no status base por
    // degrau, pago em pedras (shared/refino-stats e refino-pedras). TM: Z-Move de poder 2800 (shared/tm-elemental),
    // fabricado com peças de Boss. O pokémon é recalculado pela fórmula do jogo e testado nas suas hunts.
    function simularPk(p, patch = {}, hunts = null) {
      const f = { ...p, ...patch };
      const pk = pkPelaFormula(f);
      if (!pk) return null;
      pk.id = p.id;
      pk.tmElemental = f.tmElemental ?? null;
      pk.tmFisico = f.tmFisico ?? null;
      pk.tmAoe = f.tmAoe ?? null;
      const ctx = contexto(pk);
      if (!ctx) return null;
      if (!hunts) return melhorHuntDo(ctx);
      const chave = CONFIG.criterio === 'ouro' ? 'ouroh' : 'xph';
      let m = null;
      for (const h of hunts) {
        const r = avaliar(ctx, h);
        if (!r || r.risco * 100 > CONFIG.riscoMaxPct) continue;
        if (!m || r[chave] > m[chave]) m = r;
      }
      return m;
    }
    const ROT_STAT = { hp: 'HP', atk: 'Ataque', def: 'Defesa', spAtk: 'Ataque Esp.', spDef: 'Defesa Esp.' };
    let CACHE_MELHORIAS = { k: null, em: 0, r: [] };
    function melhorias() {
      const E = D.estado;
      const W = D.welcome;
      if (!E || !W || !CAT) return [];
      const M = CAT.mods;
      const chave = CONFIG.criterio === 'ouro' ? 'ouroh' : 'xph';
      const itens = E.items || {};
      const k = `${chave}:${E.level}:${E.activeId}:${(E.pokemons || []).length}:${Object.values(itens).reduce((s, v) => s + (Number(v) || 0), 0)}:${ITENS_NPC ? 1 : 0}`;
      if (CACHE_MELHORIAS.k === k && Date.now() - CACHE_MELHORIAS.em < 120_000) return CACHE_MELHORIAS.r;
      const out = [];
      const precoItem = (id) => Number(ITENS_NPC?.get(Number(id))?.npcPrice) || 0;
      const nomeItemId = (id, alt) => ITENS_NPC?.get(Number(id))?.name || alt;
      const buscar = (id) => CAT.esp.get(Number(id)) || null;
      const ativo = (E.pokemons || []).find((p) => p.id === E.activeId);
      const refAtivo = ativo ? simularPk(ativo) : null;

      // 🧬 Evoluir: o ativo e os 6 que mais rendem no seu time
      const time = avaliarTime();
      const cand = [ativo, ...(time?.lista || []).slice(0, 6).map((x) => x.pk)].filter(Boolean);
      const vistos = new Set();
      for (const p of cand) {
        if (vistos.has(p.id)) continue;
        vistos.add(p.id);
        const esp = buscar(p.speciesId);
        if (!esp || !esp.evolvesToId || M.outl?.isOutlandPokeId?.(p.speciesId) || !M.evoRam?.destinosDeEvolucao) continue;
        let destinos = [];
        try {
          destinos = M.evoRam.destinosDeEvolucao(esp, buscar).filter((d) => d.temArte);
        } catch {}
        if (!destinos.length) continue;
        const antes = p.id === E.activeId ? refAtivo : simularPk(p);
        if (!antes) continue;
        const ref = Math.max(antes[chave], p.id === E.activeId ? 0 : refAtivo?.[chave] || 0);
        for (const d of destinos) {
          const tipo = M.evoRam.tipoDaPedraDeEvolucao?.(esp, d.especie) || esp.type1;
          const pedra = p.shiny ? (W.shinyStone?.pedras || []).find((x) => x.tipo === tipo) : W.pedrasEvolucao?.[tipo] || W.pedrasEvolucao?.NORMAL;
          if (!pedra?.itemId) continue;
          if (p.shiny && W.shinyLooks && !(W.shinyLooks[d.pokeId] != null || W.shinyLooks[d.pokeId % 1000] != null)) continue; // o jogo trava shiny sem forma shiny
          const depois = simularPk(p, { speciesId: d.pokeId });
          if (!depois) continue;
          const g = depois[chave] - ref;
          if (!(g > 0)) continue;
          const nomePedra = pedra.nome || nomeItemId(pedra.itemId, `pedra ${tipo}`);
          const tem = Number(itens[pedra.itemId]) || 0;
          const faltaNv = (Number(p.level) || 1) < (Number(d.nivel) || 0);
          out.push({
            tipo: 'evoluir',
            ic: '🧬',
            titulo: `Evoluir ${p.nome} Nv ${p.level} → ${d.especie.name}`,
            det: `+${fmt(g)} ${chave === 'ouroh' ? 'ouro' : 'xp'}/h em ${depois.nome}${p.id === E.activeId ? '' : ' (passando a usar ele como ativo)'} · gasta 1 ${nomePedra} (você tem ${fmt(tem)})${
              faltaNv ? ` · precisa chegar no Nv ${fmt(d.nivel)}` : ''
            }`,
            custo: tem > 0 || !p.shiny ? precoItem(pedra.itemId) : 0,
            ganhoH: g,
            futuro: faltaNv,
            semRecurso: tem < 1,
          });
        }
      }

      // 💠 Refino do ativo: o próximo degrau de cada status (pago em pedras)
      if (ativo && refAtivo && M.refSt?.custoDoRefino && M.refPd?.pedrasRefinoResolvidas) {
        const esp = buscar(ativo.speciesId);
        let pedras = [];
        try {
          pedras = M.refPd.pedrasRefinoResolvidas(esp, W.pedrasEvolucao || {});
        } catch {}
        if (pedras.length) {
          const saldo = M.refPd.saldoPedrasRefino ? M.refPd.saldoPedrasRefino(itens, pedras) : 0;
          const precos = pedras.map((x) => precoItem(x.itemId)).filter((x) => x > 0);
          const precoPedra = precos.length ? Math.min(...precos) : 0;
          const nomes = pedras.map((x) => x.nome || nomeItemId(x.itemId, 'pedra')).join(' / ');
          const bonus = M.refSt.normalizarRefino ? M.refSt.normalizarRefino(ativo.refino) : { ...(ativo.refino || {}) };
          for (const stat of M.refSt.STATS_REFINAVEIS || []) {
            const n = Number(bonus[stat]) || 0;
            if (M.refSt.refinoNoTeto?.(n)) continue;
            const custoPedras = M.refSt.custoDoRefino(n);
            const depois = simularPk(ativo, { refino: { ...bonus, [stat]: n + 1 } });
            if (!depois) continue;
            const g = depois[chave] - refAtivo[chave];
            if (!(g > 0)) continue;
            out.push({
              tipo: 'refino',
              ic: '💠',
              titulo: `Refinar ${ROT_STAT[stat] || stat} do ${ativo.nome} (+${n} → +${n + 1})`,
              det: `+${fmt(g)} ${chave === 'ouroh' ? 'ouro' : 'xp'}/h · gasta ${fmt(custoPedras)} pedras (${nomes}); você tem ${fmt(saldo)}${precoPedra ? ` · valor no NPC ~${fmt(custoPedras * precoPedra)}` : ''}`,
              custo: custoPedras * precoPedra,
              ganhoH: g,
              semRecurso: saldo < custoPedras,
            });
          }
        }
      }

      // ⚡ TM Elemental (Z-Move) no ativo que ainda não tem: o melhor tipo nas suas 15 melhores hunts
      if (ativo && !ativo.tmElemental && M.tmEl?.golpeTmElemental && refAtivo) {
        const cfgTm = W.tmResearcher || {};
        const pecaId = cfgTm.pieceElemental ?? 59194;
        const pecas = Number(itens[pecaId]) || 0;
        const custoPecas = Number(cfgTm.custoElemental) || 10;
        const hs = (ranking() || []).slice(0, 15).map((r) => huntPorSlug(r.slug)).filter(Boolean);
        const fisico = (Number(ativo.stats?.atk) || 0) > (Number(ativo.stats?.spAtk) || 0);
        const antes = simularPk(ativo, {}, hs);
        let melhor = null;
        if (antes) {
          for (const tipo of TIPOS_ATQ) {
            const depois = simularPk(ativo, { tmElemental: tipo, tmFisico: fisico }, hs);
            if (depois && (!melhor || depois[chave] > melhor.r[chave])) melhor = { tipo, r: depois };
          }
        }
        if (melhor && melhor.r[chave] > antes[chave]) {
          const g = melhor.r[chave] - antes[chave];
          out.push({
            tipo: 'tm',
            ic: '⚡',
            titulo: `TM Elemental ${melhor.tipo} (${fisico ? 'físico' : 'especial'}) no ${ativo.nome}`,
            det: `+${fmt(g)} ${chave === 'ouroh' ? 'ouro' : 'xp'}/h em ${melhor.r.nome} (${Math.round((g / Math.max(1, antes[chave])) * 100)}% a mais) · ${custoPecas} peças de Boss (você tem ${fmt(pecas)})`,
            custo: 0,
            ganhoH: g,
            semRecurso: pecas < custoPecas,
            recurso: true,
          });
        }
      }
      CACHE_MELHORIAS = { k, em: Date.now(), r: out };
      return out;
    }

    // ── 💠 Plano de refino: em qual status pôr as pedras, para qualquer pokémon seu ──
    // Refino: +1 no status base por degrau; o degrau n custa 500·(3n²+3n+1) pedras (shared/refino-stats), pagas com as
    // pedras dos tipos da espécie (shared/refino-pedras). Cada opção é recalculada pela fórmula do jogo nas suas hunts.
    function pedrasRefinoDe(esp) {
      const M = CAT?.mods;
      const itens = D.estado?.items || {};
      let pedras = [];
      try {
        pedras = M.refPd.pedrasRefinoResolvidas(esp, D.welcome?.pedrasEvolucao || {}) || [];
      } catch {}
      const saldo = pedras.length && M.refPd.saldoPedrasRefino ? Number(M.refPd.saldoPedrasRefino(itens, pedras)) || 0 : 0;
      const precos = pedras.map((x) => Number(ITENS_NPC?.get(Number(x.itemId))?.npcPrice) || 0).filter((x) => x > 0);
      const nomes = pedras.map((x) => x.nome || ITENS_NPC?.get(Number(x.itemId))?.name || 'pedra').join(' / ');
      return { pedras, saldo, preco: precos.length ? Math.min(...precos) : 0, nomes };
    }
    const CAMPO_BASE_REF = { hp: 'baseHp', atk: 'baseAtk', def: 'baseDef', spAtk: 'baseSpAtk', spDef: 'baseSpDef' };
    const PASSOS_REF = [1, 3, 5, 10];
    let refPkId = lerPref('refPk', null);
    let CACHE_REF = { k: null, em: 0, r: null };
    function nomePk(p) {
      return p?.nome || CAT?.esp.get(Number(p?.speciesId))?.name || `#${p?.speciesId}`;
    }
    function planoRefino() {
      const E = D.estado;
      const W = D.welcome;
      if (!E || !W || !CAT) return null;
      const M = CAT.mods;
      const pks = E.pokemons || [];
      const ativo = pks.find((p) => p.id === E.activeId);
      const opcoes = ativo ? [ativo] : [];
      for (const x of avaliarTime()?.lista || []) if (!opcoes.includes(x.pk)) opcoes.push(x.pk);
      let p = refPkId != null ? pks.find((x) => String(x.id) === String(refPkId)) : null;
      if (p && !opcoes.includes(p)) opcoes.push(p);
      if (!p) p = ativo || opcoes[0];
      if (!M.refSt?.custoDoRefino || !M.refPd?.pedrasRefinoResolvidas) return { opcoes, p, erro: 'Não consegui carregar as regras de refino do jogo.' };
      if (!p) return { opcoes, p, erro: 'Nenhum pokémon para simular.' };
      const chave = CONFIG.criterio === 'ouro' ? 'ouroh' : 'xph';
      const esp = CAT.esp.get(Number(p.speciesId));
      const PD = pedrasRefinoDe(esp);
      const bonus = M.refSt.normalizarRefino ? M.refSt.normalizarRefino(p.refino) : { ...(p.refino || {}) };
      const k = `${chave}:${p.id}:${p.level}:${p.speciesId}:${JSON.stringify(bonus)}:${PD.saldo}:${E.level}:${p.tmElemental || ''}:${CONFIG.riscoMaxPct}:${ITENS_NPC ? 1 : 0}`;
      if (CACHE_REF.k === k && Date.now() - CACHE_REF.em < 120_000) return { ...CACHE_REF.r, opcoes };
      const r = calcularRefino(p, esp, bonus, PD, chave);
      CACHE_REF = { k, em: Date.now(), r };
      return { ...r, opcoes };
    }
    function calcularRefino(p, esp, bonus, PD, chave) {
      const E = D.estado;
      const M = CAT.mods;
      const pkF = pkPelaFormula(p);
      const ctx = pkF ? contexto({ ...pkF, tmElemental: p.tmElemental ?? null, tmFisico: p.tmFisico ?? null, tmAoe: p.tmAoe ?? null }) : null;
      if (!ctx) return { p, erro: 'Não consegui montar este pokémon pela fórmula do jogo.' };
      // as hunts que importam para ele: as 10 que mais rendem dentro do seu risco máximo e as 5 melhores acima dele
      // (HP/Defesa podem baixar o risco e liberar essas)
      const avals = [];
      for (const h of ctx.W.hunts || []) {
        if (h.nivel > (E.level || 1) || !h.especies?.length) continue;
        const r = avaliar(ctx, h);
        if (r) avals.push({ h, r });
      }
      avals.sort((a, b) => b.r[chave] - a.r[chave]);
      const seguras = avals.filter((x) => x.r.risco * 100 <= CONFIG.riscoMaxPct).slice(0, 10);
      const acima = avals.filter((x) => x.r.risco * 100 > CONFIG.riscoMaxPct).slice(0, 5);
      const hs = [...seguras, ...acima].map((x) => x.h);
      const antes = simularPk(p, {}, hs);
      if (!antes) return { p, erro: 'Nenhuma hunt liberada fica dentro do seu risco máximo com este pokémon.' };
      const hAntes = hs.find((h) => h.slug === antes.slug);
      const STATS = M.refSt.STATS_REFINAVEIS || ['hp', 'atk', 'def', 'spAtk', 'spDef'];
      const teto = Number(M.refSt.REFINO_TETO_TECNICO) || 9999;
      const custoPassos = (n, kk) => {
        let s = 0;
        for (let i = 0; i < kk; i++) s += M.refSt.custoDoRefino(n + i);
        return s;
      };
      const linhas = STATS.map((stat) => {
        const n = Number(bonus[stat]) || 0;
        const defensivo = stat === 'hp' || stat === 'def' || stat === 'spDef';
        const cel = PASSOS_REF.map((kk) => {
          if (n + kk > teto) return null;
          const patch = { refino: { ...bonus, [stat]: n + kk } };
          const r = simularPk(p, patch, hs);
          const rAqui = defensivo && hAntes ? simularPk(p, patch, [hAntes]) : null;
          return {
            kk,
            custo: custoPassos(n, kk),
            ganho: r ? r[chave] - antes[chave] : 0,
            pct: r ? (r[chave] - antes[chave]) / Math.max(1, antes[chave]) : 0,
            hunt: r && r.slug !== antes.slug ? r.nome : null,
            riscoAqui: rAqui ? rAqui.risco : null,
          };
        });
        return { stat, n, base: Number(esp?.[CAMPO_BASE_REF[stat]]) || 0, defensivo, cel };
      });
      // com as pedras que você tem: degrau por degrau, sempre o que mais rende por pedra
      const aloc = { ...bonus };
      const add = {};
      let gasto = 0;
      let atual = antes;
      for (let it = 0; it < 40; it++) {
        let best = null;
        for (const stat of STATS) {
          const n = Number(aloc[stat]) || 0;
          if (n + 1 > teto) continue;
          const c = M.refSt.custoDoRefino(n);
          if (gasto + c > PD.saldo) continue;
          const r = simularPk(p, { refino: { ...aloc, [stat]: n + 1 } }, hs);
          if (!r) continue;
          const g = r[chave] - atual[chave];
          if (!(g > 0)) continue;
          if (!best || g / c > best.ef) best = { stat, c, r, ef: g / c };
        }
        if (!best) break;
        aloc[best.stat] = (Number(aloc[best.stat]) || 0) + 1;
        add[best.stat] = (add[best.stat] || 0) + 1;
        gasto += best.c;
        atual = best.r;
      }
      const proxMin = Math.min(...STATS.map((s) => M.refSt.custoDoRefino(Number(bonus[s]) || 0)));
      const nomesG = (lista) => [...new Set(lista.sort((a, b) => b.power - a.power).map((g) => g.name))].slice(0, 5);
      const golpes = ctx.golpes.filter((g) => Number(g.power) > 0);
      return {
        p,
        chave,
        PD,
        antes,
        linhas,
        plano: { add, gasto, depois: atual },
        proxMin,
        especiais: nomesG(golpes.filter((g) => g.category === 'SPECIAL')),
        fisicos: nomesG(golpes.filter((g) => g.category !== 'SPECIAL')),
        nHunts: hs.length,
      };
    }
    function htmlRefino() {
      if (!ITENS_NPC && !pedindoNomes) {
        pedindoNomes = true; // nome e preço das pedras no NPC
        itensNpc().then(() => statsVista === 'refino' && desenharStats()).catch(() => null);
      }
      const R = planoRefino();
      if (!R) return `<div style="padding:16px">esperando os dados do jogo…</div>`;
      const E = D.estado;
      const sel = `<select data-ref-pk style="max-width:260px;padding:2px 4px;border-radius:4px;border:1px solid ${COR.borda};background:#120c18;color:${COR.txt}">${R.opcoes
        .map(
          (o) =>
            `<option value="${esc(String(o.id))}"${o === R.p ? ' selected' : ''}>${esc(nomePk(o))} Nv ${fmt(Number(o.level) || 1)}${o.shiny ? ' ✨' : ''}${o.id === E.activeId ? ' (ativo)' : ''}</option>`
        )
        .join('')}</select>`;
      const topo = `<div style="padding:6px 10px;display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;border-bottom:1px solid #ffffff14;color:${COR.dim}">
          <label>Pokémon ${sel}</label>
          <span>Foco: <b style="color:${COR.txt}">${CONFIG.criterio === 'ouro' ? 'Ouro' : 'XP'}</b></span>
        </div>`;
      if (R.erro) return `${topo}<div style="padding:12px 10px;color:${COR.dim}">${esc(R.erro)}</div>`;
      const { PD, antes, linhas, plano, chave } = R;
      const un = chave === 'ouroh' ? 'ouro/h' : 'xp/h';
      const pct = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toLocaleString('pt-BR', { maximumFractionDigits: Math.abs(x) < 0.1 ? 1 : 0 })}%`;
      const pedrasTxt = PD.pedras.length
        ? `Pedras aceitas: <b style="color:${COR.txt}">${esc(PD.nomes)}</b> · você tem <b style="color:${COR.txt}">${fmt(PD.saldo)}</b>${PD.preco ? ` (no NPC ~${fmt(PD.preco)} cada)` : ''}`
        : 'Não achei as pedras de refino desta espécie.';
      const info = `<div style="${CARD}">
          <div>Rende hoje <b>${fmt(antes[chave])} ${un}</b> em <b>${esc(antes.nome)}</b> · risco ${Math.round(antes.risco * 100)}%</div>
          <div style="margin-top:3px;color:${COR.dim}">${pedrasTxt}</div>
          <div style="margin-top:6px;color:${COR.dim}">
            ${R.especiais.length ? `Golpes especiais (usam o <b style="color:${COR.txt}">Ataque Esp.</b>): ${esc(R.especiais.join(', '))}.` : 'Nenhum golpe especial.'}
            ${R.fisicos.length ? `Golpes físicos (usam o <b style="color:${COR.txt}">Ataque</b>): ${esc(R.fisicos.join(', '))}.` : 'Nenhum golpe físico.'}
            O ataque básico (Investida) usa o Ataque. HP, Defesa e Defesa Esp. não aumentam o dano: baixam o risco e podem liberar hunts que hoje passam do seu limite (${CONFIG.riscoMaxPct}%).
          </div>
        </div>`;
      const partes = Object.entries(plano.add).map(([s, q]) => `<b>${esc(ROT_STAT[s] || s)} +${q}</b>`);
      const ganhoPlano = plano.depois[chave] - antes[chave];
      const rec = !PD.pedras.length
        ? ''
        : PD.saldo < R.proxMin
          ? `Você tem ${fmt(PD.saldo)} pedras; o próximo degrau mais barato custa ${fmt(R.proxMin)}. Abaixo, o que cada opção daria quando você juntar.`
          : !partes.length
            ? 'Com as pedras que você tem, nenhum degrau aumenta o rendimento (no máximo baixa o risco: veja a tabela).'
            : `Com as suas ${fmt(PD.saldo)} pedras: ${partes.join(', ')} → gasta ${fmt(plano.gasto)} pedras e rende <b style="color:#7ee08a">+${fmt(ganhoPlano)} ${un}</b> (${pct(ganhoPlano / Math.max(1, antes[chave]))})${
                plano.depois.slug !== antes.slug ? ` em ${esc(plano.depois.nome)}` : ''
              }.`;
      const blocoRec = rec ? `<div style="${CARD}"><b>💠 Onde pôr as pedras</b><div style="margin-top:4px">${rec}</div></div>` : '';
      const melhorCol = PASSOS_REF.map((_, i) => Math.max(0, ...linhas.map((l) => l.cel[i]?.ganho || 0)));
      const td = 'padding:4px 6px;vertical-align:top';
      const corpo = linhas
        .map((l) => {
          const cels = l.cel
            .map((c, i) => {
              if (!c) return `<td style="${td};text-align:right;color:${COR.dim}">teto</td>`;
              const top = c.ganho > 0 && c.ganho >= melhorCol[i] * 0.999;
              const g = c.ganho > 0.5
                ? `<b style="color:${top ? '#7ee08a' : COR.txt}">+${fmt(c.ganho)}</b> <small>${pct(c.pct)}</small>`
                : `<span style="color:${COR.dim}">—</span>`;
              const extra = [
                c.hunt ? `vai para ${esc(c.hunt)}` : '',
                c.riscoAqui != null && Math.round(c.riscoAqui * 100) !== Math.round(antes.risco * 100) ? `risco ${Math.round(antes.risco * 100)}→${Math.round(c.riscoAqui * 100)}%` : '',
              ]
                .filter(Boolean)
                .join(' · ');
              return `<td style="${td};text-align:right;white-space:nowrap">${g}<br><small style="color:${c.custo > PD.saldo ? '#fcd34d' : COR.dim}">${fmt(c.custo)} pedras</small>${extra ? `<br><small style="color:${COR.dim}">${extra}</small>` : ''}</td>`;
            })
            .join('');
          return `<tr style="border-top:1px solid #ffffff10"><td style="${td}"><b>${esc(ROT_STAT[l.stat] || l.stat)}</b><br><small style="color:${COR.dim}">base ${fmt(l.base)}${l.n ? ` +${l.n}` : ''}</small></td>${cels}</tr>`;
        })
        .join('');
      const tabela = `<table style="width:100%;border-collapse:collapse">
          <thead><tr><th style="text-align:left;padding:4px 6px;color:${COR.dim}">Status</th>${PASSOS_REF.map((kk) => `<th style="text-align:right;padding:4px 6px;color:${COR.dim}">+${kk}</th>`).join('')}</tr></thead>
          <tbody>${corpo}</tbody></table>`;
      return `${topo}${info}${blocoRec}
        <div style="padding:2px 10px;color:${COR.dim}">Quanto rende a mais (${un}) subindo só aquele status, e quantas pedras custa no total:</div>
        ${tabela}
        <div style="padding:6px 10px;color:${COR.dim};font-size:11px">
          Regra do jogo: cada degrau dá +1 no status base; o degrau n custa 500 × (3n² + 3n + 1) pedras (500, 3.500, 9.500, 18.500…), então o +10 custa 500 mil.
          Velocidade não refina. Calculado com a mesma fórmula do 📊, nas ${R.nHunts} hunts que mais rendem para ele (incluindo as que hoje passam do seu risco máximo); "risco" é na hunt de hoje.
          A sugestão sobe um degrau por vez, sempre no que rende mais por pedra. A extensão só recomenda: refinar é com você, no jogo.
        </div>`;
    }

    // ── 💸 Onde investir meu ouro? Uma lista só, do que mais rende por ouro gasto ──
    // Junta o que a extensão já calcula: trocas grátis (hunt e pokémon ativo), compras no Mercado
    // (mesma simulação do 💰 Vale comprar?), roletadas do Prey e a bola para shiny. Só recomenda.
    function investimentos() {
      const E = D.estado;
      const lista = ranking();
      const ctx = CACHE_RANK?.ctx;
      if (!E || !lista || !ctx) return null;
      const ouroFoco = CONFIG.criterio === 'ouro';
      const chave = ouroFoco ? 'ouroh' : 'xph';
      const base = baseDoMercado();
      const cfg = cfgDecisao(base);
      const H = cfg.dias * 24 * cfg.f; // horas jogadas no horizonte
      const un = ouroFoco ? 'ouro' : 'xp';
      const itens = [];

      // 1) Grátis: ir para a melhor hunt
      const slug = slugAtual();
      const aqui = lista.find((x) => x.slug === slug);
      const melhorH = lista.find((x) => x.risco * 100 <= CONFIG.riscoMaxPct) || lista[0];
      if (melhorH && aqui && melhorH.slug !== aqui.slug && melhorH[chave] > aqui[chave] * 1.02) {
        const g = melhorH[chave] - aqui[chave];
        itens.push({
          tipo: 'gratis',
          ic: '🗺',
          titulo: `Caçar em ${melhorH.nome}`,
          det: `+${fmt(g)} ${un}/h (${Math.round((g / Math.max(1, aqui[chave])) * 100)}% a mais que ${aqui.nome}) · risco ${Math.round(melhorH.risco * 100)}%`,
          custo: 0,
          ganhoH: g,
          ganho: g * H,
          slugIr: melhorH.slug,
        });
      }
      // 2) Grátis: trocar o pokémon ativo pelo que mais rende
      const time = avaliarTime();
      const topo = time?.lista?.[0];
      const ativo = time?.lista?.find((x) => x.pk.id === E.activeId);
      if (topo && ativo && topo.pk.id !== ativo.pk.id && topo.melhor[chave] > ativo.melhor[chave] * 1.02) {
        const g = topo.melhor[chave] - ativo.melhor[chave];
        itens.push({
          tipo: 'gratis',
          ic: '🔁',
          titulo: `Usar ${topo.pk.nome} Nv ${topo.pk.level} como ativo`,
          det: `+${fmt(g)} ${un}/h, caçando em ${topo.melhor.nome} (o ${ativo.pk.nome} rende ${fmt(ativo.melhor[chave])}/h no melhor lugar dele)`,
          custo: 0,
          ganhoH: g,
          ganho: g * H,
        });
      }
      // 3) Mercado: os anúncios em ouro que melhoram o seu ativo (simulação completa nos 8 mais promissores)
      if (base) {
        const cand = [];
        for (const a of D.anuncios?.values?.() || []) {
          if (a.moeda !== 'gold') continue;
          const r = avaliarAnuncio(a, base);
          if (!r || !r.usavel) continue;
          const d0 = ouroFoco ? r.dOuro : r.dXp;
          if (d0 > 0) cand.push({ r, pre: d0 / a.preco });
        }
        cand.sort((x, y) => y.pre - x.pre);
        for (const { r } of cand.slice(0, 8)) {
          const d = decidirCompra(r, base, cfg);
          if (!d || d.tipo === 'nao' || d.tipo === 'gemas' || d.tipo === 'bloqueado') continue;
          const ganho = ouroFoco ? d.ganho + r.a.preco : d.ganhoXp; // ouro: o que rende a mais antes de pagar o preço
          if (!(ganho > 0)) continue;
          const paga = d.tPaga != null ? `se paga em ${fmtTempo(d.tPaga)} de jogo` : d.tPagaExtra != null ? `se pagaria em ~${fmtTempo(d.tPagaExtra)}` : '';
          itens.push({
            tipo: 'mercado',
            ic: '💰',
            titulo: `Comprar ${r.pk.nome} Nv ${r.pk.level}${r.pk.potencia > 1 ? ' P' + r.pk.potencia : ''} por ${fmt(r.a.preco)}`,
            det: `${ouroFoco ? `+${fmt(r.dOuro)} ouro/h` : `+${fmt(r.dXp)} xp/h`} em ${r.melhor.nome}${paga ? ' · ' + paga : ''}${d.tipo === 'sem-ouro' ? ' · você ainda não tem o ouro' : d.tCompra > 0 ? ` · dá para comprar em ~${fmtTempo(d.tCompra)}` : ''}`,
            custo: r.a.preco,
            ganho,
            semOuro: d.tipo === 'sem-ouro',
          });
        }
      }
      // 4) Prey: roletadas de espécie/bônus/estrelas que valem até o fim do Prey de hoje
      const prey = analisarPrey();
      for (const c of prey?.cartelas || []) {
        for (const r of c.roletas || []) {
          if (r.imprevisivel || !(r.delta > 0) || !(r.custo > 0)) continue;
          const ganho = Math.max(0, r.ganhoTotal);
          if (!(ganho > 0)) continue;
          itens.push({
            tipo: 'prey',
            ic: '★',
            titulo: `Roletar ${r.nome} da cartela ${c.i + 1} do Prey`,
            det: `na média +${fmt(r.delta)} ${un}/h até o fim do Prey de hoje (${fmtTempo(prey.horasRest)}) · pode piorar: é sorteio`,
            custo: r.custo,
            ganho,
          });
        }
      }
      // 5) Evoluir, refinar (custo = valor das pedras no NPC) e TM Elemental (peças de Boss, fica à parte)
      const recursos = [];
      let melh = [];
      try {
        melh = melhorias();
      } catch (e) {
        log('melhorias falharam', e);
      }
      for (const m of melh) {
        const it = { ...m, ganho: m.ganhoH * H };
        if (it.recurso) recursos.push(it);
        else itens.push(it);
      }
      // ordena: o que dá para fazer já antes do resto; grátis primeiro; depois por retorno.
      // Ouro: lucro líquido; XP: xp a mais por 1 mi gasto.
      for (const it of itens) {
        it.liquido = ouroFoco ? it.ganho - it.custo : null;
        it.porMi = it.custo > 0 ? (it.ganho / it.custo) * 1e6 : Infinity;
        it.vale = ouroFoco ? it.liquido > 0 : it.ganho > 0;
      }
      const depois = (it) => (it.futuro ? 2 : 0) + (it.semRecurso ? 1 : 0);
      itens.sort((a, b) => depois(a) - depois(b) || (b.custo === 0) - (a.custo === 0) || (ouroFoco ? b.liquido - a.liquido : b.porMi - a.porMi));
      recursos.sort((a, b) => depois(a) - depois(b) || b.ganho - a.ganho);

      // 5) Shiny: a bola que gasta menos ouro por shiny na sua hunt (outra moeda de retorno, fica à parte)
      let shiny = null;
      const hAqui = huntPorSlug(slug);
      if (ctx.shiny && hAqui && aqui) {
        const B = bolasDaHunt(ctx, hAqui, aqui);
        if (B?.barata && B.atual && B.barata.b.id !== B.atual.b.id && Number.isFinite(B.atual.porShiny)) {
          shiny = { de: B.atual, para: B.barata, eco: 1 - B.barata.porShiny / B.atual.porShiny, mais: B.maisShiny };
        } else if (B?.barata) shiny = { ok: B.barata, mais: B.maisShiny };
      }
      return { itens, recursos, cfg, H, un, ouroFoco, shiny, temAnuncios: (D.anuncios?.size || 0) > 0, ouroTem: Number(E.gold) || 0 };
    }
    function htmlInvestir() {
      const I = investimentos();
      if (!I) return `<div style="padding:16px">esperando os dados do jogo…</div>`;
      const { itens, cfg, un, ouroFoco } = I;
      if (!ITENS_NPC && !pedindoNomes) {
        pedindoNomes = true; // preço das pedras no NPC (o mesmo arquivo público que a Auto compra usa)
        itensNpc().then(() => statsVista === 'investir' && desenharStats()).catch(() => null);
      }
      const inp = `padding:2px 4px;border-radius:4px;border:1px solid ${COR.borda};background:#120c18;color:${COR.txt};text-align:right`;
      const topo = `
        <div style="padding:6px 10px;display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;border-bottom:1px solid #ffffff14;color:${COR.dim}">
          <span>Foco: <b style="color:${COR.txt}">${ouroFoco ? 'Ouro' : 'XP'}</b> (troque no topo do painel)</span>
          <label title="Até quando somar o ganho (o mesmo do 💰 Vale comprar?)">Horizonte <input data-inv-num="mkHorizonte" type="number" min="1" max="60" value="${cfg.dias}" style="width:44px;${inp}"> dias</label>
          <label title="Quantas horas por dia o jogo fica caçando">jogando <input data-inv-num="mkHorasDia" type="number" min="1" max="24" value="${cfg.horasDia}" style="width:40px;${inp}"> h/dia</label>
          <span>Você tem <b style="color:${COR.txt}">${fmt(I.ouroTem)}</b> de ouro</span>
        </div>`;
      const td = 'padding:4px 6px;vertical-align:top';
      const tdr = td + ';text-align:right;white-space:nowrap';
      const corpo = itens
        .map((it, i) => {
          const ret = it.custo === 0 && it.tipo !== 'gratis'
            ? `<b style="color:#7ee08a">sem ouro</b><br><small style="color:${COR.dim}">+${fmt(it.ganho)} ${un} no horizonte</small>`
            : it.custo === 0
            ? `<b style="color:#7ee08a">grátis</b><br><small style="color:${COR.dim}">+${fmt(it.ganho)} ${un} no horizonte</small>`
            : ouroFoco
              ? `<b style="color:${it.liquido > 0 ? '#7ee08a' : '#ff8a8a'}">${it.liquido > 0 ? '+' : ''}${fmt(it.liquido)}</b> <small>líquido</small><br><small style="color:${COR.dim}">rende ${fmt(it.ganho)} · custa ${fmt(it.custo)}</small>`
              : `<b style="color:#7ee08a">+${fmt(it.porMi)} xp</b> <small>por 1 mi</small><br><small style="color:${COR.dim}">+${fmt(it.ganho)} xp · custa ${fmt(it.custo)}</small>`;
          const ir = it.slugIr ? ` <button data-inv-ir="${esc(it.slugIr)}" style="border:0;border-radius:5px;padding:1px 8px;cursor:pointer;background:${COR.off};color:${COR.txt}" title="Trocar para esta hunt agora">ir</button>` : '';
          const selo = it.futuro
            ? ` <small style="color:#fcd34d">(mais tarde)</small>`
            : it.semRecurso
              ? ` <small style="color:#fcd34d">(falta o item)</small>`
              : '';
          return `<tr style="border-top:1px solid #ffffff10${it.semOuro || it.futuro || it.semRecurso ? ';opacity:.75' : ''}">
            <td style="${td};color:${COR.dim}">${i + 1}</td>
            <td style="${td}"><b>${it.ic} ${esc(it.titulo)}</b>${selo}${ir}<br><small style="color:${COR.dim}">${esc(it.det)}</small></td>
            <td style="${tdr}">${ret}</td>
          </tr>`;
        })
        .join('');
      const vazio = `<div style="padding:12px 10px;color:${COR.dim}">Nada a melhorar agora: você já está na melhor hunt com o melhor pokémon${I.temAnuncios ? ', e nenhum anúncio visto rende mais que o seu' : '. Abra o Mercado no jogo (aba Pokémon) para a extensão ver os anúncios e comparar'}.</div>`;
      let shiny = '';
      if (I.shiny?.de) {
        shiny = `<div style="${CARD}"><b>✨ Para shiny</b> · trocar <b>${esc(I.shiny.de.b.nome)}</b> por <b>${esc(I.shiny.para.b.nome)}</b> gasta ${Math.round(I.shiny.eco * 100)}% menos ouro por shiny${
          I.shiny.para.shH < I.shiny.de.shH ? ', mas o shiny demora mais' : ''
        }. Detalhes na aba 🥚 Shiny & Fragmentos.</div>`;
      } else if (I.shiny?.ok) {
        shiny = `<div style="${CARD}"><b>✨ Para shiny</b> · a bola que gasta menos ouro por shiny aqui é a <b>${esc(I.shiny.ok.b.nome)}</b>${I.shiny.mais && I.shiny.mais !== I.shiny.ok ? `; a que tira shiny mais rápido é a ${esc(I.shiny.mais.b.nome)}` : ''}.</div>`;
      }
      const recursos = (I.recursos || [])
        .map(
          (it) => `<tr style="border-top:1px solid #ffffff10${it.semRecurso ? ';opacity:.75' : ''}"><td style="${td}"><b>${it.ic} ${esc(it.titulo)}</b>${it.semRecurso ? ` <small style="color:#fcd34d">(faltam peças)</small>` : ''}<br><small style="color:${COR.dim}">${esc(it.det)}</small></td><td style="${tdr}"><b style="color:#7ee08a">+${fmt(it.ganho)} ${un}</b><br><small style="color:${COR.dim}">no horizonte</small></td></tr>`
        )
        .join('');
      const blocoRecursos = recursos ? `<div style="${CARD}"><b>Sem gastar ouro (outros recursos)</b><table style="width:100%;border-collapse:collapse;margin-top:4px">${recursos}</table></div>` : '';
      return `${topo}
        ${itens.length ? `<table style="width:100%;border-collapse:collapse"><thead><tr><th style="padding:4px 6px;color:${COR.dim}">#</th><th style="text-align:left;padding:4px 6px;color:${COR.dim}">O que fazer</th><th style="text-align:right;padding:4px 6px;color:${COR.dim}">${ouroFoco ? 'Retorno no horizonte' : 'XP por ouro'}</th></tr></thead><tbody>${corpo}</tbody></table>` : vazio}
        ${blocoRecursos}
        ${shiny}
        <div style="padding:6px 10px;color:${COR.dim};font-size:11px">
          Ganho somado em ${cfg.dias} dia${cfg.dias > 1 ? 's' : ''} jogando ${cfg.horasDia} h/dia (o Prey vale só até o fim do dia). Compras no Mercado usam a mesma simulação do 💰 Vale comprar? (o pokémon sobe de nível no caminho)
          e só entram anúncios que você já viu ao abrir o Mercado. Ouro: "líquido" = o que rende a mais menos o preço; não conta revender o pokémon depois.
          Evoluir e refinar: o custo em ouro é o que as pedras valeriam vendidas ao NPC; refino só no ativo; evolução no ativo e nos 6 que mais rendem; a nota/IV/qualidade seguem iguais. TM Elemental: Z-Move de poder 2800, testado nas 15 melhores hunts. Boosts da Loja não entram: são comprados com diamantes, não com ouro. A extensão só recomenda: comprar é com você, no jogo.
        </div>`;
    }

    // ── 🧺 Manter ou vender? Triagem dos seus pokémon com as regras públicas do jogo ──
    // Nota (shared/nota-pokemon), nota na forma final (shared/potencial-nota), raridade (shared/pokemon-raro),
    // preço no NPC (shared/sell-value) e limite do Depot (shared/teto-pokemon). Só recomenda: não vende nada.
    let TRI_MODS = null;
    let carregandoTri = null;
    function modsTriagem() {
      if (TRI_MODS) return Promise.resolve(TRI_MODS);
      if (!carregandoTri) {
        const v = CAT?.versao;
        const q = v ? `?v=${encodeURIComponent(v)}` : '';
        const imp = (p) => importar(`/shared/${p}.mjs${q}`).catch((e) => (log(`não carreguei ${p}`, e), null));
        carregandoTri = Promise.all([imp('nota-pokemon'), imp('potencial-nota'), imp('pokemon-raro'), imp('sell-value'), imp('teto-pokemon')]).then(
          ([nota, pot, raro, venda, teto]) => {
            TRI_MODS = { nota, pot, raro, venda, teto };
            return TRI_MODS;
          }
        );
      }
      return carregandoTri;
    }
    let triFiltro = lerPref('triFiltro', 'todos');
    let triMostrar = 60;
    let CACHE_TRI = null;
    const TRI_ROT = {
      time: { ic: '🟢', rot: 'No time', cor: '#7ee08a' },
      raro: { ic: '💎', rot: 'Raro: manter', cor: '#fcd34d' },
      util: { ic: '🟢', rot: 'Manter: rende bem', cor: '#7ee08a' },
      evoluir: { ic: '🟡', rot: 'Evoluir/treinar', cor: '#fcd34d' },
      repetido: { ic: '🔁', rot: 'Repetido', cor: '#b9a5cc' },
      mercado: { ic: '💰', rot: 'Anunciar no Mercado', cor: '#93c5fd' },
      npc: { ic: '🔻', rot: 'Vender no NPC', cor: '#ff8a8a' },
    };
    const medianaOuNull = (l) => {
      if (!l.length) return null;
      const s = l.slice().sort((a, b) => a - b);
      const m = s.length >> 1;
      return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
    };
    function triagem() {
      const E = D.estado;
      const M = TRI_MODS;
      if (!E || !CAT || !M) return null;
      const pks = E.pokemons || [];
      const sig = `${pks.length}:${pks.reduce((s, p) => s + (Number(p.level) || 0) + (Number(p.id) || 0) % 997, 0)}:${E.activeId}:${CONFIG.criterio}:${D.anuncios?.size || 0}`;
      if (CACHE_TRI && CACHE_TRI.sig === sig && Date.now() - CACHE_TRI.em < 120_000) return CACHE_TRI.r;
      const buscar = (id) => CAT.esp.get(Number(id)) || null;
      const travados = new Set((E.automation?.pokemonTravado || []).map(Number));
      // espécies com o preço de venda normalizado como o jogo faz (cópias: não mexe no catálogo)
      const espVenda = new Map();
      const buscarVenda = (id) => {
        id = Number(id);
        if (!espVenda.has(id)) {
          const e = buscar(id);
          const c = e ? { ...e } : null;
          try { if (c && M.venda?.normalizarSellValue) M.venda.normalizarSellValue(c); } catch {}
          espVenda.set(id, c);
        }
        return espVenda.get(id);
      };
      let potDe = null;
      try { potDe = M.pot?.criarNotaPotencial ? M.pot.criarNotaPotencial(buscar) : null; } catch {}
      const notaDe = (pk) => {
        if (Number.isFinite(Number(pk.nota)) && pk.nota !== null) return Number(pk.nota);
        try { return M.nota?.notaDePokemon ? M.nota.notaDePokemon(pk, buscar(pk.speciesId)) : null; } catch { return null; }
      };
      // uso nas hunts: o ranking do 🔁 Meu time (os 40 mais fortes + o ativo)
      const time = avaliarTime();
      const chave = time?.chave || (CONFIG.criterio === 'ouro' ? 'ouroh' : 'xph');
      const posTime = new Map((time?.lista || []).map((r, i) => [r.pk.id, { i, r }]));
      const topoTime = time?.lista?.[0]?.melhor?.[chave] || 0;
      // anúncios vistos no Mercado (ouro, não shiny) por espécie, com a nota de cada um
      const anunciosPorEsp = new Map();
      for (const a of D.anuncios?.values?.() || []) {
        if (a.moeda !== 'gold' || !a.ficha || a.ficha.shiny) continue;
        const sp = Number(a.ficha.speciesId);
        let n = null;
        try { n = M.nota?.notaDePokemon ? M.nota.notaDePokemon(a.ficha, buscar(sp)) : null; } catch {}
        if (!anunciosPorEsp.has(sp)) anunciosPorEsp.set(sp, []);
        anunciosPorEsp.get(sp).push({ preco: a.preco, nota: n, level: Number(a.ficha.level) || 1 });
      }
      const linhas = pks.map((pk) => {
        const nota = notaDe(pk);
        let pot = null;
        try { pot = potDe ? potDe(pk) : null; } catch {}
        if (nota != null && (pot == null || pot < nota)) pot = nota;
        let motivos = [];
        try { motivos = M.raro?.motivosRaro ? M.raro.motivosRaro(pk, nota) : []; } catch {}
        let npc = null;
        try { npc = M.venda?.precoVendaDoPokemon ? M.venda.precoVendaDoPokemon(pk, buscarVenda) : null; } catch {}
        let naoAnuncia = 'nota';
        try { naoAnuncia = M.nota?.motivoNaoAnunciavel ? M.nota.motivoNaoAnunciavel(pk, { get: buscar }) : 'nota'; } catch {}
        const lista = anunciosPorEsp.get(Number(pk.speciesId)) || [];
        const parecidos = nota == null ? lista : lista.filter((x) => x.nota == null || Math.abs(x.nota - nota) <= 0.5);
        const ref = medianaOuNull(parecidos.map((x) => x.preco));
        return {
          pk,
          nota,
          pot,
          motivos,
          npc,
          anunciavel: !naoAnuncia,
          porque: naoAnuncia,
          mercado: ref != null ? { mediana: ref, n: parecidos.length } : null,
          travado: travados.has(Number(pk.id)),
          noTime: pk.slot != null || pk.id === E.activeId,
          uso: posTime.get(pk.id) || null,
        };
      });
      // melhor de cada espécie (para marcar repetidos): nota, depois nível
      const melhorEsp = new Map();
      for (const l of linhas) {
        const sp = Number(l.pk.speciesId);
        const m = melhorEsp.get(sp);
        const val = (x) => (x.pot ?? -1) * 1e6 + (Number(x.pk.level) || 0);
        if (!m || val(l) > val(m)) melhorEsp.set(sp, l);
      }
      const contaEsp = new Map();
      for (const l of linhas) contaEsp.set(Number(l.pk.speciesId), (contaEsp.get(Number(l.pk.speciesId)) || 0) + 1);
      for (const l of linhas) {
        const sp = Number(l.pk.speciesId);
        const u = l.uso;
        const rende = u && topoTime > 0 && (u.i < 6 || u.r.melhor[chave] >= topoTime * 0.85);
        let v;
        let txt;
        if (l.noTime) {
          v = 'time';
          txt = l.pk.id === E.activeId ? 'é o seu pokémon ativo' : 'está no seu time';
        } else if (l.motivos.length) {
          v = 'raro';
          const nomes = { shiny: 'shiny', lendario: 'lendário/mítico', p5: 'P5', nota: 'nota 5+' };
          txt = l.motivos.map((m) => nomes[m] || m).join(', ') + (l.pk.shiny ? ' · shiny só vende por Gemas' : '');
        } else if (rende) {
          v = 'util';
          txt = `nº ${u.i + 1} do seu time: ${fmt(u.r.melhor[chave])} ${chave === 'ouroh' ? 'ouro' : 'xp'}/h em ${u.r.melhor.nome}`;
        } else if (l.nota != null && l.pot != null && l.pot >= 4.5 && l.pot - l.nota >= 0.5 && melhorEsp.get(sp) === l) {
          v = 'evoluir';
          txt = `nota ${l.nota.toFixed(1).replace('.', ',')} agora → ${l.pot.toFixed(1).replace('.', ',')} na forma final`;
        } else if (melhorEsp.get(sp) !== l && contaEsp.get(sp) > 1) {
          v = 'repetido';
          const b = melhorEsp.get(sp);
          txt = `você tem ${contaEsp.get(sp)} desta espécie; o melhor é Nv ${b.pk.level}${b.pot != null ? ` (nota ${b.pot.toFixed(1).replace('.', ',')})` : ''}`;
          if (l.anunciavel && l.mercado && l.npc != null && l.mercado.mediana > l.npc * 1.2) txt += ` · vale mais no Mercado (~${fmt(l.mercado.mediana)})`;
          else if (l.npc != null) txt += ` · NPC ~${fmt(l.npc)}`;
        } else if (l.anunciavel && (!l.mercado || l.npc == null || l.mercado.mediana > l.npc * 1.2)) {
          v = 'mercado';
          txt = l.mercado
            ? `${l.mercado.n} anúncio${l.mercado.n > 1 ? 's' : ''} parecido${l.mercado.n > 1 ? 's' : ''} por ~${fmt(l.mercado.mediana)} (NPC paga ~${fmt(l.npc ?? 0)})`
            : 'pode ser anunciado (Nv 50+ e nota 3,5+); abra o Mercado na espécie para ver o preço';
        } else {
          v = 'npc';
          const pq = { nivel: 'Nv abaixo de 50', nota: 'nota abaixo de 3,5' }[l.porque];
          txt = `${pq ? `não pode ir ao Mercado (${pq})` : 'no Mercado não paga mais que o NPC'} · NPC ~${fmt(l.npc ?? 0)}`;
        }
        if (l.travado && (v === 'npc' || v === 'repetido' || v === 'mercado')) txt += ' · está travado na sua Coleção: destrave no jogo se quiser vender';
        l.v = v;
        l.txt = txt;
      }
      const ordem = ['time', 'raro', 'util', 'evoluir', 'mercado', 'repetido', 'npc'];
      linhas.sort((a, b) => ordem.indexOf(a.v) - ordem.indexOf(b.v) || (b.pot ?? -1) - (a.pot ?? -1) || (Number(b.pk.level) || 0) - (Number(a.pk.level) || 0));
      const depot = linhas.filter((l) => l.pk.slot == null && !l.travado).length;
      const colecao = linhas.filter((l) => l.pk.slot == null && l.travado).length;
      const r = {
        linhas,
        depot,
        colecao,
        tetoDepot: Number(M.teto?.TETO_DEPOT) || 3000,
        tetoColecao: Number(M.teto?.TETO_COLECAO) || 3000,
        anunciosVistos: D.anuncios?.size || 0,
        semTime: !time,
      };
      CACHE_TRI = { sig, em: Date.now(), r };
      return r;
    }
    function htmlTriagem() {
      if (!TRI_MODS) {
        modsTriagem().then(() => statsVista === 'triagem' && desenharStats());
        return `<div style="padding:16px;opacity:.8">carregando as regras de nota e venda do jogo…</div>`;
      }
      const t = triagem();
      if (!t) return `<div style="padding:16px">esperando os dados do jogo…</div>`;
      const cont = {};
      for (const l of t.linhas) cont[l.v] = (cont[l.v] || 0) + 1;
      const bt = (f, rot) =>
        `<button data-tri-filtro="${f}" style="border:0;border-radius:5px;padding:2px 9px;cursor:pointer;font:600 11px system-ui;background:${triFiltro === f ? COR.on : COR.off};color:${triFiltro === f ? '#fff' : COR.txt}">${rot}</button>`;
      const filtros = [bt('todos', `Todos (${t.linhas.length})`)]
        .concat(Object.keys(TRI_ROT).filter((k) => cont[k]).map((k) => bt(k, `${TRI_ROT[k].ic} ${TRI_ROT[k].rot} (${cont[k]})`)))
        .join('');
      const vis = t.linhas.filter((l) => triFiltro === 'todos' || l.v === triFiltro);
      const pctDepot = t.depot / t.tetoDepot;
      const avisoDepot =
        pctDepot >= 0.95
          ? `<b style="color:#ff8a8a">⚠ Depot quase cheio: ${fmt(t.depot)} de ${fmt(t.tetoDepot)}</b>`
          : `Depot: ${fmt(t.depot)} de ${fmt(t.tetoDepot)}`;
      const td = 'padding:3px 6px;white-space:nowrap';
      const notaTxt = (n) => (n == null ? '—' : n.toFixed(1).replace('.', ','));
      const corpo = vis
        .slice(0, triMostrar)
        .map((l) => {
          const pk = l.pk;
          const R = TRI_ROT[l.v];
          const nt = l.nota == null ? '—' : l.pot != null && l.pot - l.nota >= 0.1 ? `${notaTxt(l.nota)} → <b>${notaTxt(l.pot)}</b>` : `<b>${notaTxt(l.nota)}</b>`;
          return `<tr style="border-top:1px solid #ffffff10">
            <td style="padding:3px 6px"><b>${pk.shiny ? '✨ ' : ''}${esc(pk.nome || CAT.esp.get(Number(pk.speciesId))?.name || '#' + pk.speciesId)}</b>${l.travado ? ' <span title="Na Coleção (travado)">🔒</span>' : ''}<br><small style="color:${COR.dim}">Nv ${pk.level}${pk.potencia ? ' · P' + pk.potencia : ''} · Q ${String(pk.quality ?? '').replace('.', ',')} · IV ${pk.ivTotal ?? '?'}</small></td>
            <td style="${td};text-align:right" title="Nota do jogo (0 a 10); depois da seta, a melhor nota numa forma final ou Mega">${nt}</td>
            <td style="padding:3px 6px"><b style="color:${R.cor}">${R.ic} ${R.rot}</b><br><small style="color:${COR.dim}">${esc(l.txt)}</small></td>
          </tr>`;
        })
        .join('');
      return `
        <div style="padding:6px 10px;display:flex;flex-wrap:wrap;gap:5px;border-bottom:1px solid #ffffff14">${filtros}</div>
        <div style="padding:6px 10px;color:${COR.dim};border-bottom:1px solid #ffffff14">
          ${avisoDepot} · Coleção (🔒): ${fmt(t.colecao)} de ${fmt(t.tetoColecao)} · ${t.anunciosVistos ? `${fmt(t.anunciosVistos)} anúncios do Mercado vistos` : 'abra o Mercado no jogo para comparar preços'}
        </div>
        <table style="width:100%;border-collapse:collapse">
          <thead><tr><th style="text-align:left;padding:4px 6px;color:${COR.dim}">Pokémon</th><th style="text-align:right;padding:4px 6px;color:${COR.dim}">Nota</th><th style="text-align:left;padding:4px 6px;color:${COR.dim}">Sugestão</th></tr></thead>
          <tbody>${corpo || `<tr><td style="padding:10px;color:${COR.dim}" colspan="3">nenhum pokémon neste filtro</td></tr>`}</tbody>
        </table>
        ${vis.length > triMostrar ? `<div style="text-align:center;padding:8px"><button data-tri-mais style="border:0;border-radius:5px;padding:4px 12px;cursor:pointer;background:${COR.off};color:${COR.txt}">mostrar mais (${vis.length - triMostrar})</button></div>` : ''}
        <div style="padding:6px 10px;color:${COR.dim};font-size:11px">
          Ordem da decisão: no time → raro (shiny, lendário, P5 ou nota 5+, como o jogo considera) → rende bem nas suas hunts (entre os 6 melhores do 🔁 Meu time ou 85%+ do melhor)
          → bom na forma final (nota 4,5+ e sobe 0,5+) → repetido (você tem um melhor da mesma espécie) → Mercado (Nv 50+ e nota 3,5+) → NPC.
          Preço do NPC é estimado com a regra pública do jogo (~). A extensão só sugere: vender, oferendar ou sacrificar é com você, no jogo.
        </div>`;
    }

    // ── 📈 Cards do Histórico: progresso de nível e gráfico de ganho ──
    const CARD = 'margin:8px 10px;padding:10px 12px;border:1px solid #ffffff1a;border-radius:10px;background:#ffffff08';
    function barraNivel(rot, nivel, ini, atual, fim, ritmo) {
      if (!(fim > ini) || !Number.isFinite(atual)) return '';
      const pct = Math.max(0, Math.min(1, (atual - ini) / (fim - ini)));
      const falta = Math.max(0, fim - atual);
      const eta = ritmo > 0 ? falta / ritmo : NaN;
      const quando = Number.isFinite(eta) ? fmtQuando(eta) : '';
      return `
        <div style="margin-top:8px">
          <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:4px">
            <span><b>${esc(rot)}</b> <span style="color:${COR.dim}">Nv ${nivel} → ${nivel + 1}</span></span>
            <small style="color:${COR.dim}">falta <b style="color:${COR.txt}">${fmt(falta)}</b>${Number.isFinite(eta) ? ` · ${eta * 60 < 1 ? "" : "~"}${fmtTempo(eta)}${quando ? ` (${quando})` : ''}` : ''}</small>
          </div>
          <div style="position:relative;height:22px;border-radius:6px;background:#00000059;overflow:hidden">
            <div style="position:absolute;inset:0 auto 0 0;width:${(pct * 100).toFixed(2)}%;background:linear-gradient(90deg,#7e22ce,#c084fc);box-shadow:0 0 12px #a855f780"></div>
            <div style="position:absolute;inset:0;display:flex;align-items:center;padding:0 8px;font-weight:700;text-shadow:0 1px 2px #000">${fmt(atual - ini)} <span style="font-weight:400;color:#e9d5ff;margin-left:6px">/ ${fmt(fim - ini)} · ${(pct * 100).toFixed(1).replace('.', ',')}%</span></div>
          </div>
          <div style="display:flex;justify-content:space-between;color:${COR.dim};font-size:11px;margin-top:2px"><span>${fmt(ini)}</span><span>${fmt(fim)}</span></div>
        </div>`;
    }
    function cardNivel() {
      const E = D.estado;
      if (!E) return '';
      const L = Number(E.level) || 1;
      const xp = Number(E.xp);
      const prox = Number(E.xpProximo);
      if (!Number.isFinite(xp) || !(prox > 0)) return '';
      const escala = prox / (xpTotalDoNivel(L + 1) || prox);
      const rit = ritmoAtual(CACHE_RANK?.lista || []);
      const pk = (E.pokemons || []).find((p) => p.id === E.activeId);
      const pkBarra =
        pk && Number(pk.xpProximo) > Number(pk.xpNivel) && (Number(pk.level) || 0) < L + 5
          ? barraNivel(pk.nome || 'Pokémon', Number(pk.level) || 1, Number(pk.xpNivel), Number(pk.xp), Number(pk.xpProximo), rit.pkxph || CACHE_RANK?.lista?.find((r) => r.slug === slugAtual())?.xphPk || 0)
          : '';
      return `
        <div style="${CARD}">
          <b style="font-size:13px">Progresso de nível</b>
          ${barraNivel('Treinador', L, xpTotalDoNivel(L) * escala, xp, prox, rit.xph)}
          ${pkBarra}
        </div>`;
    }

    // série do gráfico, em ganho por hora
    let grafEscala = lerPref('grafEscala', 'hoje');
    const GRAF = new Map();
    function serieGrafico(escala, k) {
      const agora = Date.now();
      const ix = k === 'ouro' ? 1 : 0;
      let pts = [];
      if (escala === '1h') {
        const m0 = Math.floor(agora / 60_000);
        let cru = [];
        for (let m = m0 - 59; m <= m0; m++) {
          // o minuto atual ainda está pela metade: escala pelo tempo que já passou
          const dur = m === m0 ? Math.max(15, (agora - m * 60_000) / 1000) : 60;
          cru.push({ t: m * 60_000, v: ((SERIE_MIN.get(m)?.[ix] || 0) * 3600) / dur });
        }
        if (agora - m0 * 60_000 < 15_000) cru.pop();
        // começa no primeiro minuto com dados (não puxa a média para baixo com o tempo antes da sessão)
        const prim = cru.findIndex((p) => p.v > 0);
        cru = prim > 0 ? cru.slice(prim) : cru;
        // média móvel de 3 min (a cada minuto entram poucos abates)
        pts = cru.map((p, i) => {
          const j = cru.slice(Math.max(0, i - 2), i + 1);
          return { t: p.t, v: j.reduce((s, x) => s + x.v, 0) / j.length };
        });
      } else if (escala === 'hoje') {
        const d = HIST.dias[diaLocal()];
        const zero = new Date();
        zero.setHours(0, 0, 0, 0);
        const agoraIdx = Math.floor((agora - zero.getTime()) / 600_000);
        for (let i = 0; i <= agoraIdx; i++) pts.push({ t: zero.getTime() + i * 600_000, v: (d?.b?.[i]?.[ix] || 0) * 6 });
      } else {
        for (let dd = 6; dd >= 0; dd--) {
          const ts = agora - dd * 86_400_000;
          const d = HIST.dias[diaLocal(ts)];
          const zero = new Date(ts);
          zero.setHours(0, 0, 0, 0);
          for (let h = 0; h < 24; h++) {
            const t = zero.getTime() + h * 3_600_000;
            if (t > agora) break;
            let v = 0;
            for (let i = h * 6; i < h * 6 + 6; i++) v += d?.b?.[i]?.[ix] || 0;
            pts.push({ t, v });
          }
        }
      }
      // corta o começo vazio (mantém pelo menos um trecho para o gráfico não ficar espremido)
      if (escala !== '1h') {
        const prim = pts.findIndex((p) => p.v > 0);
        if (prim > 1) pts = pts.slice(prim - 1);
      }
      return pts;
    }
    function graficoHtml(id, pts, rotT) {
      const W = 640;
      const H = 190;
      const L = 58;
      const R = 12;
      const T = 14;
      const B = 26;
      const n = pts.length;
      const vmax = Math.max(1, ...pts.map((p) => p.v));
      const passo = 10 ** Math.floor(Math.log10(vmax));
      const max = Math.ceil((vmax * 1.08) / passo) * passo;
      const dx = n > 1 ? (W - L - R) / (n - 1) : 0;
      const x = (i) => L + i * dx;
      const y = (v) => T + (H - T - B) * (1 - v / max);
      const linha = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
      const area = n ? `${linha}L${x(n - 1).toFixed(1)},${H - B}L${L},${H - B}Z` : '';
      const ativos = pts.filter((p) => p.v > 0);
      const media = ativos.length ? ativos.reduce((s, p) => s + p.v, 0) / ativos.length : 0;
      const grade = [0, 0.25, 0.5, 0.75, 1]
        .map((f) => {
          const v = max * f;
          return `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ffffff${f ? '12' : '30'}"/>
            <text x="${L - 6}" y="${y(v) + 3.5}" text-anchor="end" fill="#a99bb8" font-size="10">${fmt(v)}/h</text>`;
        })
        .join('');
      const marcas = n > 1 ? [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * (n - 1))) : [0];
      const eixoX = [...new Set(marcas)]
        .map((i) => `<text x="${x(i)}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}" fill="#a99bb8" font-size="10">${esc(rotT(pts[i]?.t))}</text>`)
        .join('');
      const yMed = y(media);
      GRAF.set(id, { pts, x, y, L, dx, W, H, rotT });
      return `
        <div data-graf="${id}" style="position:relative;cursor:crosshair">
          <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;font-family:system-ui">
            <defs>
              <linearGradient id="ahg-${id}" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#a855f7" stop-opacity=".55"/>
                <stop offset="1" stop-color="#a855f7" stop-opacity="0"/>
              </linearGradient>
            </defs>
            ${grade}
            <path d="${area}" fill="url(#ahg-${id})"/>
            <path d="${linha}" fill="none" stroke="#c084fc" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
            ${media > 0 ? `<line x1="${L}" x2="${W - R}" y1="${yMed}" y2="${yMed}" stroke="#fcd34d" stroke-width="1" stroke-dasharray="5 4" opacity=".85"/>
            <text x="${W - R}" y="${yMed - 5}" text-anchor="end" fill="#fcd34d" font-size="10">média ${fmt(media)}/h</text>` : ''}
            ${eixoX}
            <line data-cursor y1="${T}" y2="${H - B}" stroke="#ffffff66" visibility="hidden"/>
            <circle data-ponto r="4.5" fill="#fff" stroke="#a855f7" stroke-width="2.5" visibility="hidden"/>
          </svg>
          <div data-dica style="position:absolute;pointer-events:none;display:none;transform:translate(-50%,-100%);background:#1b1124;border:1px solid #a855f7;border-radius:6px;padding:3px 8px;font-size:11px;white-space:nowrap;box-shadow:0 4px 12px #0008"></div>
        </div>`;
    }
    function ligarGraficos(el) {
      el.querySelectorAll('[data-graf]').forEach((box) => {
        const g = GRAF.get(box.dataset.graf);
        const svg = box.querySelector('svg');
        if (!g || !svg || !g.pts.length) return;
        const cur = svg.querySelector('[data-cursor]');
        const pt = svg.querySelector('[data-ponto]');
        const dica = box.querySelector('[data-dica]');
        box.onmousemove = (ev) => {
          const r = svg.getBoundingClientRect();
          const sx = ((ev.clientX - r.left) * g.W) / r.width;
          const i = Math.max(0, Math.min(g.pts.length - 1, g.dx ? Math.round((sx - g.L) / g.dx) : 0));
          const p = g.pts[i];
          const px = g.x(i);
          const py = g.y(p.v);
          cur.setAttribute('x1', px);
          cur.setAttribute('x2', px);
          cur.setAttribute('visibility', 'visible');
          pt.setAttribute('cx', px);
          pt.setAttribute('cy', py);
          pt.setAttribute('visibility', 'visible');
          dica.innerHTML = `<b>${fmt(p.v)}/h</b> <span style="color:#b9a5cc">${esc(g.rotT(p.t, true))}</span>`;
          dica.style.left = `${(px / g.W) * r.width}px`;
          dica.style.top = `${(py / g.H) * r.height - 8}px`;
          dica.style.display = 'block';
        };
        box.onmouseleave = () => {
          cur.setAttribute('visibility', 'hidden');
          pt.setAttribute('visibility', 'hidden');
          dica.style.display = 'none';
        };
      });
      el.querySelectorAll('[data-graf-escala]').forEach(
        (b) =>
          (b.onclick = () => {
            grafEscala = b.dataset.grafEscala;
            salvarPref('grafEscala', grafEscala);
            desenharStats();
          })
      );
    }
    function cardGrafico() {
      const k = CONFIG.criterio === 'ouro' ? 'ouro' : 'xp';
      const pts = serieGrafico(grafEscala, k);
      const hora = (t) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      const rotT =
        grafEscala === '7d'
          ? (t, longo) => new Date(t).toLocaleString('pt-BR', longo ? { weekday: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' } : { weekday: 'short', hour: '2-digit' })
          : grafEscala === '1h'
            ? (t, longo) => (longo ? hora(t) : `há ${Math.max(0, Math.round((Date.now() - t) / 60_000))} min`)
            : (t, longo) => (longo ? `${hora(t)}–${hora(t + 600_000)}` : hora(t));
      const soma =
        grafEscala === '1h'
          ? [...SERIE_MIN.entries()].filter(([m]) => m > Math.floor(Date.now() / 60_000) - 60).reduce((s, [, v]) => s + v[k === 'ouro' ? 1 : 0], 0)
          : grafEscala === 'hoje'
            ? HIST.dias[diaLocal()]?.[k] || 0
            : [0, 1, 2, 3, 4, 5, 6].reduce((s, dd) => s + (HIST.dias[diaLocal(Date.now() - dd * 86_400_000)]?.[k] || 0), 0);
      const pico = Math.max(0, ...pts.map((p) => p.v));
      const bt = (v, rot) =>
        `<button data-graf-escala="${v}" style="border:0;border-radius:5px;padding:2px 9px;cursor:pointer;font:600 11px system-ui;background:${grafEscala === v ? COR.on : COR.off};color:${grafEscala === v ? '#fff' : COR.txt}">${rot}</button>`;
      const vazio = !pts.some((p) => p.v > 0);
      return `
        <div style="${CARD}">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <b style="font-size:13px">Ganho de ${k === 'ouro' ? 'ouro' : 'experiência'}</b>
            <span style="flex:1"></span>${bt('1h', '1 h')}${bt('hoje', 'Hoje')}${bt('7d', '7 dias')}
          </div>
          <div style="color:${COR.dim};font-size:11px;margin:4px 0 2px">
            total <b style="color:${COR.txt}">${fmt(soma)}</b> · pico <b style="color:${COR.txt}">${fmt(pico)}/h</b> · siga o foco (XP/h ou Ouro/h) no topo para trocar o gráfico
          </div>
          ${
            vazio
              ? `<div style="padding:28px 0;text-align:center;color:${COR.dim}">${grafEscala === '1h' ? 'juntando os dados desta sessão… volte em alguns minutos' : 'sem dados neste período ainda'}</div>`
              : graficoHtml('ganho', pts, rotT)
          }
        </div>`;
    }

    // 📈 Histórico
    let histDiaSel = null;
    function htmlHistorico() {
      const dias = Object.keys(HIST.dias).sort().reverse();
      const topo = cardNivel() + cardGrafico();
      if (!dias.length)
        return topo + `<div style="padding:16px">Ainda sem histórico. A contagem começa agora: o tempo caçando, o XP, o ouro e os abates entram aqui (fica salvo neste navegador por 30 dias).</div>`;
      const sel = histDiaSel && HIST.dias[histDiaSel] ? histDiaSel : dias[0];
      const th = `text-align:right;padding:4px 6px;font-weight:600;color:${COR.dim}`;
      const td = 'text-align:right;padding:4px 6px;white-space:nowrap';
      const porH = (v, s) => (s >= 60 ? fmt(v / (s / 3600)) : '—');
      const tempo = (s) => (s >= 60 ? fmtTempo(s / 3600) : '—');
      const chave = CONFIG.criterio === 'ouro' ? 'ouro' : 'xp';
      const maxV = Math.max(1, ...dias.map((k) => HIST.dias[k][chave] || 0));
      const hoje = diaLocal();
      const ontem = diaLocal(Date.now() - 86_400_000);
      const rotDia = (k) => {
        if (k === hoje) return 'hoje';
        if (k === ontem) return 'ontem';
        const [y, m, d] = k.split('-').map(Number);
        return new Date(y, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
      };
      const linhas = dias
        .map((k) => {
          const d = HIST.dias[k];
          return `<tr data-hist-dia="${k}" style="cursor:pointer;border-top:1px solid #ffffff14${k === sel ? ';background:#a855f733' : ''}">
            <td style="padding:4px 6px;white-space:nowrap">${rotDia(k)}</td>
            <td style="${td}">${tempo(d.seg)}</td>
            <td style="${td}${chave === 'xp' ? ';font-weight:700' : ''}">${fmt(d.xp)}<br><small style="color:${COR.dim}">${porH(d.xp, d.seg)}/h</small></td>
            <td style="${td}${chave === 'ouro' ? ';font-weight:700' : ''}">${fmt(d.ouro)}<br><small style="color:${COR.dim}">${porH(d.ouro, d.seg)}/h</small></td>
            <td style="${td}">${fmt(d.pkxp)}</td>
            <td style="${td}">${fmt(d.abates)}</td>
            <td style="${td}">${d.novos || 0}${d.shinies ? ` <span title="shinies novos">✨${d.shinies}</span>` : ''}</td>
            <td style="padding:4px 6px;width:18%"><div style="height:8px;border-radius:4px;background:#a855f7;width:${Math.round(((d[chave] || 0) / maxV) * 100)}%"></div></td>
          </tr>`;
        })
        .join('');
      const soma = (de, ate) => {
        const s = { xp: 0, ouro: 0, seg: 0, dias: 0 };
        for (let i = de; i < ate; i++) {
          const d = HIST.dias[diaLocal(Date.now() - i * 86_400_000)];
          if (!d) continue;
          s.xp += d.xp;
          s.ouro += d.ouro;
          s.seg += d.seg;
          s.dias++;
        }
        return s;
      };
      const s7 = soma(0, 7);
      const s14 = soma(7, 14);
      const comp = (a, b) =>
        b > 0 ? ` <small style="color:${a >= b ? '#7ee08a' : '#ff8a8a'}">(${a >= b ? '+' : '−'}${Math.round(Math.abs(a / b - 1) * 100)}% vs 7 dias antes)</small>` : '';
      const dSel = HIST.dias[sel];
      const hs = Object.entries(dSel.hunts || {})
        .filter(([, h]) => h.seg >= 60)
        .sort((a, b) => b[1].seg - a[1].seg);
      const linhasH = hs
        .map(([slug, h]) => {
          const nome = huntPorSlug(slug)?.nome || slug;
          return `<tr style="border-top:1px solid #ffffff14">
            <td style="padding:4px 6px">${esc(nome)}</td>
            <td style="${td}">${tempo(h.seg)}</td>
            <td style="${td}${chave === 'xp' ? ';font-weight:700' : ''}">${porH(h.xp, h.seg)}</td>
            <td style="${td}${chave === 'ouro' ? ';font-weight:700' : ''}">${porH(h.ouro, h.seg)}</td>
            <td style="${td}">${porH(h.pkxp, h.seg)}</td>
            <td style="${td}">${porH(h.abates, h.seg)}</td>
          </tr>`;
        })
        .join('');
      return `${topo}
        <div style="padding:6px 10px;border-bottom:1px solid #ffffff14;border-top:1px solid #ffffff14">
          <b>Últimos 7 dias:</b> ${tempo(s7.seg)} caçando · XP ${fmt(s7.xp)}${comp(s7.xp, s14.xp)} · ouro ${fmt(s7.ouro)}${comp(s7.ouro, s14.ouro)}
        </div>
        <table style="width:100%;border-collapse:collapse">
          <thead><tr>
            <th style="${th};text-align:left">Dia</th><th style="${th}">Caçando</th><th style="${th}">XP</th><th style="${th}">Ouro</th>
            <th style="${th}" title="XP que o pokémon ativo ganhou">XP poké</th><th style="${th}">Abates</th>
            <th style="${th}" title="Pokémon que chegaram na conta (captura, ovo, compra)">Novos</th><th></th>
          </tr></thead>
          <tbody>${linhas}</tbody>
        </table>
        <div style="padding:8px 10px 4px;border-top:1px solid #ffffff1f"><b>Por hunt — ${rotDia(sel)}</b> <small style="color:${COR.dim}">(clique num dia para trocar)</small></div>
        ${
          linhasH
            ? `<table style="width:100%;border-collapse:collapse">
          <thead><tr>
            <th style="${th};text-align:left">Hunt</th><th style="${th}">Tempo</th><th style="${th}">XP/h</th><th style="${th}">Ouro/h</th>
            <th style="${th}">XP poké/h</th><th style="${th}">Abates/h</th>
          </tr></thead>
          <tbody>${linhasH}</tbody>
        </table>`
            : `<div style="padding:4px 10px 8px;color:${COR.dim}">nenhuma hunt com 1 min ou mais neste dia</div>`
        }
        <div style="padding:6px 10px;color:${COR.dim};font-size:11px">
          Conta só enquanto o jogo está aberto com a extensão. Ouro = o que entrou (inclui vendas); gastos não descontam.
          Fica salvo neste navegador por 30 dias.
          <button data-hist-limpar style="margin-left:6px;border:0;border-radius:5px;padding:2px 8px;cursor:pointer;background:${COR.off};color:${COR.txt}">apagar histórico</button>
        </div>`;
    }

    // ✨ Shiny Hunt
    let retryShiny = 0;
    function htmlShiny() {
      if (atualizarPrecosShiny() === 'ocupado' && !retryShiny) {
        retryShiny = setTimeout(() => {
          retryShiny = 0;
          if (statsAberto && statsVista === 'shiny') desenharStats();
        }, 5000);
      }
      const a = analisarShiny();
      if (!a) return `<div style="padding:16px">esperando os dados do jogo…</div>`;
      if (a.semShiny) return `<div style="padding:16px">O jogo não mandou a chance de shiny.</div>`;
      const { sh, melhor, topXp, topOuro, valor, limiar } = a;
      const k = valor.cotacao;
      const focoOuro = CONFIG.criterio === 'ouro';
      const pct = (p) => `${(p * 100).toLocaleString('pt-BR', { maximumFractionDigits: p < 0.1 ? 1 : 0 })}%`;
      const gem = (g) => `${fmt(g)} 💠`;
      const emOuro = (g) => (k && g ? ` <small style="color:${COR.dim}">≈ ${fmt(g * k)}</small>` : '');
      const th = `text-align:right;padding:4px 6px;font-weight:600;color:${COR.dim}`;
      const td = 'text-align:right;padding:4px 6px;white-space:nowrap';
      const agora = Date.now();
      const chip = (f) => {
        const on = f.ate > agora;
        return `<span style="display:inline-block;margin:2px 4px 2px 0;padding:2px 8px;border-radius:10px;font-size:11px;background:${on ? '#16a34a33' : '#ffffff0d'};color:${on ? '#86efac' : COR.dim};border:1px solid ${on ? '#16a34a88' : '#ffffff1a'}">${on ? '●' : '○'} ${esc(f.nome)} ×${String(f.mult).replace('.', ',')}${on ? ` · ${fmtTempo((f.ate - agora) / 3_600_000)}` : ''}</span>`;
      };
      const bolaTxt = sh.bola
        ? `${esc(sh.bola.nome)} (×${sh.bola.catchRate}${a.preco ? ` · ${fmt(a.preco)} de ouro cada` : ' · comprada com 💎'})${sh.auto ? '' : ' — <span style="color:#fcd34d">auto-ball desligado: a conta supõe que você joga a bola em todo selvagem</span>'}`
        : '<span style="color:#ff8a8a">sem pokebola — sem arremesso não existe shiny</span>';
      const status = `
        <div style="${CARD}">
          <b style="font-size:13px">Sua chance agora</b>
          <div style="margin-top:6px">Shiny: <b>1 em ${fmt(1 / sh.chance)}</b> por arremesso${sh.boostCap > 1 ? ` · chance da bola ×${String(Math.round(sh.boostCap * 100) / 100).replace('.', ',')}` : ''} · bola: ${bolaTxt}</div>
          <div style="margin-top:6px">${sh.fontes.map(chip).join('')}</div>
        </div>`;
      if (!melhor) return status + `<div style="padding:12px 16px;color:${COR.dim}">Nenhuma hunt liberada com espécie que tenha shiny (a Outland não tem).</div>`;

      const precos = a.nVendas
        ? `Valores das vendas reais de shiny no Mercado: ${a.nVendas} vendas de ${a.nEsp} espécies nos últimos dias (shiny típico: ${gem(a.piso)})${k ? ` · 1 💠 ≈ ${fmt(k)} de ouro` : ''} · atualizado ${fmtTempo((agora - a.vendasEm) / 3_600_000)} atrás. Espécie com poucas vendas puxa para o típico. "Valioso" = vale ${gem(limiar)} ou mais (2× o típico).`
        : 'Lendo no Mercado as vendas de shiny dos últimos dias… (uns 45 segundos)';

      // veredito
      const r = melhor.r;
      const farm = focoOuro ? topOuro : topXp;
      const especiesTxt = melhor.esp
        .slice()
        .sort((x, y) => y.gemas - x.gemas)
        .map((x) => `${esc(x.nome)} ${x.gemas ? gem(x.gemas) : '—'} <small style="color:${COR.dim}">(${pct(x.h / r.shinyh)} dos shinies · ${x.n} venda${x.n === 1 ? '' : 's'})</small>`)
        .join(' · ');
      let conta;
      if (focoOuro) {
        const vale = melhor.ganhoTotalH >= topOuro.ouroh;
        conta = k
          ? `Caçando shiny aqui você ganha em média <b>${fmt(melhor.ganhoTotalH)}/h</b> (ouro da hunt − bolas + valor dos shinies) contra <b>${fmt(topOuro.ouroh)}/h</b> farmando ouro na ${esc(topOuro.nome)} → ${vale ? '<b style="color:#7ee08a">✅ vale caçar shiny</b>' : '<b style="color:#ff8a8a">❌ compensa mais farmar</b>'}.`
          : 'Esperando a cotação gema → ouro para comparar.';
      } else {
        conta = `Cada shiny daqui vale em média <b>${gem(melhor.gemasMedio)}</b>${emOuro(melhor.gemasMedio)} e custa <b>~${fmtTempo(melhor.horasXpPorShiny)} do seu farm de XP</b> na ${esc(topXp.nome)}.` +
          (k && melhor.perdaXpH > 0 ? ` Ou seja: cada 1 h aqui troca ${fmt(melhor.perdaXpH)} de XP por ~${fmt(melhor.valorOuroH)} de ouro em shiny (média).` : '');
      }
      const boostAtivo = sh.fontes.some((f) => f.ate > agora);
      const janela = sh.fontes.filter((f) => f.ate > agora).reduce((m, f) => Math.max(m, f.ate), 0);
      const dicaJanela = boostAtivo
        ? `<div style="margin-top:6px">⏳ Boost ativo por mais ${fmtTempo((janela - agora) / 3_600_000)}: chance de pegar pelo menos 1 shiny aqui até acabar = <b>${pct(1 - Math.exp(-((janela - agora) / 3_600_000) * r.shinyh))}</b>.</div>`
        : `<div style="margin-top:6px;color:${COR.dim}">💡 Com Shiny Boost + Capture Boost ligados, tudo aqui fica ~4× mais rápido (tabela de boosts abaixo).</div>`;
      const rapido = a.maisRapidoValioso && a.maisRapidoValioso !== melhor
        ? `<div style="margin-top:6px">⚡ Shiny valioso mais rápido: <b>${esc(a.maisRapidoValioso.r.nome)}</b>, 1 a cada ${fmtIntervalo(a.maisRapidoValioso.horasValioso)} (${pct(a.maisRapidoValioso.p24Valioso)} em 24 h).</div>`
        : '';
      const verCard = `
        <div style="${CARD};border-color:#a855f766">
          <b style="font-size:13px">Melhor hunt para shiny: ${esc(r.nome)}</b> <small style="color:${COR.dim}">${esc(r.area)} · Nv ${r.nivel} · ${Math.round(r.kph)} abates/h · comparando com o seu farm de ${focoOuro ? 'ouro' : 'XP'} na ${esc(farm.nome)}</small>
          <div style="margin-top:6px">1 shiny a cada <b>${fmtIntervalo(melhor.horas)}</b> (${pct(melhor.p24)} em 24 h)${limiar ? (melhor.valiosoH > 0 ? ` · 1 <b>valioso</b> a cada <b>${fmtIntervalo(melhor.horasValioso)}</b>` : ' · nenhum shiny valioso nesta hunt') : ''}.</div>
          <div style="margin-top:4px;font-size:12px">${especiesTxt}</div>
          <div style="margin-top:6px">${conta}</div>
          ${rapido}
          ${dicaJanela}
          <div style="margin-top:6px;color:${COR.dim};font-size:11px">${precos}</div>
        </div>`;

      // tabela de hunts (por valor de shiny por hora)
      const slug = slugAtual();
      const linhas = a.opcoes
        .map((o, i) => {
          const atual = o.r.slug === slug;
          const dif = focoOuro ? o.ganhoTotalH - topOuro.ouroh : -o.perdaXpH;
          return `<tr style="${atual ? 'background:#a855f733;' : ''}border-top:1px solid #ffffff14">
            <td style="${td};color:${COR.dim}">${i + 1}</td>
            <td style="padding:4px 6px"><b>${esc(o.r.nome)}</b>${atual ? ' <span style="color:#d8b4fe">◀ aqui</span>' : ''}<br><small style="color:${COR.dim}">${o.top ? `top: ${esc(o.top.nome)} ${gem(o.top.gemas)}` : `${esc(o.r.area)} · Nv ${o.r.nivel}`}</small></td>
            <td style="${td}">${fmtIntervalo(o.horas)}</td>
            <td style="${td}">${o.valiosoH > 0 ? fmtIntervalo(o.horasValioso) : '<small>—</small>'}</td>
            <td style="${td}">${o.gemasMedio ? gem(o.gemasMedio) : '—'}</td>
            <td style="${td};font-weight:700" title="Valor médio de shiny por hora de caça">${k ? fmt(o.valorOuroH) : gem(o.gemasH)}</td>
            <td style="${td}" title="${focoOuro ? 'Ganho total/h (ouro − bolas + shiny) menos o seu melhor farm de ouro' : 'XP/h que você deixa de ganhar'}">${dif >= 0 ? `<span style="color:#7ee08a">+${fmt(dif)}</span>` : `<span style="color:#ff8a8a">−${fmt(-dif)}</span>`}</td>
            <td style="${td}">${atual ? '' : `<button data-ir="${esc(o.r.slug)}" style="border:0;border-radius:5px;padding:2px 8px;cursor:pointer;background:${COR.off};color:${COR.txt}" title="Trocar para esta hunt agora">ir</button>`}</td>
          </tr>`;
        })
        .join('');
      const tabela = `
        <div style="padding:8px 10px 2px"><b>Onde caçar shiny</b> <small style="color:${COR.dim}">(ordenado pelo valor de shiny por hora)</small></div>
        <table style="width:100%;border-collapse:collapse">
          <thead><tr>
            <th style="${th}">#</th><th style="${th};text-align:left">Hunt</th><th style="${th}">1 shiny a cada</th><th style="${th}">1 valioso a cada</th>
            <th style="${th}">Valor médio</th><th style="${th}">Shiny/h ${k ? '(ouro)' : '(💠)'}</th><th style="${th}">vs farm ${focoOuro ? 'ouro/h' : 'XP/h'}</th><th></th>
          </tr></thead>
          <tbody>${linhas}</tbody>
        </table>`;

      const cen = a.cenarios
        .map(
          (c) => `<tr style="border-top:1px solid #ffffff14">
            <td style="padding:4px 6px">${c.rot}${c.mult === 1 && c.rot !== 'Agora' ? ' <small style="color:#86efac">(já ativo)</small>' : ''}</td>
            <td style="${td}">${fmtIntervalo(c.horas)}</td>
            <td style="${td}">${Number.isFinite(c.horasValioso) ? fmtIntervalo(c.horasValioso) : '—'}</td>
            <td style="${td}">${k ? fmt(c.valorOuroH) : '—'}</td>
          </tr>`
        )
        .join('');
      const tabBoost = `
        <div style="padding:10px 10px 2px"><b>E com boost?</b> <small style="color:${COR.dim}">na ${esc(r.nome)}</small></div>
        <table style="width:100%;border-collapse:collapse">
          <thead><tr><th style="${th};text-align:left">Cenário</th><th style="${th}">1 shiny a cada</th><th style="${th}">1 valioso a cada</th><th style="${th}">Shiny/h (ouro)</th></tr></thead>
          <tbody>${cen}</tbody>
        </table>`;

      return `${status}${verCard}${tabela}${tabBoost}
        <div style="padding:8px 10px;color:${COR.dim};font-size:11px">
          A chance de o shiny aparecer é igual em todas as espécies; muda a chance de a bola fechar (espécies caras e raras são mais difíceis) e quanto o shiny vale.
          Valor de cada espécie = média do que pagaram pelo shiny dela nos últimos dias (inclui shinies com IV/potência boa; espécie com poucas vendas puxa para o típico).
          São médias: a sorte varia muito (com 63% de chance sai até o tempo médio). Não conta o Prey de captura nem o Safari.
          <button data-shiny-atualizar style="margin-left:6px;border:0;border-radius:5px;padding:2px 8px;cursor:pointer;background:${COR.off};color:${COR.txt}" title="Ler de novo os preços no Mercado (só leitura)">↻ atualizar preços</button>
        </div>`;
    }

    // 🧾 Log
    const logTexto = () =>
      LOG.map(([t, x]) => `${new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })}  ${x}`).join('\n');
    function htmlLog() {
      const al = alertaParado();
      const linhas = LOG.slice(-300)
        .reverse()
        .map(([t, x]) => {
          const cor = /^(⚠|✗|💀)/.test(x) ? '#fca5a5' : /^(✓|▶)/.test(x) ? '#86efac' : /^(🏥|🔄)/.test(x) ? '#fcd34d' : COR.txt;
          return `<div style="padding:2px 10px;white-space:pre-wrap;border-top:1px solid #ffffff0a"><span style="color:${COR.dim}">${new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span> <span style="color:${cor}">${esc(x)}</span></div>`;
        })
        .join('');
      return `${al ? `<div style="padding:8px 10px;background:#7f1d1d55;color:#fecaca">${esc(al)}</div>` : ''}
        <div style="padding:6px 10px;display:flex;gap:6px;align-items:center;border-bottom:1px solid #ffffff14">
          <span style="color:${COR.dim}">${LOG.length} linhas (guarda as últimas 500), mais novas em cima</span><span style="flex:1"></span>
          <button data-log-copiar style="border:0;border-radius:5px;padding:3px 10px;cursor:pointer;background:${COR.off};color:${COR.txt}" title="Copia o log inteiro para colar numa conversa">📋 copiar</button>
          <button data-log-limpar style="border:0;border-radius:5px;padding:3px 10px;cursor:pointer;background:${COR.off};color:${COR.txt}">limpar</button>
        </div>
        <div style="font:11px ui-monospace,Consolas,monospace">${linhas || `<div style="padding:12px;color:${COR.dim}">nada ainda</div>`}</div>`;
    }
    document.addEventListener('click', (e) => {
      const b = e.target.closest?.('[data-log-copiar], [data-log-limpar]');
      if (!b) return;
      if (b.hasAttribute('data-log-copiar')) {
        const txt = `AutoHunt v${VERSAO} · ${D.estado?.nick || '?'} · Nv ${D.estado?.level || '?'}
` + logTexto();
        navigator.clipboard?.writeText(txt).then(() => (b.textContent = 'copiado ✓'), () => prompt('Copie o log:', txt));
      } else {
        LOG.length = 0;
        try { localStorage.removeItem('autohunt.log'); } catch {}
        log('log limpo');
        desenharStats();
      }
    });

    // 📺 Lives: os streamers oficiais do painel de bônus do jogo (estado.twitch.oficiais / estado.kick.oficiais).
    // Só mostra; quem assiste e resgata é você.
    function oficiaisLives() {
      const E = D.estado || {};
      const lista = (site, chave, url) => {
        const todos = E[site]?.oficiais;
        if (!Array.isArray(todos)) return null;
        return todos
          .map((o) => {
            const canal = String(o?.[chave] ?? '').trim();
            return {
              site, canal, nome: o?.nome || canal, aoVivo: !!o?.aoVivo, ativo: !!o?.ativo,
              espectadores: Number(o?.espectadores) || 0,
              url: canal ? url + encodeURIComponent(canal) : null,
            };
          })
          .filter((o) => o.canal);
      };
      return {
        twitch: lista('twitch', 'login', 'https://www.twitch.tv/'),
        kick: lista('kick', 'slug', 'https://kick.com/'),
      };
    }
    function htmlLives() {
      if (!D.estado) return `<div style="padding:16px">esperando os dados do jogo…</div>`;
      const o = oficiaisLives();
      const td = 'padding:4px 8px;white-space:nowrap';
      const th = `padding:4px 8px;font-weight:600;color:${COR.dim};text-align:left`;
      // bônus ativos: estado.<site>.bonus = { xp, captura, shiny } com o instante (ms) em que acabam
      const quando = (ms) => {
        const d = new Date(ms);
        const h = (ms - Date.now()) / 3_600_000;
        const falta = h >= 1 ? `${Math.floor(h)}h${String(Math.round((h % 1) * 60)).padStart(2, '0')}` : `${Math.max(1, Math.round(h * 60))} min`;
        return `até ${d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} (falta ${falta})`;
      };
      const ROT_BONUS = { xp: 'XP', captura: 'Capture Boost', shiny: 'Shiny Boost' };
      const conta = (site) => {
        const t = D.estado[site];
        if (!t || typeof t !== 'object') return '';
        if (!t.vinculado) return `<div style="padding:2px 10px;color:#ffb74d">conta não vinculada no jogo — os pontos não viram bônus</div>`;
        const ativos = Object.entries(t.bonus || {})
          .filter(([, ms]) => Number(ms) > Date.now())
          .map(([k, ms]) => `<span style="color:#86efac">+${Number(t.pct) || 15}% ${ROT_BONUS[k] || esc(k)} ${quando(Number(ms))}</span>`);
        const custos = (t.recompensas || []).map((r) => `${ROT_BONUS[r.tipo] || esc(r.tipo)} ${fmt(Number(r.custo) || 0)} pts`).join(' · ');
        return `<div style="padding:2px 10px;color:${COR.dim}">vinculada como <b style="color:${COR.txt}">${esc(t.login || '?')}</b> ·
          ${ativos.length ? ativos.join(' · ') : 'nenhum bônus ativo agora'}</div>
          ${custos ? `<div style="padding:0 10px 4px;color:${COR.dim};font-size:11px">resgate (${Number(t.minutos) || 60} min, pacotes ${esc((t.pacotes || []).join('/'))}): ${custos}</div>` : ''}`;
      };
      const bloco = (rot, l, site) => {
        if (!l) return `<div style="padding:8px 10px;color:${COR.dim}"><b>${rot}</b>: o jogo não mandou a lista (abra o painel de bônus da ${rot} no jogo).</div>`;
        const ord = [...l].sort((a, b) => b.aoVivo - a.aoVivo || b.ativo - a.ativo || b.espectadores - a.espectadores);
        const no = ord.filter((x) => x.aoVivo).length;
        const linhas = ord
          .map((x) => `<tr style="border-top:1px solid #ffffff14;${x.aoVivo ? '' : 'opacity:.55'}">
            <td style="${td}">${x.aoVivo ? '<span style="color:#f87171">● ao vivo</span>' : 'offline'}</td>
            <td style="${td}"><b>${esc(x.nome)}</b>${x.nome.toLowerCase() !== x.canal.toLowerCase() ? ` <small style="color:${COR.dim}">${esc(x.canal)}</small>` : ''}</td>
            <td style="${td};text-align:right">${x.aoVivo ? x.espectadores.toLocaleString('pt-BR') : ''}</td>
            <td style="${td}">${x.ativo ? '<span style="color:#86efac">bônus ligado</span>' : `<span style="color:${COR.dim}">sem bônus</span>`}</td>
            <td style="${td}">${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer" style="color:#d8b4fe">abrir ↗</a>` : ''}</td>
          </tr>`)
          .join('');
        return `<div style="padding:8px 10px 2px"><b>${rot}</b> <span style="color:${COR.dim}">· ${no} de ${l.length} no ar</span></div>
          ${conta(site)}
          <table style="width:100%;border-collapse:collapse">
            <thead><tr><th style="${th}"></th><th style="${th}">Canal</th><th style="${th};text-align:right">Assistindo</th><th style="${th}">Bônus</th><th style="${th}"></th></tr></thead>
            <tbody>${linhas || `<tr><td colspan="5" style="padding:8px;color:${COR.dim}">nenhum canal</td></tr>`}</tbody>
          </table>`;
      };
      return `${bloco('Twitch', o.twitch, 'twitch')}${bloco('Kick', o.kick, 'kick')}
        <div style="padding:8px 10px;color:${COR.dim};font-size:11px">
          A lista vem do próprio jogo (painel de bônus da Twitch e da Kick). Os pontos só viram bônus com a Twitch/Kick vinculadas no jogo,
          assistindo aos canais com "bônus ligado".
        </div>`;
    }

    // 🔧 Upgrades
    // preços dos itens no Mercado (resumo de itens, só leitura): no máximo a cada 6 h
    let pedidoItensEm = 0;
    function pedirPrecosItens() {
      const agora = Date.now();
      if (agora - (Number(PRECO_ITEM._em) || 0) < 6 * 3_600_000 || agora - pedidoItensEm < 60_000) return;
      if (visivel($('#modal-corpo'))) return;
      const ws = D.ws;
      if (!ws || ws.readyState !== 1) return;
      pedidoItensEm = agora;
      try {
        ws.send(JSON.stringify({ t: 'market.itens' }));
      } catch {
        return;
      }
      setTimeout(() => {
        if (statsAberto && statsVista === 'upg') desenharStats();
      }, 3000);
    }
    function htmlUpgrades() {
      pedirPrecosItens();
      const u = simularUpgrades();
      if (!u) return `<div style="padding:16px">esperando os dados do jogo…</div>`;
      const { pk, atual, chave, tem } = u;
      const focoOuro = chave === 'ouroh';
      const th = `text-align:right;padding:4px 6px;font-weight:600;color:${COR.dim}`;
      const td = 'text-align:right;padding:4px 6px;white-space:nowrap';
      const pct = (g) => `${g >= 0 ? '+' : '−'}${Math.abs(Math.round(g * 100))}%`;
      const corG = (g) => (g >= 0.15 ? '#7ee08a' : g >= 0.03 ? '#bef264' : g > -0.01 ? COR.dim : '#ff8a8a');
      const ja = [
        tem.mega ? '✓ já é Mega' : null,
        tem.z ? `✓ Z-Move ${NOME_TIPO[String(tem.z).toUpperCase()] || tem.z}` : null,
        tem.aoe ? '✓ disco AoE' : null,
        Object.values(tem.refino || {}).some((v) => Number(v) > 0)
          ? `✓ refino ${Object.entries(tem.refino).filter(([, v]) => Number(v) > 0).map(([s, v]) => `${s} +${v}`).join(', ')}`
          : null,
      ].filter(Boolean);
      const cab = `
        <div style="${CARD}">
          <b style="font-size:13px">${esc(pk.nome || u.nomeEsp)} · Nv ${pk.level}${pk.potencia ? ' · P' + pk.potencia : ''} · Q ${String(pk.quality ?? '').replace('.', ',')}</b>
          <div style="margin-top:6px">Hoje: melhor hunt <b>${esc(atual.nome)}</b> · ${fmt(atual.xph)} XP/h · ${fmt(atual.ouroh)} ouro/h${atual.medida ? ' · ● medido' : ''}</div>
          <div style="margin-top:4px;color:${COR.dim}">${ja.length ? ja.join(' · ') : 'Ainda sem Mega, Z-Move, AoE nem refino.'}${u.semMega ? ' · esta espécie não tem Mega' : ''}</div>
        </div>`;
      const melhor = u.linhas.find((l) => l.grupo !== 'combo');
      const jaDa = u.linhas.find((l) => l.grupo !== 'combo' && l.pode === true && l.ganho > 0.005)
        || u.linhas.find((l) => l.grupo !== 'combo' && l.compravel && l.ganho > 0.005);
      const rec = u.rec || {};
      const mochila = rec.temDados
        ? `<div style="${CARD}"><b style="font-size:13px">Sua mochila</b>
            <div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:6px 16px">
              <span>Fragmentos de Mega${rec.mega?.shiny ? ' Shiny' : ''}: <b>${rec.mega?.frag ?? 0}</b>/${rec.mega?.custo ?? 10}</span>
              <span>Peças de Z-Move: <b>${rec.z?.pecas ?? 0}</b>/${rec.z?.custo ?? 10}</span>
              <span>Peças de AoE: <b>${rec.aoe?.pecas ?? 0}</b>/${rec.aoe?.custo ?? 10}</span>
              <span>${esc(rec.nomePedras || 'pedras')}: <b>${fmt(rec.pedras || 0)}</b></span>
              <span>Boss Tokens: <b>${rec.tokens ?? 0}</b>${rec.preco?.token ? ` <small style="color:${COR.dim}">(~${fmt(rec.preco.token)} de ouro no Mercado)</small>` : ''}</span>
              <span>Ouro: <b>${fmt(rec.ouro || 0)}</b></span>
            </div>
            <div style="margin-top:4px;color:${COR.dim};font-size:11px">Fragmentos de Mega e peças de Z-Move/AoE caem dos bosses (entrar custa 1 Boss Token, que cai na Outland) e também aparecem no Mercado da Comunidade.</div>
          </div>`
        : '';
      const agoraCard = jaDa
        ? `<div style="${CARD};border-color:#16a34a88">✅ <b>Dá para fazer agora:</b> ${esc(jaDa.rot)} — <b style="color:${corG(jaDa.ganho)}">${pct(jaDa.ganho)} de ${focoOuro ? 'ouro' : 'XP'}/h</b>. ${esc(jaDa.txt.replace(/^✅ /, ''))}.<div style="margin-top:4px;color:${COR.dim};font-size:11px">Como: ${esc(jaDa.como)}.</div></div>`
        : rec.temDados
          ? `<div style="${CARD}">❌ Com o que você tem hoje, nenhum upgrade fecha ainda. O mais perto: ${esc((u.linhas.filter((l) => l.grupo !== 'combo' && l.pode === false).sort((a, b) => b.ganho - a.ganho)[0] || {}).txt || '—')}.</div>`
          : '';
      const dica = melhor
        ? `<div style="${CARD};border-color:#a855f766">💡 O que mais rende (tendo o material): <b>${esc(melhor.rot)}</b> — <b style="color:${corG(melhor.ganho)}">${pct(melhor.ganho)} de ${focoOuro ? 'ouro' : 'XP'}/h</b>${melhor.r.nome !== atual.nome ? ` (e a melhor hunt passa a ser ${esc(melhor.r.nome)})` : ''}.${melhor.estimativa ? ' <small style="color:#fcd34d">(estimativa)</small>' : ''}<div style="margin-top:4px;color:${COR.dim};font-size:11px">Como conseguir: ${esc(melhor.como)}.</div></div>`
        : `<div style="${CARD}">Nada a simular: este pokémon já tem tudo.</div>`;
      const linhas = u.linhas
        .map(
          (l) => `<tr style="border-top:1px solid #ffffff14${l.grupo === 'combo' ? ';background:#ffffff08' : ''}">
            <td style="padding:4px 6px"><b>${esc(l.rot)}</b>${l.estimativa ? ' <small style="color:#fcd34d" title="Depende de quantos selvagens ficam juntos; a extensão supõe ' + AOE_ALVOS + ' por golpe">≈</small>' : ''}${l.tiposNovos ? `<br><small style="color:${COR.dim}">vira ${esc(l.tiposNovos.map((t) => NOME_TIPO[t] || t).join('/'))}</small>` : ''}<br><small style="color:${COR.dim}">${esc(l.como)}</small></td>
            <td style="padding:4px 6px"><small>${esc(l.r.nome)}</small><br><small style="color:${COR.dim}">mata em ${l.r.tKill < 1 ? '&lt;1' : l.r.tKill.toFixed(1).replace('.', ',')} s · ${Math.round(l.r.kph)}/h</small></td>
            <td style="${td}${!focoOuro ? ';font-weight:700' : ''}">${fmt(l.r.xph)}</td>
            <td style="${td}${focoOuro ? ';font-weight:700' : ''}">${fmt(l.r.ouroh)}</td>
            <td style="${td};color:${corG(l.ganho)};font-weight:700">${pct(l.ganho)}</td>
            <td style="padding:4px 6px;font-size:11px;color:${l.pode ? '#86efac' : l.pode === false ? '#fca5a5' : COR.dim}">${esc(l.txt || '')}</td>
          </tr>`
        )
        .join('');
      return `${cab}${mochila}${agoraCard}${dica}
        <table style="width:100%;border-collapse:collapse">
          <thead><tr>
            <th style="${th};text-align:left">Upgrade</th><th style="${th};text-align:left">Melhor hunt com ele</th>
            <th style="${th}">XP/h</th><th style="${th}">Ouro/h</th><th style="${th}">Ganho</th><th style="${th};text-align:left">Dá agora?</th>
          </tr></thead>
          <tbody>${linhas}</tbody>
        </table>
        <div style="padding:8px 10px;color:${COR.dim};font-size:11px">
          Mesma conta das outras abas, com o seu pokémon de verdade (nível, IV, qualidade, potência) e as medidas ● onde você já caçou.
          Mega: bases, tipos e golpes da forma Mega; mantém nível, IV, potência, qualidade e refino.
          Z-Move: poder ${Z_POWER} a cada ${Z_CD_S} s (a área 3×3 não entra na conta, então é por baixo).
          ≈ AoE: supõe ${AOE_ALVOS} selvagens atingidos por golpe; o ganho real depende de quantos ficam juntos (depois de caçar com ele, o ● medido corrige).
          Refino (ficha do pokémon → Refinar stats-base): +1 permanente no stat-base por degrau; custo total de +N = 500 × N³ pedras do tipo do pokémon (+1 = 500, +3 = 13,5 mil, +5 = 62,5 mil, +10 = 500 mil).
        </div>`;
    }

    function desenharStats() {
      const el = document.getElementById('autohunt-stats');
      if (!el || !statsAberto) return;
      const lista = ranking();
      const ctx = CACHE_RANK?.ctx;
      if (!lista || !ctx) {
        el.innerHTML = `<div style="padding:16px">esperando os dados do jogo (pokemon ativo, hunts)…</div>`;
        return;
      }
      const chave = CONFIG.criterio === 'ouro' ? 'ouroh' : 'xph';
      const slug = slugAtual();
      const pk = ctx.pk;
      const th = 'text-align:right;padding:4px 6px;font-weight:600;color:' + COR.dim;
      const td = 'text-align:right;padding:4px 6px;white-space:nowrap';
      const corRisco = (r) => (r >= 1 ? '#ff5d5d' : r >= 0.5 ? '#ffb74d' : '#7ee08a');
      const linhas = lista
        .slice(0, statsMostrar)
        .map((r, i) => {
          const atual = r.slug === slug;
          const agoraMed = atual && !r.medida ? abatesMedidos(slug) : null;
          const m = r.medida;
          const quando = m ? new Date(m.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
          const celAbates = m
            ? `<span title="Medido: ${m.abates} abates em ${m.min} min (${quando}, seu pokémon no Nv ${m.pkNivel}). O modelo previa ${Math.round(r.kphModelo)}/h; XP/h e ouro/h desta linha já usam o medido.">● ${Math.round(r.kph)}</span><br><small style="color:${COR.dim}">modelo ${Math.round(r.kphModelo)}</small>`
            : `${Math.round(r.kph)}${agoraMed ? `<br><small style="color:#d8b4fe" title="medindo agora (${agoraMed.abates} abates em ${agoraMed.min} min); a partir de 30 abates em 5 min passa a valer no ranking">● ${Math.round(agoraMed.kph)}</small>` : ''}`;
          return `<tr style="${atual ? 'background:#a855f733;' : ''}border-top:1px solid #ffffff14">
            <td style="${td};color:${COR.dim}">${i + 1}</td>
            <td style="padding:4px 6px"><b>${esc(r.nome)}</b>${atual ? ' <span style="color:#d8b4fe">◀ aqui</span>' : ''}<br><small style="color:${COR.dim}">${esc(r.area)} · Nv ${r.nivel} · ${esc(r.melhor)} ×${r.mult.toFixed(2).replace('.', ',')}</small>${r.prey?.length ? `<br><small style="color:#fcd34d" title="Bônus das suas cartelas de Prey de hoje (já somados nos números)">★ Prey: ${esc(r.prey.join(' · '))}</small>` : ''}</td>
            <td style="${td}${chave === 'xph' ? ';font-weight:700' : ''}">${fmt(r.xph)}</td>
            <td style="${td}">${celAbates}</td>
            <td style="${td}">${r.tKill < 1 ? '&lt;1' : r.tKill.toFixed(1).replace('.', ',')} s</td>
            <td style="${td};color:${corRisco(r.risco)}">${r.risco >= 1 ? '☠' : r.risco >= 0.5 ? '⚠' : '✓'} ${Math.round(r.risco * 100)}%</td>
            <td style="${td}${chave === 'ouroh' ? ';font-weight:700' : ''}">${fmt(r.ouroh)}</td>
            <td style="${td}">${celShiny(r, ctx.shiny)}</td>
            <td style="${td}">${atual ? '' : `<button data-ir="${esc(r.slug)}" style="border:0;border-radius:5px;padding:2px 8px;cursor:pointer;background:${COR.off};color:${COR.txt}" title="Trocar para esta hunt agora">ir</button>`}</td>
          </tr>`;
        })
        .join('');
      const dia = ctx.diaTipo ? ` · dia ${esc(ctx.diaTipo)}${ctx.escudo ? ' (Shield do Novato)' : ''}` : '';
      const rotPrey = { dano: (v) => `+${v}% dano`, defesa: (v) => `−${v}% dano recebido`, captura: (v) => `+${v}% captura`, spawn: (v) => `+${v} spawn` };
      const preyTxt = (ctx.prey || [])
        .map((e) => `${esc(CAT.esp.get(Number(e.pk))?.name || '#' + e.pk)} ${rotPrey[e.bonus]?.(e.valor) ?? ''} (${e.est}★)`)
        .join(' · ');
      const linhaPrey = preyTxt ? ` · <span style="color:#fcd34d">★ Prey: ${preyTxt}</span>` : '';
      const bt = (f, rot) =>
        `<button data-foco-st="${f}" style="border:0;border-radius:5px;padding:3px 10px;cursor:pointer;font:600 12px system-ui;background:${CONFIG.criterio === f ? COR.on : COR.off};color:${CONFIG.criterio === f ? '#fff' : COR.txt}">${rot}</button>`;
      el.innerHTML = `
        <div data-alca style="display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid #ffffff1f">
          <b style="font-size:14px">📊 Onde caçar?</b>
          <span style="color:${COR.dim}">${esc(pk.nome)} · Nv ${pk.level}${pk.potencia ? ' · P' + pk.potencia : ''} · Q ${String(pk.quality ?? '').replace('.', ',')}</span>
          <span style="flex:1"></span>${bt('xp', 'XP/h')}${bt('ouro', 'Ouro/h')}
          <button data-fechar style="border:0;background:none;color:${COR.txt};font-size:18px;cursor:pointer;padding:0 4px" title="Fechar">×</button>
        </div>
        <div style="padding:6px 10px;color:${COR.dim};border-bottom:1px solid #ffffff14">
          Bônus de XP ×${ctx.bonusTr.toFixed(2).replace('.', ',')} · loot +${Math.round(ctx.bonusLoot)}%${dia}${linhaPrey}${linhaShiny(ctx.shiny, lista)} · ${lista.length} hunts liberadas (nível ${nivelTreinador()})
        </div>
        ${abasStatsHtml()}
        ${statsVista !== 'hunts'
          ? `<div style="overflow:auto;flex:1;min-height:0">${statsVista === 'time' ? htmlTime() : statsVista === 'prey' ? htmlPrey() : statsVista === 'shiny' ? htmlShiny() : statsVista === 'upg' ? htmlUpgrades() : statsVista === 'shinyfrag' ? htmlShinyFrag(lista, ctx) : statsVista === 'medido' ? htmlMedido(lista, ctx) : statsVista === 'triagem' ? htmlTriagem() : statsVista === 'investir' ? htmlInvestir() : statsVista === 'refino' ? htmlRefino() : statsVista === 'lives' ? htmlLives() : statsVista === 'log' ? htmlLog() : htmlHistorico()}</div>`
          : `${metasHtml(lista)}
        <div style="padding:6px 10px;display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;border-bottom:1px solid #ffffff14">
          <label title="Quantas vezes tentar trocar de hunt esperando uma brecha sem combate (~3 s cada) antes de pausar o combate / desistir">
            Tentativas de troca
            <input data-cfg-tentativas type="number" min="1" max="100" step="1" value="${CONFIG.tentativasTroca}"
              style="width:52px;margin-left:4px;padding:2px 4px;border-radius:4px;border:1px solid ${COR.borda};background:#120c18;color:${COR.txt}">
          </label>
          <label title="Se nem as tentativas nem o combate pausado funcionarem: desistir do combate (−10% do XP do nível), curar no Centro e entrar na hunt nova">
            <input data-cfg-desistir type="checkbox" ${CONFIG.desistirSeTravar ? 'checked' : ''}> desistir do combate se travar (−10% XP do nível)
          </label>
          <label title="O AutoHunt só troca de hunt com este pokémon ativo. Se o jogo puser outro no lugar (quando o principal desmaia), ele para e avisa.">
            Pokémon principal
            <select data-cfg-principal style="margin-left:4px;padding:2px 4px;border-radius:4px;border:1px solid ${COR.borda};background:#120c18;color:${COR.txt}">
              <option value="">o de maior nível da equipe</option>
              ${(D.estado?.pokemons || []).filter((p) => p.slot != null).sort((a, b) => b.level - a.level).map((p) => `<option value="${p.id}" ${Number(CONFIG.principal) === Number(p.id) ? 'selected' : ''}>${esc(nomeNv(p))}</option>`).join('')}
            </select>
          </label>
        </div>
        <div style="overflow:auto;flex:1;min-height:0">
          <table style="width:100%;border-collapse:collapse">
            <thead><tr>
              <th style="${th}">#</th><th style="${th};text-align:left">Hunt</th><th style="${th}">XP/h</th>
              <th style="${th}">Abates/h</th><th style="${th}">Mata em</th><th style="${th}">Risco</th><th style="${th}">Ouro/h</th><th style="${th}" title="Tempo médio para capturar 1 shiny nesta hunt, arremessando a melhor bola marcada no auto-ball em todo selvagem derrubado. 👋 = auto-ball desligado (conta com arremesso na mão).">✨ 1 shiny a cada</th><th></th>
            </tr></thead>
            <tbody>${linhas}</tbody>
          </table>
          ${lista.length > statsMostrar ? `<div style="text-align:center;padding:8px"><button data-mais style="border:0;border-radius:5px;padding:4px 12px;cursor:pointer;background:${COR.off};color:${COR.txt}">mostrar mais (${lista.length - statsMostrar})</button></div>` : ''}
        </div>`}
        <div style="padding:6px 10px;color:${COR.dim};font-size:11px;border-top:1px solid #ffffff14">
          AutoHunt v${VERSAO} · cálculo próprio com as fórmulas da Pokepédia e os dados do jogo v${esc(CAT?.versao || '?')} ·
          abates/h inclui o tempo andando até o próximo selvagem (média) · ● = medido onde você já caçou com este pokémon (vale por 14 dias e substitui a estimativa) ·
          risco = quanto do seu HP o golpe mais forte do selvagem tira · ★ Prey = bônus das suas cartelas de hoje, já somados · conta o Z-Move do TM Elemental; não conta Bestiário nem bônus de ginásio${apoioHtml()}
        </div>`;
      el.querySelector('[data-fechar]').onclick = () => alternarStats(false);
      (el.querySelector('[data-cfg-tentativas]') || {}).onchange = (e) => {
        const v = Math.max(1, Math.min(100, Math.round(Number(e.target.value) || 10)));
        e.target.value = v;
        CONFIG.tentativasTroca = v;
        salvarPref('tentativasTroca', v);
        log(`tentativas de troca: ${v}`);
      };
      (el.querySelector('[data-cfg-principal]') || {}).onchange = (e) => {
        CONFIG.principal = e.target.value ? Number(e.target.value) : null;
        salvarPref('principal', CONFIG.principal);
        log(`pokémon principal: ${nomeNv(principalPk())}`);
      };
      (el.querySelector('[data-cfg-desistir]') || {}).onchange = (e) => {
        CONFIG.desistirSeTravar = e.target.checked;
        salvarPref('desistirSeTravar', e.target.checked);
        log(`desistir do combate se travar: ${e.target.checked ? 'sim' : 'não'}`);
      };
      el.querySelectorAll('[data-foco-st]').forEach((b) => (b.onclick = () => mudarFoco(b.dataset.focoSt)));
      el.querySelectorAll('[data-hist-dia]').forEach(
        (tr) =>
          (tr.onclick = () => {
            histDiaSel = tr.dataset.histDia;
            desenharStats();
          })
      );
      ligarGraficos(el);
      (el.querySelector('[data-shiny-atualizar]') || {}).onclick = (e) => {
        e.target.textContent = '…';
        if (atualizarPrecosShiny(true) === 'ocupado') e.target.textContent = 'feche as janelas do jogo';
      };
      (el.querySelector('[data-hist-limpar]') || {}).onclick = () => {
        if (!confirm('Apagar todo o histórico salvo do AutoHunt?')) return;
        HIST = { dias: {} };
        salvarHist(true);
        desenharStats();
      };
      el.querySelectorAll('[data-vista]').forEach(
        (b) =>
          (b.onclick = () => {
            statsVista = b.dataset.vista;
            if (statsVista !== 'hunts') {
              const area = el.querySelector('[data-vista]')?.parentElement?.nextElementSibling;
              if (area) area.innerHTML = '<div style="padding:16px;opacity:.8">calculando…</div>';
            }
            setTimeout(() => desenharStats(), 30);
          })
      );
      (el.querySelector('[data-meta-nivel]') || {}).onchange = (e) => {
        const v = Math.max(0, Math.round(Number(e.target.value) || 0));
        salvarPref('metaNivel', v || null);
        e.target.blur();
        desenharStats();
      };
      (el.querySelector('[data-meta-ouro]') || {}).onchange = (e) => {
        const v = Math.max(0, numExt(e.target.value));
        salvarPref('metaOuro', v || null);
        e.target.blur();
        desenharStats();
      };
      el.querySelectorAll('[data-inv-num]').forEach(
        (inp) =>
          (inp.onchange = (e) => {
            const k = e.target.dataset.invNum;
            const teto = { mkHorizonte: 60, mkHorasDia: 24 }[k] || 60;
            salvarPref(k, Math.max(1, Math.min(teto, Math.round(Number(e.target.value) || 1))));
            e.target.blur();
            desenharStats();
          })
      );
      el.querySelectorAll('[data-inv-ir]').forEach(
        (b) =>
          (b.onclick = async () => {
            const r = (ranking() || []).find((x) => x.slug === b.dataset.invIr);
            if (!r || rodando) return;
            rodando = true;
            b.textContent = '…';
            try {
              log(`trocando para ${r.nome} (pedido no 💸 Onde investir?)…`);
              const ok = await clicarNaArea({ slug: r.slug, nome: r.nome, regiao: r.area });
              log(ok ? `✓ agora caçando ${r.nome}` : '✗ não consegui trocar');
            } finally {
              rodando = false;
              desenharStats();
            }
          })
      );
      el.querySelectorAll('[data-tri-filtro]').forEach(
        (b) =>
          (b.onclick = () => {
            triFiltro = b.dataset.triFiltro;
            triMostrar = 60;
            salvarPref('triFiltro', triFiltro);
            desenharStats();
          })
      );
      el.querySelector('[data-tri-mais]')?.addEventListener('click', () => {
        triMostrar += 60;
        desenharStats();
      });
      (el.querySelector('[data-rast-zerar]') || {}).onclick = () => {
        if (!confirm('Zerar a contagem de shinies, capturas, bolas e drops do AutoHunt?')) return;
        RAST = { v: 1, desde: Date.now(), hunts: {}, shinies: [], fugaInformada: RAST.fugaInformada };
        rastMudou = true;
        salvarRast(true);
        desenharStats();
      };
      (el.querySelector('[data-ref-pk]') || {}).onchange = (e) => {
        refPkId = e.target.value;
        salvarPref('refPk', refPkId);
        e.target.blur();
        desenharStats();
      };
      (el.querySelector('[data-sim-hunt]') || {}).onchange = (e) => {
        simSlug = e.target.value;
        salvarPref('simHunt', simSlug);
        e.target.blur();
        desenharStats();
      };
      (el.querySelector('[data-sim-horas]') || {}).onchange = (e) => {
        simHoras = Math.max(1, Math.min(8760, Math.round(Number(e.target.value) || 24)));
        salvarPref('simHoras', simHoras);
        e.target.blur();
        desenharStats();
      };
      el.querySelectorAll('[data-sim-slug]').forEach(
        (b) =>
          (b.onclick = () => {
            simSlug = b.dataset.simSlug;
            salvarPref('simHunt', simSlug);
            desenharStats();
            document.querySelector('#autohunt-stats [data-sim-topo]')?.scrollIntoView({ block: 'start' });
          })
      );
      el.querySelector('[data-mais]')?.addEventListener('click', () => {
        statsMostrar += 25;
        desenharStats();
      });
      el.querySelectorAll('[data-ir]').forEach(
        (b) =>
          (b.onclick = async () => {
            const r = lista.find((x) => x.slug === b.dataset.ir);
            if (!r || rodando) return;
            rodando = true;
            b.textContent = '…';
            try {
              log(`trocando para ${r.nome} (pedido no painel)…`);
              const ok = await clicarNaArea({ slug: r.slug, nome: r.nome, regiao: r.area });
              log(ok ? `✓ agora caçando ${r.nome}` : '✗ não consegui trocar');
            } finally {
              rodando = false;
              desenharStats();
            }
          })
      );
      arrastavel(el.querySelector('[data-alca]'));
    }

    // Painel 💰 Vale comprar? (anúncios de pokémon vistos no Mercado do jogo)
    let mercadoTimer = null;
    let mercadoDesenhoPendente = null;
    async function alternarMercado(forcar) {
      const abrir = forcar ?? modoDrop !== 'mercado';
      if (!abrir) return fecharDrop();
      const el = abrirDrop('mercado');
      if (!el) return;
      mercadoAberto = true;
      statsAberto = false;
      comprasAberto = false;
      el.innerHTML = `<div style="padding:16px;opacity:.8">carregando dados do jogo…</div>`;
      try {
        await garantirDados();
        await catalogo();
      } catch (e) {
        el.innerHTML = `<div style="padding:16px">não consegui carregar os dados do jogo: ${esc(e?.message || e)}</div>`;
        return;
      }
      desenharMercado();
    }
    // Chamado quando chegam anúncios novos do Mercado: redesenha (sem atrapalhar quem está mexendo no painel).
    function aoNovosAnuncios(forcar = false) {
      if (!mercadoAberto) return;
      clearTimeout(mercadoDesenhoPendente);
      mercadoDesenhoPendente = setTimeout(() => {
        const painel = document.getElementById('autohunt-mercado');
        if (mercadoAberto && (forcar || !painel?.contains(document.activeElement))) desenharMercado();
      }, 400);
    }

    function desenharMercado() {
      const el = document.getElementById('autohunt-mercado');
      if (!el || !mercadoAberto) return;
      const base = baseDoMercado();
      const soOuro = lerPref('mercadoSoOuro', true);
      const soUsaveis = lerPref('mercadoSoUsaveis', true);
      const soMelhores = lerPref('mercadoSoMelhores', true);
      const focoOuro = CONFIG.criterio === 'ouro';
      const bt = (f, rot) =>
        `<button data-foco-mk="${f}" style="border:0;border-radius:5px;padding:3px 10px;cursor:pointer;font:600 12px system-ui;background:${CONFIG.criterio === f ? COR.on : COR.off};color:${CONFIG.criterio === f ? '#fff' : COR.txt}">${rot}</button>`;
      const topo = `
        <div data-alca style="display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid #ffffff1f">
          <b style="font-size:14px">💰 Vale comprar?</b>
          <span style="color:${COR.dim}">${D.anuncios.size} anúncio(s) de pokémon vistos</span>
          <span style="flex:1"></span>${bt('xp', 'XP/h')}${bt('ouro', 'Ouro/h')}
          <button data-fechar style="border:0;background:none;color:${COR.txt};font-size:18px;cursor:pointer;padding:0 4px" title="Fechar">×</button>
        </div>`;
      const rodape = `
        <div style="padding:6px 10px;color:${COR.dim};font-size:11px;border-top:1px solid #ffffff14">
          Só lê os anúncios que o próprio Mercado do jogo já mostrou (não faz pedidos ao servidor). Stats pela fórmula do jogo
          (nível, IV, qualidade, potencial, shiny), golpes aprendidos até o nível do anúncio, nas suas hunts liberadas, com os seus
          bônus e Prey de hoje. Seu pokémon é medido com a mesma régua. Não conta Z-Move, TM, item segurado, Bestiário nem ginásio,
          e nem o valor de revenda. Estimativa, não garantia.${apoioHtml()}
        </div>`;
      if (!base) {
        el.innerHTML = `${topo}<div style="padding:16px">esperando os dados do jogo (pokémon ativo, hunts)…</div>${rodape}`;
        ligarMercado(el);
        return;
      }
      const chave = focoOuro ? 'ouroh' : 'xph';
      const todos = [...D.anuncios.values()].map((a) => avaliarAnuncio(a, base)).filter(Boolean);
      const lista = todos
        .filter((r) => (!soOuro || r.a.moeda === 'gold') && (!soUsaveis || r.usavel) && (!soMelhores || r.melhor[chave] > base.melhor[chave]))
        .sort((x, y) => {
          if (focoOuro) {
            if (x.paga != null || y.paga != null) return (x.paga ?? Infinity) - (y.paga ?? Infinity);
            return y.dOuro - x.dOuro;
          }
          // foco XP: mais XP/h a mais por ouro gasto (gemas no fim)
          const ef = (r) => (r.a.moeda === 'gold' && r.dXp > 0 ? r.dXp / r.a.preco : -Infinity);
          return ef(y) - ef(x) || y.dXp - x.dXp;
        });
      const th = `text-align:right;padding:4px 6px;font-weight:600;color:${COR.dim}`;
      const td = 'text-align:right;padding:4px 6px;white-space:nowrap';
      const delta = (v) => (v > 0 ? `<small style="color:#7ee08a">+${fmt(v)}</small>` : v < 0 ? `<small style="color:#ff8a8a">−${fmt(-v)}</small>` : '<small>=</small>');
      const preco = (a) => (a.moeda === 'orb' ? `${fmt(a.preco)} 💎` : `${fmt(a.preco)}`);
      const pot = (n) => (Number(n) > 1 ? ` · P${n}` : '');
      // Quando dá para comprar: ouro que falta ÷ ouro/h (medido na sessão; senão o calculado da hunt atual).
      const ouroTem = Number(D.estado?.gold) || 0;
      const rt = ritmoAtual(ranking());
      const juntaH = rt.ouroh > 0 ? rt.ouroh : base.melhor.ouroh;
      const juntaMedido = rt.ouroh > 0 && rt.ouroMedido;
      const quandoCompra = (a) => {
        if (a.moeda !== 'gold') return '';
        const falta = a.preco - ouroTem;
        if (falta <= 0) return '<br><small style="color:#7ee08a;font-weight:400">✓ dá pra comprar</small>';
        if (!(juntaH > 0)) return '';
        const h = falta / juntaH;
        const q = fmtQuando(h);
        return `<br><small style="color:${COR.dim};font-weight:400" title="Faltam ${fmt(falta)} de ouro${q ? ' · ' + q : ''}">compra em ~${fmtTempo(h)}</small>`;
      };
      // Decisão inteligente para os 80 primeiros (espera para juntar + os dois subindo de nível), reordenados pelo ganho.
      const cfg = cfgDecisao(base);
      const visiveis = lista.slice(0, 80).map((r) => ({ ...r, dec: decidirCompra(r, base, cfg) }));
      const peso = (r) => (r.dec?.tipo === 'gemas' || r.dec?.tipo === 'bloqueado' || !r.dec ? -Infinity : focoOuro ? r.dec.ganho : r.dec.ganhoXp);
      visiveis.sort((x, y) => peso(y) - peso(x));
      const dias = (h) => fmtTempo(h);
      const vered = (r) => {
        const d = r.dec;
        if (!d) return `<small style="color:${COR.dim}">sem dados</small>`;
        if (d.tipo === 'gemas') return `<small style="color:${COR.dim}">pago em gemas</small>`;
        if (d.tipo === 'bloqueado') return `<small style="color:#ffb74d">🔒 ainda não dá pra usar</small>`;
        const selo = {
          boa: ['✅ Compra boa', '#7ee08a'],
          marginal: ['🤔 Marginal', '#fcd34d'],
          longe: ['⏳ Só a longo prazo', '#ffb74d'],
          nao: ['❌ Não compensa', '#ff8a8a'],
          'sem-ouro': ['❌ Não junta a tempo', '#ff8a8a'],
        }[d.tipo];
        const sinal = (v) => (v >= 0 ? '+' : '−') + fmt(Math.abs(v));
        const compra = d.tCompra ? 'compra em ' + dias(d.tCompra) + ' · ' : '';
        const linha2 =
          d.tipo === 'sem-ouro'
            ? `não junta ${fmt(r.a.preco)} em ${cfg.dias} dias`
            : focoOuro
              ? `${compra}${d.tPaga ? 'se paga em ' + dias(d.tPaga) : d.tPagaExtra ? 'se paga em ~' + dias(d.tPagaExtra) : 'não se paga'}`
              : `${compra}${d.horasAdiantadas > 0 ? 'adianta ~' + dias(d.horasAdiantadas) + ' de XP' : 'não adianta XP'}`;
        const linha3 =
          d.tipo === 'sem-ouro'
            ? ''
            : focoOuro
              ? `em ${cfg.dias}d: ${sinal(d.ganho)} ouro`
              : `em ${cfg.dias}d: ${sinal(d.ganhoXp)} xp (${d.pctXp >= 0 ? '+' : '−'}${Math.abs(Math.round(d.pctXp * 100))}%) · ${sinal(d.ganho)} ouro`;
        const bom = focoOuro ? d.ganho >= 0 : d.ganhoXp > 0;
        const dica =
          `Simulação de ${cfg.dias} dias jogando ${cfg.horasDia}h/dia, caçando na melhor hunt de ${focoOuro ? 'ouro' : 'XP'}.
` +
          `${focoOuro ? 'Veredito em ouro: ✅ se paga e sobra ≥10% do preço.' : 'Veredito em XP: ✅ ≥10% mais XP no horizonte · 🤔 3–10% · ❌ <3%.'}
` +
          `Seu: Nv ${d.meu.de}${d.meu.naCompra != null ? ' → ' + d.meu.naCompra + ' na hora da compra' : ''} → ${d.meu.fim} se ficar com ele.
` +
          `Novo: Nv ${d.novo.de} → ${d.novo.fim} no fim (limite: seu nível + 5).
` +
          `Ganho = ouro comprando (já pago o preço) − ouro sem comprar, no fim do horizonte.`;
        return `<span title="${esc(dica)}"><b style="color:${selo[1]}">${selo[0]}</b><br><small style="color:${COR.dim}">${linha2}</small>${linha3 ? `<br><small style="color:${bom ? '#7ee08a' : '#ff8a8a'}">${linha3}</small>` : ''}</span>`;
      };
      const linhas = visiveis
        .map((r) => {
          const pk = r.pk;
          const q = String(Math.round(pk.quality * 100) / 100).replace('.', ',');
          const aviso = !r.usavel ? `<br><small style="color:#ffb74d">só no seu nível ${pk.level - 5} (você é ${D.estado.level})</small>` : '';
          return `<tr style="border-top:1px solid #ffffff14">
            <td style="padding:4px 6px"><b>${pk.shiny ? '✨ ' : ''}${esc(pk.nome)}</b> <small style="color:${COR.dim}">Nv ${pk.level}${pot(pk.potencia)} · Q ${q} · IV ${pk.ivTotal}</small>${aviso}</td>
            <td style="${td};font-weight:700">${preco(r.a)}${quandoCompra(r.a)}</td>
            <td style="padding:4px 6px"><small>${esc(r.melhor.nome)}</small><br><small style="color:${COR.dim}">Nv ${r.melhor.nivel} · risco ${Math.round(r.melhor.risco * 100)}%</small></td>
            <td style="${td}${!focoOuro ? ';font-weight:700' : ''}">${fmt(r.melhor.xph)}<br>${delta(r.dXp)}</td>
            <td style="${td}${focoOuro ? ';font-weight:700' : ''}">${fmt(r.melhor.ouroh)}<br>${delta(r.dOuro)}</td>
            <td style="${td};text-align:left">${vered(r)}</td>
          </tr>`;
        })
        .join('');
      const chk = (k, v, rot, dica) => `<label title="${esc(dica)}"><input type="checkbox" data-mk-pref="${k}" ${v ? 'checked' : ''}> ${rot}</label>`;
      const vazio = !D.anuncios.size
        ? `Abra o <b>Mercado</b> do jogo na parte de <b>Pokémon</b> e navegue pelos anúncios (filtros, páginas, espécies).
           Cada anúncio que aparecer lá é avaliado aqui automaticamente.`
        : todos.length
          ? 'Nenhum anúncio passou nos filtros. Desmarque algum filtro acima ou navegue por mais anúncios no Mercado.'
          : 'Os anúncios vistos não trazem IV/espécie que eu consiga ler. Abra a lista de anúncios (não a vitrine de espécies).';
      const bm = base.melhor;
      REC_MERCADO = filtrosRecomendados(base, ouroTem, juntaH);
      el.innerHTML = `${topo}
        <div style="padding:6px 10px;color:${COR.dim};border-bottom:1px solid #ffffff14">
          Seu: <b style="color:${COR.txt}">${esc(base.nome || base.pk.nome)}</b> Nv ${base.level} → ${esc(bm.nome)} ·
          ${fmt(bm.xph)} xp/h · ${fmt(bm.ouroh)} ouro/h${base.formula ? '' : ' <small>(stats do servidor)</small>'}<br>
          Você tem <b style="color:${COR.txt}">${fmt(ouroTem)}</b> de ouro · juntando ~${fmt(juntaH)}/h
          <small>(${juntaMedido ? `● medido nos últimos ${rt.min} min, já descontando compras` : 'calculado'})</small><br>
          ${(() => {
            const c = cfgDecisao(base);
            const x = (v) => '×' + v.toFixed(2).replace('.', ',');
            const partes = [c.medOuro ? 'ouro ' + x(c.k) : '', c.medXp ? 'XP ' + x(c.kXp) : '', c.medPk ? 'XP do pokémon ' + x(c.kPk) : ''].filter(Boolean);
            return partes.length
              ? `<small title="Real medido nesta hunt ÷ o que o modelo previa para ela. A simulação do 'Vale a pena?' usa esses ajustes.">🎯 modelo ajustado pelo medido (${c.min} min): ${partes.join(' · ')}</small>`
              : `<small>🎯 modelo ainda sem ajuste: fique ~5 min na mesma hunt para eu medir ouro, XP e o XP do pokémon</small>`;
          })()}
        </div>
        ${htmlRecomendado(REC_MERCADO)}
        <div style="padding:6px 10px;display:flex;flex-wrap:wrap;gap:6px 16px;border-bottom:1px solid #ffffff14">
          ${chk('mercadoSoMelhores', soMelhores, 'só os melhores que o meu', 'Esconde anúncios que rendem menos que o seu pokémon no foco escolhido')}
          ${chk('mercadoSoUsaveis', soUsaveis, 'só os que já posso usar', 'Você só usa pokémon até o seu nível de treinador + 5')}
          ${chk('mercadoSoOuro', soOuro, 'só à venda por ouro', 'Esconde anúncios em gemas (shiny só sai por gemas)')}
          <span title="Até quando comparar: comprar agora/quando juntar vs ficar com o seu">Horizonte <input data-mk-num="mkHorizonte" type="number" min="1" max="60" value="${cfgDecisao(base).dias}" style="width:44px;padding:2px 4px;border-radius:4px;border:1px solid ${COR.borda};background:#120c18;color:${COR.txt};text-align:right"> dias</span>
          <span title="Quantas horas por dia o jogo fica caçando">jogando <input data-mk-num="mkHorasDia" type="number" min="1" max="24" value="${cfgDecisao(base).horasDia}" style="width:40px;padding:2px 4px;border-radius:4px;border:1px solid ${COR.borda};background:#120c18;color:${COR.txt};text-align:right"> h/dia</span>
          <span style="flex:1"></span>
          <button data-mk-limpar style="border:0;border-radius:5px;padding:2px 10px;cursor:pointer;background:${COR.off};color:${COR.txt}" title="Esquecer os anúncios já vistos">limpar</button>
        </div>
        <div style="overflow:auto;flex:1;min-height:0">
          ${lista.length
            ? `<table style="width:100%;border-collapse:collapse">
                <thead><tr>
                  <th style="${th};text-align:left">Pokémon</th><th style="${th}">Preço</th><th style="${th};text-align:left">Melhor hunt</th>
                  <th style="${th}">XP/h</th><th style="${th}">Ouro/h</th><th style="${th};text-align:left" title="Simula o horizonte: junta o ouro, compra, e os dois pokémon subindo de nível. Passe o mouse em cada linha para ver a conta.">Vale a pena?</th>
                </tr></thead>
                <tbody>${linhas}</tbody>
              </table>
              ${lista.length > 80 ? `<div style="text-align:center;padding:6px;color:${COR.dim}">mostrando 80 de ${lista.length}</div>` : ''}`
            : `<div style="padding:16px;line-height:1.5">${vazio}</div>`}
        </div>
        ${rodape}`;
      ligarMercado(el);
    }
    // ── Filtro recomendado para o Mercado do jogo ──
    const TIPOS_ATQ = ['NORMAL', 'FIRE', 'WATER', 'GRASS', 'ELECTRIC', 'ICE', 'FIGHTING', 'POISON', 'GROUND', 'FLYING', 'PSYCHIC', 'BUG', 'ROCK', 'GHOST', 'DRAGON', 'DARK', 'STEEL', 'FAIRY'];
    const BONUS_POT = [0, 0.05, 0.1, 0.25, 1];
    let REC_MERCADO = null;
    let mkStatus = '';
    function filtrosRecomendados(base, ouroTem, juntaH) {
      const E = D.estado;
      const W = D.welcome;
      const nivelMax = (Number(E.level) || 1) + 5;
      // Nível mínimo em que um P5 de qualidade boa (~1,4) já empata com o seu (stats ∝ nível × potencial × qualidade^0,8).
      const pk = base.pk;
      const forcaMeu = (Number(pk.level) || 1) * (1 + (BONUS_POT[(Math.round(pk.potencia) || 1) - 1] ?? 0)) * (pk.shiny ? 3 : 1) * (Number(pk.quality) || 1) ** 0.8;
      const nivelMin = Math.max(1, Math.min(nivelMax, Math.floor(forcaMeu / (2 * 1.4 ** 0.8))));
      // Preço máximo: o ouro que você tem + o que junta em ~7 dias.
      let precoMax = 0;
      if (juntaH > 0) {
        const bruto = ouroTem + juntaH * 24 * 7;
        const pot10 = 10 ** Math.max(0, Math.floor(Math.log10(bruto)) - 1);
        precoMax = Math.round(bruto / pot10) * pot10;
      }
      // Tipos que batem forte nas espécies da sua melhor hunt atual.
      const hunt = (W?.hunts || []).find((h) => h.slug === base.melhor.slug);
      let tipos = [];
      const ef = CAT?.mods?.ef;
      if (hunt?.especies?.length && ef?.efetividade) {
        const tot = hunt.especies.reduce((s, e) => s + (e.pontos || 0), 0) || 1;
        tipos = TIPOS_ATQ.map((T) => {
          let sc = 0;
          for (const se of hunt.especies) {
            const s = CAT.esp.get(se.pokeId);
            if (s) sc += (ef.efetividade(T, s.type1, s.type2 || null, W.tabelaTipos || {}) * (se.pontos || 0)) / tot;
          }
          return { T, sc };
        })
          .filter((x) => x.sc >= 1.75)
          .sort((a, b) => b.sc - a.sc)
          .slice(0, 3)
          .map((x) => x.T);
      }
      return { nivelMin, nivelMax, precoMax, tipos, hunt: base.melhor.nome };
    }
    // Filtro que vale: o que você editou no painel (salvo) ou, se vazio, o recomendado.
    function filtroEfetivo(rec) {
      const v = (k, padrao) => {
        const x = lerPref(k, null);
        return x === null || x === '' ? padrao : Number(x);
      };
      return {
        ...rec,
        nivelMin: v('mkNivelMin', rec.nivelMin),
        nivelMax: v('mkNivelMax', rec.nivelMax),
        precoMax: v('mkPrecoMax', rec.precoMax),
        potMin: v('mkPotMin', 0),
        paginas: Math.max(1, Math.min(200, v('mkPaginas', 20))),
        editado: ['mkNivelMin', 'mkNivelMax', 'mkPrecoMax', 'mkPotMin'].some((k) => lerPref(k, null) !== null),
      };
    }
    function htmlRecomendado(rec) {
      const f = filtroEfetivo(rec);
      const usarTipos = lerPref('mercadoUsarTipos', true);
      const tiposTxt = rec.tipos.length ? rec.tipos.join(' / ') : '';
      const inp = (k, val, w, ph, dica, tipo = 'number') =>
        `<input data-mk-num="${k}" type="${tipo}" value="${esc(val)}" placeholder="${esc(ph)}" title="${esc(dica)}"
           style="width:${w}px;padding:2px 4px;border-radius:4px;border:1px solid ${COR.borda};background:#120c18;color:${COR.txt};text-align:right">`;
      const pag = D.mercadoPag;
      const btn = (attr, rot, cor, dica) =>
        `<button ${attr} style="border:0;border-radius:5px;padding:3px 12px;cursor:pointer;font:600 12px system-ui;background:${cor};color:#fff" title="${esc(dica)}">${rot}</button>`;
      return `
        <div style="padding:6px 10px;display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;border-bottom:1px solid #ffffff14">
          <b title="Recomendado: nível mínimo em que um P5 de qualidade boa já empata com o seu; máximo = seu nível + 5 (limite para usar); preço = o ouro que você tem + o que junta em ~7 dias. Edite à vontade.">🎯 Busca</b>
          <span>Nível ${inp('mkNivelMin', f.nivelMin, 54, rec.nivelMin, `mínimo (recomendado ${rec.nivelMin})`)}–${inp('mkNivelMax', f.nivelMax, 54, rec.nivelMax, `máximo (recomendado ${rec.nivelMax})`)}</span>
          <span>Potência ≥ ${inp('mkPotMin', f.potMin || '', 36, '—', 'potencial mínimo (1 a 5; vazio = qualquer)')}</span>
          <span>Preço até ${inp('mkPrecoMax', f.precoMax ? fmt(f.precoMax) : '', 74, rec.precoMax ? fmt(rec.precoMax) : '—', `aceita 500 mil, 80 mi, 1 bi… (recomendado ${rec.precoMax ? fmt(rec.precoMax) : 'sem limite'})`, 'text')}</span>
          ${tiposTxt ? `<label title="Tipos que batem forte nas espécies da ${esc(rec.hunt)}"><input type="checkbox" data-mk-pref="mercadoUsarTipos" ${usarTipos ? 'checked' : ''}> tipos ${esc(tiposTxt)} <small style="color:${COR.dim}">(fortes na ${esc(rec.hunt)})</small></label>` : ''}
          ${f.editado ? `<button data-mk-reset style="border:0;background:none;color:#d8b4fe;cursor:pointer;padding:0" title="Voltar aos valores recomendados">↺ recomendado</button>` : ''}
          <small style="color:${COR.dim}">Coins · mais baratos</small>
          <span style="flex:1"></span>
          <span>Páginas ${inp('mkPaginas', f.paginas, 48, 20, 'quantas páginas a varredura passa (uma a cada ~3 s)')}</span>
          ${varredura
            ? btn('data-mk-parar', '■ Parar', '#b45309', 'Parar a varredura')
            : `${btn('data-mk-aplicar', 'Aplicar', COR.off, 'Só preenche esses filtros no Mercado do jogo')}
               ${btn('data-mk-varrer', '▶ Aplicar e varrer', COR.on, 'Preenche os filtros e passa as páginas sozinho, uma a cada ~3 s')}`}
          ${mkStatus || pag ? `<small style="width:100%;color:${COR.dim}">${esc(mkStatus)}${pag ? `${mkStatus ? ' · ' : ''}Mercado na página ${pag.pagina + 1} de ${pag.paginas} (${fmt(pag.total)} anúncios no filtro)` : ''}</small>` : ''}
        </div>`;
    }
    // Varre as páginas clicando no › do próprio Mercado, devagar (~3 s por página), até o limite ou a última página.
    let varredura = null;
    async function varrerPaginas(maxPag) {
      varredura = { parar: false, feitas: 0 };
      try {
        while (!varredura.parar && varredura.feitas < maxPag) {
          if (!visivel($('#cm-busca'))) {
            mkStatus = 'varredura parada: o Mercado foi fechado';
            break;
          }
          const prox = $('#cm-paginas .cm-pag[data-ir="1"]');
          if (!prox || prox.disabled) {
            mkStatus = `varredura concluída: chegou na última página (${varredura.feitas} página(s) passadas)`;
            break;
          }
          const antes = D.mercadoPag?.em;
          prox.click();
          if (!(await esperar(() => D.mercadoPag?.em !== antes, 10_000))) {
            mkStatus = 'varredura parada: o Mercado não respondeu';
            break;
          }
          varredura.feitas++;
          mkStatus = `varrendo… ${varredura.feitas}/${maxPag} páginas · ${D.anuncios.size} anúncios lidos`;
          aoNovosAnuncios(true);
          await sleep(2500 + Math.random() * 1000);
        }
        if (varredura.parar) mkStatus = `varredura parada por você (${varredura.feitas} página(s))`;
        else if (varredura.feitas >= maxPag) mkStatus = `varredura concluída: ${varredura.feitas} página(s) · ${D.anuncios.size} anúncios lidos`;
      } finally {
        varredura = null;
        log(mkStatus);
        desenharMercado();
      }
    }
    // Preenche os filtros no Mercado do jogo clicando/digitando nos mesmos controles que o jogador usaria.
    async function aplicarFiltrosNoMercado(rec, usarTipos) {
      const aberto = () => visivel($('#cm-busca'));
      if (!aberto()) {
        $('button[data-modal="community"]')?.click();
        if (!(await esperar(aberto, 6000))) return 'não consegui abrir o Mercado; abra ele e clique de novo';
        await sleep(600);
      }
      const clicar = async (sel, cond = () => true) => {
        const b = $(sel);
        if (b && cond(b)) {
          b.click();
          await sleep(700);
        }
      };
      const ligado = (b) => b.classList.contains('on');
      await clicar('.cm-filtros .cm-filtro[data-tipo="pokemon"]', (b) => !ligado(b));
      await clicar('.cm-filtros [data-moeda-filtro="gold"]', (b) => !ligado(b));
      await clicar('#cm-agregar', ligado); // precisa da lista de anúncios, não da vitrine por espécie
      // Tipos: limpa e marca os recomendados
      const marcados = () => $$('#cm-tipos .cm-elem.on').map((b) => b.dataset.elem).filter(Boolean);
      const querTipos = usarTipos ? rec.tipos : [];
      if (marcados().join() !== querTipos.join()) {
        if (marcados().length) await clicar('#cm-tipos .cm-elem[data-elem=""]');
        for (const T of querTipos) await clicar(`#cm-tipos .cm-elem[data-elem="${T}"]`, (b) => !ligado(b));
      }
      // "Filtrar por" (nota da calculadora etc.) mede PvP/ginásio, não hunt: limpa
      await clicar('#cm-filtrar .cm-crit-limpar');
      const campo = (id, v) => {
        const i = $(`#cm-${id}`);
        if (!i || i.value === String(v)) return;
        i.value = String(v);
        i.dispatchEvent(new Event('input', { bubbles: true }));
      };
      const faixas = {
        'nivel-min': rec.nivelMin, 'nivel-max': rec.nivelMax,
        'pot-min': rec.potMin || '', 'pot-max': '', 'qual-min': '', 'qual-max': '', 'nota-min': '', 'nota-max': '', 'bst-min': '', 'bst-max': '',
        'preco-min': '', 'preco-max': rec.precoMax || '',
      };
      for (const [id, v] of Object.entries(faixas)) campo(id, v);
      await sleep(500);
      const ordem = $('#cm-ordem');
      if (ordem && ordem.value !== 'baratos') {
        ordem.value = 'baratos';
        ordem.dispatchEvent(new Event('change', { bubbles: true }));
      }
      // Esquece o que foi visto antes do filtro novo (as respostas do pedido final chegam depois desta marca).
      // espera a resposta do filtro novo; aí esquece o que tinha sido visto com o filtro anterior
      const marca = Date.now();
      const veio = await esperar(() => D.mercadoPag?.em > marca, 6000);
      if (veio) for (const [id, a] of D.anuncios) if (a.visto < marca) D.anuncios.delete(id);
      CACHE_ANUNCIO.clear();
      return `filtros aplicados às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
    }

    function ligarMercado(el) {
      el.querySelector('[data-fechar]').onclick = () => alternarMercado(false);
      const aplicar = async (e, varrer) => {
        if (!REC_MERCADO || varredura) return;
        const b = e.currentTarget;
        b.blur();
        b.disabled = true;
        b.textContent = 'aplicando…';
        const f = filtroEfetivo(REC_MERCADO);
        let ok = false;
        try {
          mkStatus = await aplicarFiltrosNoMercado(f, lerPref('mercadoUsarTipos', true));
          ok = /^filtros aplicados/.test(mkStatus);
        } catch (err) {
          mkStatus = `não consegui aplicar: ${err?.message || err}`;
        }
        log(mkStatus);
        if (ok && varrer) return varrerPaginas(f.paginas - 1); // a 1ª página já veio com o filtro
        desenharMercado();
      };
      el.querySelector('[data-mk-aplicar]')?.addEventListener('click', (e) => aplicar(e, false));
      el.querySelector('[data-mk-varrer]')?.addEventListener('click', (e) => aplicar(e, true));
      el.querySelector('[data-mk-parar]')?.addEventListener('click', () => {
        if (varredura) varredura.parar = true;
      });
      el.querySelectorAll('[data-mk-num]').forEach(
        (i) =>
          (i.onchange = () => {
            const k = i.dataset.mkNum;
            const bruto = String(i.value).trim();
            const v = !bruto ? null : k === 'mkPrecoMax' ? numExt(bruto) : Math.round(Number(bruto) || 0);
            const teto = { mkPotMin: 5, mkHorizonte: 60, mkHorasDia: 24, mkPaginas: 200 }[k];
            salvarPref(k, v === null || !(v > 0) ? null : teto ? Math.min(teto, v) : v);
            i.blur();
            desenharMercado();
          })
      );
      el.querySelector('[data-mk-reset]')?.addEventListener('click', () => {
        for (const k of ['mkNivelMin', 'mkNivelMax', 'mkPrecoMax', 'mkPotMin']) salvarPref(k, null);
        desenharMercado();
      });
      el.querySelectorAll('[data-foco-mk]').forEach((b) => (b.onclick = () => mudarFoco(b.dataset.focoMk)));
      el.querySelectorAll('[data-mk-pref]').forEach(
        (c) =>
          (c.onchange = () => {
            salvarPref(c.dataset.mkPref, c.checked);
            c.blur();
            desenharMercado();
          })
      );
      el.querySelector('[data-mk-limpar]')?.addEventListener('click', () => {
        D.anuncios.clear();
        CACHE_ANUNCIO.clear();
        desenharMercado();
      });
      arrastavel(el.querySelector('[data-alca]'));
    }

    // Painel 🛒 da auto compra
    let comprasAberto = false;
    let comprasTimer = null;
    async function alternarCompras(forcar) {
      const abrir = forcar ?? modoDrop !== 'compras';
      if (!abrir) return fecharDrop();
      const el = abrirDrop('compras');
      if (!el) return;
      comprasAberto = true;
      statsAberto = false;
      mercadoAberto = false;
      el.innerHTML = `<div style="padding:16px;opacity:.8">carregando…</div>`;
      await garantirDados();
      await itensNpc();
      desenharCompras();
      clearInterval(comprasTimer);
      comprasTimer = setInterval(() => {
        const painel = document.getElementById('autohunt-compras');
        if (comprasAberto && !painel?.contains(document.activeElement)) desenharCompras();
      }, 10_000);
    }

    function tabelaPocoesHtml() {
      const av = avaliarPocoes();
      if (!av?.lista.length) return '';
      const td = 'padding:3px 6px;white-space:nowrap;text-align:right';
      const fila = D.estado?.automation?.potionIds?.[0];
      const linhas = av.lista
        .map((p) => `<tr style="border-top:1px solid #ffffff0f;${p === av.melhor ? 'color:#86efac' : ''}">
          <td style="${td};text-align:left">${p === av.melhor ? '★ ' : ''}${esc(p.nome)}${p.id === fila ? ` <small style="color:${COR.dim}">(1º na fila)</small>` : ''}</td>
          <td style="${td}">${fmt(p.preco)}</td><td style="${td}">${fmt(p.cura)}</td><td style="${td}">${fmt(p.util)}</td>
          <td style="${td}">${Number.isFinite(p.custo) ? p.custo.toLocaleString('pt-BR', { maximumFractionDigits: 3 }) : '—'}</td>
          <td style="${td}">${p.tem.toLocaleString('pt-BR')}</td></tr>`)
        .join('');
      const th = `padding:3px 6px;font-weight:600;color:${COR.dim};text-align:right`;
      return `<div style="padding:8px 10px 2px;border-top:1px solid #ffffff14"><b>Custo-benefício das poções</b>
          <small style="color:${COR.dim}">· HP do ativo ${fmt(av.hp)} · usa poção abaixo de ${Math.round(av.limiar * 100)}% do HP, então faltam pelo menos ${fmt(av.falta)} (cura além disso pode se perder)</small></div>
        <table style="width:100%;border-collapse:collapse;font-size:11px">
          <thead><tr><th style="${th};text-align:left">Poção</th><th style="${th}">Preço</th><th style="${th}">Cura</th><th style="${th}" title="O que a poção cura sem passar do HP máximo">Cura útil</th><th style="${th}">Ouro por HP</th><th style="${th}">Tem</th></tr></thead>
          <tbody>${linhas}</tbody>
        </table>`;
    }

    function desenharCompras() {
      const el = document.getElementById('autohunt-compras');
      if (!el || !comprasAberto) return;
      const lista = candidatosCompra();
      const inp = `width:64px;padding:2px 4px;border-radius:4px;border:1px solid ${COR.borda};background:#120c18;color:${COR.txt};text-align:right`;
      const td = 'padding:4px 6px;white-space:nowrap';
      const linhas = lista
        .map((c) => {
          const r = regraDe(c);
          const k = c.regra || c.chave;
          const baixo = c.tem < r.min;
          const nota = c.regra === 'pcb'
            ? ` <small style="color:#86efac">(melhor custo-benefício)</small><br><small style="color:${COR.dim}">${fmt(c.preco)} de ouro cada · "Tem" = todas as poções</small>`
            : `${c.usado ? '' : ` <small style="color:${COR.dim}">(não está nas Automações)</small>`}<br><small style="color:${COR.dim}">${fmt(c.preco)} de ouro cada</small>`;
          return `<tr style="border-top:1px solid #ffffff14">
            <td style="${td}"><input type="checkbox" data-ativo="${k}" ${r.ativo ? 'checked' : ''}></td>
            <td style="${td}"><b>${esc(c.nome)}</b>${nota}</td>
            <td style="${td};text-align:right;color:${baixo ? '#ffb74d' : COR.txt}">${c.tem.toLocaleString('pt-BR')}</td>
            <td style="${td};text-align:right"><input type="number" min="0" step="1" data-min="${k}" value="${r.min}" style="${inp}"></td>
            <td style="${td};text-align:right"><input type="number" min="1" step="1" data-alvo="${k}" value="${r.alvo}" style="${inp}"></td>
          </tr>`;
        })
        .join('');
      const th = `padding:4px 6px;font-weight:600;color:${COR.dim};text-align:right`;
      el.innerHTML = `
        <div data-alca style="display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid #ffffff1f">
          <b style="font-size:14px">🛒 Auto compra</b>
          <span style="color:${COR.dim}">ouro: ${fmt(Number(D.estado?.gold) || 0)}</span>
          <span style="flex:1"></span>
          <button data-fechar style="border:0;background:none;color:${COR.txt};font-size:18px;cursor:pointer;padding:0 4px" title="Fechar">×</button>
        </div>
        <div style="padding:8px 10px;display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;border-bottom:1px solid #ffffff14">
          <label style="font-weight:700"><input type="checkbox" data-cfg-auto ${CONFIG.autoCompra ? 'checked' : ''}> Auto compra ligada</label>
          <label title="Ouro que a auto compra nunca gasta">Reserva de ouro
            <input type="number" min="0" step="1000" data-cfg-reserva value="${Number(CONFIG.reservaOuro) || 0}" style="${inp};width:110px;margin-left:4px">
          </label>
          <label title="Compra só a poção que custa menos ouro por HP curado de verdade no seu pokémon ativo (a Golden Potion fica de fora). Conta o estoque de todas as poções juntas.">
            <input type="checkbox" data-cfg-pcb ${CONFIG.pocaoCB ? 'checked' : ''}> Poções por custo-benefício</label>
          <label title="Põe essa poção em 1º na fila do 'Usar Poções' das Automações do jogo (muda a sua configuração lá)" style="${CONFIG.pocaoCB ? '' : 'opacity:.5'}">
            <input type="checkbox" data-cfg-pfila ${CONFIG.pocaoPrimeira ? 'checked' : ''} ${CONFIG.pocaoCB ? '' : 'disabled'}> e pôr em 1º na fila do jogo</label>
          <button data-agora style="border:0;border-radius:5px;padding:4px 10px;cursor:pointer;background:${COR.off};color:${COR.txt}" title="Confere o estoque e compra o que faltar agora">comprar agora</button>
        </div>
        <div style="overflow:auto;flex:1;min-height:0">
          <table style="width:100%;border-collapse:collapse">
            <thead><tr><th style="${th}"></th><th style="${th};text-align:left">Item</th><th style="${th}">Tem</th><th style="${th}" title="Compra quando o estoque fica abaixo disto">Mínimo</th><th style="${th}" title="Compra até ficar com isto">Comprar até</th></tr></thead>
            <tbody>${linhas || `<tr><td colspan="5" style="padding:12px;color:${COR.dim}">Ligue bolas, poções ou revives no painel Automações do jogo para eles aparecerem aqui.</td></tr>`}</tbody>
          </table>
          ${tabelaPocoesHtml()}
        </div>
        <div style="padding:6px 10px;color:${COR.dim};font-size:11px;border-top:1px solid #ffffff14">
          Compra primeiro poções, depois revives e por último bolas. Confere a cada ${CONFIG.checarCompraSeg} s. Quando um item fica abaixo do mínimo, compra no Market até o alvo, sem gastar a reserva.
          A lista segue os itens ligados nas Automações do jogo. Não compra se você estiver com algum painel do jogo aberto.${apoioHtml()}
        </div>`;
      el.querySelector('[data-fechar]').onclick = () => alternarCompras(false);
      el.querySelector('[data-cfg-auto]').onchange = (e) => {
        CONFIG.autoCompra = e.target.checked;
        salvarPref('autoCompra', CONFIG.autoCompra);
        log(`auto compra ${CONFIG.autoCompra ? 'ligada' : 'desligada'}`);
        if (CONFIG.autoCompra) verificarCompras();
      };
      el.querySelector('[data-cfg-reserva]').onchange = (e) => {
        CONFIG.reservaOuro = Math.max(0, Math.round(Number(e.target.value) || 0));
        e.target.value = CONFIG.reservaOuro;
        salvarPref('reservaOuro', CONFIG.reservaOuro);
      };
      el.querySelector('[data-agora]').onclick = () => verificarCompras(true);
      el.querySelector('[data-cfg-pcb]').onchange = (e) => {
        CONFIG.pocaoCB = e.target.checked;
        salvarPref('pocaoCB', CONFIG.pocaoCB);
        log(`poções por custo-benefício: ${CONFIG.pocaoCB ? 'sim' : 'não'}`);
        desenharCompras();
      };
      el.querySelector('[data-cfg-pfila]').onchange = (e) => {
        CONFIG.pocaoPrimeira = e.target.checked;
        salvarPref('pocaoPrimeira', CONFIG.pocaoPrimeira);
        if (CONFIG.pocaoPrimeira) ajustarFilaPocao(avaliarPocoes());
      };
      el.querySelectorAll('[data-ativo]').forEach((x) => (x.onchange = () => salvarRegra(x.dataset.ativo, { ativo: x.checked })));
      el.querySelectorAll('[data-min]').forEach(
        (x) => (x.onchange = () => salvarRegra(x.dataset.min, { min: Math.max(0, Math.round(Number(x.value) || 0)) }))
      );
      el.querySelectorAll('[data-alvo]').forEach(
        (x) => (x.onchange = () => salvarRegra(x.dataset.alvo, { alvo: Math.max(1, Math.round(Number(x.value) || 1)) }))
      );
      arrastavel(el.querySelector('[data-alca]'));
    }

    // ───────────── 8. Início ─────────────
    function iniciar() {
      criarBarra();
      garantirDados().then((ok) => log(ok ? 'conectado aos dados do jogo' : 'não recebi os dados do jogo — usando só a extensão, se houver'));
      catalogo().catch((e) => log('catálogo indisponível', e));
      setInterval(() => verificarCompras().catch((e) => log('auto compra: erro', e)), CONFIG.checarCompraSeg * 1000);
      setInterval(() => {
        const nv = nivelTreinador();
        if (!nv || !D.welcome) return;
        const alerta = alertaParado();
        if (alerta) atualizarBarra(alerta);
        // Morreu e foi para o Centro: o jogo só volta sozinho se ainda houver poção ou revive na hora da
        // morte. Quando a cura volta (Auto compra ou compra na mão) e o Centro libera, o AutoHunt leva de volta.
        const E = D.estado;
        if (!alerta && E?.noCentro && E.centroMotivo === 'morte' && !rodando && Date.now() >= (Number(E.centroLivreEm) || 0)) {
          const { cura, revive } = contarCura(E);
          if ((cura > 0 || revive > 0) && Date.now() - ultimaChecagem > 60_000) {
            checar('voltar à hunt depois de morrer');
            return;
          }
        }
        if (ultimoNivel === null) {
          ultimoNivel = nv;
          checar('início');
        } else if (nv !== ultimoNivel) {
          log(`subiu para o nível ${nv}`);
          ultimoNivel = nv;
          CACHE_RANK = null;
          checar('subiu de nível');
        } else if (aguardando && Date.now() >= proximaTentativa) {
          checar(aguardando);
        } else if (Date.now() - ultimaChecagem > CONFIG.checarACadaMin * 60_000) {
          checar('checagem periódica');
        }
      }, 15_000);
    }
    if (document.body) iniciar();
    else document.addEventListener('DOMContentLoaded', iniciar, { once: true });

    // Resumo da conta para o 📋 Painel do AutoHunt Deck (e para quem quiser ler pelo console).
    function resumo() {
      const E = D.estado;
      if (!E) return { ok: false, versao: VERSAO, status: $('#hud-hunt') ? 'esperando os dados do jogo…' : 'sem login: entre nesta conta (🔍 abrir conta)' };
      let lista = null;
      try {
        lista = ranking();
      } catch {}
      const rt = ritmoAtual(lista);
      const pk = (E.pokemons || []).find((p) => p.id === E.activeId);
      const pr = principalPk();
      const { cura, revive } = contarCura(E);
      const melhor = lista?.[0];
      return {
        ok: true,
        versao: VERSAO,
        nick: E.nick || null,
        nivel: Number(E.level) || 0,
        xp: Number(E.xp) || 0,
        xpProximo: Number(E.xpProximo) || 0,
        ouro: Number(E.gold) || 0,
        hunt: E.noCentro ? null : huntAtual() || E.huntSlug || null,
        noCentro: !!E.noCentro,
        centroMotivo: E.centroMotivo || null,
        ativo: pk ? { nome: pk.especie || pk.nome || '#' + pk.id, nivel: Number(pk.level) || 0, hp: Number(pk.hp) || 0, maxHp: Number(pk.maxHp) || 0 } : null,
        principal: pr ? nomeNv(pr) : null,
        ativoEhPrincipal: !ativoNaoPrincipal(),
        xph: rt.xph || 0,
        ouroh: rt.ouroh || 0,
        medido: !!rt.xpMedido,
        melhor: melhor ? { nome: melhor.nome, xph: melhor.xph || 0, ouroh: melhor.ouroh || 0 } : null,
        status: statusEl?.textContent || '',
        alerta: alertaParado(),
        pausado: !!CONFIG.pausado,
        criterio: CONFIG.criterio,
        autoCompra: !!CONFIG.autoCompra,
        cura,
        revive,
        ultra: ultraLigado(),
        lives: (() => {
          // vinculação, bônus ativos (instante em que acabam) e quem está ao vivo, por site
          const o = oficiaisLives();
          const site = (k, lista) => {
            const t = E[k];
            if (!t || typeof t !== 'object') return null;
            return {
              vinculado: !!t.vinculado,
              login: t.login || null,
              pct: Number(t.pct) || 0,
              bonus: Object.fromEntries(Object.entries(t.bonus || {}).map(([b, ms]) => [b, Number(ms) || 0])),
              aoVivo: (lista || []).filter((x) => x.aoVivo && x.ativo).sort((a, b) => b.espectadores - a.espectadores).map((x) => ({ canal: x.canal, nome: x.nome, espectadores: x.espectadores, url: x.url })),
            };
          };
          return { twitch: site('twitch', o.twitch), kick: site('kick', o.kick) };
        })(),
        log: LOG.slice(-40),
      };
    }
    // Ações que o 📋 Painel do Deck pede (as mesmas dos botões da barra).
    function acao(nome, v) {
      if (nome === 'pausar') {
        CONFIG.pausado = !!v;
        salvarPref('pausado', CONFIG.pausado);
        log(CONFIG.pausado ? 'pausado (pelo Deck)' : 'retomado (pelo Deck)');
        atualizarBarra(CONFIG.pausado ? 'pausado' : 'ativo');
        if (!CONFIG.pausado) checar('retomado');
      } else if (nome === 'foco') mudarFoco(v === 'ouro' ? 'ouro' : 'xp');
      else if (nome === 'autoCompra') {
        CONFIG.autoCompra = !!v;
        salvarPref('autoCompra', CONFIG.autoCompra);
        log(`auto compra ${CONFIG.autoCompra ? 'ligada' : 'desligada'} (pelo Deck)`);
        desenharCompras();
        if (CONFIG.autoCompra) verificarCompras();
      } else if (nome === 'checar') checar('pedido pelo Deck');
      else if (nome === 'barra') {
        salvarPref('barraDeck', !!v);
        const r = raizEl();
        if (r) {
          if (v) delete r.dataset.oculta;
          else r.dataset.oculta = '1';
        }
      } else if (nome === 'abrir') {
        acao('barra', true);
        alternarStats(true);
      }
      return resumo();
    }
    // No Deck: manda o resumo para o app a cada 5 s (a página só pode chamar este comando).
    if (window.__AUTOHUNT_DECK) {
      setInterval(() => {
        const inv = window.__TAURI_INTERNALS__?.invoke;
        if (typeof inv !== 'function') return;
        let dados;
        try {
          dados = resumo();
        } catch (e) {
          dados = { ok: false, versao: VERSAO, status: 'erro no resumo: ' + (e?.message || e) };
        }
        inv('relatorio', { dados }).catch(() => {});
      }, 5000);
    }

    window.__autoHunt = true;
    window.AutoHunt = {
      resumo,
      acao,
      CONFIG,
      checar: () => checar('manual'),
      ranking: () => ranking(),
      dados: D,
      abrir: () => alternarStats(true),
      usarFonte: (f) => {
        CONFIG.fonte = f;
        salvarPref('fonte', f);
        log(`fonte do ranking: ${f}`);
      },
    };
    log(`v${VERSAO} carregado`);
  }

  // ───────────── Como entrar na página ─────────────
  // Extensão (content script com world: "MAIN" e run_at: document_start): o navegador já
  // nos colocou no contexto da página, antes do jogo — roda direto, sem truque nenhum.
  if (window.__AUTOHUNT_EXTENSAO) {
    principal();
    return;
  }

  // Userscript (Tampermonkey): injeta como <script nonce> reaproveitando o nonce do jogo (CSP).
  const codigo = `(${principal.toString()})();`;
  let injetado = false;
  function injetar(nonce) {
    if (injetado) return;
    injetado = true;
    const s = document.createElement('script');
    if (nonce) s.nonce = nonce;
    s.textContent = codigo;
    (document.head || document.documentElement).appendChild(s);
    s.remove();
    // Se a CSP bloqueou (sem nonce válido), roda aqui mesmo como último recurso.
    setTimeout(() => {
      if (!document.documentElement.dataset.autohunt) {
        console.warn('[AutoHunt] a página bloqueou a injeção; rodando no contexto do userscript (sem leitura da conexão)');
        principal();
      }
    }, 0);
  }
  const comNonce = () => [...document.querySelectorAll('script')].find((s) => s.nonce || s.getAttribute('nonce'));
  const achado = comNonce();
  if (achado) injetar(achado.nonce || achado.getAttribute('nonce'));
  else {
    const obs = new MutationObserver(() => {
      const s = comNonce();
      if (s) {
        obs.disconnect();
        injetar(s.nonce || s.getAttribute('nonce'));
      }
    });
    obs.observe(document, { childList: true, subtree: true });
    // sem script com nonce (página diferente do esperado): injeta sem nonce após o carregamento
    addEventListener('DOMContentLoaded', () => {
      obs.disconnect();
      injetar('');
    }, { once: true });
  }
})();
