//! AutoHunt Deck: até 4 contas do PokeIdle numa janela só, cada uma com o próprio login e o AutoHunt.
//!
//! A janela tem uma barra (a webview "ui", páginas de `app/ui`) e, abaixo dela, uma webview por conta
//! ("acc-<id>"). Cada conta tem a própria pasta de dados do WebView2: cookies, login e localStorage não se
//! misturam. O AutoHunt entra como script de início de documento, igual ao content script da extensão.
//! A ideia de isolar contas e os argumentos do WebView2 vêm do PokeIdle Deck (MIT, © Darlan H.).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, AtomicU32, Ordering},
        Mutex,
    },
};
use tauri::{
    webview::{NewWindowResponse, PageLoadEvent},
    window::WindowBuilder,
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Webview, WebviewBuilder, WebviewUrl, WebviewWindowBuilder,
    WindowEvent,
};
use uuid::Uuid;

const GAME_URL: &str = "https://pokeidle.io/app";
const BAR: f64 = 42.0;
const MAX_CONTAS: usize = 4;
const MAX_LIVES: usize = 4;
/// Página escondida ou coberta não desacelera, e vídeo toca sem clique (os mesmos do PokeIdle Deck).
/// Todas as páginas de uma mesma pasta de dados precisam dos mesmos argumentos.
const BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection \
    --disable-background-timer-throttling --disable-backgrounding-occluded-windows \
    --disable-renderer-backgrounding --autoplay-policy=no-user-gesture-required";
/// O mesmo arquivo do userscript e da extensão.
const AUTOHUNT_JS: &str = include_str!("../../../pokeidle-auto-hunt.user.js");

static POPUPS: AtomicU32 = AtomicU32::new(0);
/// Caixa de diálogo da barra aberta: a barra ocupa a janela, como no 📋 Painel.
static DIALOGO: AtomicBool = AtomicBool::new(false);

#[derive(Clone, Serialize, Deserialize)]
struct Conta {
    id: Uuid,
    nome: String,
    #[serde(default = "sim")]
    autohunt: bool,
}

fn sim() -> bool {
    true
}

#[derive(Clone, Serialize, Deserialize)]
struct Config {
    contas: Vec<Conta>,
    /// "grade" (todas à vista) ou "uma" (só a conta em foco).
    layout: String,
    foco: Option<Uuid>,
    /// Pastas de contas removidas: o WebView2 só solta os arquivos quando o app fecha.
    #[serde(default)]
    apagar: Vec<Uuid>,
}

impl Default for Config {
    fn default() -> Self {
        Self { contas: vec![], layout: "grade".into(), foco: None, apagar: vec![] }
    }
}

struct Deck {
    config: Mutex<Config>,
    pasta: PathBuf,
    /// O último resumo que cada conta mandou (AutoHunt.resumo()), para o 📋 Painel.
    relatorios: Mutex<HashMap<Uuid, serde_json::Value>>,
    /// Lives abertas (rótulos das webviews), na ordem da coluna da direita.
    lives: Mutex<Vec<String>>,
}

impl Deck {
    fn ler(&self) -> Config {
        self.config.lock().unwrap().clone()
    }
    fn mudar(&self, f: impl FnOnce(&mut Config)) -> Config {
        let mut c = self.config.lock().unwrap();
        f(&mut c);
        let _ = std::fs::create_dir_all(&self.pasta);
        if let Ok(json) = serde_json::to_string_pretty(&*c) {
            let _ = std::fs::write(self.pasta.join("deck.json"), json);
        }
        c.clone()
    }
    fn pasta_conta(&self, id: &Uuid) -> PathBuf {
        self.pasta.join("contas").join(id.simple().to_string())
    }
}

fn rotulo(id: &Uuid) -> String {
    format!("acc-{}", id.simple())
}

fn script_autohunt() -> String {
    // Só na página do jogo (o script de início roda em toda navegação, inclusive no login do Google).
    // No WebView2 ele roda antes de existir o <html> (na extensão do Chrome o <html> já existe): espera o
    // <html> nascer, o que ainda é antes dos scripts do jogo.
    format!(
        "if (location.hostname === 'pokeidle.io' && location.pathname.startsWith('/app') && window.top === window) {{\n\
         const __ahRodar = () => {{ window.__AUTOHUNT_EXTENSAO = true; window.__AUTOHUNT_DECK = true;\n{AUTOHUNT_JS}\n}};\n\
         if (document.documentElement) __ahRodar();\n\
         else {{ const o = new MutationObserver(() => {{ if (document.documentElement) {{ o.disconnect(); __ahRodar(); }} }}); o.observe(document, {{ childList: true }}); }}\n\
         }}"
    )
}

/// Argumentos do navegador de uma conta. Tudo o que usa a pasta da conta (o jogo e as janelas de live)
/// precisa dos mesmos argumentos, senão o WebView2 recusa.
fn args_conta(deck: &Deck, id: &Uuid) -> String {
    // Com AUTOHUNT_DEBUG_PORT=9300, a 1ª conta abre o DevTools remoto na 9301, a 2ª na 9302…
    let indice = deck.ler().contas.iter().position(|a| &a.id == id).unwrap_or(0);
    match std::env::var("AUTOHUNT_DEBUG_PORT").ok().and_then(|p| p.parse::<u16>().ok()) {
        Some(base) => format!("{BROWSER_ARGS} --remote-debugging-port={}", base + 1 + indice as u16),
        None => BROWSER_ARGS.to_owned(),
    }
}

fn criar_conta(app: &AppHandle, conta: &Conta) -> tauri::Result<Webview> {
    let deck = app.state::<Deck>();
    let janela = app.get_window("main").expect("janela principal");
    let id = conta.id;
    let args = args_conta(&deck, &id);
    let mut b = WebviewBuilder::new(rotulo(&id), WebviewUrl::External(GAME_URL.parse().unwrap()))
        .data_directory(deck.pasta_conta(&id))
        .additional_browser_args(&args)
        .background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled);
    if conta.autohunt {
        b = b.initialization_script(script_autohunt());
    }
    let app2 = app.clone();
    b = b.on_page_load(move |_wv, p| {
        let estado = match p.event() {
            PageLoadEvent::Started => "carregando",
            PageLoadEvent::Finished => "pronto",
        };
        let _ = app2.emit_to("ui", "conta-carga", serde_json::json!({ "id": id, "estado": estado, "url": p.url().as_str() }));
    });
    // Links que o jogo abre em janela nova: no mesmo navegador da conta (mesmo login e cookies).
    let app3 = app.clone();
    b = b.on_new_window(move |url, features| {
        if !matches!(url.scheme(), "http" | "https") {
            return NewWindowResponse::Deny;
        }
        let label = format!("popup-{}-{}", id.simple(), POPUPS.fetch_add(1, Ordering::Relaxed));
        match WebviewWindowBuilder::new(&app3, &label, WebviewUrl::External("about:blank".parse().unwrap()))
            .title(url.host_str().unwrap_or("PokeIdle"))
            .inner_size(1000.0, 780.0)
            .center()
            .window_features(features)
            .build()
        {
            Ok(window) => NewWindowResponse::Create { window },
            Err(_) => NewWindowResponse::Deny,
        }
    });
    janela.add_child(b, LogicalPosition::new(0.0, BAR), LogicalSize::new(10.0, 10.0))
}

/// Retângulos (x, y, largura, altura) para n contas na área dada, sem buraco.
fn grade(n: usize, x: f64, y: f64, w: f64, h: f64) -> Vec<(f64, f64, f64, f64)> {
    match n {
        0 => vec![],
        1 => vec![(x, y, w, h)],
        2 if w >= h => vec![(x, y, w / 2.0, h), (x + w / 2.0, y, w / 2.0, h)],
        2 => vec![(x, y, w, h / 2.0), (x, y + h / 2.0, w, h / 2.0)],
        3 => vec![(x, y, w / 2.0, h / 2.0), (x + w / 2.0, y, w / 2.0, h / 2.0), (x, y + h / 2.0, w, h / 2.0)],
        _ => vec![
            (x, y, w / 2.0, h / 2.0),
            (x + w / 2.0, y, w / 2.0, h / 2.0),
            (x, y + h / 2.0, w / 2.0, h / 2.0),
            (x + w / 2.0, y + h / 2.0, w / 2.0, h / 2.0),
        ],
    }
}

fn arrumar(app: &AppHandle) {
    let Some(janela) = app.get_window("main") else { return };
    let escala = janela.scale_factor().unwrap_or(1.0);
    let tam = janela.inner_size().map(|s| s.to_logical::<f64>(escala)).unwrap_or(LogicalSize::new(1280.0, 820.0));
    let c = app.state::<Deck>().ler();
    let painel = c.layout == "painel" || DIALOGO.load(Ordering::Relaxed);
    // Coluna das lives à direita, abaixo da barra: sempre à vista quando há live aberta.
    let lives = app.state::<Deck>().lives.lock().unwrap().clone();
    let alto = (tam.height - BAR).max(50.0);
    let coluna = if lives.is_empty() { 0.0 } else { (tam.width * 0.3).clamp(280.0, 480.0) };
    let cada = alto / lives.len().max(1) as f64;
    for (i, l) in lives.iter().enumerate() {
        if let Some(wv) = app.get_webview(l) {
            let _ = wv.set_position(LogicalPosition::new(tam.width - coluna, BAR + i as f64 * cada));
            let _ = wv.set_size(LogicalSize::new(coluna, cada));
            // a página da live enxerga o dobro da largura: a Twitch/Kick mostram o vídeo, não só o chat
            let _ = wv.set_zoom(0.5);
        }
    }
    let largura = (tam.width - coluna).max(200.0);
    if let Some(ui) = app.get_webview("ui") {
        let _ = ui.set_position(LogicalPosition::new(0.0, 0.0));
        // no 📋 Painel a barra ocupa a janela (menos a coluna das lives) e as contas ficam escondidas (seguem
        // rodando); fora dele, só a faixa de cima, na largura toda
        if painel {
            let _ = ui.set_size(LogicalSize::new(largura, tam.height));
        } else {
            let _ = ui.set_size(LogicalSize::new(tam.width, BAR));
        }
    }
    // a barra se redesenha sempre que a lista ou o layout mudam
    let _ = app.emit_to("ui", "estado", &c);
    let foco = c.foco.filter(|f| c.contas.iter().any(|a| &a.id == f)).or(c.contas.first().map(|a| a.id));
    let vistas: Vec<Uuid> = if painel {
        vec![]
    } else if c.layout == "uma" { foco.into_iter().collect() } else { c.contas.iter().map(|a| a.id).collect() };
    let rets = grade(vistas.len(), 0.0, BAR, largura, alto);
    for conta in &c.contas {
        let Some(wv) = app.get_webview(&rotulo(&conta.id)) else { continue };
        match vistas.iter().position(|v| v == &conta.id) {
            Some(i) => {
                let (x, y, w, h) = rets[i];
                let _ = wv.set_position(LogicalPosition::new(x, y));
                let _ = wv.set_size(LogicalSize::new(w, h));
                let _ = wv.show();
            }
            None => {
                let _ = wv.hide();
            }
        }
    }
}

// ───────────── comandos da barra ─────────────

#[tauri::command]
fn estado(deck: tauri::State<Deck>) -> Config {
    deck.ler()
}

/// A caixa de diálogo da barra abriu ou fechou: aberta, a barra ocupa a janela (as contas seguem rodando).
#[tauri::command]
fn barra_cheia(app: AppHandle, aberta: bool) {
    DIALOGO.store(aberta, Ordering::Relaxed);
    arrumar(&app);
}

// async: roda fora da thread principal. Criar uma webview num comando síncrono (que roda na thread
// principal) trava no Windows: a criação espera justamente a thread principal.
#[tauri::command]
async fn adicionar(app: AppHandle, nome: Option<String>) -> Result<Config, String> {
    let deck = app.state::<Deck>();
    let n = deck.ler().contas.len();
    if n >= MAX_CONTAS {
        return Err(format!("No máximo {MAX_CONTAS} contas."));
    }
    let nome = nome.map(|s| s.trim().to_owned()).filter(|s| !s.is_empty()).unwrap_or(format!("Conta {}", n + 1));
    let conta = Conta { id: Uuid::new_v4(), nome, autohunt: true };
    criar_conta(&app, &conta).map_err(|e| e.to_string())?;
    let c = deck.mudar(|c| {
        c.foco = Some(conta.id);
        c.contas.push(conta);
    });
    arrumar(&app);
    Ok(c)
}

#[tauri::command]
fn renomear(app: AppHandle, id: Uuid, nome: String) -> Config {
    let nome = nome.trim().to_owned();
    app.state::<Deck>().mudar(|c| {
        if let Some(a) = c.contas.iter_mut().find(|a| a.id == id) {
            if !nome.is_empty() {
                a.nome = nome;
            }
        }
    })
}

#[tauri::command]
fn remover(app: AppHandle, id: Uuid) -> Config {
    if let Some(wv) = app.get_webview(&rotulo(&id)) {
        let _ = wv.close();
    }
    let c = app.state::<Deck>().mudar(|c| {
        c.contas.retain(|a| a.id != id);
        if c.foco == Some(id) {
            c.foco = c.contas.first().map(|a| a.id);
        }
        c.apagar.push(id);
    });
    arrumar(&app);
    c
}

#[tauri::command]
fn focar(app: AppHandle, id: Uuid) -> Config {
    let c = app.state::<Deck>().mudar(|c| c.foco = Some(id));
    arrumar(&app);
    if let Some(wv) = app.get_webview(&rotulo(&id)) {
        let _ = wv.set_focus();
    }
    c
}

#[tauri::command]
fn mudar_layout(app: AppHandle, layout: String) -> Config {
    let c = app.state::<Deck>().mudar(|c| {
        c.layout = match layout.as_str() {
            "uma" | "painel" => layout.clone(),
            _ => "grade".into(),
        }
    });
    arrumar(&app);
    c
}

#[tauri::command]
fn mover(app: AppHandle, id: Uuid, para: usize) -> Config {
    let c = app.state::<Deck>().mudar(|c| {
        if let Some(i) = c.contas.iter().position(|a| a.id == id) {
            let a = c.contas.remove(i);
            let para = para.min(c.contas.len());
            c.contas.insert(para, a);
        }
    });
    arrumar(&app);
    c
}

/// Chamado pela página de cada conta (o único comando que ela pode chamar): guarda o resumo e avisa a barra.
#[tauri::command]
fn relatorio(app: AppHandle, webview: Webview, dados: serde_json::Value) {
    let Some(id) = webview.label().strip_prefix("acc-").and_then(|s| Uuid::parse_str(s).ok()) else { return };
    app.state::<Deck>().relatorios.lock().unwrap().insert(id, dados.clone());
    let _ = app.emit_to("ui", "relatorio", serde_json::json!({ "id": id, "dados": dados }));
}

#[tauri::command]
fn relatorios(deck: tauri::State<Deck>) -> HashMap<Uuid, serde_json::Value> {
    deck.relatorios.lock().unwrap().clone()
}

/// Pede ao AutoHunt de uma conta uma ação (pausar, foco, autoCompra, checar, barra, abrir).
#[tauri::command]
fn acao_conta(app: AppHandle, id: Uuid, nome: String, valor: serde_json::Value) -> Result<(), String> {
    const ACOES: [&str; 6] = ["pausar", "foco", "autoCompra", "checar", "barra", "abrir"];
    if !ACOES.contains(&nome.as_str()) {
        return Err(format!("ação desconhecida: {nome}"));
    }
    let wv = app.get_webview(&rotulo(&id)).ok_or("conta não encontrada")?;
    let js = format!(
        "window.AutoHunt && window.AutoHunt.acao({}, {})",
        serde_json::to_string(&nome).unwrap(),
        serde_json::to_string(&valor).unwrap()
    );
    wv.eval(js).map_err(|e| e.to_string())
}

/// Abre uma live numa janela comum, visível, no navegador da conta (o mesmo login da Twitch/Kick dela).
/// Você assiste como qualquer pessoa; nada é escondido nem automatizado. Só aceita twitch.tv e kick.com.
fn url_live(url: &str) -> Result<tauri::Url, String> {
    let destino: tauri::Url = url.parse().map_err(|_| "endereço inválido".to_string())?;
    let host = destino.host_str().unwrap_or("");
    if destino.scheme() != "https" || !matches!(host, "www.twitch.tv" | "twitch.tv" | "kick.com" | "www.kick.com") {
        return Err("só abro lives da Twitch ou da Kick".into());
    }
    Ok(destino)
}

/// Abre a live dentro da janela do Deck, na coluna da direita (sempre à vista, em qualquer layout), com
/// o navegador da conta (o mesmo login da Twitch/Kick dela). Devolve o rótulo, para o 📋 Painel trocar o
/// canal se a live sair do ar.
#[tauri::command]
async fn assistir(app: AppHandle, id: Uuid, url: String) -> Result<String, String> {
    let destino = url_live(&url)?;
    let deck = app.state::<Deck>();
    if !deck.ler().contas.iter().any(|a| a.id == id) {
        return Err("conta não encontrada".into());
    }
    if deck.lives.lock().unwrap().len() >= MAX_LIVES {
        return Err(format!("No máximo {MAX_LIVES} lives ao mesmo tempo: feche uma (✕) para abrir outra."));
    }
    let label = format!("live-{}-{}", id.simple(), POPUPS.fetch_add(1, Ordering::Relaxed));
    let janela = app.get_window("main").ok_or("janela principal")?;
    janela
        .add_child(
            WebviewBuilder::new(&label, WebviewUrl::External(destino))
                .data_directory(deck.pasta_conta(&id))
                .additional_browser_args(&args_conta(&deck, &id)),
            LogicalPosition::new(0.0, BAR),
            LogicalSize::new(10.0, 10.0),
        )
        .map_err(|e| e.to_string())?;
    deck.lives.lock().unwrap().push(label.clone());
    arrumar(&app);
    Ok(label)
}

/// Troca o canal de uma live aberta (a live saiu do ar: vai para outra no ar).
#[tauri::command]
fn trocar_live(app: AppHandle, label: String, url: String) -> Result<(), String> {
    if !label.starts_with("live-") {
        return Err("live desconhecida".into());
    }
    let destino = url_live(&url)?;
    let wv = app.get_webview(&label).ok_or("a live foi fechada")?;
    wv.navigate(destino).map_err(|e| e.to_string())
}

/// Fecha uma live aberta.
#[tauri::command]
fn fechar_live(app: AppHandle, label: String) -> Result<(), String> {
    if !label.starts_with("live-") {
        return Err("live desconhecida".into());
    }
    app.state::<Deck>().lives.lock().unwrap().retain(|l| l != &label);
    if let Some(wv) = app.get_webview(&label) {
        let _ = wv.close();
    }
    arrumar(&app);
    Ok(())
}

#[tauri::command]
fn recarregar(app: AppHandle, id: Uuid) {
    if let Some(wv) = app.get_webview(&rotulo(&id)) {
        let _ = wv.navigate(GAME_URL.parse().unwrap());
    }
}

// ───────────── Atualização ─────────────
// A versão do Deck é a mesma do AutoHunt embutido; cada release do GitHub (tag vX.Y.Z) pode trazer o
// instalador do Deck (`..._x64-setup.exe`). Só baixa desse repositório, e só o instalador.
const RELEASE_API: &str = "https://api.github.com/repos/hleder-web/pokeidle-autohunt/releases/latest";
const DOWNLOAD_PREFIXO: &str = "https://github.com/hleder-web/pokeidle-autohunt/releases/download/";

#[derive(Serialize, Clone)]
struct Atualizacao {
    atual: String,
    versao: String,
    url: String,
    pagina: String,
}

fn partes_versao(v: &str) -> Vec<u32> {
    v.trim_start_matches('v').split('.').map(|p| p.parse().unwrap_or(0)).collect()
}

fn ultima_release() -> Result<Option<Atualizacao>, String> {
    let r: serde_json::Value = ureq::get(RELEASE_API)
        .set("User-Agent", "AutoHunt-Deck")
        .set("Accept", "application/vnd.github+json")
        .timeout(std::time::Duration::from_secs(15))
        .call()
        .map_err(|e| format!("não consegui consultar o GitHub: {e}"))?
        .into_json()
        .map_err(|e| e.to_string())?;
    // Só na compilação de teste: AUTOHUNT_FINGIR_VERSAO=1.0.0 para ver o aviso de atualização.
    let atual = std::env::var("AUTOHUNT_FINGIR_VERSAO")
        .ok()
        .filter(|_| cfg!(debug_assertions))
        .unwrap_or_else(|| env!("CARGO_PKG_VERSION").to_string());
    let versao = r["tag_name"].as_str().unwrap_or("").trim_start_matches('v').to_string();
    if versao.is_empty() || partes_versao(&versao) <= partes_versao(&atual) {
        return Ok(None);
    }
    let url = r["assets"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|a| a["browser_download_url"].as_str())
        .find(|u| u.starts_with(DOWNLOAD_PREFIXO) && u.ends_with("_x64-setup.exe"));
    Ok(url.map(|u| Atualizacao {
        atual,
        versao,
        url: u.to_string(),
        pagina: r["html_url"].as_str().unwrap_or("").to_string(),
    }))
}

/// Há versão nova do Deck no GitHub (com instalador)? Responde null se não houver.
#[tauri::command]
async fn verificar_atualizacao() -> Result<Option<Atualizacao>, String> {
    tauri::async_runtime::spawn_blocking(ultima_release).await.map_err(|e| e.to_string())?
}

/// Baixa o instalador da última release, abre o instalador e fecha o Deck (para liberar os arquivos).
#[tauri::command]
async fn atualizar(app: AppHandle) -> Result<(), String> {
    let caminho = tauri::async_runtime::spawn_blocking(|| -> Result<PathBuf, String> {
        let nova = ultima_release()?.ok_or("já está na versão mais nova")?;
        let resp = ureq::get(&nova.url)
            .set("User-Agent", "AutoHunt-Deck")
            .timeout(std::time::Duration::from_secs(300))
            .call()
            .map_err(|e| format!("não consegui baixar o instalador: {e}"))?;
        let mut bytes = Vec::new();
        std::io::Read::read_to_end(&mut resp.into_reader(), &mut bytes).map_err(|e| e.to_string())?;
        if bytes.len() < 1_000_000 || !bytes.starts_with(b"MZ") {
            return Err("o arquivo baixado não parece um instalador".into());
        }
        let caminho = std::env::temp_dir().join(format!("AutoHunt-Deck-{}-setup.exe", nova.versao));
        std::fs::write(&caminho, bytes).map_err(|e| e.to_string())?;
        Ok(caminho)
    })
    .await
    .map_err(|e| e.to_string())??;
    std::process::Command::new(&caminho).spawn().map_err(|e| format!("não consegui abrir o instalador: {e}"))?;
    app.exit(0);
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![estado, adicionar, renomear, remover, focar, mudar_layout, mover, recarregar, relatorio, relatorios, acao_conta, assistir, trocar_live, fechar_live, verificar_atualizacao, atualizar, barra_cheia])
        .setup(|app| {
            let pasta = app.path().app_data_dir()?;
            let mut config: Config = std::fs::read_to_string(pasta.join("deck.json"))
                .ok()
                .and_then(|s| serde_json::from_str(&s).ok())
                .unwrap_or_default();
            // Pastas de contas removidas da última vez (agora o WebView2 já soltou os arquivos).
            for id in config.apagar.drain(..) {
                let _ = std::fs::remove_dir_all(pasta.join("contas").join(id.simple().to_string()));
            }
            if config.contas.is_empty() {
                config.contas.push(Conta { id: Uuid::new_v4(), nome: "Conta 1".into(), autohunt: true });
            }
            app.manage(Deck { config: Mutex::new(config), pasta, relatorios: Mutex::new(HashMap::new()), lives: Mutex::new(vec![]) });
            app.state::<Deck>().mudar(|_| {});

            let janela = WindowBuilder::new(app, "main")
                .title("AutoHunt Deck")
                .inner_size(1280.0, 820.0)
                .min_inner_size(640.0, 420.0)
                .build()?;
            let mut barra = WebviewBuilder::new("ui", WebviewUrl::App("index.html".into()));
            if let Ok(base) = std::env::var("AUTOHUNT_DEBUG_PORT") {
                barra = barra.additional_browser_args(&format!("--remote-debugging-port={base}"));
            }
            janela.add_child(
                barra,
                LogicalPosition::new(0.0, 0.0),
                LogicalSize::new(1280.0, BAR),
            )?;
            let handle = app.handle().clone();
            for conta in app.state::<Deck>().ler().contas {
                if let Err(e) = criar_conta(&handle, &conta) {
                    eprintln!("[deck] não abriu {}: {e}", conta.nome);
                }
            }
            arrumar(&handle);
            let h2 = handle.clone();
            janela.on_window_event(move |e| {
                if matches!(e, WindowEvent::Resized(_) | WindowEvent::ScaleFactorChanged { .. }) {
                    arrumar(&h2);
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("falha ao abrir o AutoHunt Deck");
}
