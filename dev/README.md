# Ferramentas de desenvolvimento

Páginas para testar a extensão fora do WhatsApp Web. Sirva a raiz do repositório com um servidor HTTP local:

```sh
python -m http.server 8765
```

- `http://127.0.0.1:8765/dev/harness.html`: expõe `testConvert(url, opcoes)` e `testEstimate(url, opcoes)` para converter vídeos locais e comparar o tamanho estimado com o tamanho real.
- `http://127.0.0.1:8765/dev/ui-test.html`: monta o painel da extensão com `Trusted Types` obrigatório (mesma política do WhatsApp Web) e botão para abrir o painel imediatamente.
- `calibracion/calibracion_desfase.mp4`: contador de milissegundos com bipe a cada "0", útil para medir o atraso entre áudio e imagem de uma figurinha no celular (gerado com `generar_calibracion.py`).
