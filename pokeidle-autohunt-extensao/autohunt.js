// ==UserScript==
// @name         PokeIdle — Auto Hunt
// @namespace    pokeidle-autohunt
// @version      2.4.0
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
    const VERSAO = '2.4.0';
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
      tentativasTroca: lerPref('tentativasTroca', 10),
      // Se nada der certo: desistir do combate (−10% do XP do nível), curar e entrar.
      desistirSeTravar: lerPref('desistirSeTravar', true),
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
    };

    // ───────────────────────── utilitários ─────────────────────────
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const $ = (s, el = document) => el.querySelector(s);
    const $$ = (s, el = document) => [...el.querySelectorAll(s)];
    const visivel = (el) =>
      !!(el && el.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden');
    const num = (s) => Number(String(s || '0').replace(/\./g, '').replace(',', '.')) || 0;
    const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const log = (...a) => console.log('%c[AutoHunt]', 'color:#c06bff;font-weight:bold', ...a);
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
    const D = { welcome: null, estado: null, abates: [] };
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
        for (const k of pkMud ?? []) pokemons.set(k.id, k);
        for (const id of pkFora ?? []) pokemons.delete(id);
      }
      return { ...campos, pokemons: [...pokemons.values()] };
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
        CACHE_RANK = null;
        log(`dados do jogo recebidos: ${m.hunts?.length ?? 0} hunts`);
      } else if (m.t === 'estado' && m.estado) {
        D.estado = mesclar(m.estado);
        CACHE_RANK = null;
      } else if (m.t === 'batalha') {
        for (const ev of m.ev || []) {
          if (ev.k === 'morte' && ev.quem === 'selvagem') {
            D.abates.push({ ts: Date.now(), slug: D.estado?.huntSlug });
            if (D.abates.length > 3000) D.abates.splice(0, 1000);
          }
        }
      }
    }
    const WS0 = window.WebSocket;
    class WSEscuta extends WS0 {
      constructor(...a) {
        super(...a);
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
          const [outl, ajust, plan, golEsp, herdOrre, herdBase, megas, ef, cdm, rec, ha] = await Promise.all([
            imp('outland'),
            imp('ajustes-especie-espelho'),
            imp('golpes-planilhas'),
            imp('golpes-especiais'),
            imp('herdar-golpes-orre'),
            imp('herdar-base-outland'),
            imp('megas').catch(() => null),
            imp('tipo-efetividade'),
            imp('cooldown-golpes'),
            imp('recompensa-hunt'),
            importar(`/hunt-analyser.mjs${q}`).catch(() => null),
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
          for (const c of lista) golEsp.injetarGolpesEspeciais(c);
          herdOrre.herdarGolpesOrre(lista);
          const esp = new Map(lista.map((c) => [c.pokeId, c]));
          try {
            for (const m of megas?.criarEspeciesMega?.(lista) ?? []) esp.set(m.pokeId, m);
          } catch {}
          CAT = { esp, mods: { ef, cdm, rec, ha }, versao: v };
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

    function contexto() {
      const W = D.welcome;
      const E = D.estado;
      if (!W || !E || !CAT) return null;
      const pk = (E.pokemons || []).find((p) => p.id === E.activeId);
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
      };
    }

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
      let melhor = { nome: 'Investida', d: dInv };
      for (const g of ctx.golpes) {
        const esp = g.category === 'SPECIAL';
        const d =
          danoBase(ctx.pk.level, g.power, esp ? ctx.st.spAtk : ctx.st.atk, esp ? sdef : def) *
          (ctx.tipos.includes(g.type) ? 1.5 : 1) *
          ctx.efAmp(g.type, t1, t2) *
          ALEATORIO_MEDIO;
        if (d <= dInv) continue; // o pokemon prefere a Investida a um golpe pior
        dps += d / g.cd - (dInv / ctx.T_INV) * (ctx.T_INT / g.cd);
        if (d > melhor.d) melhor = { nome: g.name, d };
      }
      return { dps: Math.max(dps, 0.001), melhor: melhor.nome, mult: Math.max(eInv, 0) };
    }

    function avaliar(ctx, h) {
      const tot = h.especies.reduce((s, e) => s + (e.pontos || 0), 0) || 1;
      let tKill = 0;
      let risco = 0;
      let melhor = '';
      let mult = 0;
      let conhecidas = 0;
      for (const se of h.especies) {
        const s = CAT.esp.get(se.pokeId);
        if (!s) continue;
        conhecidas++;
        const peso = (se.pontos || 0) / tot;
        const L = h.nivel;
        const fSel = ctx.diaTipo && !ctx.escudo && [s.type1, s.type2].includes(ctx.diaTipo) ? 2 : 1;
        let t = 0;
        let r = null;
        for (const ivHp of IV_GRADE) {
          const hp = Math.round(statSel(s.baseHp, L, ivHp) * fSel) * 12 * ctx.multHp;
          for (const ivD of IV_GRADE) {
            r = dpsContra(ctx, s, L, ivD, fSel);
            t += hp / r.dps / (IV_GRADE.length * IV_GRADE.length);
          }
        }
        tKill += t * peso;
        melhor = r.melhor;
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
            ctx.multDano;
          risco = Math.max(risco, d / ctx.st.hp);
        }
      }
      if (!conhecidas) return null;
      // tempo entre um abate e o próximo (andar até o selvagem, nova onda): calibrado nos dados do jogo
      const extra = 2.0 + 1.4 * Math.exp(-tKill / 3);
      const kph = 3600 / (tKill + extra);
      const { rec } = CAT.mods;
      let xpK = 0;
      let ouroK = 0;
      for (const se of h.especies) {
        const s = CAT.esp.get(se.pokeId);
        const peso = (se.pontos || 0) / tot;
        xpK += rec.xpPorDerrota(h, h.nivel, s) * peso;
        ouroK += rec.ouroPorDerrotaHunt(h, h.nivel, s, ctx.bonusLoot) * peso;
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
        mult,
      };
    }

    function abatesMedidos(slug) {
      const agora = Date.now();
      const lista = D.abates.filter((a) => a.slug === slug && agora - a.ts < 20 * 60_000);
      if (lista.length < 8) return null;
      const span = (lista.at(-1).ts - lista[0].ts) / 1000;
      if (span < 120) return null;
      return ((lista.length - 1) / span) * 3600;
    }

    function ranking() {
      if (CACHE_RANK && Date.now() - CACHE_RANK.em < 20_000 && CACHE_RANK.criterio === CONFIG.criterio) return CACHE_RANK.lista;
      const ctx = contexto();
      if (!ctx) return null;
      const nivelTr = ctx.E.level || 1;
      const lista = (ctx.W.hunts || [])
        .filter((h) => h.nivel <= nivelTr && h.especies?.length)
        .map((h) => avaliar(ctx, h))
        .filter(Boolean);
      const chave = CONFIG.criterio === 'ouro' ? 'ouroh' : 'xph';
      lista.sort((a, b) => b[chave] - a[chave]);
      CACHE_RANK = { em: Date.now(), criterio: CONFIG.criterio, lista, ctx };
      return lista;
    }

    // ───────────── 4. Ações no jogo ─────────────
    const nivelTreinador = () => D.estado?.level || num($('#tr-level')?.textContent);
    const huntAtual = () => ($('#hud-hunt')?.textContent || '').split('·')[0].trim();
    const slugAtual = () => D.estado?.huntSlug || null;

    function podeAgir() {
      if (CONFIG.pausado) return false;
      if (visivel($('#sessao-tomada'))) return false;
      if (!$('#hud-hunt')) return false;
      const bloqueios = $$('#hunt-saida *').filter((b) => visivel(b) && /Abandonar arena|Sair da Torre/i.test(b.textContent));
      if (bloqueios.length) return false;
      if (visivel($('#modal-corpo'))) return false;
      if (visivel($('#confirmar'))) return false;
      return true;
    }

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
      if (await tentarTrocar(alvo, CONFIG.tentativasTroca)) return true;
      log(`sem brecha após ${CONFIG.tentativasTroca} tentativas — tentando trocar com o combate pausado`);
      if (await abrirCaixaDesistir()) {
        await sleep(3000);
        const ok = await tentarTrocar(alvo, 2, true);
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
      return tentarTrocar(alvo, 5);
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

    async function tentarTrocar(alvo, maxTentativas, caixaAberta = false) {
      if (!caixaAberta) {
        fecharMapa();
        await sleep(300);
      }
      for (let tentativa = 1; tentativa <= maxTentativas; tentativa++) {
        if (CONFIG.pausado || visivel($('#sessao-tomada'))) return false;
        if (!caixaAberta && visivel($('#confirmar'))) return false;
        if (!(await abrirMapaEmLista())) return false;
        const regBt = $(`.mapa-reg-bt[data-regiao="${alvo.regiao}"]`);
        if (regBt && !regBt.classList.contains('on')) {
          regBt.click();
          await sleep(800);
        }
        const row = alvo.slug
          ? $(`#ml-corpo button.ml-linha[data-slug="${alvo.slug}"]`)
          : $$('#ml-corpo button.ml-linha').find(
              (r) => r.getAttribute('aria-disabled') !== 'true' && norm($('.ml-nome', r)?.textContent) === norm(alvo.nome)
            );
        if (!row) {
          log(`não achei "${alvo.nome}" (${alvo.regiao}) no Mapa`);
          return false;
        }
        for (const t of ['pointerover', 'pointerenter', 'pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
          row.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerType: 'mouse', button: 0 }));
        }
        row.click();
        await sleep(1200);
        if (chegou(alvo)) return true;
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
      if (!podeAgir()) return;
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
        const ok = await clicarNaArea({ slug: melhor.slug, nome: melhor.nome, regiao: melhor.area });
        log(ok ? `✓ agora caçando ${melhor.nome}` : '✗ não consegui trocar, tento de novo depois');
        if (!ok) fecharMapa();
      } catch (e) {
        log('erro', e);
        fecharMapa();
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
      for (const c of lista) {
        c.tem = estoque(c);
        // Primeira vez que o item aparece: vem marcado só se você já tem estoque dele
        // (evita, por exemplo, encher 1.000 Golden Potions só porque o chip está ligado).
        // O valor fica gravado — não muda sozinho quando o estoque zerar.
        if (!('ativo' in (regras[c.chave] || {}))) salvarRegra(c.chave, { ativo: c.usado && c.tem > 0 });
      }
      return lista;
    }
    const regraDe = (c) => ({ ativo: false, min: c.padrao.min, alvo: c.padrao.alvo, ...(CONFIG.regrasCompra[c.chave] || {}) });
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
      if (!forcar && !podeAgir()) return;
      if (!D.welcome || !D.estado) return;
      await itensNpc();
      let disponivel = (Number(D.estado.gold) || 0) - (Number(CONFIG.reservaOuro) || 0);
      const faltas = candidatosCompra()
        .map((c) => ({ c, r: regraDe(c) }))
        .filter(({ c, r }) => r.ativo && c.tem < r.min && r.alvo > c.tem);
      if (!faltas.length) return;
      comprando = true;
      rodando = true;
      try {
        for (const { c, r } of faltas) {
          const qtd = r.alvo - c.tem;
          if (disponivel < c.preco) {
            log(`auto compra: ouro insuficiente para ${c.nome} (reserva de ${fmt(CONFIG.reservaOuro)} mantida)`);
            continue;
          }
          log(`auto compra: ${c.nome} ${c.tem} < ${r.min} → comprando até ${r.alvo}`);
          const res = await comprarNaLoja(c, qtd, disponivel);
          if (res) {
            disponivel -= res.q * res.preco;
            log(`✓ comprei ${res.q}× ${c.nome} por ${fmt(res.q * res.preco)} de ouro`);
          } else log(`✗ a compra de ${c.nome} não se confirmou`);
          await sleep(800);
        }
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
      if (status !== undefined) statusEl.textContent = status;
      else if (CONFIG.pausado) statusEl.textContent = 'pausado';
    }

    function mudarFoco(f) {
      if (CONFIG.criterio === f) return;
      CONFIG.criterio = f;
      salvarPref('criterio', f);
      CACHE_RANK = null;
      log(`foco alterado para ${f}`);
      atualizarBarra('foco alterado, checando…');
      desenharStats();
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
      const bt = 'border:0;border-radius:5px;padding:4px 8px;cursor:pointer;font:inherit';
      p.innerHTML =
        '<span title="AutoHunt — arraste para mover">🎯</span>' +
        `<button data-foco="xp" style="${bt}" title="Focar em XP do treinador por hora">XP</button>` +
        `<button data-foco="ouro" style="${bt}" title="Focar em ouro por hora">Gold</button>` +
        `<button data-stats style="${bt};background:${COR.off};color:${COR.txt}" title="Onde caçar? — estatísticas de todas as hunts">📊</button>` +
        `<button data-compras style="${bt};background:${COR.off};color:${COR.txt}" title="Auto compra de bolas, poções e revives">🛒</button>` +
        `<button data-pausa style="${bt};background:${COR.off};color:${COR.txt}"></button>` +
        '<span data-status style="font-weight:400;opacity:.8;max-width:170px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span>';
      statusEl = p.querySelector('[data-status]');
      p.querySelectorAll('[data-foco]').forEach((b) => b.addEventListener('click', () => mudarFoco(b.dataset.foco)));
      p.querySelector('[data-stats]').addEventListener('click', () => alternarStats());
      p.querySelector('[data-compras]').addEventListener('click', () => alternarCompras());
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
      drop.style.width = modo === 'stats' ? 'min(780px, calc(100vw - 16px))' : 'min(560px, calc(100vw - 16px))';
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
      for (const [sel, modo] of [['[data-stats]', 'stats'], ['[data-compras]', 'compras']]) {
        const b = $(sel, raiz);
        if (b) b.style.background = modoDrop === modo ? COR.on : COR.off;
      }
    }

    // Painel "Onde caçar?" com as estatísticas calculadas
    let statsAberto = false;
    let statsMostrar = 25;
    let statsTimer = null;

    async function alternarStats(forcar) {
      const abrir = forcar ?? modoDrop !== 'stats';
      if (!abrir) return fecharDrop();
      const el = abrirDrop('stats');
      if (!el) return;
      statsAberto = true;
      comprasAberto = false;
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
          const medido = atual ? abatesMedidos(slug) : null;
          return `<tr style="${atual ? 'background:#a855f733;' : ''}border-top:1px solid #ffffff14">
            <td style="${td};color:${COR.dim}">${i + 1}</td>
            <td style="padding:4px 6px"><b>${esc(r.nome)}</b>${atual ? ' <span style="color:#d8b4fe">◀ aqui</span>' : ''}<br><small style="color:${COR.dim}">${esc(r.area)} · Nv ${r.nivel} · ${esc(r.melhor)} ×${r.mult.toFixed(2).replace('.', ',')}</small></td>
            <td style="${td}${chave === 'xph' ? ';font-weight:700' : ''}">${fmt(r.xph)}</td>
            <td style="${td}">${Math.round(r.kph)}${medido ? `<br><small style="color:#d8b4fe" title="medido nesta sessão">● ${Math.round(medido)}</small>` : ''}</td>
            <td style="${td}">${r.tKill < 1 ? '&lt;1' : r.tKill.toFixed(1).replace('.', ',')} s</td>
            <td style="${td};color:${corRisco(r.risco)}">${r.risco >= 1 ? '☠' : r.risco >= 0.5 ? '⚠' : '✓'} ${Math.round(r.risco * 100)}%</td>
            <td style="${td}${chave === 'ouroh' ? ';font-weight:700' : ''}">${fmt(r.ouroh)}</td>
            <td style="${td}">${atual ? '' : `<button data-ir="${esc(r.slug)}" style="border:0;border-radius:5px;padding:2px 8px;cursor:pointer;background:${COR.off};color:${COR.txt}" title="Trocar para esta hunt agora">ir</button>`}</td>
          </tr>`;
        })
        .join('');
      const dia = ctx.diaTipo ? ` · dia ${esc(ctx.diaTipo)}${ctx.escudo ? ' (Shield do Novato)' : ''}` : '';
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
          Bônus de XP ×${ctx.bonusTr.toFixed(2).replace('.', ',')} · loot +${Math.round(ctx.bonusLoot)}%${dia} · ${lista.length} hunts liberadas (nível ${nivelTreinador()})
        </div>
        <div style="padding:6px 10px;display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;border-bottom:1px solid #ffffff14">
          <label title="Quantas vezes tentar trocar de hunt esperando uma brecha sem combate (~3 s cada) antes de pausar o combate / desistir">
            Tentativas de troca
            <input data-cfg-tentativas type="number" min="1" max="100" step="1" value="${CONFIG.tentativasTroca}"
              style="width:52px;margin-left:4px;padding:2px 4px;border-radius:4px;border:1px solid ${COR.borda};background:#120c18;color:${COR.txt}">
          </label>
          <label title="Se nem as tentativas nem o combate pausado funcionarem: desistir do combate (−10% do XP do nível), curar no Centro e entrar na hunt nova">
            <input data-cfg-desistir type="checkbox" ${CONFIG.desistirSeTravar ? 'checked' : ''}> desistir do combate se travar (−10% XP do nível)
          </label>
        </div>
        <div style="overflow:auto;flex:1;min-height:0">
          <table style="width:100%;border-collapse:collapse">
            <thead><tr>
              <th style="${th}">#</th><th style="${th};text-align:left">Hunt</th><th style="${th}">XP/h</th>
              <th style="${th}">Abates/h</th><th style="${th}">Mata em</th><th style="${th}">Risco</th><th style="${th}">Ouro/h</th><th></th>
            </tr></thead>
            <tbody>${linhas}</tbody>
          </table>
          ${lista.length > statsMostrar ? `<div style="text-align:center;padding:8px"><button data-mais style="border:0;border-radius:5px;padding:4px 12px;cursor:pointer;background:${COR.off};color:${COR.txt}">mostrar mais (${lista.length - statsMostrar})</button></div>` : ''}
        </div>
        <div style="padding:6px 10px;color:${COR.dim};font-size:11px;border-top:1px solid #ffffff14">
          AutoHunt v${VERSAO} · cálculo próprio com as fórmulas da Pokepédia e os dados do jogo v${esc(CAT?.versao || '?')} ·
          abates/h inclui o tempo andando até o próximo selvagem (média) · ● = medido agora nesta hunt ·
          risco = quanto do seu HP o golpe mais forte do selvagem tira · não conta Z-Move, Prey, Bestiário nem bônus de ginásio${apoioHtml()}
        </div>`;
      el.querySelector('[data-fechar]').onclick = () => alternarStats(false);
      el.querySelector('[data-cfg-tentativas]').onchange = (e) => {
        const v = Math.max(1, Math.min(100, Math.round(Number(e.target.value) || 10)));
        e.target.value = v;
        CONFIG.tentativasTroca = v;
        salvarPref('tentativasTroca', v);
        log(`tentativas de troca: ${v}`);
      };
      el.querySelector('[data-cfg-desistir]').onchange = (e) => {
        CONFIG.desistirSeTravar = e.target.checked;
        salvarPref('desistirSeTravar', e.target.checked);
        log(`desistir do combate se travar: ${e.target.checked ? 'sim' : 'não'}`);
      };
      el.querySelectorAll('[data-foco-st]').forEach((b) => (b.onclick = () => mudarFoco(b.dataset.focoSt)));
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

    function desenharCompras() {
      const el = document.getElementById('autohunt-compras');
      if (!el || !comprasAberto) return;
      const lista = candidatosCompra();
      const inp = `width:64px;padding:2px 4px;border-radius:4px;border:1px solid ${COR.borda};background:#120c18;color:${COR.txt};text-align:right`;
      const td = 'padding:4px 6px;white-space:nowrap';
      const linhas = lista
        .map((c) => {
          const r = regraDe(c);
          const baixo = c.tem < r.min;
          return `<tr style="border-top:1px solid #ffffff14">
            <td style="${td}"><input type="checkbox" data-ativo="${c.chave}" ${r.ativo ? 'checked' : ''}></td>
            <td style="${td}"><b>${esc(c.nome)}</b>${c.usado ? '' : ` <small style="color:${COR.dim}">(não está nas Automações)</small>`}<br><small style="color:${COR.dim}">${fmt(c.preco)} de ouro cada</small></td>
            <td style="${td};text-align:right;color:${baixo ? '#ffb74d' : COR.txt}">${c.tem.toLocaleString('pt-BR')}</td>
            <td style="${td};text-align:right"><input type="number" min="0" step="1" data-min="${c.chave}" value="${r.min}" style="${inp}"></td>
            <td style="${td};text-align:right"><input type="number" min="1" step="1" data-alvo="${c.chave}" value="${r.alvo}" style="${inp}"></td>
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
          <button data-agora style="border:0;border-radius:5px;padding:4px 10px;cursor:pointer;background:${COR.off};color:${COR.txt}" title="Confere o estoque e compra o que faltar agora">comprar agora</button>
        </div>
        <div style="overflow:auto;flex:1;min-height:0">
          <table style="width:100%;border-collapse:collapse">
            <thead><tr><th style="${th}"></th><th style="${th};text-align:left">Item</th><th style="${th}">Tem</th><th style="${th}" title="Compra quando o estoque fica abaixo disto">Mínimo</th><th style="${th}" title="Compra até ficar com isto">Comprar até</th></tr></thead>
            <tbody>${linhas || `<tr><td colspan="5" style="padding:12px;color:${COR.dim}">Ligue bolas, poções ou revives no painel Automações do jogo para eles aparecerem aqui.</td></tr>`}</tbody>
          </table>
        </div>
        <div style="padding:6px 10px;color:${COR.dim};font-size:11px;border-top:1px solid #ffffff14">
          Confere a cada ${CONFIG.checarCompraSeg} s. Quando um item fica abaixo do mínimo, compra no Market até o alvo, sem gastar a reserva.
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
        if (ultimoNivel === null) {
          ultimoNivel = nv;
          checar('início');
        } else if (nv !== ultimoNivel) {
          log(`subiu para o nível ${nv}`);
          ultimoNivel = nv;
          CACHE_RANK = null;
          checar('subiu de nível');
        } else if (Date.now() - ultimaChecagem > CONFIG.checarACadaMin * 60_000) {
          checar('checagem periódica');
        }
      }, 15_000);
    }
    if (document.body) iniciar();
    else document.addEventListener('DOMContentLoaded', iniciar, { once: true });

    window.__autoHunt = true;
    window.AutoHunt = {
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
