#!/bin/bash
# Error 404 paketini tablete gondermeden once calistirilacak tek komut.
#
#     bash error404/tools/test.sh
#
#   1. build     — paket uretiliyor mu
#   2. sim       — kurallar tarif edildigi gibi mi isliyor (Minecraft olmadan)
#   3. mutasyon  — sim gercekten bir sey yakaliyor mu
#
# Bunlarin GORMEDIGI: oyunun kendisi. Yazilar ve sesler gercekten geliyor mu,
# setType("minecraft:end_portal") cesmeyi acip oyuncuyu eve gonderiyor mu,
# oyun kaldirilan ejderhanin yerine yenisini doguruyor mu, Warden'in
# gomulmeye basladigi olay gercekten bu adla geliyor mu — emulatorde bakilir.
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

step "1/3  paket uretimi" python3 error404/build.py
step "2/3  betigi calistir" node error404/tools/sim.mjs
step "3/3  mutasyonlar" node error404/tools/mutations.mjs

printf '\n'
if [ "$fail" -eq 0 ]; then
  printf '\033[32mhepsi gecti — paket: error404/out/Error404.mcaddon\033[0m\n'
else
  printf '\033[31m%d adim gecmedi — tablete gonderme\033[0m\n' "$fail"
fi
exit "$fail"
