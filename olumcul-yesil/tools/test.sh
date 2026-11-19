#!/bin/bash
# Olumcul Yesil'i tablete gondermeden once calistirilacak tek komut.
#
#     bash olumcul-yesil/tools/test.sh
#
#   1. build     — paket uretiliyor mu, YESIL'deki her kimlik gercek bir blok mu
#   2. sim       — kural tarif edildigi gibi mi isliyor (Minecraft olmadan)
#   3. mutasyon  — sim gercekten bir sey yakaliyor mu
#
# Bunlarin GORMEDIGI: oyunun kendisi. Paket iceri aktariliyor mu, bataklik
# biyomunun kimligi beklenen mi, olum ekrani nasil gorunuyor — emulatorde bakilir.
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

step "1/3  paket uretimi" python3 olumcul-yesil/build.py
step "2/3  betigi calistir" node olumcul-yesil/tools/sim.mjs
step "3/3  mutasyonlar" node olumcul-yesil/tools/mutations.mjs

printf '\n'
if [ "$fail" -eq 0 ]; then
  printf '\033[32mhepsi gecti — paket: olumcul-yesil/out/OlumculYesil.mcaddon\033[0m\n'
else
  printf '\033[31m%d adim gecmedi — tablete gonderme\033[0m\n' "$fail"
fi
exit "$fail"
