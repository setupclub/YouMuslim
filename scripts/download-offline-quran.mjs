#!/usr/bin/env node
/**
 * YouMuslim — Offline Quran Bundler (All 114 Surahs, 30 Paras & 7 Translations)
 *
 * Downloads the complete Quran text (6,236 ayahs) in Arabic plus all 6 translation
 * editions from api.alquran.cloud and writes ultra-compact JSON packs into
 * dist/offline-quran/ so Capacitor bundles them directly inside the Android APK
 * and iOS IPA. Users can then read the entire Quran (Surah & Para) and Verse of
 * the Day 100% offline with zero internet required.
 */
import fs from 'node:fs';
import path from 'node:path';

const API_BASE = 'https://api.alquran.cloud/v1/quran';
const OUT_DIR = path.join(process.cwd(), 'dist', 'offline-quran');
const FORCE = process.argv.includes('--force');

const EDITIONS = [
  { lang: 'ar', id: 'quran-uthmani', label: 'Arabic (Uthmani)' },
  { lang: 'bn', id: 'bn.bengali', label: 'Bangla (Muhiuddin Khan)' },
  { lang: 'en', id: 'en.asad', label: 'English (Muhammad Asad)' },
  { lang: 'hi', id: 'hi.hindi', label: 'Hindi (Suhel Farooq Khan)' },
  { lang: 'ur', id: 'ur.jalandhry', label: 'Urdu (Fateh Muhammad Jalandhry)' },
  { lang: 'id', id: 'id.indonesian', label: 'Indonesian (Ministry of Religious Affairs)' },
  { lang: 'ms', id: 'ms.basmeih', label: 'Malay (Abdullah Muhammad Basmeih)' },
];

fs.mkdirSync(OUT_DIR, { recursive: true });

function isValidLocalFile(filePath, lang) {
  if (!fs.existsSync(filePath)) return false;
  try {
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (lang === 'ar') {
      return Array.isArray(data.surahs) && data.surahs.length === 114;
    }
    return Array.isArray(data.s) && data.s.length === 114;
  } catch {
    return false;
  }
}

async function fetchWithRetry(url, attempts = 3) {
  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 60_000);
    try {
      const res = await fetch(url, {
        signal: ctrl.signal,
        headers: { 'User-Agent': 'YouMuslim-Offline-Bundler/2.0' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!json || !json.data || !Array.isArray(json.data.surahs) || json.data.surahs.length !== 114) {
        throw new Error('Incomplete surahs payload');
      }
      return json.data.surahs;
    } catch (err) {
      lastErr = err;
      if (i < attempts) {
        console.warn(`  Retry ${i}/${attempts - 1} for ${url} (${err.message})...`);
        await new Promise((r) => setTimeout(r, 1500 * i));
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

async function run() {
  console.log('Downloading complete offline Quran pack (114 Surahs, 30 Paras, 7 languages)...');
  const readyLangs = [];
  let totalAyahs = 0;

  for (const ed of EDITIONS) {
    const dest = path.join(OUT_DIR, `${ed.lang}.json`);
    if (!FORCE && isValidLocalFile(dest, ed.lang)) {
      console.log(`  [cached] ${ed.lang}.json (${ed.label})`);
      readyLangs.push(ed.lang);
      continue;
    }
    console.log(`  [fetch]  ${ed.label} (${ed.id})...`);
    const surahs = await fetchWithRetry(`${API_BASE}/${ed.id}`);
    let payload;
    if (ed.lang === 'ar') {
      const compact = surahs.map((s) => {
        const ayahs = (s.ayahs || []).map((a) => [
          Number(a.numberInSurah),
          Number(a.number),
          Number(a.juz || 1),
          String(a.text || ''),
        ]);
        totalAyahs += ayahs.length;
        return {
          n: Number(s.number),
          en: String(s.englishName || ''),
          ar: String(s.name || ''),
          m: String(s.englishNameTranslation || ''),
          r: String(s.revelationType || ''),
          a: ayahs,
        };
      });
      payload = { v: 1, ed: ed.id, surahs: compact };
    } else {
      const compact = surahs.map((s) => (s.ayahs || []).map((a) => String(a.text || '')));
      payload = { v: 1, ed: ed.id, s: compact };
    }
    const raw = JSON.stringify(payload);
    fs.writeFileSync(dest, raw, 'utf8');
    console.log(`  [saved]  ${ed.lang}.json (${(raw.length / 1024).toFixed(0)} KB)`);
    readyLangs.push(ed.lang);
  }

  const manifest = {
    v: 1,
    langs: readyLangs,
    surahs: 114,
    ayahs: totalAyahs || 6236,
    builtAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`Offline Quran pack ready in dist/offline-quran/ (${readyLangs.length}/7 languages).`);
}

run().catch((err) => {
  console.error('[ERROR] Failed to download offline Quran pack:', err.message || err);
  process.exit(1);
});
