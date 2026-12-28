#!/bin/sh
# Inicia o GameFamily no Linux e no macOS.
cd "$(dirname "$0")" || exit 1

# Aberto pelo Finder, o PATH pode não incluir o Homebrew.
PATH="$PATH:/usr/local/bin:/opt/homebrew/bin"

if ! command -v node >/dev/null 2>&1; then
  echo
  echo "O GameFamily precisa do Node.js, um programa gratuito."
  echo "Instale a versão LTS em https://nodejs.org e abra este arquivo de novo."
  echo
  exit 1
fi

exec node scripts/start.mjs "$@"
