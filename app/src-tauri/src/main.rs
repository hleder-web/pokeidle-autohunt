//! AutoHunt Deck: até 4 contas do PokeIdle numa janela só, cada uma com o próprio login e o AutoHunt.
//!
//! A janela tem uma barra (a webview "ui", páginas de `app/ui`) e, abaixo dela, uma webview por conta
//! ("acc-<id>"). Cada conta tem a própria pasta de dados do WebView2: cookies, login e localStorage não se
//! misturam. O AutoHunt entra como script de início de documento, igual ao content script da extensão.
//! A ideia de isolar contas e os argumentos do WebView2 vêm do PokeIdle Deck (MIT, © Darlan H.).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use std::{
    path::PathBuf,
    sync::{
        atomic::{AtomicU32, Ordering},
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
/// Página escondida ou coberta não desacelera, e vídeo toca sem clique (os mesmos do PokeIdle Deck).
/// Todas as páginas de uma mesma pasta de dados precisam dos mesmos argumentos.
const BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection \
    --disable-background-timer-throttling --disable-backgrounding-occluded-windows \
    --disable-renderer-backgrounding --autoplay-policy=no-user-gesture-required";
/// O mesmo arquivo do userscript e da extensão.
const AUTOHUNT_JS: &str = include_str!("../../../pokeidle-auto-hunt.user.js");

static POPUPS: AtomicU32 = AtomicU32::new(0);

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
         const __ahRodar = () => {{ window.__AUTOHUNT_EXTENSAO = true;\n{AUTOHUNT_JS}\n}};\n\
         if (document.documentElement) __ahRodar();\n\
         else {{ const o = new MutationObserver(() => {{ if (document.documentElement) {{ o.disconnect(); __ahRodar(); }} }}); o.observe(document, {{ childList: true }}); }}\n\
         }}"
    )
}

fn criar_conta(app: &AppHandle, conta: &Conta) -> tauri::Result<Webview> {
    let deck = app.state::<Deck>();
    let janela = app.get_window("main").expect("janela principal");
    let id = conta.id;
    // Com AUTOHUNT_DEBUG_PORT=9300, a 1ª conta abre o DevTools remoto na 9301, a 2ª na 9302…
    let indice = deck.ler().contas.iter().position(|a| a.id == id).unwrap_or(0);
    let args = match std::env::var("AUTOHUNT_DEBUG_PORT").ok().and_then(|p| p.parse::<u16>().ok()) {
        Some(base) => format!("{BROWSER_ARGS} --remote-debugging-port={}", base + 1 + indice as u16),
        None => BROWSER_ARGS.to_owned(),
    };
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
    if let Some(ui) = app.get_webview("ui") {
        let _ = ui.set_position(LogicalPosition::new(0.0, 0.0));
        let _ = ui.set_size(LogicalSize::new(tam.width, BAR));
    }
    let c = app.state::<Deck>().ler();
    let foco = c.foco.filter(|f| c.contas.iter().any(|a| &a.id == f)).or(c.contas.first().map(|a| a.id));
    let vistas: Vec<Uuid> = if c.layout == "uma" { foco.into_iter().collect() } else { c.contas.iter().map(|a| a.id).collect() };
    let rets = grade(vistas.len(), 0.0, BAR, tam.width, (tam.height - BAR).max(50.0));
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

#[tauri::command]
fn adicionar(app: AppHandle, nome: Option<String>) -> Result<Config, String> {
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
    let c = app.state::<Deck>().mudar(|c| c.layout = if layout == "uma" { "uma".into() } else { "grade".into() });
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

#[tauri::command]
fn recarregar(app: AppHandle, id: Uuid) {
    if let Some(wv) = app.get_webview(&rotulo(&id)) {
        let _ = wv.navigate(GAME_URL.parse().unwrap());
    }
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![estado, adicionar, renomear, remover, focar, mudar_layout, mover, recarregar])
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
            app.manage(Deck { config: Mutex::new(config), pasta });
            app.state::<Deck>().mudar(|_| {});

            let janela = WindowBuilder::new(app, "main")
                .title("AutoHunt Deck")
                .inner_size(1280.0, 820.0)
                .min_inner_size(640.0, 420.0)
                .build()?;
            janela.add_child(
                WebviewBuilder::new("ui", WebviewUrl::App("index.html".into())),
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
