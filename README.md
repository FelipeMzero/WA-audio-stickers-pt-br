# Figurinhas com Áudio (pt-BR)

Extensão para navegadores Chromium (**Google Chrome**, **Microsoft Edge**, **Brave**) que converte vídeos, imagens ou GIFs em **figurinhas com som para o WhatsApp** e envia diretamente pelo WhatsApp Web — com processamento **100% local no seu navegador**.

**[Baixar última versão (`Figurinhas-com-Audio-v1.0.0-pt-BR.zip`)](https://github.com/FelipeMzero/WA-audio-stickers-pt-br/releases/latest/download/Figurinhas-com-Audio-v1.0.0-pt-BR.zip)** · **[Ver todos os Releases](https://github.com/FelipeMzero/WA-audio-stickers-pt-br/releases)**

> **Créditos e atribuição**
> Baseado em **[vish-4-1/WA-audio-stickers-en](https://github.com/vish-4-1/WA-audio-stickers-en)** e no projeto original **[Shirtep/WA-audio-stickers](https://github.com/Shirtep/WA-audio-stickers)** (v0.7.2) de **Shirtep**, sob a licença [PolyForm Noncommercial 1.0.0](LICENSE.md). Toda a arquitetura de conversão de mídia (WebCodecs, WebP animado e Ogg/Opus) e integração com o WhatsApp Web pertence aos autores originais.

---

## Principais recursos

- **3 modos de criação:**
  1. **Vídeo:** recorte qualquer vídeo mantendo imagem e áudio sincronizados.
  2. **Imagem + áudio:** transforme fotos, desenhos ou memes (JPG, PNG, WebP) em figurinhas com qualquer trilha de áudio.
  3. **Vídeo ou GIF + áudio:** combine uma animação (vídeo sem som ou GIF) com outro arquivo de som, com opção de loop, congelamento ou durações independentes.
- **Interface moderna em pt-BR com fonte Outfit:** tipografia **Outfit** embutida localmente (`woff2`, sem acesso à internet), suporte a **arrastar e soltar (drag & drop)**, seletor de tema (**Automático / Escuro / Claro**), linha do tempo com ajuste fino quadro a quadro e prévia sincronizada antes do envio.
- **Privacidade em primeiro lugar:** zero servidores externos, zero telemetria e zero URLs fora de `https://web.whatsapp.com/*`. Todo o processamento acontece localmente na sua máquina.
- **Dentro dos limites do WhatsApp:** matriz inteligente de resolução × FPS estimando o peso final para garantir figurinhas abaixo de 1 MB.

---

## Instalação

### Opção 1 — Pacote pronto (Release `.zip`)

1. Baixe o arquivo **`Figurinhas-com-Audio-v1.0.0-pt-BR.zip`** na página de **Releases** (ou gere localmente com `node scripts/build-release.mjs`) e extraia para uma pasta permanente.
2. Abra `chrome://extensions` (ou `edge://extensions` / `brave://extensions`) e ative o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e selecione a pasta extraída (que contém o arquivo `manifest.json`).
4. Abra ou recarregue o [WhatsApp Web](https://web.whatsapp.com) e clique no ícone **Figurinhas com Áudio** na barra de extensões.

### Opção 2 — A partir deste repositório

1. Clone o repositório e abra `chrome://extensions`.
2. Ative o **Modo do desenvolvedor**, clique em **Carregar sem compactação** e selecione a subpasta **`extension/`**.

---

## Como gerar um novo Release

O projeto conta com um empacotador automatizado sem dependências externas (`scripts/build-release.mjs`):

```bash
# Apenas validar (manifest, versão, sintaxe JS, fontes WOFF2, Trusted Types e privacidade)
node scripts/build-release.mjs --check

# Validar e gerar o pacote completo em dist/
node scripts/build-release.mjs
```

Arquivos gerados em `dist/`:
- `Figurinhas-com-Audio-v<versão>-pt-BR.zip` — pacote pronto para instalação e publicação no GitHub Releases.
- `Figurinhas-com-Audio-v<versão>-pt-BR.zip.sha256` — hash SHA-256 para verificação de integridade.
- `RELEASE_NOTES.md` — notas da versão prontas com instruções de instalação e checksum.

Ao enviar uma tag Git no formato `vX.Y.Z` (ex.: `git tag v1.0.0 && git push origin v1.0.0`), o workflow `.github/workflows/release.yml` valida, empacota e publica o GitHub Release automaticamente.

---

## Compatibilidade e solução de problemas

- **Navegadores suportados:** Chrome, Edge, Brave e outros navegadores baseados em Chromium atualizados (com suporte a WebCodecs e OffscreenCanvas). **Firefox não é suportado.**
- **Quem recebeu viu aviso de mensagem incompatível:** a pessoa precisa atualizar o aplicativo do WhatsApp para uma versão recente com suporte a figurinhas com som.
- **Mais detalhes técnicos:** veja [docs/como-funciona.md](docs/como-funciona.md) e [CHANGELOG.md](CHANGELOG.md).

---

## Licença

Uso estritamente não comercial sob a licença **PolyForm Noncommercial 1.0.0** — veja [LICENSE.md](LICENSE.md).
