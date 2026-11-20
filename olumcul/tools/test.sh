#!/bin/bash
# Olumcul <Renk> paketlerini tablete gondermeden once calistirilacak tek komut.
#
#     bash olumcul/tools/test.sh           # butun renkler
#     bash olumcul/tools/test.sh gri       # yalniz biri
#
#   1. build     — paket uretiliyor mu, listedeki her kimlik gercek mi
#   2. sim       — kural tarif edildigi gibi mi isliyor (Minecraft olmadan)
#   3. mutasyon  — sim gercekten bir sey yakaliyor mu (motor ortak: yesil
#                  betik bozulur; gri icin tablonun baglandigi ayrica sinanir)
#
# Bunlarin GORMEDIGI: oyunun kendisi. Paket iceri aktariliyor mu, moblarin
# kutulari gercege yakin mi, olum ekrani nasil gorunuyor — emulatorde bakilir.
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

renkler="${*:-yesil gri}"
for renk in $renkler; do
  step "$renk 1/3  paket uretimi" python3 olumcul/build.py "$renk"
  step "$renk 2/3  betigi calistir" node olumcul/tools/sim.mjs "$renk"
  step "$renk 3/3  mutasyonlar" node olumcul/tools/mutations.mjs "$renk"
done

printf '\n'
if [ "$fail" -eq 0 ]; then
  printf '\033[32mhepsi gecti — paketler: olumcul/out/\033[0m\n'
else
  printf '\033[31m%d adim gecmedi — tablete gonderme\033[0m\n' "$fail"
fi
exit "$fail"
