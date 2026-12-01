# Histórico de Versões (Changelog)

Todas as mudanças relevantes deste projeto são documentadas neste arquivo.

## [1.2.0] - 2026-12-01

### Processamento em Segundo Plano e Ícone Minimizado
- **Ícone flutuante minimizado (`.mini-pill`):** minimize o painel a qualquer momento — inclusive durante o cálculo de opções, criação ou envio da figurinha — para continuar usando o WhatsApp Web normalmente sem nenhum bloqueio na tela.
- **Progresso ao vivo em anel SVG:** o ícone minimizado mostra em tempo real o anel circular de progresso, porcentagem, etapa atual e pulsa em verde quando a figurinha fica pronta (ou exibe alerta em caso de erro).
- **Arrastável com posição salva:** arraste o ícone flutuante para qualquer canto da tela (a posição fica salva automaticamente no navegador).
- **Atalhos intuitivos:** botão **Minimizar (`−`)** no cabeçalho, botão **Minimizar** inline durante o processamento, clique fora do painel / tecla `Esc` minimizam automaticamente quando uma tarefa está em andamento, e o botão `×` no ícone cancela o processamento (ou dispensa o ícone quando ocioso).
- **Fluxo inteligente ao enviar:** se estiver minimizado ao concluir o envio, exibe brevemente `✓ Figurinha enviada!` e se oculta automaticamente.

## [1.1.0] - 2026-12-01

### Desempenho para Vídeos Pesados e Longos (2+ min)
- **Extração parcial de áudio em MP4/MOV/M4A (zero-copy via `file.slice()` + WebCodecs `AudioDecoder`):** lê apenas o índice `moov` e os bytes exatos do trecho recortado, eliminando o carregamento do arquivo de vídeo inteiro na RAM (mesmo em arquivos de centenas de MB).
- **Leitura leve de forma de onda (`probeAudioMp4Partial`):** vídeos MP4/MOV acima de 40 MB usados na seção de Áudio geram a forma de onda por amostragem parcial de blocos sem sobrecarregar a memória.
- **Abertura instantânea de vídeos (`loadVideo` + cache de metadados):** usa `preload="metadata"`, elimina a espera fixa de 5 s por `canplaythrough` e evita *seeks* repetidos ao final em arquivos com duração válida.
- **Captura sequencial acelerada (`2x–4x`):** trechos longos (> 12 s ou > 200 quadros) usam reprodução sequencial acelerada em vez de centenas de *seeks* por keyframe, mantendo o método quadro a quadro como respaldo automático.
- **FPS adaptativo e suporte a 1–4 fps para trechos longos:** `captureFpsFor()` se adapta até 3 fps em trechos de 2+ minutos, liberando opções de `1, 2, 3, 4 fps` na tabela para que trechos longos consigam caber no limite de 1 MB do WhatsApp.
- **Poda antecipada na análise (`analyze`) e codificação WebP em lotes paralelos:** pula resoluções que já ultrapassam 1 MB na qualidade mínima, amostra 16 quadros distintos e codifica quadros WebP em lotes de 4 `OffscreenCanvas` com liberação cooperativa da thread principal.
- **Limpeza de cache de áudio (`releaseAudioCache`):** libera buffers antigos da memória automaticamente ao trocar de arquivo.

### Melhorias na Interface
- **Atalhos rápidos de recorte** (`5 s`, `10 s`, `30 s`, `Tudo`) na linha do tempo para ajustar a duração com um clique em vídeos longos.
- **Tabela de resolução × FPS mais enxuta:** oculta linhas/colunas totalmente fora de alcance e exibe `1–4 fps` automaticamente em trechos longos.
- **Avisos inteligentes na UI:** informa quando um vídeo grande/longo está usando leitura parcial e orienta sobre o limite de 1 MB em trechos animados acima de 45 s (sugerindo **Imagem + áudio** para áudios de 2+ minutos).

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
