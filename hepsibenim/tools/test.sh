#!/bin/bash
# Hepsi Benim paketini tablete gondermeden once calistirilacak tek komut.
#
#     bash hepsibenim/tools/test.sh
#
#   1. build     — paket uretiliyor mu
#   2. sim       — kural tarif edildigi gibi mi isliyor (Minecraft olmadan; sure de taklit)
#   3. mutasyon  — sim gercekten bir sey yakaliyor mu
#
# Bunlarin GORMEDIGI: oyunun kendisi. fillBlocks gercekte ne kadar suruyor,
# donen liste gercekten silinenleri mi sayiyor, kitap depoyu aciyor mu, bir
# anda kaybolan binlerce blok tablette nasil gorunuyor — emulatorde bakilir.
set -u
cd "$(dirname "$0")/../.." || exit 1
fail=0

step() {
  printf '\n\033[1m== %s\033[0m\n' "$1"
  shift
  if "$@"; then
    return 0
  fi
  fail=$((fail + 1))
  printf '\033[31m   GECMEDI\033[0m\n'
}

step "1/3  paket uretimi" python3 hepsibenim/build.py
step "2/3  betigi calistir" node hepsibenim/tools/sim.mjs
step "3/3  mutasyonlar" node hepsibenim/tools/mutations.mjs

printf '\n'
if [ "$fail" -eq 0 ]; then
  printf '\033[32mhepsi gecti — paket: hepsibenim/out/HepsiBenim.mcaddon\033[0m\n'
else
  printf '\033[31m%d adim gecmedi — tablete gonderme\033[0m\n' "$fail"
fi
exit "$fail"
