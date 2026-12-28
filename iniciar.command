#!/bin/sh
# Duplo clique no macOS. Mantém a janela aberta quando há erro.
sh "$(dirname "$0")/iniciar.sh" "$@"
code=$?
if [ "$code" -ne 0 ]; then
  printf '\nPressione Enter para fechar.'
  read -r _
fi
exit "$code"
