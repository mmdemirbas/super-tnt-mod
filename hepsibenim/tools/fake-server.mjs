// @minecraft/server 2.3.0 ve @minecraft/server-ui 2.0.0'in bu paketin
// kullandigi kadarinin taklidi.
//
// Yalniz gercek API'de VAR olan uyeler burada: betik olmayan bir seyi cagirirsa
// sim "is not a function" ile duser — Minecraft'ta ise butun betik sessizce
// olurdu. Yeni bir API yuzeyi kullanilirsa once gercek imzasina bak
// (npm: @minecraft/server@2.3.0, index.d.ts), sonra buraya ekle.
//
// Bloklar parca (chunk) basina tutulur: getBlocks/fillBlocks hacmi blok blok
// gezmez, o parcalardaki bloklara bakar; yoksa sim dakikalar surerdi.

const YIGIN = { "minecraft:oak_sign": 16, "minecraft:bed": 1 };
// Blogun esyasi kendi adini tasimiyorsa (duvar tabelasi -> tabela) ya da hic yoksa.
const ESYASI = { "minecraft:wall_sign": "minecraft:oak_sign" };
const ESYASIZ = new Set(["minecraft:fire"]);
const GECERSIZ_ESYA = new Set(["minecraft:fire", "minecraft:wall_sign", "eklenti:kalkmis"]);

export class ItemStack {
  constructor(typeId, amount = 1) {
    if (typeof typeId !== "string" || !typeId.includes(":") || GECERSIZ_ESYA.has(typeId)) throw new Error("gecersiz esya: " + typeId);
    this.typeId = typeId;
    this.maxAmount = YIGIN[typeId] ?? 64;
    if (!Number.isInteger(amount) || amount < 1 || amount > this.maxAmount) throw new Error(`gecersiz adet: ${amount} (${typeId})`);
    this.amount = amount;
    this.localizationKey = "item." + typeId.split(":")[1] + ".name";
    this.nameTag = undefined;
  }
}

export class BlockVolume {
  constructor(from, to) {
    for (const v of [from, to]) for (const k of "xyz") if (!Number.isInteger(v?.[k])) throw new Error("gecersiz hacim kosesi");
    this.from = from; this.to = to;
  }
}

export class UnloadedChunksError extends Error {}

// getBlocks / fillBlocks'un dondurdugu ListBlockVolume.
class Liste {
  constructor(yerler) { this.yerler = yerler; }
  getCapacity() { return this.yerler.length; }
  getBlockLocationIterator() {
    const it = this.yerler[Symbol.iterator]();
    return { next: () => it.next(), [Symbol.iterator]() { return this; } };
  }
}

const anahtar = (x, y, z) => `${x},${y},${z}`;
// "x,y,z" -> [x, y, z], anahtar basina bir kez cozulur. Olcum: sim'in yarisi
// #eslesen'de her taramada her anahtari yeniden split+map(Number) etmekti.
// Anahtar degismez bir dize, cozumu de hep ayni: sonuc degismez.
const cozulmus = new Map();
const koordinat = (ad) => {
  let k = cozulmus.get(ad);
  if (k === undefined) { k = ad.split(",").map(Number); cozulmus.set(ad, k); }
  return k;
};
const parcaAdi = (px, pz) => `${px},${pz}`;

class Dimension {
  parcalar = new Map();            // "px,pz" -> Map("x,y,z" -> tur)
  icerik = new Map();              // "x,y,z" -> [ItemStack] (sandigin ici)
  durumlar = new Map();            // "x,y,z" -> blok durumlari ({ upper_block_bit: true })
  bosaltilan = new Set();          // zorla yuklenmemis sayilan parcalar
  yukYaricap = 2;                  // oyuncunun cevresinde yuklu parca yaricapi
  dolgular = [];                   // her fillBlocks: { yukseklik, n, tick, px, pz }
  dusenler = [];                   // spawnItem ile yere dusenler
  yitenEsya = 0;                   // fillBlocks'un icindekilerle birlikte sildigi esya
  cagri = { getBlocks: 0, fillBlocks: 0, isChunkLoaded: 0, setType: 0, reddedilen: 0 };
  bozuk = false;                   // fillBlocks beklenmedik bir hata atsin
  tutarsiz = new Set();            // isChunkLoaded "yuklu" der ama erisim reddedilir
  varliklar = [];                  // getEntities'in gordukleri: [{ typeId }]
  constructor(id, min, max) { this.id = id; this.heightRange = { min, max }; }

  yuklu(px, pz) {
    if (this.bosaltilan.has(parcaAdi(px, pz))) return false;
    return oyuncular.some((p) => p.dimension === this
      && Math.max(Math.abs(Math.floor(p.location.x / 16) - px), Math.abs(Math.floor(p.location.z / 16) - pz)) <= this.yukYaricap);
  }
  isChunkLoaded(yer) {
    this.cagri.isChunkLoaded++;
    const px = Math.floor(yer.x / 16), pz = Math.floor(yer.z / 16);
    return this.tutarsiz.has(parcaAdi(px, pz)) || this.yuklu(px, pz);
  }
  // Hacimdeki, suzgece uyan bloklar: [{ yer, parca, ad }]
  #eslesen(hacim, suzgec, yuklenmemisiAtla) {
    if (!(hacim instanceof BlockVolume)) throw new Error("hacim bir BlockVolume olmali");
    for (const k of Object.keys(suzgec)) if (k !== "includeTypes") throw new Error("taklitte olmayan suzgec: " + k);
    if (!Array.isArray(suzgec.includeTypes) || !suzgec.includeTypes.length) throw new Error("includeTypes bos");
    const { from: a, to: b } = hacim;
    const [x0, x1, y0, y1, z0, z1] = [Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.y, b.y), Math.max(a.y, b.y), Math.min(a.z, b.z), Math.max(a.z, b.z)];
    if (y0 < this.heightRange.min || y1 >= this.heightRange.max) throw new Error("hacim dunyanin disinda");
    if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 32768) throw new Error("hacim 32768 bloktan buyuk");
    const turler = new Set(suzgec.includeTypes), sonuc = [];
    for (let px = Math.floor(x0 / 16); px <= Math.floor(x1 / 16); px++) {
      for (let pz = Math.floor(z0 / 16); pz <= Math.floor(z1 / 16); pz++) {
        if (!this.yuklu(px, pz) || this.tutarsiz.has(parcaAdi(px, pz))) {
          if (yuklenmemisiAtla) continue;
          this.cagri.reddedilen++;
          throw new UnloadedChunksError("yuklenmemis parca " + parcaAdi(px, pz));
        }
        const parca = this.parcalar.get(parcaAdi(px, pz));
        if (!parca) continue;
        for (const [ad, tur] of parca) {
          if (!turler.has(tur)) continue;
          const [x, y, z] = koordinat(ad);
          if (x >= x0 && x <= x1 && y >= y0 && y <= y1 && z >= z0 && z <= z1) sonuc.push({ yer: { x, y, z }, parca, ad });
        }
      }
    }
    return { sonuc, yukseklik: y1 - y0 + 1, px: Math.floor(x0 / 16), pz: Math.floor(z0 / 16) };
  }
  getBlocks(hacim, suzgec, allowUnloadedChunks = false) {
    this.cagri.getBlocks++;
    return new Liste(this.#eslesen(hacim, suzgec, allowUnloadedChunks).sonuc.map((e) => e.yer));
  }
  fillBlocks(hacim, blok, secenek = {}) {
    this.cagri.fillBlocks++;
    if (this.bozuk) throw new Error("EngineError: dolgu yapilamadi");
    if (typeof blok !== "string" || !blok.startsWith("minecraft:")) throw new Error("gecersiz blok: " + blok);
    for (const k of Object.keys(secenek)) if (k !== "blockFilter" && k !== "ignoreChunkBoundErrors") throw new Error("taklitte olmayan secenek: " + k);
    if (!secenek.blockFilter) throw new Error("taklit yalniz suzgecli dolguyu bilir");
    const { sonuc, yukseklik, px, pz } = this.#eslesen(hacim, secenek.blockFilter, secenek.ignoreChunkBoundErrors === true);
    for (const { parca, ad } of sonuc) {
      if (blok === "minecraft:air") parca.delete(ad); else parca.set(ad, blok);
      this.yitenEsya += this.icerik.get(ad)?.length ?? 0;
      this.icerik.delete(ad);
      this.durumlar.delete(ad);
    }
    this.dolgular.push({ yukseklik, n: sonuc.length, tick: system.currentTick, px, pz });
    __sim.saat += sonuc.length * __sim.maliyet.blok;
    __sim.silinen += sonuc.length;
    return new Liste(sonuc.map((e) => e.yer));
  }
  getBlock({ x, y, z }) {
    if (y < this.heightRange.min || y >= this.heightRange.max) throw new Error("LocationOutOfWorldBoundariesError");
    const px = Math.floor(x / 16), pz = Math.floor(z / 16);
    if (!this.yuklu(px, pz)) return undefined;
    const dim = this, ad = anahtar(x, y, z);
    return {
      typeId: this.parcalar.get(parcaAdi(px, pz))?.get(ad) ?? "minecraft:air", location: { x, y, z },
      permutation: { getState: (durum) => dim.durumlar.get(ad)?.[durum] },
      getComponent(bilesen) {
        if (bilesen !== "minecraft:inventory") return undefined;
        const ic = dim.icerik.get(ad);
        if (!ic) return undefined;
        return { container: { size: 27, getItem: (i) => ic[i], clearAll() { ic.length = 0; } } };
      },
      setType(yeni) {
        if (typeof yeni !== "string" || !yeni.startsWith("minecraft:")) throw new Error("gecersiz blok: " + yeni);
        dim.cagri.setType++;
        dim.yitenEsya += dim.icerik.get(ad)?.length ?? 0;
        dim.icerik.delete(ad);
        __sim.blok(dim, x, y, z, yeni);   // durumlar da silinir
      },
    };
  }
  getEntities(secenek = {}) {
    for (const k of Object.keys(secenek)) if (k !== "type") throw new Error("taklitte olmayan sorgu secenegi: " + k);
    return this.varliklar.filter((v) => !secenek.type || v.typeId === secenek.type);
  }
  spawnItem(esya, yer) {
    if (!(esya instanceof ItemStack)) throw new Error("spawnItem bir ItemStack ister");
    for (const k of "xyz") if (typeof yer?.[k] !== "number") throw new Error("gecersiz yer");
    this.dusenler.push({ typeId: esya.typeId, amount: esya.amount, yer });
    return {};
  }
}

class Player {
  eylemCubugu = [];
  mesajlar = [];
  formlar = [];
  constructor(id, dimension, location) {
    this.id = id; this.name = id; this.dimension = dimension; this.location = location;
    this.envanter = new Array(36).fill(undefined);
    const p = this;
    this.onScreenDisplay = { setActionBar(metin) { p.eylemCubugu.push(metin); } };
  }
  sendMessage(m) { this.mesajlar.push(m); }
  // Envanterdeki toplam adet (sim icin).
  elde(typeId) { return this.envanter.reduce((n, e) => n + (e?.typeId === typeId ? e.amount : 0), 0); }
  getComponent(ad) {
    const p = this;
    if (ad !== "minecraft:inventory") return undefined;
    return { container: {
      size: 36,
      getItem(i) { return p.envanter[i]; },
      // Once ayni turun eksik yiginlarini doldurur, sonra bos yuvalara koyar;
      // sigmayani geri doner (gercek addItem gibi).
      addItem(yigin) {
        if (!(yigin instanceof ItemStack)) throw new Error("addItem bir ItemStack ister");
        let kalan = yigin.amount;
        for (const e of p.envanter) {
          if (!kalan) break;
          if (e?.typeId !== yigin.typeId || e.nameTag !== yigin.nameTag) continue;
          const eklenen = Math.min(kalan, e.maxAmount - e.amount);
          e.amount += eklenen; kalan -= eklenen;
        }
        for (let i = 0; i < p.envanter.length && kalan; i++) {
          if (p.envanter[i]) continue;
          const eklenen = Math.min(kalan, yigin.maxAmount);
          p.envanter[i] = new ItemStack(yigin.typeId, eklenen);
          p.envanter[i].nameTag = yigin.nameTag;
          kalan -= eklenen;
        }
        return kalan ? new ItemStack(yigin.typeId, kalan) : undefined;
      },
    } };
  }
}

// ---- @minecraft/server-ui ---------------------------------------------------
// show() bir soz doner; sim formu p.formlar'dan alip sec(i) ya da kapat() der.
export class ActionFormData {
  #baslik; #govde; #dugmeler = [];
  title(m) { this.#baslik = m; return this; }
  body(m) { this.#govde = m; return this; }
  button(m) { this.#dugmeler.push(m); return this; }
  show(oyuncu) {
    if (!(oyuncu instanceof Player)) throw new Error("show bir Player ister");
    return new Promise((coz) => {
      oyuncu.formlar.push({
        baslik: this.#baslik, govde: this.#govde, dugmeler: this.#dugmeler,
        sec: (i) => coz({ canceled: false, selection: i }),
        kapat: () => coz({ canceled: true, selection: undefined }),
      });
    });
  }
}

// ---- world / system ---------------------------------------------------------
function sinyal() {
  const dinleyenler = [];
  return {
    subscribe(f) { dinleyenler.push(f); return f; },
    yay(ev) { for (const f of dinleyenler) f(ev); },
    bosalt() { dinleyenler.length = 0; },
  };
}

const araliklar = [];
export const system = {
  currentTick: 0,
  runInterval(f, n = 1) { araliklar.push({ f, n }); return araliklar.length; },
};

const oyuncular = [];
const boyutlar = new Map();
const ozellikler = new Map();        // dunyanin dynamic property'leri: kalici
const mesajlar = [];                 // world.sendMessage ile herkese giden sohbet satirlari
let yuklendi = false;                // worldLoad'dan once dunyaya dokunmak hatadir
function yuklenmis(ne) { if (!yuklendi) throw new Error(ne + ": dunya yuklenmeden cagrildi (early execution)"); }

export const world = {
  afterEvents: { worldLoad: sinyal(), playerBreakBlock: sinyal(), playerSpawn: sinyal(), itemUse: sinyal() },
  getAllPlayers() { yuklenmis("getAllPlayers"); return [...oyuncular]; },
  sendMessage(m) { yuklenmis("sendMessage"); mesajlar.push(m); },
  getDynamicProperty(ad) { yuklenmis("getDynamicProperty"); return ozellikler.get(ad); },
  getDynamicPropertyIds() { yuklenmis("getDynamicPropertyIds"); return [...ozellikler.keys()]; },
  setDynamicProperty(ad, deger) {
    yuklenmis("setDynamicProperty");
    if (typeof ad !== "string") throw new Error("gecersiz ozellik adi");
    if (deger === undefined) { ozellikler.delete(ad); return; }
    if (!["string", "number", "boolean"].includes(typeof deger)) throw new Error("gecersiz ozellik degeri: " + typeof deger);
    if (typeof deger === "string" && deger.length > 32767) throw new Error("ozellik 32767 karakterden uzun: " + ad);
    ozellikler.set(ad, deger);
  },
};

let sayac = 0;
export const __sim = {
  saat: 0,                           // sim Date.now'i buna baglar
  // ms: blok — fillBlocks'un sildigi blok basina (betigin suresine eklenir);
  // artci — silinen blok basina oyunun o tick'teki kendi isi (akan su, dusen kum)
  maliyet: { blok: 0, artci: 0 },
  silinen: 0,                        // bu tick'te silinen blok
  aralar: [],                        // her tick'in suresi (ms)
  ozellikler,
  mesajlar,
  // Betik motoru kapanir: dinleyiciler ve araliklar gider, DUNYA kalir.
  kapat() {
    araliklar.length = 0;
    for (const s of Object.values(world.afterEvents)) s.bosalt();
    yuklendi = false;
  },
  // Her senaryo temiz bir dunyayla baslar.
  yeniDunya() {
    this.kapat();
    oyuncular.length = 0;
    boyutlar.clear();
    ozellikler.clear();
    mesajlar.length = 0;
    boyutlar.set("overworld", new Dimension("minecraft:overworld", -64, 320));
    boyutlar.set("nether", new Dimension("minecraft:nether", 0, 128));
    this.saat = 0;
    this.maliyet.blok = 0;
    this.maliyet.artci = 0;
    this.aralar.length = 0;
    return boyutlar.get("overworld");
  },
  boyut(ad) { return boyutlar.get(ad); },
  // Dunya yuklendi: betik artik dunyaya dokunabilir.
  yukle() { yuklendi = true; world.afterEvents.worldLoad.yay({}); },
  oyuncu(dim, x, y, z) {
    const p = new Player("oyuncu" + ++sayac, dim, { x, y, z });
    oyuncular.push(p);
    return p;
  },
  ayril(p) { oyuncular.splice(oyuncular.indexOf(p), 1); },
  katil(p) { if (!oyuncular.includes(p)) oyuncular.push(p); },
  blok(dim, x, y, z, tur, durum) {
    const ad = parcaAdi(Math.floor(x / 16), Math.floor(z / 16));
    if (durum) dim.durumlar.set(anahtar(x, y, z), durum); else dim.durumlar.delete(anahtar(x, y, z));
    if (!dim.parcalar.has(ad)) dim.parcalar.set(ad, new Map());
    if (tur === "minecraft:air") dim.parcalar.get(ad).delete(anahtar(x, y, z));
    else dim.parcalar.get(ad).set(anahtar(x, y, z), tur);
  },
  // Icinde esya olan blok (sandik).
  sandik(dim, x, y, z, tur, esyalar) {
    this.blok(dim, x, y, z, tur);
    dim.icerik.set(anahtar(x, y, z), esyalar.map(([ad, n]) => new ItemStack(ad, n)));
  },
  oku(dim, x, y, z) { return dim.parcalar.get(parcaAdi(Math.floor(x / 16), Math.floor(z / 16)))?.get(anahtar(x, y, z)) ?? "minecraft:air"; },
  say(dim, tur) {
    let n = 0;
    for (const parca of dim.parcalar.values()) for (const t of parca.values()) if (t === tur) n++;
    return n;
  },
  // Oyuncu blogu kirar: blok havaya doner, sonra olay yayilir (afterEvent).
  kir(p, x, y, z) {
    const dim = p.dimension, tur = this.oku(dim, x, y, z);
    this.blok(dim, x, y, z, "minecraft:air");
    dim.icerik.delete(anahtar(x, y, z));
    world.afterEvents.playerBreakBlock.yay({
      player: p, dimension: dim, block: { typeId: "minecraft:air", location: { x, y, z } },
      brokenBlockPermutation: {
        type: { id: tur },
        getItemStack(n = 1) { return ESYASIZ.has(tur) ? undefined : new ItemStack(ESYASI[tur] ?? tur, n); },
      },
    });
  },
  kullan(p, typeId) { world.afterEvents.itemUse.yay({ itemStack: new ItemStack(typeId, 1), source: p }); },
  dogur(p, initialSpawn = false) { world.afterEvents.playerSpawn.yay({ player: p, initialSpawn }); },
  tick(n = 1) {
    for (let i = 0; i < n; i++) {
      system.currentTick++;
      const bas = this.saat;
      this.silinen = 0;
      for (const a of araliklar) if (system.currentTick % a.n === 0) a.f();
      // Bir tick en az 50 ms surer; betigin harcadigi sure ve oyunun kendi isi
      // 50 ms'yi asarsa tick uzar (oyun geri kalir).
      const sure = Math.max(50, this.saat - bas + this.silinen * this.maliyet.artci);
      this.saat = bas + sure;
      this.aralar.push(sure);
    }
  },
};
