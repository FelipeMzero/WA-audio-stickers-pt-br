// Inicialização: aguarda o WhatsApp Web terminar de carregar e monta o painel da extensão.
(() => {
  const WAAS = window.WAAS;
  if (!WAAS || WAAS._started) return;
  WAAS._started = true;

  async function waitForWA(maxMs = 180000) {
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      try {
        if (WAAS.wa.hasLoader()) {
          const CC = WAAS.wa.ns("WAWebChatCollection");
          if (CC && CC.ChatCollection) return Date.now() - t0;
        }
      } catch (e) { /* ainda carregando */ }
      await new Promise((r) => setTimeout(r, 1000));
    }
    throw new Error("O WhatsApp Web não terminou de carregar em 3 minutos (sessão desconectada ou código alterado?)");
  }

  (async () => {
    try {
      WAAS.mountUI(); // o painel fica disponível mesmo se o WA ainda estiver carregando
    } catch (e) {
      WAAS.error("ui:error-montaje", e);
    }
    try {
      const ms = await waitForWA();
      WAAS.info("wa:listo", { ms });
      // As opções (AB props) da conta chegam alguns segundos após o carregamento da interface.
      await new Promise((r) => setTimeout(r, 8000));
      // await WAAS.wa.diagnose(); // Sondagem automática inicial desativada por privacidade
    } catch (e) {
      WAAS.error("wa:no-listo", e);
    }
  })();
})();
