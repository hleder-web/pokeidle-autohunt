# AutoHunt Deck (app para Windows)

Até 4 contas do PokeIdle numa janela só, cada uma com o próprio login e com o AutoHunt carregado.

- **＋ Conta** abre mais uma conta (até 4). Cada conta tem a própria pasta do navegador: login, cookies e
  configurações não se misturam.
- **▦ Grade** mostra todas: 1 ocupa a tela, 2 lado a lado, 3 (duas em cima e uma larga embaixo), 4 em 2×2.
  **▭ Uma** mostra só a conta em foco; troque pelas abas.
- Botões da conta em foco: ✎ renomear, ↻ recarregar, ◀ ▶ mudar a ordem, ✕ remover.
- A página do jogo continua rodando com a conta escondida ou a janela coberta.
- O AutoHunt é o mesmo `pokeidle-auto-hunt.user.js` da raiz, embutido na compilação.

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
