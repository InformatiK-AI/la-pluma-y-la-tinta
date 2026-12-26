#!/bin/bash
# Solo FFmpeg falta en la imagen de la nube. Lo demás llega con npm ci en cada hilo.
set -uo pipefail
export DEBIAN_FRONTEND=noninteractive
if ! { apt-get update -qq && apt-get install -y -qq ffmpeg; }; then
  echo "AVISO: no se pudo instalar FFmpeg. El audio queda bloqueado."
fi
echo "Node: $(node --version)"
echo "Chrome: $(google-chrome --version 2>/dev/null || echo 'no encontrado')"
echo "FFmpeg: $(ffmpeg -version 2>/dev/null | head -1 || true)"
exit 0
