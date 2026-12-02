# PokeIdle AutoHunt — extensão

Extensão própria (Manifest V3) para Opera, Chrome, Edge e Brave. Não pede nenhuma permissão:
só roda em `https://pokeidle.io/app`.

## Instalar no Opera

1. Abra `opera://extensions`.
2. Ligue o **Modo de desenvolvedor** (canto superior direito).
3. Clique em **Carregar sem compactação** e escolha esta pasta (`pokeidle-autohunt-extensao`).
4. **Desative o script "PokeIdle — Auto Hunt" no Tampermonkey** (os dois juntos não quebram nada,
   mas só um roda — melhor deixar só a extensão).
5. Dê F5 no jogo. No console (F12) deve aparecer:
   `[AutoHunt] v2.4.0 carregado` e `dados do jogo recebidos: 1049 hunts`.

No Chrome/Edge/Brave é igual: `chrome://extensions` → Modo do desenvolvedor → Carregar sem compactação.

## Atualizar

Troque o `autohunt.js` desta pasta pela versão nova e clique em **Recarregar** (⟳) no card da
extensão em `opera://extensions`; depois F5 no jogo.

O `autohunt.js` é o mesmo arquivo do userscript `pokeidle-auto-hunt.user.js` — dá para usar
qualquer um dos dois.

## Por que é melhor que o userscript

- Roda **antes** do jogo (`document_start`, `world: "MAIN"`): lê os dados da conexão já na primeira
  conexão, sem precisar reconectar e sem o truque de reaproveitar o nonce da página.
- Não depende do Tampermonkey nem da opção "Permitir scripts de usuário".
- Se a CSP da página barrar o carregamento dos módulos do jogo, o script usa o nonce do jogo só
  para isso (aparece no console: "import direto bloqueado pela página…").
