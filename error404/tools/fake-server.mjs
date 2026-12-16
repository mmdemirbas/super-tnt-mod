// @minecraft/server 2.3.0'in bu paketin kullandigi kadarinin taklidi.
//
// Yalniz gercek API'de VAR olan uyeler burada: betik olmayan bir seyi cagirirsa
// sim "is not a function" ile duser — Minecraft'ta ise butun betik sessizce
// olurdu. Yeni bir API yuzeyi kullanilirsa once gercek imzasina bak
// (npm: @minecraft/server@2.3.0, index.d.ts), sonra buraya ekle.
//
// Ses, parcacik ve etki adlari listeyle denetlenir. Oyun bilinmeyen bir sesi ya
// da parcacigi hata vermeden calmaz; tarifteki "mob.enderman.stare" boyle bir
// addi (dogrusu mob.endermen.stare). Listeye yalniz Mojang/bedrock-samples'ta
// (resource_pack/sounds/sound_definitions.json, resource_pack/particles/)
// gorulmus adlar girer — 2026-12-16'da bakildi.
const SESLER = new Set(["ambient.cave", "mob.ghast.scream", "step.stone", "mob.endermen.stare", "mob.warden.roar"]);
const PARCACIKLAR = new Set(["minecraft:basic_portal_particle", "minecraft:redstone_ore_dust_particle"]);
const ETKILER = new Set(["blindness", "resistance", "speed"]);
// getBlockBelow'un varsayilan olarak gectigi (icinden gecilebilen) bloklar
const GECILIR = new Set(["minecraft:torch", "minecraft:redstone_wire", "minecraft:end_portal"]);

export const GameMode = { Survival: "Survival", Creative: "Creative", Adventure: "Adventure", Spectator: "Spectator" };
export const Difficulty = { Easy: "Easy", Hard: "Hard", Normal: "Normal", Peaceful: "Peaceful" };

const anahtar = (x, y, z) => `${x},${y},${z}`;
const chunk = (x, z) => `${Math.floor(x / 16)},${Math.floor(z / 16)}`;
function yerMi(yer) {
  for (const k of "xyz") if (typeof yer?.[k] !== "number" || !Number.isFinite(yer[k])) throw new Error("gecersiz yer: " + JSON.stringify(yer));
}

let kimlikSayac = 0;

class Varlik {
  gecerli = true;
  etiketler = new Set();
  etkiler = [];                    // [ad, sure, secenek]
  can = 500;
  nameTag = "";
  constructor(dim, typeId, yer) {
    this.id = String(++kimlikSayac); this.typeId = typeId; this.dim = dim; this.konum = { ...yer };
  }
  denetle() { if (!this.gecerli) throw new Error("InvalidEntityError: " + this.typeId); }
  get isValid() { return this.gecerli; }
  get location() { this.denetle(); return { ...this.konum }; }
  get dimension() { this.denetle(); return this.dim; }
  addTag(t) { this.denetle(); this.etiketler.add(t); return true; }
  hasTag(t) { this.denetle(); return this.etiketler.has(t); }
  addEffect(ad, sure, secenek = {}) {
    this.denetle();
    if (!ETKILER.has(ad)) throw new Error("bilinmeyen etki: " + ad);
    if (!Number.isInteger(sure) || sure < 1) throw new Error("gecersiz sure: " + sure);
    this.etkiler.push([ad, sure, secenek]);
    return {};
  }
  getComponent(ad) {
    this.denetle();
    const v = this;
    if (ad === "minecraft:health") return { currentValue: v.can, setCurrentValue(n) { v.can = n; return true; } };
    return undefined;
  }
  remove() {
    this.denetle();
    this.dim.varliklar.splice(this.dim.varliklar.indexOf(this), 1);
    this.gecerli = false;
  }
}

class Dimension {
  bloklar = new Map();
  yuklenmemis = new Set();         // "cx,cz" chunk'lari
  varliklar = [];
  dogan = [];                      // spawnEntity ile dogan her sey
  parcaciklar = [];                // [ad, yer]
  sesler = [];                     // [ad, yer, secenek]
  constructor(id, min, max) { this.id = id; this.heightRange = { min, max }; }
  sinir(y) { if (y < this.heightRange.min || y >= this.heightRange.max) throw new Error("LocationOutOfWorldBoundariesError"); }
  isChunkLoaded(yer) { yerMi(yer); return !this.yuklenmemis.has(chunk(Math.floor(yer.x), Math.floor(yer.z))); }
  getBlock(yer) {
    yerMi(yer);
    const x = Math.floor(yer.x), y = Math.floor(yer.y), z = Math.floor(yer.z);
    this.sinir(y);
    if (!this.isChunkLoaded({ x, y, z })) return undefined;
    const dim = this;
    const typeId = this.bloklar.get(anahtar(x, y, z)) ?? "minecraft:air";
    return {
      typeId, x, y, z, location: { x, y, z }, isAir: typeId === "minecraft:air",
      setType(yeni) {
        if (typeof yeni !== "string" || !yeni.startsWith("minecraft:")) throw new Error("gecersiz blok: " + yeni);
        dim.bloklar.set(anahtar(x, y, z), yeni);
      },
    };
  }
  getBlockBelow(yer, secenek = {}) {
    yerMi(yer);
    const x = Math.floor(yer.x), z = Math.floor(yer.z);
    this.sinir(Math.floor(yer.y));
    const en = secenek.maxDistance ?? Infinity;
    for (let y = Math.floor(yer.y) - 1; y >= this.heightRange.min && Math.floor(yer.y) - y <= en; y--) {
      const b = this.getBlock({ x, y, z });
      if (!b) return undefined;
      if (!b.isAir && !GECILIR.has(b.typeId)) return b;
    }
    return undefined;
  }
  getTopmostBlock({ x, z }) {
    if (!this.isChunkLoaded({ x, y: 0, z })) return undefined;
    for (let y = this.heightRange.max - 1; y >= this.heightRange.min; y--) {
      const b = this.getBlock({ x, y, z });
      if (!b.isAir) return b;
    }
    return undefined;
  }
  getEntities(secenek = {}) {
    for (const k of Object.keys(secenek)) if (k !== "type" && k !== "tags") throw new Error("taklitte olmayan sorgu secenegi: " + k);
    return this.varliklar.filter((v) => this.isChunkLoaded(v.konum)
      && (!secenek.type || v.typeId === secenek.type)
      && (secenek.tags ?? []).every((t) => v.etiketler.has(t)));
  }
  spawnEntity(typeId, yer) {
    yerMi(yer);
    if (typeof typeId !== "string" || !typeId.startsWith("minecraft:")) throw new Error("gecersiz varlik: " + typeId);
    if (!this.isChunkLoaded(yer)) throw new Error("LocationInUnloadedChunkError");
    this.sinir(Math.floor(yer.y));
    const v = new Varlik(this, typeId, yer);
    this.varliklar.push(v);
    this.dogan.push(v);
    return v;
  }
  spawnParticle(ad, yer) {
    yerMi(yer);
    if (!PARCACIKLAR.has(ad)) throw new Error("bilinmeyen parcacik: " + ad);
    if (!this.isChunkLoaded(yer)) throw new Error("LocationInUnloadedChunkError");
    this.parcaciklar.push([ad, yer]);
  }
  playSound(ad, yer, secenek = {}) {
    yerMi(yer);
    if (!SESLER.has(ad)) throw new Error("bilinmeyen ses: " + ad);
    this.sesler.push([ad, yer, secenek]);
  }
}

class Player {
  mod = GameMode.Survival;
  basliklar = [];
  mesajlar = [];
  sesler = [];
  etkiler = [];                    // [ad, sure]
  constructor(id, dim, yer) {
    this.id = id; this.name = id; this.dimension = dim; this.location = yer;
    const p = this;
    this.onScreenDisplay = { setTitle(m) { if (typeof m !== "string") throw new Error("baslik metin olmali"); p.basliklar.push(m); } };
  }
  getGameMode() { return this.mod; }
  playSound(ad) {
    if (!SESLER.has(ad)) throw new Error("bilinmeyen ses: " + ad);
    this.sesler.push(ad);
  }
  sendMessage(m) { if (typeof m !== "string") throw new Error("mesaj metin olmali"); this.mesajlar.push(m); }
  addEffect(ad, sure) {
    if (!ETKILER.has(ad)) throw new Error("bilinmeyen etki: " + ad);
    if (!Number.isInteger(sure) || sure < 1) throw new Error("gecersiz sure: " + sure);
    this.etkiler.push([ad, sure]);
    return {};
  }
}

// subscribe(f, secenek): secenek gercek oyundaki gibi suzer.
function sinyal(suz = () => true) {
  const dinleyenler = [];
  return {
    subscribe(f, secenek) { dinleyenler.push([f, secenek]); return f; },
    yay(ev) { for (const [f, s] of dinleyenler) if (!s || suz(ev, s)) f(ev); },
  };
}

const araliklar = [];
export const system = {
  currentTick: 0,
  runInterval(f, n = 1) {
    if (!Number.isInteger(n) || n < 1) throw new Error("gecersiz aralik: " + n);
    araliklar.push({ f, n }); return araliklar.length;
  },
};

let oyuncular = [];
let boyutlar = {};
let zorluk = Difficulty.Normal;
let ozellikler = new Map();
export const world = {
  afterEvents: {
    playerBreakBlock: sinyal(),
    playerLeave: sinyal(),
    entityDie: sinyal((ev, s) => !s.entityTypes || s.entityTypes.includes(ev.deadEntity.typeId)),
    dataDrivenEntityTrigger: sinyal((ev, s) => (!s.entityTypes || s.entityTypes.includes(ev.entity.typeId))
      && (!s.eventTypes || s.eventTypes.includes(ev.eventId))),
  },
  getAllPlayers() { return [...oyuncular]; },
  getDimension(ad) {
    const d = boyutlar[ad.replace(/^minecraft:/, "")];
    if (!d) throw new Error("bilinmeyen boyut: " + ad);
    return d;
  },
  getDifficulty() { return zorluk; },
  getDynamicProperty(ad) { return ozellikler.get(ad); },
  setDynamicProperty(ad, deger) {
    if (deger === undefined) ozellikler.delete(ad); else ozellikler.set(ad, deger);
  },
};

let oyuncuSayac = 0;
export const __sim = {
  ozellikler: () => ozellikler,
  // Her senaryo temiz bir dunyayla baslar. Aralik sayaclari surer (betik bir
  // kez yuklenir), o yuzden senaryolar kendi aralarinda tick sayar.
  yeniDunya() {
    oyuncular = [];
    zorluk = Difficulty.Normal;
    ozellikler = new Map();
    boyutlar = {
      overworld: new Dimension("minecraft:overworld", -64, 320),
      nether: new Dimension("minecraft:nether", 0, 128),
      the_end: new Dimension("minecraft:the_end", 0, 256),
    };
    return boyutlar;
  },
  zorluk(z) { zorluk = z; },
  oyuncu(dim, x, y, z) {
    const p = new Player("oyuncu" + ++oyuncuSayac, dim, { x, y, z });
    oyuncular.push(p);
    return p;
  },
  katil(p) { if (!oyuncular.includes(p)) oyuncular.push(p); },
  ayril(p) {
    oyuncular = oyuncular.filter((o) => o !== p);
    world.afterEvents.playerLeave.yay({ playerId: p.id, playerName: p.name });
  },
  blok(dim, x, y, z, typeId) { dim.bloklar.set(anahtar(x, y, z), typeId); },
  oku(dim, x, y, z) { return dim.bloklar.get(anahtar(x, y, z)) ?? "minecraft:air"; },
  // Oyunun kendi dogurdugu (ya da kayittan yukledigi) varlik.
  varlik(dim, typeId, x, y, z) {
    const v = new Varlik(dim, typeId, { x, y, z });
    dim.varliklar.push(v);
    return v;
  },
  tasi(v, x, y, z) { v.konum = { x, y, z }; },
  kir(p, x = 0, y = 0, z = 0) {
    world.afterEvents.playerBreakBlock.yay({ player: p, block: p.dimension.getBlock({ x, y, z }), dimension: p.dimension });
  },
  tetikle(v, eventId) { world.afterEvents.dataDrivenEntityTrigger.yay({ entity: v, eventId }); },
  // Olum olayi geldiginde varlik gecersiz olabilir: etiketi, yeri, boyutu
  // okunamaz, kimligi okunur.
  oldur(v) {
    v.dim.varliklar.splice(v.dim.varliklar.indexOf(v), 1);
    v.gecerli = false;
    world.afterEvents.entityDie.yay({ deadEntity: v, damageSource: { cause: "entityAttack" } });
  },
  tick(n = 1) {
    for (let i = 0; i < n; i++) {
      system.currentTick++;
      for (const a of araliklar) if (system.currentTick % a.n === 0) a.f();
    }
  },
};
