#!/usr/bin/env python3
"""Murat 131 (Tofas) icin gercekci 4 silindir motor + mars + surus + korna sesleri.

Ciktilar bedrock/custom/araba_ses/ altina mono 44.1 kHz OGG Vorbis olarak yazilir
(Bedrock'ta 3B konumsal ses icin mono sarttir; stereo her yerde tam ses calar).

Calistirmak icin:
    python3 bedrock/tools/gen_araba_ses.py
"""
import math
import os
import subprocess
import tempfile
import wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
BEDROCK = os.path.dirname(HERE)
OUT_DIR = os.path.join(BEDROCK, "custom", "araba_ses")

SR = 44100


def spectral_shape(sig, gain_fn):
    """Sifir fazli FFT spektral sekillendirme (egzoz rezonansi + sicaklik filtresi)."""
    n = len(sig)
    nfft = 1 << (n - 1).bit_length()
    spec = np.fft.rfft(sig, n=nfft)
    freqs = np.fft.rfftfreq(nfft, d=1.0 / SR)
    spec *= gain_fn(freqs)
    return np.fft.irfft(spec, n=nfft)[:n]


def peak_db(freqs, f0, bw, db):
    """Yumusak Gaussian rezonans tepesi (dB)."""
    g = 10.0 ** (db / 20.0) - 1.0
    return 1.0 + g * np.exp(-0.5 * ((freqs - f0) / bw) ** 2)


def smooth_fade(sig, fade_in_s, fade_out_s):
    out = sig.copy()
    ni = min(len(out), int(fade_in_s * SR))
    no = min(len(out), int(fade_out_s * SR))
    if ni > 1:
        t = np.linspace(0.0, math.pi, ni)
        out[:ni] *= 0.5 * (1.0 - np.cos(t))
    if no > 1:
        t = np.linspace(0.0, math.pi, no)
        out[-no:] *= 0.5 * (1.0 + np.cos(t))
    return out


def normalize(sig, target_peak=0.86):
    sig = sig - np.mean(sig)
    pk = float(np.max(np.abs(sig)))
    if pk > 1e-9:
        sig = sig * (target_peak / pk)
    return sig


def engine_core(rpm_curve, rng, drive=3.4, rasp_amt=0.58, lope_amt=0.34,
                bark_db=5.0, high_cut=3200.0):
    """4 zamanli 4 silindirli ic yanmali motor fizik modeli (1-3-4-2 atesleme sirasi).

    Her silindirin hafifce farkli yanma basinci + atesleme darbesiyle modulenmis
    egzoz hiriltisi gercek karburatorlu Murat 131 / Tofas sesini uretir.
    """
    n = len(rpm_curve)
    t = np.arange(n, dtype=np.float64) / SR

    # Organik mikro devir nefesi + ince rastgele dalgalanma
    slow_drift = spectral_shape(
        rng.standard_normal(n),
        lambda f: np.exp(-0.5 * (f / 4.5) ** 2),
    )
    slow_drift /= max(1e-6, float(np.std(slow_drift)))
    wander = (
        0.014 * np.sin(2.0 * math.pi * 2.1 * t + 0.4)
        + 0.012 * slow_drift
    )
    f0 = np.maximum(10.0, (rpm_curve * (1.0 + wander)) / 30.0)
    phase = 2.0 * math.pi * np.cumsum(f0) / SR

    # 1-3-4-2 silindir basina dogal basinc farkliligi (her 4 ateslemede bir cevrim)
    cyl_idx = (np.floor(phase / (2.0 * math.pi)).astype(np.int64)) & 3
    cyl_gain = np.array([1.14, 0.90, 1.06, 0.94])[cyl_idx]

    # Keskin yanma darbesi + genisleyen egzoz dalgasi
    cyc = (phase / (2.0 * math.pi)) % 1.0
    sharp_fire = (np.exp(-11.0 * cyc) - np.exp(-68.0 * cyc)) * cyl_gain
    sharp_fire -= np.mean(sharp_fire)

    # Harmonik motor govdesi (0.5x kam + 1x..8x silindir harmonikleri)
    harm = (
        lope_amt * np.sin(0.5 * phase + 0.35)
        + 0.62 * np.sin(1.0 * phase)
        + 0.28 * lope_amt * np.sin(1.5 * phase + 1.2)
        + 0.88 * np.sin(2.0 * phase + 0.1)
        + 0.52 * np.sin(3.0 * phase + 0.7)
        + 0.38 * np.sin(4.0 * phase + 0.25)
        + 0.25 * np.sin(5.0 * phase + 1.1)
        + 0.16 * np.sin(6.0 * phase + 0.4)
        + 0.10 * np.sin(7.0 * phase + 1.6)
        + 0.06 * np.sin(8.0 * phase + 0.8)
    ) * (0.88 + 0.12 * cyl_gain)

    # Egzoz borusu yanma patirtisi (atesleme tepe noktalarinda bant-gecirmeli hirilti)
    rasp_noise = spectral_shape(
        rng.standard_normal(n),
        lambda f: (1.0 / (1.0 + (f / 1850.0) ** 3)) * (1.0 - np.exp(-(f / 210.0) ** 2)),
    )
    rasp_noise /= max(1e-6, float(np.std(rasp_noise)))
    burst_env = (0.18 + 0.82 * np.exp(-9.0 * cyc)) * cyl_gain
    rasp = rasp_amt * rasp_noise * burst_env

    # Ince mekanik supap / blok dokusu (gercek motor canliligi)
    mech_noise = spectral_shape(
        rng.standard_normal(n),
        lambda f: np.exp(-0.5 * ((f - 2600.0) / 850.0) ** 2),
    )
    mech_noise /= max(1e-6, float(np.std(mech_noise)))
    mech = 0.065 * mech_noise * (0.35 + 0.65 * np.exp(-16.0 * cyc))

    mix = 0.46 * harm + 2.35 * sharp_fire + rasp + mech
    # Asimetrik analog doygunluk (cift + tek harmonikli sicak egzoz bogazi)
    sat = np.tanh(drive * (mix + 0.14 * mix * mix))

    # Susturucu ve emme manifoldu akustik govdesi
    def muffler_curve(f):
        hp = 1.0 - np.exp(-(f / 38.0) ** 2)
        lp = 1.0 / (1.0 + (f / high_cut) ** 3)
        body = (
            peak_db(f, 92.0, 32.0, 5.0)         # derin susturucu bas
            * peak_db(f, 210.0, 75.0, bark_db)  # karakteristik 4-silindir bogaz
            * peak_db(f, 520.0, 170.0, 3.8)     # guclu emme/egzoz kukreme
            * peak_db(f, 1150.0, 340.0, 1.5)    # canli metalik nefes
        )
        return hp * lp * body

    return spectral_shape(sat, muffler_curve)


def gen_start():
    """1.48s: Tok mekanik mars (4 sikistirma) -> patlayici BRAAAP atesleme -> rolantiye inis."""
    rng = np.random.default_rng(13111)
    dur = 1.48
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float64) / SR

    # --- 1) Mars motoru (0.00 - 0.45s): mekanik disli + 4 agir sikistirma vurusu
    crank_env = np.clip(t / 0.02, 0.0, 1.0) * np.clip((0.46 - t) / 0.04, 0.0, 1.0)
    stroke_rate = 8.0 + 1.8 * np.clip(t / 0.44, 0.0, 1.0)
    stroke_ph = 2.0 * math.pi * np.cumsum(stroke_rate) / SR
    comp = (0.5 + 0.5 * np.sin(stroke_ph)) ** 1.6  # keskin sikistirma darbeleri

    # Mekanik disli + volan sesi (saf sinustan uzak, gercek mekanik hirlama)
    gear_f = 340.0 - 65.0 * comp
    g_ph = 2.0 * math.pi * np.cumsum(gear_f) / SR
    gear_tone = 0.35 * np.sin(g_ph) + 0.28 * np.sin(2.0 * g_ph + 0.5) + 0.18 * np.sin(3.0 * g_ph)
    gear_grit = spectral_shape(
        rng.standard_normal(n),
        lambda f: np.exp(-0.5 * ((f - 820.0) / 420.0) ** 2) + 0.6 * np.exp(-0.5 * ((f - 180.0) / 90.0) ** 2),
    )
    gear_grit /= max(1e-6, float(np.std(gear_grit)))
    # Her sikistirmada tok piston vurusu
    thump = np.sin(2.0 * math.pi * np.cumsum(72.0 + 30.0 * (1.0 - comp)) / SR) * (0.25 + 0.75 * comp)
    crank = crank_env * np.tanh(2.4 * (0.32 * gear_tone * (0.5 + 0.5 * comp) + 0.72 * thump + 0.48 * gear_grit * (0.35 + 0.65 * comp)))
    crank = spectral_shape(crank, lambda f: (1.0 - np.exp(-(f / 45.0) ** 2)) / (1.0 + (f / 2200.0) ** 3))

    # --- 2) Atesleme + guclu BRAAAP gaz parlama + rolantiye yerlesme (0.39 - 1.48s)
    rpm = np.full(n, 450.0)
    m_catch = t >= 0.39
    tc = t[m_catch] - 0.39
    flare = 2750.0 * (1.0 - np.exp(-tc / 0.085)) * np.exp(-np.maximum(0.0, tc - 0.18) / 0.32)
    rpm[m_catch] = 900.0 + flare

    eng = engine_core(rpm, rng, drive=3.6, rasp_amt=0.68, lope_amt=0.30, bark_db=6.5, high_cut=3400.0)
    eng_env = np.clip((t - 0.38) / 0.045, 0.0, 1.0)
    # Ilk yanma egzoz 'bom' vurusu
    pop_env = np.exp(-((t - 0.435) / 0.042) ** 2)
    pop_n = spectral_shape(
        rng.standard_normal(n),
        lambda f: np.exp(-0.5 * ((f - 145.0) / 85.0) ** 2),
    )
    pop_n /= max(1e-6, float(np.std(pop_n)))
    pop = 0.65 * pop_env * pop_n

    # Mars anini biraz daha derli toplu, atesleme anini cok daha gorkemli tut
    sig = 0.48 * crank + 1.08 * eng_env * eng + pop
    sig = smooth_fade(sig, 0.010, 0.16)
    return normalize(sig, 0.88)


def gen_idle():
    """1.14s: Sicak, tok 860 RPM klasik 4-silindir rolanti (yumusak gecisli)."""
    rng = np.random.default_rng(13112)
    dur = 1.14
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float64) / SR
    rpm = 860.0 + 16.0 * np.sin(2.0 * math.pi * 1.15 * t)
    sig = engine_core(rpm, rng, drive=2.6, rasp_amt=0.40, lope_amt=0.42, bark_db=4.2, high_cut=2050.0)
    sig = smooth_fade(sig, 0.14, 0.18)
    return normalize(sig, 0.64)


def gen_drive():
    """0.96s: Sportif, canli 2450 RPM klasik sedan surus kukremesi (hiza gore pitch artar)."""
    rng = np.random.default_rng(13113)
    dur = 0.96
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float64) / SR
    rpm = 2320.0 + 220.0 * np.sin(math.pi * t / dur) + 42.0 * np.sin(2.0 * math.pi * 2.6 * t)
    eng = engine_core(rpm, rng, drive=3.6, rasp_amt=0.62, lope_amt=0.20, bark_db=6.2, high_cut=3500.0)
    # Hafif yol ruzgari / asfalt dokusu
    road = spectral_shape(
        rng.standard_normal(n),
        lambda f: np.exp(-0.5 * ((f - 260.0) / 170.0) ** 2),
    )
    road /= max(1e-6, float(np.std(road)))
    sig = eng + 0.12 * road
    sig = smooth_fade(sig, 0.11, 0.15)
    return normalize(sig, 0.82)


def gen_horn():
    """0.48s: Klasik cift tonlu Murat 131 / Tofas kornasi (392 Hz + 494 Hz, tok DUUUT!)."""
    rng = np.random.default_rng(13114)
    dur = 0.48
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float64) / SR

    # Klasik derin G4 (392 Hz) + B4 (493.88 Hz) cift ton klakson
    bend = 1.0 - 0.014 * np.exp(-t / 0.015)
    f1 = 392.00 * bend
    f2 = 493.88 * bend
    ph1 = 2.0 * math.pi * np.cumsum(f1) / SR
    ph2 = 2.0 * math.pi * np.cumsum(f2) / SR

    weights = [(1, 1.00), (2, 0.72), (3, 0.54), (4, 0.34), (5, 0.24),
               (6, 0.14), (7, 0.08)]
    tone = np.zeros(n, dtype=np.float64)
    for k, w in weights:
        tone += w * (np.sin(k * ph1 + 0.1 * k) + 0.94 * np.sin(k * ph2 + 0.22 * k))

    click = 0.20 * np.exp(-t / 0.005) * rng.standard_normal(n)
    raw = np.tanh(1.30 * (tone / 3.2)) + click

    def horn_bell(f):
        hp = 1.0 - np.exp(-(f / 240.0) ** 2)
        lp = 1.0 / (1.0 + (f / 3200.0) ** 4)
        return hp * lp * peak_db(f, 980.0, 290.0, 4.5) * peak_db(f, 1950.0, 420.0, 1.8)

    sig = spectral_shape(raw, horn_bell)
    sig = smooth_fade(sig, 0.014, 0.048)
    return normalize(sig, 0.86)


def write_ogg(name, samples):
    os.makedirs(OUT_DIR, exist_ok=True)
    out_ogg = os.path.join(OUT_DIR, f"{name}.ogg")
    pcm = np.clip(samples * 32767.0, -32767, 32767).astype("<i2")
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        wav_path = tf.name
    try:
        with wave.open(wav_path, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(SR)
            wf.writeframes(pcm.tobytes())
        subprocess.run(
            ["sndfile-convert", "-vorbis", wav_path, out_ogg],
            check=True,
        )
    finally:
        if os.path.exists(wav_path):
            os.unlink(wav_path)
    rms_db = 20.0 * math.log10(max(1e-9, float(np.sqrt(np.mean(samples ** 2)))))
    pk_db = 20.0 * math.log10(max(1e-9, float(np.max(np.abs(samples)))))
    sz = os.path.getsize(out_ogg)
    print(f"  {name}.ogg: {len(samples) / SR:.2f}s, {sz / 1024:.1f} KB, RMS {rms_db:.1f} dB, peak {pk_db:.1f} dB")


def main():
    print("Murat 131 sesleri uretiliyor ->", OUT_DIR)
    write_ogg("car_start", gen_start())
    write_ogg("car_idle", gen_idle())
    write_ogg("car_drive", gen_drive())
    write_ogg("car_horn", gen_horn())


if __name__ == "__main__":
    main()
