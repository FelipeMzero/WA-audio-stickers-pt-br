# Como funciona uma figurinha com som

Notas técnicas obtidas a partir de figurinhas com som reais e do código do WhatsApp Web. O WhatsApp pode alterar qualquer um desses detalhes a qualquer momento.

## 1. Dois arquivos em uma única mensagem

Uma figurinha com som consiste em **dois arquivos separados** dentro da mesma mensagem:

1. a figurinha `.webp` (estática ou animada), enviada como `sticker`;
2. um áudio Ogg/Opus (ou M4A), enviado como `audio`, da mesma forma que uma mensagem de voz.

O arquivo `.webp` **não embute o áudio**. Ele apenas carrega no EXIF a chave `"sound-sha256"`: o hash SHA-256 em base64 do áudio não criptografado. O vínculo real entre os dois arquivos fica na estrutura da mensagem.

## 2. Estrutura da mensagem (protobuf)

```
Message {
  audioStickerMessage (134): FutureProofMessage {
    message (1): Message {
      stickerMessage (26): StickerMessage {
        url, fileSha256, fileEncSha256, mediaKey, mimetype = "image/webp",
        height, width, directPath, fileLength, mediaKeyTimestamp, isAnimated, emojis, …
        audioMessage (26): AudioMessage {            // oneof "audio"
          url, directPath, mediaKey, mediaKeyTimestamp,
          fileSha256, fileEncSha256, fileLength,
          seconds, mimetype = "audio/ogg; codecs=opus"
        }
      }
    }
  }
}
```

- O WhatsApp Web monta `{stickerMessage: {…, audioMessage}}` e envolve em `audioStickerMessage` somente quando há áudio.
- O envio ocorre com `<message type="media">` e `<enc mediatype="sticker">`.
- Ao receber, o áudio é descartado se `mediaKey`, `fileSha256` ou `fileEncSha256` não tiverem 32 bytes, se faltar `directPath`/`url` ou se o `mimetype` for inválido.

## 3. O áudio

| Aspecto | Valor |
|---|---|
| Formatos aceitos | `audio/ogg; codecs=opus`, `audio/mp4`, `audio/m4a`, `audio/x-m4a` |
| Tamanho máximo | 1.000.000 bytes (o WhatsApp Web não reproduz clipes maiores) |
| Tipo de upload | `audio` (chaves "WhatsApp Audio Keys") |
| Formato padrão | Opus mono, 48 kHz, ~32 kbps |

## 4. A figurinha

- WebP animado. O EXIF contém um bloco TIFF big-endian com a tag `0x5741` ("WA") contendo um JSON com:
  - `sticker-pack-id`
  - `sticker-pack-name` (nome do pacote)
  - `sticker-pack-publisher` (autor)
  - `emojis`
  - `sound-sha256`
- O servidor do WhatsApp recusa figurinhas acima de ~1 MB (HTTP 413).
- A especificação oficial de pacotes de figurinhas exige que cada quadro dure no mínimo 8 ms.
- **Duração:** o WhatsApp não exige que áudio e animação tenham a mesma duração. Ao tocar na figurinha, o WhatsApp Web reproduz a animação e o áudio de forma independente.

## 5. Flags da conta (AB props)

O WhatsApp habilita o recurso por conta usando estas flags:

- `sound_stickers_consumption_enabled`
- `sound_stickers_creation_enabled`
- `sound_stickers_audio_playing_enabled`

Se a criação não estiver habilitada na conta, o WhatsApp Web descarta o áudio ao enviar. A extensão ativa as três flags **somente localmente no seu navegador**.

## 6. O que a extensão faz

1. **Fontes de mídia:** a imagem pode ser um vídeo (`<video>`), um GIF, WebP animado ou APNG (`ImageDecoder` de WebCodecs) ou uma imagem estática. O áudio pode vir do próprio vídeo ou de outro arquivo de áudio/vídeo.
2. **Recorte:** o editor contabiliza o tempo a partir do primeiro quadro real, compensando automaticamente vídeos cortados com timestamp deslocado.
3. **Análise (`analyze`):** captura os quadros uma única vez, gera assinaturas de 32×32 para fundir quadros repetidos e estima com precisão (~±5%) o peso de cada combinação de resolução e FPS.
4. **Criação (`create`):** decodifica o áudio via WebAudio em mono 48 kHz, codifica em Opus via WebCodecs, empacota em Ogg e gera o WebP animado ajustando a qualidade automaticamente para ficar abaixo de 1 MB.
5. **Envio:** utiliza os módulos internos do WhatsApp Web para subir o áudio (`encryptAndUpload`), enviar a figurinha (`MediaPrep.sendToChat` com `stickerAudio`) e, opcionalmente, abrir o modal nativo **Encaminhar**.
