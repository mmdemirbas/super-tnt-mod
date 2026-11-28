# deploy/

`./ctl` sürücüsünün kullandığı yardımcı. **Normalde buradaki dosyayı doğrudan
çağırmazsın** — tek giriş noktası `./ctl`.

```bash
./ctl deploy tnt android           # derle + bağlı tabletlere gönder (kablosuz)
./ctl deploy tnt android zeynep    # yalnız bir çocuğun tableti
./ctl deploy tnt icloud            # iCloud Drive kanalıyla
./ctl setup wifi kur           # yeni tablet: bir kereliğine kablo
./ctl status                   # ne bağlı
```

## deploy.sh

Paketi cihaza gönderir, boyutunu doğrular ve Samsung MediaStore kaydını
temizler (bu temizlik olmadan Samsung "Dosyalarım" `.mcaddon`'ı Minecraft'a
değil Google Play'e yönlendiriyor).

`./ctl` cihazları seçip her cihaz ve her mod için
`deploy.sh --no-build --file <paket> <transport>` çağırıyor; kablosuz keşif, kod adı çözümleme ve aynı tableti iki kez
göndermeme `ctl`'de.

## secim-test.sh

`ctl`'nin cihaz seçme mantığını gerçek tablet olmadan sınar (sahte `adb`).

```bash
deploy/secim-test.sh
```

Neden ayrı bir test: en kritik durum elde tablet varken bile zor üretiliyor —
aynı tabletin hem kabloyla hem kablosuz bağlı olması, ve kablosuz transport'un
mDNS-ad biçiminde (iki nokta YOK) gelmesi. O biçim adb'nin önbelleğine bağlı,
istenince oluşmuyor. Sahte `adb` ile o tablo bir saniyede kuruluyor.

## gonder-test.sh

`./ctl deploy <mod> android`'i baştan sona sınar: deponun geçici bir
kopyasında, sahte `adb` ve `dns-sd` ile, hiçbir cihaza dokunmadan. Keşfi, eksik
tablet uyarısını ve çıkış kodunu denetler.

```bash
deploy/gonder-test.sh
```

Kablosuz kurulumun tamamı: `docs/tablet-kablosuz-deploy.md`.
