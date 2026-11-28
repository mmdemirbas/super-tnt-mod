// @minecraft/server 2.3.0'in bu paketin kullandigi kadarinin taklidi.
//
// Yalniz gercek API'de VAR olan uyeler burada: betik olmayan bir seyi cagirirsa
// sim "is not a function" ile duser — Minecraft'ta ise butun betik sessizce
// olurdu. Yeni bir API yuzeyi kullanilirsa once gercek imzasina bak
// (npm: @minecraft/server@2.3.0, index.d.ts), sonra buraya ekle.

export const GameMode = { Survival: "Survival", Creative: "Creative", Adventure: "Adventure", Spectator: "Spectator" };
export const EquipmentSlot = { Head: "Head", Chest: "Chest", Legs: "Legs", Feet: "Feet", Offhand: "Offhand", Mainhand: "Mainhand" };

export class ItemStack {
  constructor(typeId, amount = 1) {
    if (typeof typeId !== "string" || !typeId.startsWith("minecraft:")) throw new Error("gecersiz esya: " + typeId);
    if (!Number.isInteger(amount) || amount < 1 || amount > 64) throw new Error("gecersiz adet: " + amount);
    this.typeId = typeId; this.amount = amount;
  }
}

const anahtar = (x, y, z) => `${x},${y},${z}`;

class Dimension {
  id = "minecraft:overworld";
  heightRange = { min: -64, max: 320 };
  bloklar = new Map();
  yuklenmemis = new Set();
  moblar = [];
  yazilan = 0;                     // setType kac kez cagrildi
  icerik = new Map();              // "x,y,z" -> [esya | undefined] (envanterli blogun ici)
  dusenler = [];                   // spawnItem ile yere dusenler
  yitenEsya = 0;                   // setType'in icindekilerle birlikte sildigi esya
  biyom = () => "minecraft:plains";
  getBlock({ x, y, z }) {
    if (y < this.heightRange.min || y >= this.heightRange.max) throw new Error("LocationOutOfWorldBoundariesError");
    if (this.yuklenmemis.has(anahtar(x, y, z))) return undefined;
    const dim = this;
    const typeId = this.bloklar.get(anahtar(x, y, z)) ?? "minecraft:air";
    return {
      typeId, localizationKey: "tile." + typeId.split(":")[1] + ".name", location: { x, y, z },
      isAir: typeId === "minecraft:air",
      isLiquid: typeId === "minecraft:water" || typeId === "minecraft:flowing_water" || typeId === "minecraft:lava",
      getComponent(bilesen) {
        if (bilesen !== "minecraft:inventory") return undefined;
        const ic = dim.icerik.get(anahtar(x, y, z));
        if (!ic) return undefined;
        return { container: { size: ic.length, getItem: (i) => ic[i], setItem: (i, esya) => { ic[i] = esya; } } };
      },
      setType(yeni) {
        if (typeof yeni !== "string" || !yeni.startsWith("minecraft:")) throw new Error("gecersiz blok: " + yeni);
        dim.yitenEsya += dim.icerik.get(anahtar(x, y, z))?.filter(Boolean).length ?? 0;
        dim.icerik.delete(anahtar(x, y, z));
        dim.bloklar.set(anahtar(x, y, z), yeni);
        dim.yazilan++;
      },
    };
  }
  getBiome(yer) { return { id: this.biyom(yer) }; }
  spawnItem(esya, yer) {
    if (typeof esya?.typeId !== "string") throw new Error("spawnItem bir ItemStack ister");
    for (const k of "xyz") if (typeof yer?.[k] !== "number") throw new Error("gecersiz yer");
    this.dusenler.push({ typeId: esya.typeId, amount: esya.amount, yer });
    return {};
  }
  getEntities(secenek = {}) {
    for (const k of Object.keys(secenek)) if (k !== "location" && k !== "maxDistance") throw new Error("taklitte olmayan sorgu secenegi: " + k);
    const { location: o, maxDistance: r } = secenek;
    return this.moblar.filter((m) => !o || Math.hypot(m.location.x - o.x, m.location.y - o.y, m.location.z - o.z) <= r);
  }
}

class Player {
  isSleeping = false; isSwimming = false; isGliding = false; isSneaking = false;
  isOnGround = true; isInWater = false;
  mod = GameMode.Survival;
  olu = false;
  binek = null;                    // bindigi varlik (tekne, at); yoksa null
  bakis = { x: 0, y: 0 };
  ozellikler = new Map();          // dynamic property'ler: dunyada kalici
  olumAninda = null;               // kill() cagrildiginda uzerinde ne vardi
  eylemCubugu = [];
  constructor(id, dimension, location) {
    this.id = id; this.name = id; this.dimension = dimension; this.location = location;
    this.envanter = ["minecraft:oak_leaves", "minecraft:diamond_sword"];
    this.kusam = { Head: "minecraft:iron_helmet", Offhand: "minecraft:shield" };
    this.imlec = "minecraft:apple";
    const p = this;
    this.onScreenDisplay = { setActionBar(metin) { p.eylemCubugu.push(metin); } };
  }
  esyaSayisi() { return this.envanter.length + Object.keys(this.kusam).length + (this.imlec ? 1 : 0); }
  getGameMode() { return this.mod; }
  teleport(yer, secenek = {}) {
    if (typeof yer?.x !== "number" || typeof yer?.y !== "number" || typeof yer?.z !== "number") throw new Error("gecersiz yer");
    this.location = { x: yer.x, y: yer.y, z: yer.z };
    if (secenek.dimension) this.dimension = secenek.dimension;
  }
  getRotation() { return { ...this.bakis }; }
  getDynamicProperty(ad) { return this.ozellikler.get(ad); }
  setDynamicProperty(ad, deger) { this.ozellikler.set(ad, deger); }
  getComponent(ad) {
    const p = this;
    if (ad === "minecraft:health") return { currentValue: p.olu ? 0 : 20 };
    if (ad === "minecraft:riding") return p.binek ? { entityRidingOn: p.binek } : undefined;
    if (ad === "minecraft:inventory") return { container: {
      size: 36,
      getItem(i) { return p.envanter[i] ? { typeId: p.envanter[i] } : undefined; },
      addItem(yigin) {
        if (!(yigin instanceof ItemStack)) throw new Error("addItem bir ItemStack ister");
        for (let i = 0; i < yigin.amount; i++) p.envanter.push(yigin.typeId);
        return undefined;
      },
      clearAll() { p.envanter = []; },
    } };
    if (ad === "minecraft:equippable") return { setEquipment(yuva, esya) {
      if (!(yuva in EquipmentSlot)) throw new Error("gecersiz yuva: " + yuva);
      if (esya === undefined) delete p.kusam[yuva]; else p.kusam[yuva] = esya;
      return true;
    } };
    if (ad === "minecraft:cursor_inventory") return { clear() { p.imlec = null; } };
    return undefined;
  }
  kill() {
    if (this.olu) return false;
    this.olu = true;
    this.olumAninda = this.esyaSayisi();
    return true;
  }
}

function sinyal() {
  const dinleyenler = [];
  return { subscribe(f) { dinleyenler.push(f); return f; }, yay(ev) { for (const f of dinleyenler) f(ev); } };
}

const araliklar = [];
export const system = {
  currentTick: 0,
  runInterval(f, n = 1) { araliklar.push({ f, n }); return araliklar.length; },
};

const oyuncular = [];
let ustDunya = null;
const mesajlar = [];
export const world = {
  afterEvents: { playerSpawn: sinyal(), playerLeave: sinyal(), entityDie: sinyal() },
  getAllPlayers() { return [...oyuncular]; },
  getDimension(ad) {
    if (ad !== "overworld" && ad !== "minecraft:overworld") throw new Error("bilinmeyen boyut: " + ad);
    return ustDunya;
  },
  sendMessage(m) { mesajlar.push(m); },
};

let sayac = 0;
export const __sim = {
  mesajlar,
  // Ikinci bir boyut: world.getDimension("overworld") ust dunyayi vermeyi surdurur.
  nether() {
    const dim = new Dimension();
    dim.id = "minecraft:nether";
    return dim;
  },
  // Her senaryo temiz bir dunya ve yeni bir oyuncu kimligiyle baslar.
  yeniDunya() {
    oyuncular.length = 0;
    mesajlar.length = 0;
    ustDunya = new Dimension();
    return ustDunya;
  },
  oyuncu(dim, x, y, z) {
    const p = new Player("oyuncu" + ++sayac, dim, { x, y, z });
    oyuncular.push(p);
    return p;
  },
  blok(dim, x, y, z, typeId) { dim.bloklar.set(anahtar(x, y, z), typeId); },
  mob(dim, typeId, x, y, z) {
    // yun: koyunun minecraft:color degeri; kirkik: minecraft:is_sheared var mi
    const m = { typeId, localizationKey: "entity." + typeId.split(":")[1] + ".name", location: { x, y, z }, yun: 0, kirkik: false, kaldirildi: false,
      nameTag: "", evcil: false,
      teleport(yer) {
        for (const k of "xyz") if (typeof yer?.[k] !== "number") throw new Error("gecersiz yer");
        m.location = { x: yer.x, y: yer.y, z: yer.z };
      },
      remove() { dim.moblar.splice(dim.moblar.indexOf(m), 1); m.kaldirildi = true; },
      getComponent(ad) {
        if (ad === "minecraft:color") return typeId === "minecraft:sheep" ? { value: m.yun } : undefined;
        if (ad === "minecraft:is_sheared") return m.kirkik ? {} : undefined;
        if (ad === "minecraft:is_tamed") return m.evcil ? {} : undefined;
        return undefined;
      } };
    dim.moblar.push(m);
    return m;
  },
  // Icinde esya olan blok (ocak, huni, shulker kutusu): esyalar [[kimlik, adet]].
  kap(dim, x, y, z, typeId, esyalar) {
    dim.bloklar.set(anahtar(x, y, z), typeId);
    dim.icerik.set(anahtar(x, y, z), [undefined, ...esyalar.map(([ad, n]) => new ItemStack(ad, n))]);
  },
  oku(dim, x, y, z) { return dim.bloklar.get(anahtar(x, y, z)) ?? "minecraft:air"; },
  katil(p) { if (!oyuncular.includes(p)) oyuncular.push(p); },
  tick(n = 1) {
    for (let i = 0; i < n; i++) {
      system.currentTick++;
      for (const a of araliklar) if (system.currentTick % a.n === 0) a.f();
    }
  },
  dogur(p, initialSpawn = false) {
    p.olu = false;
    world.afterEvents.playerSpawn.yay({ player: p, initialSpawn });
  },
  // Baska bir nedenle olum (iskelet, dusme): oyun entityDie yayar. Olay
  // tick'in SONUNDA gelir; olayGecikir ile aradaki tick'ler de oynatilir.
  baskaOlum(p, olayGecikir = 0) {
    p.olu = true;
    this.tick(olayGecikir);
    world.afterEvents.entityDie.yay({ deadEntity: p, damageSource: { cause: "projectile" } });
  },
  ayril(p) {
    oyuncular.splice(oyuncular.indexOf(p), 1);
    world.afterEvents.playerLeave.yay({ playerId: p.id, playerName: p.name });
  },
};
