# AutoHunt Deck (app para Windows)

Até 4 contas do PokeIdle numa janela só, cada uma com o próprio login e com o AutoHunt carregado.

- **＋ Conta** abre mais uma conta (até 4). Cada conta tem a própria pasta do navegador: login, cookies e
  configurações não se misturam.
- **📋 Painel** gerencia todas as contas num lugar só: nível, onde está caçando, pokémon ativo e HP, XP/h e
  ouro/h, poções e revives, avisos (morreu, sem cura, ativo trocado) e o log de cada uma, com os totais em cima.
  Botões por conta: pausar/retomar, foco XP ou Gold, Auto compra, checar a melhor hunt, abrir a conta e
  📊 detalhes (abre a conta com o painel do AutoHunt). No Deck a barra do AutoHunt fica escondida nas contas.
- **📺 Lives** (no Painel): para cada conta, se a Twitch e a Kick estão vinculadas no jogo e até quando vai
  cada bônus ativo (com aviso quando falta menos de 30 min), e quem está no ar agora. **▶ assistir** abre a live
  dentro do Deck, numa coluna à direita (sempre à vista, em qualquer layout; até 4), com o login da conta escolhida: você assiste como qualquer pessoa e resgata pelo
  próprio site. Se a live sair do ar, a janela troca sozinha para outra live oficial no ar do mesmo site; quando
  a original volta, aparece **↩ voltar**. O Deck não assiste escondido, não bloqueia anúncios e não resgata sozinho.
- **▦ Grade** mostra todas: 1 ocupa a tela, 2 lado a lado, 3 (duas em cima e uma larga embaixo), 4 em 2×2.
  **▭ Uma** mostra só a conta em foco; troque pelas abas.
- Botões da conta em foco: ✎ renomear, ↻ recarregar, ◀ ▶ mudar a ordem, ✕ remover.
- A página do jogo continua rodando com a conta escondida ou a janela coberta.
- O AutoHunt é o mesmo `pokeidle-auto-hunt.user.js` da raiz, embutido na compilação.

## Instalar

Baixe o `AutoHunt Deck_…_x64-setup.exe` na página de [Releases](../../../releases/latest) e execute. Ele instala
só para o seu usuário (sem pedir administrador) e cria o atalho no menu Iniciar. Como o instalador não é
assinado, o Windows pode mostrar "O Windows protegeu o computador": clique em **Mais informações → Executar assim
mesmo**. Precisa do WebView2, que já vem no Windows 10 e 11 atualizados (o instalador baixa se faltar).

## Compilar e rodar

Precisa do Rust (rustup) e do Visual Studio Build Tools com C++. Não precisa de Node.

```
cd app/src-tauri
cargo build            # depois: target\debug\autohunt-deck.exe
cargo build --release  # versão otimizada: target\release\autohunt-deck.exe
```

Depuração: com `AUTOHUNT_DEBUG_PORT=9300`, a 1ª conta abre o DevTools remoto na porta 9301, a 2ª na 9302…

Os dados ficam em `%APPDATA%\br.autohunt.deck` (`deck.json` e uma pasta por conta em `contas\`).

## Créditos

A ideia de isolar as contas e os argumentos do WebView2 vêm do
[PokeIdle Deck](https://github.com/darlanhms/pokeidleDeck) (MIT, © Darlan H.).
