# Publicar no Opera Add-ons e no Edge Add-ons

Arquivos desta pasta:

| Arquivo | Para quê |
|---|---|
| `autohunt-pokeidle-loja-v2.4.0.zip` | pacote enviado às duas lojas (manifest na raiz) |
| `imagens/icone-opera-64.png` | ícone da ficha no Opera (64×64) |
| `imagens/logo-edge-300.png` | logotipo da ficha no Edge (300×300) |
| `imagens/promo-edge-440x280.png` | bloco promocional pequeno do Edge (opcional) |
| `capturas/` | capturas de tela 1280×800 |
| `POLITICA-DE-PRIVACIDADE.md` | política (opcional nas duas lojas, porque a extensão não coleta dados) |

---

## Opera Add-ons — grátis

1. Entre em https://addons.opera.com/developer/ com uma conta Opera (crie se não tiver).
2. **Upload new extension** → envie `autohunt-pokeidle-loja-v2.4.0.zip`.
3. Preencha:
   - **Categoria:** Games (ou Fun)
   - **Idioma:** Português (Brasil); dá para adicionar Inglês com a descrição EN abaixo
   - **Resumo** e **descrição**: textos abaixo
   - **Ícone 64×64:** `imagens/icone-opera-64.png`
   - **Capturas de tela:** as de `capturas/`
   - **Notas para o moderador:** texto da seção "Notas para revisores"
4. Envie para revisão. O Opera revisa à mão; costuma levar de alguns dias a algumas semanas.
   O código vai legível (sem minificação), o que ajuda na aprovação.

## Edge Add-ons — grátis

1. Entre em https://partner.microsoft.com/dashboard/microsoftedge/ e registre-se como
   desenvolvedor do Edge (gratuito; conta Microsoft).
2. **Create new extension** → envie `autohunt-pokeidle-loja-v2.4.0.zip`.
3. **Availability:** público, todos os mercados (ou só Brasil).
4. **Properties:** categoria *Entertainment*; **privacy policy:** pode deixar sem, pois a extensão
   não coleta dados pessoais (ou cole o link se publicar a política).
5. **Store listings** (pt-BR e, se quiser, en-US): descrição, **logotipo 300×300**,
   bloco promocional 440×280 (opcional) e capturas de tela.
6. **Notes for certification:** texto da seção "Notas para revisores".
7. **Publish.** A certificação do Edge costuma levar até 7 dias úteis.

---

## Nome
AutoHunt para PokeIdle (não oficial)

## Resumo / descrição curta
Mostra a melhor hunt do PokeIdle (XP/h, abates/h, risco, ouro/h), troca de hunt sozinho e repõe bolas, poções e revives.

## Descrição completa (PT)

Ferramenta **não oficial** para o PokeIdle (pokeidle.io), sem vínculo com os desenvolvedores do jogo.

📊 **Onde caçar?** — calcula para o seu pokémon ativo, em todas as hunts liberadas:
• XP/h do treinador e ouro/h, com todos os seus bônus (VIP, boosts, guild, Twitch, Kick…)
• abates por hora e tempo para matar cada selvagem
• risco: quanto do seu HP o golpe mais forte do selvagem tira
O cálculo usa as fórmulas publicadas na Pokepédia do próprio jogo e os dados oficiais de espécies e golpes.

🎯 **Troca automática de hunt** — quando você sobe de nível e outra hunt rende mais (foco em XP ou em Gold), troca sozinho pelo Mapa do jogo.

🛒 **Auto compra** — repõe bolas, poções e revives no Market quando o estoque fica abaixo do mínimo que você definir, sem gastar a reserva de ouro. Usa só ouro do jogo; nunca diamantes, gemas ou dinheiro real. Vem desligada.

✔ Tudo num painel arrastável dentro do jogo
✔ Sem cadastro, sem servidor, sem coleta de dados
✔ Não pede permissões; roda só em pokeidle.io/app

Os Termos do PokeIdle (seção 5) permitem automações que não explorem falhas, não burlem limites e não sobrecarreguem o servidor. Não use VPN — isso é proibido pelos Termos do jogo.

☕ Gostou? Apoie o autor (opcional, qualquer valor via PIX): https://nubank.com.br/cobrar/1g18xr/6b10a001-a9f7-4320-8d7c-a9b50bbac777

## Full description (EN)

**Unofficial** helper for PokeIdle (pokeidle.io), not affiliated with the game's developers.

📊 **Where to hunt?** — for your active pokémon, across every unlocked hunt: trainer XP/h and gold/h with all your bonuses, kills per hour, time to kill and risk (how much of your HP the wild's strongest move takes). Built on the formulas published in the game's own wiki and the game's official species/move data.

🎯 **Automatic hunt switching** — when you level up and another hunt yields more (XP or Gold focus), it switches through the game's Map.

🛒 **Auto-buy** — restocks balls, potions and revives in the Market when stock drops below your minimum, keeping a gold reserve. In-game gold only; never diamonds, gems or real money. Off by default.

No account, no server, no data collection, no permissions. Runs only on pokeidle.io/app.

☕ Enjoying it? Optional tip to the author (PIX, Brazil): https://nubank.com.br/cobrar/1g18xr/6b10a001-a9f7-4320-8d7c-a9b50bbac777

---

## Notas para revisores (Opera "notes for moderator" / Edge "notes for certification")

> This extension only runs on https://pokeidle.io/app and requests no permissions. It is an
> unofficial helper for the browser game PokeIdle, whose Terms of Service (section 5,
> "Automação") explicitly allow automation tools.
>
> How it works: a content script in the page's MAIN world reads the game data the page already
> receives over its own WebSocket (read-only, it never sends messages), computes hunt statistics
> and draws a small draggable panel. Optional automations click the game's own UI (switch hunting
> area, buy items with in-game gold).
>
> To use the game's official species/move balancing data, which changes with every game update,
> it imports the game's own public ES modules from the same site (https://pokeidle.io/shared/*.mjs)
> inside the game page. No code from any other domain is loaded, nothing runs in the extension
> context, and no user data leaves the browser. Source is not minified.
>
> To test: open https://pokeidle.io/app with any account; the panel appears in the bottom-right
> corner (🎯 bar; 📊 opens the hunt statistics, 🛒 the auto-buy settings).

## Capturas de tela (1280×800)
1. Painel 📊 "Onde caçar?" aberto sobre o jogo
2. Painel 🛒 "Auto compra"
3. Barra 🎯 no canto do jogo
