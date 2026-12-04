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
