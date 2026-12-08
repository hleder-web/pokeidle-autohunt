// Cada comando do app vira uma permissão (allow-<comando>): a barra do deck recebe todas, e as páginas
// do jogo só a de mandar o próprio resumo (capabilities/contas.json).
const COMANDOS: &[&str] = &[
    "estado", "adicionar", "renomear", "remover", "focar", "mudar_layout", "mover", "recarregar", "relatorio", "relatorios",
    "acao_conta", "assistir", "trocar_live", "fechar_live", "verificar_atualizacao", "atualizar", "barra_cheia",
];

fn main() {
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(COMANDOS)))
        .expect("falha no build do tauri");
}
