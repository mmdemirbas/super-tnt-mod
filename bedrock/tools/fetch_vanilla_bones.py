#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Morph'larin kullandigi VANILLA geometrilerin kemik tablosunu uretir.

    python3 bedrock/tools/fetch_vanilla_bones.py                 # GitHub'dan indirir
    python3 bedrock/tools/fetch_vanilla_bones.py --from <klon>   # yerel bedrock-samples klonu

Cikti: bedrock/vanilla_bones.json — geometri kimligi -> kemik listesi
[ad, ebeveyn, pivot, kup kutusu boyu]. Yalniz MORPHS'un andigi vanilla
geometriler yazilir; paketin kendi modelleri (bedrock/custom/*.geo.json)
build.py tarafindan dogrudan okunur.

NEDEN. Donusmus oyuncuyu oyuncunun kendi client entity'si cizer; mob'un
yuruyus animasyonlari ve onlari besleyen degiskenler (warden'in
variable.left_leg_x_rot'u gibi) oyuncuda yoktur. Oyuncunun yuruyus
animasyonu yalniz rightArm/leftArm/rightLeg/leftLeg adli kemikleri oynatir;
baska adli uzuvlar (leg0, right_arm, LegFL...) donusunce kaskati kalirdi.
build.py bu tablodan her morph icin bir yuruyus animasyonu uretir; bacaklarin
hangi yanda ve onde mi arkada mi oldugunu pivotlarindan okur. Kemik adlari ve
pivotlar Mojang'in yayinladigi models/entity dosyalarindan gelir, elle
yazilmaz. Vanilla bir mob morph'u eklenince bu betik yeniden calistirilir.
"""
from __future__ import annotations

import argparse
import contextlib
import io
import json
import os
import re
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

REPO = "https://api.github.com/repos/Mojang/bedrock-samples/git/trees/main?recursive=1"
RAW = "https://raw.githubusercontent.com/Mojang/bedrock-samples/main/"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "vanilla_bones.json")
MODELS = "resource_pack/models/entity/"


def parse(text: str) -> dict:
    """Vanilla json'lari // yorumu ve sondaki virgulu icerir (kati JSON degil)."""
    text = re.sub(r"(?m)^\s*//.*$", "", text)
    return json.loads(re.sub(r",(\s*[}\]])", r"\1", text))


def read_models(src: str | None) -> list[dict]:
    if src:
        d = os.path.join(src, MODELS)
        return [parse(open(os.path.join(d, f), encoding="utf-8").read())
                for f in sorted(os.listdir(d)) if f.endswith(".json")]
    tree = json.load(urllib.request.urlopen(REPO, timeout=60))["tree"]
    paths = [t["path"] for t in tree if t["path"].startswith(MODELS) and t["path"].endswith(".json")]

    def get(path: str) -> dict:
        return parse(urllib.request.urlopen(RAW + path, timeout=60).read().decode("utf-8", "replace"))

    with ThreadPoolExecutor(8) as ex:
        return list(ex.map(get, paths))


def collect(models: list[dict]) -> tuple[dict, dict]:
    """kimlik -> ham kemik listesi; kimlik -> ebeveyn geometri (eski bicimde
    "geometry.cocuk:geometry.ebeveyn" kalitimi)."""
    geos, parents = {}, {}
    for d in models:
        if "minecraft:geometry" in d:
            for g in d["minecraft:geometry"]:
                geos[g["description"]["identifier"]] = g.get("bones", [])
            continue
        for k, v in d.items():
            if not k.startswith("geometry."):
                continue
            ident, _, parent = k.partition(":")
            geos[ident] = v.get("bones", [])
            if parent:
                parents[ident] = parent
    return geos, parents


def bones_of(ident: str, geos: dict, parents: dict) -> list[dict]:
    own = geos[ident]
    if ident not in parents:
        return own
    merged = {b["name"]: b for b in bones_of(parents[ident], geos, parents)}
    for b in own:  # cocuk ayni adli kemigi ezer
        merged[b["name"]] = {**merged.get(b["name"], {}), **b}
    return list(merged.values())


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--from", dest="src", help="yerel Mojang/bedrock-samples klonu")
    args = ap.parse_args()
    sys.path.insert(0, os.path.join(HERE, ".."))
    with contextlib.redirect_stdout(io.StringIO()):
        import build  # noqa: E402  (MORPHS tablosu)
    wanted = sorted({m["geo"] for m in build.MORPHS if "blocks" not in m and not m.get("ns")})
    geos, parents = collect(read_models(args.src))
    missing = [g for g in wanted if g not in geos]
    if missing:
        print("bedrock-samples'ta yok:", ", ".join(missing), file=sys.stderr)
        return 1
    out = {g: [[b["name"], b.get("parent"), b.get("pivot", [0, 0, 0]), build.bone_box(b)]
               for b in bones_of(g, geos, parents)] for g in wanted}
    # Geometri basina tek satir: yeni bir mob eklenince fark tek satir olur.
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("{\n" + ",\n".join(f"{json.dumps(g)}: {json.dumps(out[g], ensure_ascii=False)}"
                                    for g in sorted(out)) + "\n}\n")
    print(f"{len(out)} geometri -> {os.path.relpath(OUT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
