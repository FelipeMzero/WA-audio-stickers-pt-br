# Histórico de Versões (Changelog)

Todas as mudanças relevantes deste projeto são documentadas neste arquivo.

## [1.0.0] - 2026-12-01

### Localização (pt-BR)
- Tradução completa da extensão, interface, mensagens de progresso/erro, metadados do `manifest.json`, página de registro (`registro.html`), documentação e templates de issue para **Português do Brasil (pt-BR)**.

### Interface e Tipografia
- Nova interface redesenhada com visual moderno, cabeçalho fixo com emblema e selo de versão, abas segmentadas em pílula com ícones vetoriais e cartões de etapa com indicador visual de conclusão (`✓`).
- Tipografia **Outfit** (fonte variável local `woff2`, pesos 300–800, cobertura Latin + Latin-Ext) carregada 100% localmente via `FontFace` em `ArrayBuffer` — sem requisições externas e compatível com a CSP e Trusted Types do WhatsApp Web.
- Seletor de tema no cabeçalho (**Automático / Escuro / Claro**) salvo automaticamente, com atualização ao vivo da forma de onda.
- Áreas de **arrastar e soltar (drag & drop)** para vídeos, imagens, GIFs e áudios.
- Forma de onda aprimorada com barras arredondadas destacando o trecho selecionado, badges de especificações na prévia e fechamento rápido via tecla `Esc`.
- Página de registro (`registro.html`) redesenhada com fonte Outfit, busca/filtro em tempo real e contadores em pílula.

### Release e Qualidade
- Sincronização de versão (`1.0.0`) entre `extension/manifest.json` e `extension/src/logger.js`.
- Novo script de build e validação zero-dependências (`scripts/build-release.mjs`) com verificação automática de manifest, sintaxe JS, integridade de fontes WOFF2, conformidade com Trusted Types e ausência de URLs externas.
- Geração determinística do pacote `.zip`, checksum `.sha256` e `RELEASE_NOTES.md` automático.
- Workflows de GitHub Actions para CI (`.github/workflows/ci.yml`) e publicação automática de releases (`.github/workflows/release.yml`).

## [0.7.2-en] - Upstream (vish-4-1)
- Tradução para inglês, endurecimento de privacidade (remoção de sondagem automática e URLs externas) e correções de vazamento de memória.

## [0.7.2] - Projeto Original (Shirtep)
- Versão base com conversão local WebCodecs / WebP / Ogg-Opus e envio nativo no WhatsApp Web.
