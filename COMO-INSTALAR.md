# PokeIdle AutoHunt — como instalar

Ferramenta não oficial para o [PokeIdle](https://pokeidle.io/app). Ela:

- calcula a **melhor hunt** para o seu pokémon ativo (XP/h, abates/h, tempo para matar, risco e ouro/h),
  usando as fórmulas da Pokepédia e os dados do próprio jogo;
- **troca de hunt sozinha** quando outra rende mais (foco em XP ou em Gold);
- **repõe bolas, poções e revives** no Market quando o estoque baixa (desligado por padrão).

Os Termos do PokeIdle (seção 5, "Automação") permitem automações que não explorem falhas, não burlem
limites nem sobrecarreguem o servidor. Esta ferramenta só lê a conexão do jogo e clica na tela como você
faria. **Não jogue por VPN** — isso, sim, é proibido pelos Termos.

---

## Opção 1 — Extensão (recomendada)

Funciona no Opera, Chrome, Edge e Brave. Não pede nenhuma permissão: só roda em `pokeidle.io/app`.

1. Descompacte o `.zip` numa pasta que você **não vá apagar** (ex.: `Documentos\pokeidle-autohunt`).
   O navegador carrega a extensão direto dessa pasta.
2. Abra a página de extensões:
   - Opera: `opera://extensions`
   - Chrome / Brave: `chrome://extensions`
   - Edge: `edge://extensions`
3. Ligue o **Modo de desenvolvedor** (canto superior direito; no Edge, na barra da esquerda).
4. Clique em **Carregar sem compactação** (*Load unpacked*) e escolha a pasta
   **`pokeidle-autohunt-extensao`** (a que tem o `manifest.json` dentro).
5. Abra (ou dê F5 em) https://pokeidle.io/app.

O navegador pode avisar de vez em quando que há uma extensão em modo de desenvolvedor — é normal
para extensões instaladas assim.

## Opção 2 — Userscript (Tampermonkey)

1. Instale o **Tampermonkey**.
2. No Chrome/Opera/Edge recentes: em `…://extensions` → Tampermonkey → **Detalhes** → ligue
   **Permitir scripts de usuário** e deixe o **Acesso ao site** em "Em todos os sites".
3. No Tampermonkey: **Criar novo script** → apague o conteúdo → cole todo o
   `pokeidle-auto-hunt.user.js` → **Ctrl+S**.
4. F5 no jogo.

Use **só uma** das opções (se as duas estiverem ativas, só uma roda).

---

## Usando

Aparece uma barra no canto da tela:

| Botão | O que faz |
|---|---|
| 🎯 | arraste para mover a barra (os painéis vão junto) |
| **XP / Gold** | foco da troca automática de hunt |
| 📊 | **Onde caçar?** — ranking de todas as hunts liberadas, com botão **ir** para trocar na hora |
| 🛒 | **Auto compra** — mínimo e "comprar até" por item, reserva de ouro |
| ⏸ / ▶ | pausa / retoma o bot |

### Configurações importantes (no painel 📊)

- **Tentativas de troca**: quantas vezes tentar trocar de hunt esperando uma brecha sem combate.
- **Desistir do combate se travar**: se marcado e nada mais funcionar, o bot desiste do combate para
  trocar de hunt — **isso custa 10% do XP do nível**. Desmarque se não quiser esse risco.

### Auto compra (painel 🛒)

- Vem **desligada** — marque **Auto compra ligada** para usar.
- A lista segue as bolas, poções e revives ligados no painel **Automações** do próprio jogo; só vem
  marcado o que você já tem em estoque. Confira **Mínimo**, **Comprar até** e a **Reserva de ouro**
  antes de ligar.

### Console (F12)

Mensagens começam com `[AutoHunt]`. Atalhos: `AutoHunt.checar()`, `AutoHunt.abrir()`.

## Atualizar

Substitua os arquivos pela versão nova e clique em **Recarregar** (⟳) no card da extensão
(ou cole o script novo no Tampermonkey). Depois F5 no jogo.

## Apoie o autor

Gostou? Uma gorjeta é opcional e bem-vinda (PIX, qualquer valor):
https://nubank.com.br/cobrar/1g18xr/6b10a001-a9f7-4320-8d7c-a9b50bbac777

## Limitações

- O tempo andando entre selvagens é uma média; em alguns mapas os abates/h reais variam um pouco.
- Não considera Z-Move, Prey, Bestiário nem bônus de ginásio.
- Se o jogo mudar muito (telas ou dados), alguma parte pode parar de funcionar até ser ajustada.
