# Figurinhas com Áudio (pt-BR)

Extensão para navegadores Chromium (**Google Chrome**, **Microsoft Edge**, **Brave**, **Opera**) que converte vídeos, imagens ou GIFs em **figurinhas com som para o WhatsApp** e envia diretamente pelo WhatsApp Web — com processamento **100% local no seu navegador**.

**[Baixar última versão (`Figurinhas-com-Audio-v1.2.0-pt-BR.zip`)](https://github.com/FelipeMzero/WA-audio-stickers-pt-br/releases/latest/download/Figurinhas-com-Audio-v1.2.0-pt-BR.zip)** · **[Ver todos os Releases](https://github.com/FelipeMzero/WA-audio-stickers-pt-br/releases)**

> **Créditos e atribuição**
> Baseado em **[vish-4-1/WA-audio-stickers-en](https://github.com/vish-4-1/WA-audio-stickers-en)** e no projeto original **[Shirtep/WA-audio-stickers](https://github.com/Shirtep/WA-audio-stickers)** (v0.7.2) de **Shirtep**, sob a licença [PolyForm Noncommercial 1.0.0](LICENSE.md). Toda a arquitetura de conversão de mídia (WebCodecs, WebP animado e Ogg/Opus) e integração com o WhatsApp Web pertence aos autores originais.

---

## Como instalar e aplicar a extensão no navegador

Como esta é uma extensão não oficial (fora da Chrome Web Store), a instalação é feita manualmente em menos de 1 minuto no **Modo do desenvolvedor**.

### Passo a passo (Windows, macOS e Linux)

1. **Baixe o pacote da extensão:**
   Clique em **[`Figurinhas-com-Audio-v1.2.0-pt-BR.zip`](https://github.com/FelipeMzero/WA-audio-stickers-pt-br/releases/latest/download/Figurinhas-com-Audio-v1.2.0-pt-BR.zip)** na página de [Releases](https://github.com/FelipeMzero/WA-audio-stickers-pt-br/releases).
2. **Extraia o arquivo ZIP para uma pasta permanente:**
   Descompacte o conteúdo em um local fixo (por exemplo, `Documentos\Figurinhas-com-Audio`).
   > [!IMPORTANT]
   > **Não apague nem mova essa pasta depois de instalar.** O navegador carrega os arquivos da extensão diretamente dela. Se você apagar a pasta, a extensão deixará de funcionar.
3. **Abra a página de extensões do seu navegador:**
   Digite na barra de endereços conforme o navegador que você usa:
   - **Google Chrome:** `chrome://extensions`
   - **Microsoft Edge:** `edge://extensions`
   - **Brave:** `brave://extensions`
   - **Opera:** `opera://extensions`
4. **Ative o Modo do desenvolvedor:**
   Marque a chave **Modo do desenvolvedor** (geralmente no canto superior direito ou no menu lateral esquerdo no Edge).
5. **Carregue a extensão:**
   Clique no botão **Carregar sem compactação** (*Load unpacked*) e selecione a **pasta extraída** (a pasta que contém o arquivo `manifest.json`).
   *(Se você clonou este repositório com `git clone`, selecione a subpasta `extension/`.)*
6. **Fixe o ícone na barra do navegador (recomendado):**
   Clique no ícone de quebra-cabeça (🧩 **Extensões**) ao lado da barra de endereços e clique no ícone de alfinete (📌) ao lado de **Figurinhas com Áudio** para deixá-la sempre visível.
7. **Recarregue o WhatsApp Web:**
   Abra ou pressione `F5` em [https://web.whatsapp.com](https://web.whatsapp.com). Pronto! A extensão já está aplicada.

### Como atualizar para uma versão mais nova

1. Baixe e extraia o novo `.zip` substituindo os arquivos dentro da mesma pasta (ou em uma nova pasta).
2. Abra `chrome://extensions`, localize **Figurinhas com Áudio** e clique no botão de **recarregar (↻)**.
3. Recarregue a aba do WhatsApp Web (`F5`).

---

## Como usar a extensão

1. Acesse **[https://web.whatsapp.com](https://web.whatsapp.com)** com sua conta conectada.
2. Clique no ícone **Figurinhas com Áudio** na barra de extensões do navegador — o painel abrirá por cima do WhatsApp Web.
   - No topo do painel você pode alternar o tema (**Automático / Claro / Escuro**), **minimizar (`−`) para segundo plano** ou fechar rapidamente pressionando **`Esc`**.
   - **Processamento em segundo plano:** enquanto calcula opções ou cria uma figurinha, clique em **Minimizar** (ou pressione `Esc` / clique fora do painel) para transformar o painel em um **ícone flutuante arrastável** com anel de progresso ao vivo e continuar usando o WhatsApp normalmente. Quando terminar, o ícone avisa **Figurinha pronta!** — basta clicar para restaurar e enviar.
3. Escolha uma das **3 abas** conforme o tipo de figurinha que deseja criar:

---

### Modo 1 — Vídeo (com o próprio som)

Ideal para transformar um trecho de vídeo (MP4, MOV, WebM, MKV) em figurinha animada com o áudio original sincronizado.

1. **Etapa 1 — Vídeo:** clique em **Escolher vídeo…** ou **arraste e solte** o arquivo diretamente na área pontilhada.
2. **Etapa 2 — Recortar trecho:**
   - Arraste as **alças verdes** na linha do tempo para definir o início e o fim do trecho (o vídeo mostra o quadro exato enquanto você arrasta).
   - Use **`−` / `+`** para ajustar quadro a quadro, digite os segundos exatos ou clique em **`⤓ usar cursor`**.
   - Teste o corte usando **`▶ Trecho`**, **`▶ Do cursor`** ou **`▶ Final`**.
3. **Etapa 3 — Formato e qualidade:**
   - Escolha o **Enquadramento**:
     - **Ajustar (bordas transparentes):** mantém o vídeo inteiro sem cortar as laterais.
     - **Recortar (preencher quadro):** preenche todo o quadrado da figurinha (`1:1`).
   - Clique em **Calcular opções**. A extensão analisa o trecho e exibe uma tabela de **resolução (`px`) × fluidez (`fps`)** com o peso estimado em KB:
     - **Verde:** cabe com folga abaixo de 1 MB.
     - **Amarelo:** cabe abaixo de 1 MB com compressão extra.
     - **`✕`:** ultrapassa 1 MB (o WhatsApp recusa) — escolha menos `fps`, menor resolução ou encurte o trecho.
     - **`★`:** combinação recomendada automaticamente.
4. **Etapa 4 — Criar e enviar:**
   - *(Opcional)* Preencha **Nome do pacote** e **Autor** (ficam salvos automaticamente para as próximas figurinhas).
   - Clique em **Criar figurinha**.
   - Confira a prévia clicando em **`▶ Testar juntos`**.
   - Escolha o destino e clique em **Enviar figurinha** (ou baixe os arquivos `.webp` e `.ogg`).

---

### Modo 2 — Imagem + áudio

Ideal para colocar um áudio engraçado, efeito sonoro ou trecho de música em uma foto, meme ou desenho (JPG, PNG, WebP).

1. **Etapa 1 — Imagem:** escolha ou arraste a imagem desejada.
2. **Etapa 2 — Áudio:** escolha ou arraste um arquivo de áudio (`MP3`, `M4A`, `OGG`, `WAV`, `FLAC`…) **ou até mesmo um vídeo** (a extensão extrai apenas o som dele) e recorte o trecho na forma de onda.
3. **Etapa 3 — Formato e qualidade:** escolha entre **Ajustar** ou **Recortar**.
4. **Etapa 4 — Criar e enviar:** clique em **Criar figurinha**, confira a prévia e envie.

---

### Modo 3 — Vídeo ou GIF + áudio

Ideal para combinar a animação de um GIF (ou de um vídeo sem usar o som original) com outro áudio qualquer.

1. **Etapa 1 — Animação:** escolha ou arraste um vídeo (o som dele será ignorado) ou um GIF/WebP/APNG animado.
2. **Etapa 2 — Áudio:** escolha ou arraste o áudio e recorte o trecho desejado.
3. **Etapa 3 — Formato e qualidade:**
   - Se a animação e o áudio tiverem durações diferentes, escolha como combinar:
     - **Manter cada um com sua própria duração** *(padrão — alterar o áudio não exige recalcular a matriz)*;
     - **Repetir animação em loop até o áudio terminar**;
     - **Congelar último quadro até o áudio terminar**.
   - Clique em **`▶ Testar juntos`** para conferir a sincronia, depois em **Calcular opções** e selecione a qualidade.
4. **Etapa 4 — Criar e enviar:** crie, revise e envie.

---

### Opções de envio disponíveis

Antes de clicar em **Enviar figurinha**, você pode escolher entre três comportamentos no seletor de destino:

| Opção | O que faz |
|---|---|
| **Enviar na conversa aberta** | Envia a figurinha diretamente para o chat que está aberto no WhatsApp Web. |
| **Enviar na conversa aberta e abrir Encaminhar** | Envia no chat aberto e logo abre a janela nativa de **Encaminhar** do WhatsApp para mandar a outros contatos/grupos. |
| **Salvar na conversa própria (Você) e abrir Encaminhar** | Salva primeiro na sua conversa consigo mesmo (**Você**) e abre o menu **Encaminhar** — ótimo para guardar a figurinha nos seus favoritos antes de compartilhar. |

> [!TIP]
> **Áudio fora de sincronia em algum celular?** Abra **Opções avançadas** na Etapa 3 e ajuste **Compensação de sincronia (ms)** (por padrão `0`). Valores positivos fazem a imagem aguardar alguns milissegundos antes de começar, compensando atrasos de reprodução de áudio em alguns aparelhos.

---

## Principais recursos

- **3 modos de criação:** Vídeo com som, Imagem + áudio e Vídeo/GIF + outro áudio.
- **Interface moderna em pt-BR com fonte Outfit:** tipografia **Outfit** embutida localmente (`woff2`, sem acesso à internet), suporte a **arrastar e soltar (drag & drop)**, seletor de tema (**Automático / Claro / Escuro**) e linha do tempo quadro a quadro.
- **Privacidade em primeiro lugar:** zero servidores externos, zero telemetria e zero URLs fora de `https://web.whatsapp.com/*`. Todo o processamento acontece localmente na sua máquina.
- **Processamento em segundo plano (ícone minimizado):** minimize o painel a qualquer momento para continuar conversando no WhatsApp enquanto a figurinha é processada, com anel circular de progresso em tempo real e posição arrastável salva.
- **Otimizado para vídeos pesados e longos (2+ min):** extração parcial de áudio por *byte-range* em arquivos MP4/MOV (via WebCodecs `AudioDecoder`, sem carregar o vídeo inteiro na RAM), captura sequencial acelerada (`2x–4x`), codificação WebP em lotes paralelos e opções de `1–4 fps` para trechos longos.
- **Dentro dos limites do WhatsApp:** matriz inteligente de resolução × FPS estimando o peso final para garantir figurinhas abaixo de 1 MB.

---

## Como gerar um novo Release

O projeto conta com um empacotador automatizado sem dependências externas ([scripts/build-release.mjs](scripts/build-release.mjs)):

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

- **Navegadores suportados:** Chrome, Edge, Brave, Opera e outros navegadores baseados em Chromium atualizados (com suporte a WebCodecs e OffscreenCanvas). **Firefox não é suportado.**
- **O painel não abre ao clicar no ícone:** recarregue a aba do WhatsApp Web (`F5`) — a extensão recarrega automaticamente abas abertas antes da instalação.
- **Quem recebeu viu aviso de mensagem incompatível:** a pessoa precisa atualizar o aplicativo do WhatsApp para uma versão recente com suporte a figurinhas com som.
- **Erro ao enviar figurinha:** verifique se a conversa aberta permite envio de mensagens (não é um canal ou grupo somente administradores) e se sua conexão está ativa.
- **Diagnóstico:** no rodapé do painel, abra **Ferramentas de diagnóstico e log** para inspecionar eventos ou exportar o arquivo `.json` (números de telefone são mascarados automaticamente).
- **Mais detalhes técnicos:** veja [docs/como-funciona.md](docs/como-funciona.md) e [CHANGELOG.md](CHANGELOG.md).

---

## Licença

Uso estritamente não comercial sob a licença **PolyForm Noncommercial 1.0.0** — veja [LICENSE.md](LICENSE.md).
