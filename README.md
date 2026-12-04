# AutoHunt para PokeIdle (não oficial)

Extensão para o [PokeIdle](https://pokeidle.io/app) que mostra a melhor hunt para o seu pokémon,
troca de hunt sozinha quando você sobe de nível e repõe bolas, poções e revives no Market.

![Painel "Onde caçar?"](publicacao/capturas/1-onde-cacar.png)

## O que faz

- 📊 **Onde caçar?** — para o pokémon ativo, em todas as hunts liberadas: XP/h do treinador e ouro/h
  com todos os seus bônus, abates por hora, tempo para matar e risco (quanto do seu HP o golpe mais
  forte do selvagem tira). Usa as fórmulas da Pokepédia e os dados oficiais de espécies e golpes do jogo.
- 🎯 **Troca automática de hunt** — quando outra hunt rende mais (foco em XP ou em Gold), troca pelo Mapa
  do jogo.
- ⏱ **Metas** — quanto tempo falta para o próximo nível, para um nível alvo ou para juntar um valor de ouro,
  no ritmo medido da sessão.
- ★ **Prey** — os bônus das suas cartelas de hoje (dano, defesa, spawn) entram no cálculo das hunts, e a aba
  ★ Prey diz qual das espécies escolher e se vale pagar para roletar de novo.
- 🔁 **Meu time** — simula os seus pokémon em todas as hunts e mostra qual rende mais (e onde).
- ● **Medido** — onde você já caçou, o ranking usa os abates/h reais em vez da estimativa.
- ✨ **Shiny** — tempo médio para capturar um shiny em cada hunt, com a bola do seu auto-ball, o Shiny Boost
  e o Capture Boost (a mesma conta da coluna "Capturar shiny" da Pokedex), e qual hunt rende mais shiny.
  A aba ✨ Shiny Hunt diz quanto cada shiny custa em ouro e em horas de farm de XP, compara com o preço de um
  shiny no Mercado e mostra quanto os boosts (Loja, Kick, Twitch) encurtam a espera.
- 🥚 **Shiny & Fragmentos** (aba própria) — escolha qualquer hunt e veja a chance por abate de ver e de capturar shiny
  (por espécie), a chance do Fragmento de Ovo Shiny (regra do próprio jogo), a probabilidade de conseguir
  em 1h, 8h, 1 dia, 7 dias, 30 dias ou no período que você digitar, o tempo médio / 50% / 90% até o
  próximo shiny e até o próximo Ovo Shiny (contando os fragmentos que você já tem) e as suas hunts
  liberadas que rendem mais fragmento e mais shiny. Só calcula: não troca de hunt nem envia nada.
- 🎯 **Qual bola usar** — na mesma aba, para cada bola: chance de fechar, tempo até 1 shiny capturado,
  ouro/h gasto em bolas e ouro gasto por shiny; diz qual é a mais barata por shiny e qual tira shiny mais rápido.
- 📦 **Medido** — conta de verdade, por hunt, os abates, capturas, fugas, quantas bolas de cada tipo fecharam
  e os drops (com o Fragmento de Ovo Shiny comparado à chance do jogo), lista os seus shinies capturados e
  diz se a sua sorte está acima ou abaixo da média. Fica salvo no navegador; tem botão para zerar.
- 🧺 **Manter ou vender?** — passa por todos os seus pokémon e sugere: no time, raro (shiny, lendário, P5,
  nota 5+), rende bem nas suas hunts, evoluir (nota na forma final, pela regra do jogo), repetido, anunciar
  no Mercado (Nv 50+ e nota 3,5+, com o preço dos anúncios parecidos que você já viu) ou vender no NPC
  (preço estimado). Mostra também quanto do Depot está ocupado. Só sugere: vender é com você, no jogo.
- 💸 **Onde investir?** — uma lista só, do que mais rende por ouro gasto no seu foco (XP ou Ouro), no
  horizonte e nas horas por dia que você escolher: trocas grátis (ir para a melhor hunt, usar o pokémon que
  mais rende), compras no Mercado (mesma simulação do 💰 Vale comprar?, com tempo para se pagar) e roletadas
  do Prey; mais a bola que gasta menos ouro por shiny. Boosts da Loja não entram (são por diamantes).
  Também testa **evoluir** o ativo e os 6 que mais rendem (nível mínimo e pedra, como o jogo), o próximo
  degrau de **refino** de cada status do ativo (custo em pedras, valendo o preço delas no NPC) e qual
  **TM Elemental (Z-Move)** daria mais resultado, com as peças de Boss que você tem.
- 💠 **Plano de refino** — escolha qualquer pokémon seu e veja quais golpes usam o Ataque e quais usam o
  Ataque Esp., quanto cada status rende a mais com +1, +3, +5 e +10 degraus (e quantas pedras custa), quanto
  HP/Defesa baixam o risco e onde pôr as pedras que você já tem, um degrau por vez no que rende mais por pedra.
- ⚡ **Z-Move no cálculo** — pokémon com TM Elemental agora têm o Z-Move contado no tempo de abate.
- 📈 **Histórico** — XP, ouro, XP do pokémon, abates e pokémon novos por dia e por hunt, com a comparação da
  semana (fica salvo no navegador por 30 dias).
- 💰 **Vale comprar?** — avalia os pokémon que aparecem no Mercado do jogo: melhor hunt para cada um, quanto
  rende a mais que o seu e em quanto tempo a compra se paga.
- 🛒 **Auto compra** — repõe bolas, poções e revives quando o estoque fica abaixo do mínimo, sem gastar a
  reserva de ouro. Só ouro do jogo. Vem desligada.

Sem cadastro, sem servidor, sem coleta de dados e sem permissões: roda só em `pokeidle.io/app`.

## Instalar

- **Loja do Opera:** em revisão.
- **Manual (Opera, Chrome, Edge, Brave):** baixe o `.zip` na página de
  [Releases](../../releases/latest) e siga o [COMO-INSTALAR.md](COMO-INSTALAR.md).
- **Tampermonkey:** use o [`pokeidle-auto-hunt.user.js`](pokeidle-auto-hunt.user.js).

## Estrutura

| Caminho | O que é |
|---|---|
| `pokeidle-auto-hunt.user.js` | o código (userscript; também é o `autohunt.js` da extensão) |
| `pokeidle-autohunt-extensao/` | a extensão (Manifest V3) |
| `publicacao/` | textos, imagens e política de privacidade das lojas |

Ao mudar o código, copie `pokeidle-auto-hunt.user.js` para `pokeidle-autohunt-extensao/autohunt.js`
e suba a versão no `manifest.json` e no cabeçalho do script.

## Avisos

Ferramenta **não oficial**, sem vínculo com os desenvolvedores do PokeIdle. Os Termos do jogo (seção 5)
permitem automações que não explorem falhas, não burlem limites nem sobrecarreguem o servidor.
Não jogue por VPN — isso é proibido pelos Termos.

## Apoie

☕ Gostou? Gorjeta opcional via PIX:
https://nubank.com.br/cobrar/1g18xr/6b10a001-a9f7-4320-8d7c-a9b50bbac777

## Licença

[MIT](LICENSE)
