/* ═══════════════════════════════════════════════════════════════════════════
   FÜHRERSCHEIN 2026 GOLD (TR / DE) — MAIN APPLICATION ENGINE v3.0
   Includes:
   1. Multi-Input Number Questions (e.g. 2.2.30-202, 2.2.30-203)
   2. Official TÜV (B, C, CE, Combo, Mistakes) & Official IHK Kod 95 Engine
   3. Encrypted content (kilit.js + sw.js, AES-256-GCM), Timer Auto-Pause on Tab Switch, Full Sidebar List
═══════════════════════════════════════════════════════════════════════════ */

const DB = Array.isArray(window.QUESTIONS_DB) ? window.QUESTIONS_DB : [];
const STORAGE_KEY = 'FAHRSCHULE_GOLD_PROGRESS_V1';

// ── State Management ─────────────────────────────────────────────────────
let state = {
  // qStats[code] = { status: 'wrong' | 'learning' | 'learned', correctStreak: 0..3, wrongCount: 0, lastSeen: ts }
  qStats: {},
  starred: {},
  examHistory: [],
  alwaysShowDE: false
};

// Study View State
let studyFiltered = [...DB];
let studyIndex = 0;
let studySelectedChoices = new Set();
let studyNumberValues = ['']; // Array supporting 1 or 2+ number inputs
let studyActiveNumIdx = 0;
let studyRevealed = false;
let studyLocalShowDE = false;
let studyShuffledOptions = [];
let studySonuc = null;
let studyBakildi = false; // bu soruda "Doğru cevabı gör" kullanıldı mı (aralıklı tekrar) // son "Cevabı kontrol et" sonucunun özeti (geri bildirim kutusu için)
let sinavSonDakikaUyarildi = false;

// Exam View State
let selectedExamMode = 'B'; // 'B' | 'C' | 'CE' | 'COMBO' | 'KOD95'
let comboStages = ['B', 'C', 'CE'];
let comboCurrentStageIdx = 0;
let activeExamClass = 'B';
let isMistakesExamActive = false;
let examSmartWeightedActive = false;
let examQuestions = [];
let examIdx = 0;
let examAnswers = new Map(); // code -> { selected: Set, numberVals: string[] }
let examActiveNumIdx = 0;
let examFlags = new Set();
let examVideoState = new Map(); // code -> { plays: 0, unlockedOptions: false }
let examOptionOrder = new Map(); // code -> shuffled array of answers_tr
let examLocalShowDE = false;
let examTimerInterval = null;
let examSecondsLeft = 45 * 60;
let examPaused = false;

// Tarayıcı geri tuşuyla gezinme durumu (bkz. gecmisiBaslat)
const GORUNUMLER = ['dashboard', 'konular', 'study', 'exam', 'cheatsheet', 'stats'];
let aktifGorunum = 'dashboard';
let aktifSekme = 'dashboard';
let gecmisHazir = false;

// ── v42: sade görünüm ortak parçaları ────────────────────────────────────
const IKON = {
  ana: '<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  calis: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11"/>',
  sinav: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',
  rehber: '<path d="M12 3v18M12 5h6l2.500 2.500L18 10h-6M12 11H6l-2.500 2.500L6 16h6"/>',
  kisi: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1-4 4-6 8-6s7 2 8 6"/>',
  ay: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>',
  gunes: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M5 5l1.700 1.700M17.300 17.300 19 19M19 5l-1.700 1.700M6.700 17.300 5 19"/>',
  sag: '<path d="m9 5 7 7-7 7"/>', sol: '<path d="m15 5-7 7 7 7"/>', kapat: '<path d="M6 6l12 12M18 6 6 18"/>', tik: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  ses: '<path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6"/>', bayrak: '<path d="M6 21V4h11l-2 4 2 4H6"/>',
  yildiz: '<path d="m12 4 2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z"/>',
  tekrar: '<path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/>', hata: '<circle cx="12" cy="12" r="9"/><path d="M12 7.500v5.500M12 16.500v.1"/>',
  sayi: '<path d="M9 4 7 20M17 4l-2 16M4 9h16M3.500 15h16"/>', buyut: '<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/>', bes: '<path d="M16 5H9l-1 6c4-2 8 0 8 4s-5 6-9 3"/>',
  tuzak: '<path d="M12 4 2.500 20h19zM12 10v4.500M12 17.300v.1"/>', yeni: '<circle cx="12" cy="12" r="8.500" stroke-dasharray="3 3.500"/>'
};
const ikon = ad => `<svg class="ik" viewBox="0 0 24 24" aria-hidden="true">${IKON[ad]}</svg>`;
const sayiYaz = n => Number(n).toLocaleString('tr-TR');
const cubukHtml = (oran, sinif = '') => `<span class="cubuk ${sinif}" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, oran))}%"></i></span>`;
// Verideki adların başında emoji olabilir ("Park ve durma"); ekranda yalnız ad yazılır
const adSade = s => String(s || '').replace(/^[^\p{L}\p{N}]+/u, '');

// Uygulamanın her ekranı seçili sınıfa göre çalışır (cihazda saklanır)
const SINIF_KEY = 'FAHRSCHULE_SINIF_V1';
const SINIFLAR = { 'Klasse B': ['B', 'B'], 'Klasse C': ['C', 'C'], 'Klasse CE': ['CE', 'CE'], 'Kod 95': ['Kod 95', 'KOD95'] }; // ad → [kısa ad, sınav modu]
let aktifSinif = (() => {
  try {
    const s = localStorage.getItem(SINIF_KEY); if (SINIFLAR[s]) return s;
    const k = JSON.parse(localStorage.getItem('FAHRSCHULE_SON_KONUM_V1') || 'null');
    return k && SINIFLAR[k.sinif] ? k.sinif : 'Klasse B';
  } catch (_) { return 'Klasse B'; }
})();
selectedExamMode = SINIFLAR[aktifSinif][1];
function sinifSec(sinif) {
  if (!SINIFLAR[sinif]) return;
  aktifSinif = sinif; selectedExamMode = SINIFLAR[sinif][1];
  try { localStorage.setItem(SINIF_KEY, sinif); } catch (_) {}
  sayiSinifSec(sinif);
  gorunumuTazele();
  document.querySelector(`.view-section.active .sinif [data-sinif="${sinif}"]`)?.focus({ preventScroll: true });
}
function sinifSeciciHtml() {
  return `<div class="sinif" role="group" aria-label="Sınıf">${Object.entries(SINIFLAR).map(([ad, [kisa]]) =>
    `<button type="button" data-sinif="${ad}" class="${ad === aktifSinif ? 'on' : ''}" aria-pressed="${ad === aktifSinif}" onclick="sinifSec('${ad}')">${kisa}</button>`).join('')}</div>`;
}
// Sınavda çıkan bütün sorular: temel + sınıfın kendi soruları ("sinav:Klasse B" süzgeci)
const sinavSuzgeci = (sinif = aktifSinif) => sinif === 'Kod 95' ? 'Kod 95' : 'sinav:' + sinif;
const suzgecHavuzu = suzgec => DB.filter(q => questionBelongsToClass(q, suzgec) && !isEskiKod95(q));
const TEMEL_KONULAR = [['Tehlikeler', '1.1'], ['Trafik kuralları', '1.2'], ['Geçiş önceliği', '1.3'], ['Levhalar', '1.4'], ['Çevre ve sürücü', '1.5,1.8']];
const SINIF_KONULARI = [['Güvenli sürüş', '2.1'], ['Yol kuralları', '2.2'], ['Levhalar', '2.4'], ['Belge ve çevre', '2.5,2.6,2.8'], ['Araç tekniği', '2.7']];
const KOD95_KONULAR = [['Teknik ve yük', 'Kod 95 KB1'], ['Takograf ve mevzuat', 'Kod 95 KB2'], ['Sağlık ve lojistik', 'Kod 95 KB3']];
// [grup süzgeci, başlık, [[konu adı, konu süzgeci], …]]
function konuGruplari(sinif = aktifSinif) {
  if (sinif === 'Kod 95') return [['Kod 95', 'Kod 95 soruları', KOD95_KONULAR]];
  const yap = (s, L) => L.map(([ad, onek]) => [ad, `konu:${s}:${onek}`]);
  return [['Grundstoff', 'Temel sorular', yap('Grundstoff', TEMEL_KONULAR)], [sinif, `${SINIFLAR[sinif][0]} soruları`, yap(sinif, SINIF_KONULARI)]];
}
function suzgecAdi(sinif, durum) {
  const d = { due: 'Bugünkü tekrar', wrong: 'Hatalarım', starred: 'Kaydettiklerim', trap: 'Tuzak sorular', unseen: 'Çözmediklerim', learning: 'Gelişenler', learned: 'Öğrendiklerim', ozel: ozelListe ? ozelListe.ad : 'Özel liste', eski: 'Eski Kod 95 soruları' }[durum];
  if (d) return d;
  for (const s of Object.keys(SINIFLAR)) for (const [grup, ad, konular] of konuGruplari(s)) {
    if (grup === sinif) return ad;
    const k = konular.find(x => x[1] === sinif); if (k) return k[0];
  }
  return String(sinif).startsWith('sinav:') ? `${SINIFLAR[sinif.slice(6)]?.[0] || ''} sınavı soruları` : 'Bütün sorular';
}
// cozulen: en az bir kez çözülmüş · ogrenilen: 3 aşamayı bitirmiş · yuzde: hazırlık (gelişenler yarım sayılır)
function sayim(liste) {
  const s = { n: liste.length, cozulen: 0, ogrenilen: 0, hata: 0, yuzde: 0 }; let gelisen = 0;
  liste.forEach(q => {
    const b = getLeitnerBox(q.code);
    if (b !== 'unseen') s.cozulen++;
    if (b === 'learned') s.ogrenilen++; else if (b === 'learning') gelisen++; else if (b === 'wrong') s.hata++;
  });
  s.yuzde = s.n ? Math.min(100, Math.round((s.ogrenilen + gelisen * 0.5) / s.n * 100)) : 0;
  return s;
}
function konuSatiri(ad, suzgec) {
  const s = sayim(suzgecHavuzu(suzgec)), bitti = s.n && s.cozulen === s.n;
  if (!s.n) return '';
  return `<button type="button" class="konu" onclick="openClassStudy('${suzgec}')"><span>${esc(ad)}</span><small>${bitti ? 'Hepsi çözüldü' : `${sayiYaz(s.cozulen)} / ${sayiYaz(s.n)}`}</small>${cubukHtml(s.cozulen / s.n * 100, bitti ? 'tam' : '')}</button>`;
}
function hazirlikHtml() {
  const s = sayim(suzgecHavuzu(sinavSuzgeci())), kalan = s.n - s.ogrenilen;
  return `<section class="hazir"><strong>%${s.yuzde}</strong><p>${SINIFLAR[aktifSinif][0]} sınavına hazırlık<br><span>${kalan ? `Öğrenilecek ${sayiYaz(kalan)} soru var` : 'Bütün soruları öğrendin'}</span></p>${cubukHtml(s.yuzde)}</section>`;
}
function haftaHtml(baslik) {
  const hedef = state.gunlukHedef || 30, bugun = new Date(), bas = new Date(bugun); bas.setDate(bugun.getDate() - (bugun.getDay() + 6) % 7);
  let toplam = 0;
  const gunler = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].map((ad, i) => {
    const g = new Date(bas); g.setDate(bas.getDate() + i);
    const n = gunlukDeger(bugunAnahtar(g)), simdi = bugunAnahtar(g) === bugunAnahtar(bugun); toplam += n;
    return `<div class="${simdi ? 'bugun' : ''}" title="${n} soru"><i><i style="height:${Math.min(100, n / hedef * 100)}%"></i></i>${ad}</div>`;
  }).join('');
  const seri = calismaSerisi(), n = gunlukDeger(bugunAnahtar());
  const yazi = baslik === 'Bugün' ? `${sayiYaz(n)} / ${hedef} soru` : `${sayiYaz(toplam)} soru`;
  return `<section class="kutu bugun-k"><h2>${baslik}<span>${yazi}</span>${seri > 1 ? `<small>${seri} gün üst üste</small>` : ''}</h2><div class="hafta">${gunler}</div></section>`;
}
const soruResmi = q => (q.media?.images || [])[0] || (q.media?.posters || [])[0] || '';
function konuKisa(q) {
  if (!isKod95Question(q)) return konuAdi(konuAnahtari(q), q);
  return (KOD95_KONULAR.find(k => q.classes.includes(k[1])) || ['Kod 95'])[0];
}
// Seçili sınıfta kaldığın yer: önce son çalışılan soru, o başka sınıftansa bu sınıftaki en yeni konum
function devamBilgisi() {
  const suzgecler = new Set([sinavSuzgeci(), ...konuGruplari().flatMap(([g, , k]) => [g, ...k.map(x => x[1])])]);
  const k = sonKonumOku(), kq = k && DB.find(x => x.code === k.code);
  if (kq && (suzgecler.has(k.sinif) || (k.sinif === 'ALL' && questionBelongsToClass(kq, sinavSuzgeci()))))
    return { q: kq, alt: `${suzgecAdi(k.sinif, k.durum)}, ${k.sira} / ${k.toplam}`, ac: 'kaldiginYerdenDevam()' };
  let en = null;
  for (const [anahtar, v] of Object.entries(filtreKonumOku())) {
    const p = anahtar.split('|');
    if (suzgecler.has(p[0]) && p[1] === 'ALL' && p[2] === 'ALL' && p[3] === 'ALL' && (!en || v.ts > en.ts)) en = { s: p[0], code: v.code, ts: v.ts };
  }
  if (en) {
    const L = suzgecHavuzu(en.s), i = L.findIndex(x => x.code === en.code);
    if (i >= 0) return { q: L[i], alt: `${suzgecAdi(en.s)}, ${i + 1} / ${L.length}`, ac: `openClassStudy('${en.s}')` };
  }
  const [grup, ad] = konuGruplari()[0], L = suzgecHavuzu(grup);
  return { q: L[0], alt: `${ad}, ${sayiYaz(L.length)} soru`, ac: `openClassStudy('${grup}')`, ilk: true };
}
function gorunumuTazele() {
  if (aktifGorunum === 'dashboard') refreshDashboard();
  else if (aktifGorunum === 'konular') renderKonular();
  else if (aktifGorunum === 'exam') renderSinavKurulum();
  else if (aktifGorunum === 'stats') renderStatsView();
}
// Hazır listeler (tekrar, hatalar…) seçili sınıfın sınav sorularında açılır
function listeAc(durum, puan = 'ALL') {
  aramaVeTuruSifirla();
  document.getElementById('study-class-filter').value = sinavSuzgeci();
  document.getElementById('study-points-filter').value = puan;
  document.getElementById('study-status-filter').value = durum;
  applyStudyFilters();
  switchView('study');
}
function soruAra(metin) {
  const m = String(metin || '').trim(); if (!m) return;
  resetStudyFilters();
  document.getElementById('study-search').value = m;
  applyStudyFilters();
  switchView('study');
}
function karoHtml(ikonAd, n, ad, tikla, sinif = '') {
  return `<button type="button" class="${sinif}" onclick="${tikla}"><b>${sayiYaz(n)}</b>${ikon(ikonAd)}<span>${ad}</span></button>`;
}
// Konu süzgeçleri (Temel → Trafik kuralları…) soru listesindeki seçime de eklenir; kaldığın yer her konu için ayrı tutulur
function konuSecenekleriEkle() {
  const sec = document.getElementById('study-class-filter');
  if (!sec || sec.querySelector('optgroup')) return;
  const grup = (ad, L) => { const g = document.createElement('optgroup'); g.label = ad; L.forEach(([m, v]) => { const o = document.createElement('option'); o.value = v; o.textContent = m; g.appendChild(o); }); sec.appendChild(g); };
  grup('Sınavda çıkanlar', ['Klasse B', 'Klasse C', 'Klasse CE'].map(s => [`${SINIFLAR[s][0]} sınavı (temel + ${SINIFLAR[s][0]})`, 'sinav:' + s]));
  grup('Temel sorular', konuGruplari('Klasse B')[0][2]);
  ['Klasse B', 'Klasse C', 'Klasse CE'].forEach(s => grup(`${SINIFLAR[s][0]} soruları`, konuGruplari(s)[1][2].filter(k => suzgecHavuzu(k[1]).length)));
}

// ── Çalış ekranı: konular ve hazır listeler ──
function renderKonular() {
  const kap = document.getElementById('konular-icerik');
  if (!kap) return;
  const h = suzgecHavuzu(sinavSuzgeci()), say = f => h.filter(f).length;
  const arama = document.getElementById('konu-ara')?.value || '';
  kap.innerHTML = `<div class="bas"><h1>Çalış</h1>${sinifSeciciHtml()}</div>
    <form class="ara" role="search" onsubmit="event.preventDefault(); soruAra(this.elements.ara.value)"><input id="konu-ara" name="ara" type="search" class="input-control" placeholder="Kelime ya da soru kodu ara" aria-label="Soru ara" value="${esc(arama)}" /><button class="btn btn-outline" type="submit">Ara</button></form>
    <div class="cift${konuGruplari().length < 2 ? ' tek' : ''}">${konuGruplari().map(([grup, ad, konular]) => `<section><h2>${ad}<button type="button" class="hepsi" onclick="openClassStudy('${grup}')">Hepsi, ${sayiYaz(suzgecHavuzu(grup).length)} soru</button></h2><div class="kutu satirlar">${konular.map(([k, s]) => konuSatiri(k, s)).join('')}</div></section>`).join('')}</div>
    <h2 class="liste-baslik">Hazır listeler</h2>
    <div class="uc alti">${karoHtml('tekrar', say(q => tekrarZamaniGeldi(q.code)), 'Bugünkü tekrar', "listeAc('due')")}${karoHtml('hata', say(q => getLeitnerBox(q.code) === 'wrong'), 'Hatalarım', "listeAc('wrong')", 'kirmizi')}${karoHtml('yildiz', say(q => state.starred[q.code]), 'Kaydettiklerim', "listeAc('starred')")}${karoHtml('yeni', say(q => getLeitnerBox(q.code) === 'unseen'), 'Çözmediklerim', "listeAc('unseen')")}${aktifSinif === 'Kod 95' ? '' : karoHtml('bes', say(q => q.points === 5), '5 puanlıklar', "listeAc('ALL', '5')")}${karoHtml('tuzak', say(q => q.is_trap), 'Tuzak sorular', "listeAc('trap')")}</div>
    <p class="dipnot">Konuların yanındaki sayı, en az bir kez çözdüğün soruları gösterir.</p>`;
}

// ── Sınav kurulum ekranı ──
let gecmisHepsi = false;
function renderSinavKurulum() {
  const kap = document.getElementById('sinav-kurulum');
  if (!kap) return;
  const mod = SINIFLAR[aktifSinif][1], cfg = EXAM_CONFIG[mod], kisa = SINIFLAR[aktifSinif][0];
  const olcu = cfg.isIHK ? [['50', 'soru'], ['90', 'dakika'], ['%50', 'puan yeter']] : [[cfg.total, 'soru'], ['45', 'dakika'], ['10', 'hata puanı hakkı']];
  const not = cfg.isIHK ? 'Puanların en az yarısını alan geçer. DIHK cevap anahtarı yayımlamaz; buradaki cevaplar resmî değildir.'
    : `${cfg.grundCount} temel, ${cfg.classCount} ${kisa} sorusu çıkar. 5 puanlık iki soruyu yanlış yaparsan kalırsın.`;
  const satir = (ad, alt, tikla) => `<button type="button" onclick="${tikla}"><span>${ad}<small>${alt}</small></span>${ikon('sag')}</button>`;
  const L = state.examHistory, goster = gecmisHepsi ? L : L.slice(0, 3);
  kap.innerHTML = `<section><h1>Deneme sınavı</h1>${sinifSeciciHtml()}<div class="olcu">${olcu.map(([n, ad]) => `<div><b>${n}</b>${ad}</div>`).join('')}</div>
      <p>${not}</p><button type="button" class="btn btn-primary dugme" onclick="selectExamMode('${mod}'); startSelectedExam(false)">Sınavı başlat</button></section>
    <section><h2>Başka sınavlar</h2><div class="kutu gecmis">${satir('Eksiklerime göre', 'Çözmediğin ve yanlış yaptığın sorular önce gelir', `selectExamMode('${mod}'); startSelectedExam(true)`)}${satir('Hatalarımdan', 'Yanlış yaptıkların ve kaydettiklerin, 30 dakika', `selectExamMode('${mod}'); startMistakesExam()`)}${cfg.isIHK ? '' : satir('B, C ve CE art arda', 'Birini geçince sıradaki başlar', "selectExamMode('COMBO'); startSelectedExam(false)")}</div>
      <h2>Son sınavların</h2>${L.length ? `<div class="kutu gecmis">${goster.map(sinavGecmisSatiri).join('')}</div>${L.length > 3 ? `<button type="button" class="hepsi" onclick="gecmisHepsi = !gecmisHepsi; renderSinavKurulum()">${gecmisHepsi ? 'Daha az göster' : `Hepsini göster (${L.length})`}</button>` : ''}` : '<p>Henüz bitirdiğin bir sınav yok.</p>'}</section>`;
}
function sinavGecmisSatiri(h) {
  const m = String(h.date || '').match(/^(\d+)\.(\d+)\.(\d{4})/);
  const gun = m ? new Date(+m[3], m[2] - 1, +m[1]).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' }) : String(h.date || '');
  const ad = /Hata/.test(h.mode) ? 'Hatalarımdan' : (String(h.mode).match(/Klasse (CE|C|B)|Kod 95/) || ['', ''])[1] || (/Kod 95/.test(h.mode) ? 'Kod 95' : '');
  return `<div><span>${esc(ad ? `${ad}, ${gun}` : gun)}<small>${h.correctCount} / ${h.total} doğru, ${h.isIHK ? `${h.earnedPoints} / ${h.totalPointsPossible} puan` : `${h.wrongPoints} hata puanı`}</small></span><em class="${h.passed ? 'iyi' : 'kotu'}">${h.passed ? 'Geçtin' : 'Kaldın'}</em></div>`;
}
function sinavdanCik() {
  switchView('dashboard');
  kisaBildirim('Sınav duraklatıldı. Süre durdu, istediğin zaman devam edebilirsin.');
}

// ── Rehber rafı ──
function renderRehberRaf() {
  const kap = document.getElementById('rehber-raf');
  if (!kap) return;
  const levha = ['1-4-41-129', '1-4-40-006', '1-4-41-006', '1-4-41-024', '1-4-40-012', '1-4-41-001'];
  const karo = (b, ornek, ad, alt) => `<button type="button" onclick="rehberSec('${b}')"><span class="ornek">${ornek}</span><b>${ad}</b><small>${alt}</small></button>`;
  kap.innerHTML = `<h1>Rehber</h1><div class="raf"><button type="button" class="gen" onclick="rehberSec('levhalar')"><span class="levhalar">${levha.map(l => `<img src="media/${l}.jpg" alt="" />`).join('')}</span><b>Levhalar</b><small>${gorselKartlar().length} resimli kart</small></button>
    ${karo('sayilar', '1,6 mm', 'Sayılar', `Yazarak cevaplanan ${sayiKodlari(sayiGruplari('ALL')).length} soru`)}${karo('mesafe', '50 km/h<i></i>40 m', 'Fren mesafesi', 'Hızı seç, metreyi gör')}${karo('kamyon', '4,5 saat', 'Kamyon kuralları', 'C ve CE sınıfı')}${karo('kelimeler', 'Vorfahrt', 'Almanca kelimeler', 'Sınavda sık geçenler')}</div>`;
}

// ── Soru ekranı ortak parçaları (çalışma ve sınav) ──
function sikHtml(a, i, { key, tikla, sinif = '', etiket = '', secili = false, kapali = false }) {
  const harf = String.fromCharCode(65 + i); // resimli şıkta harf yazılır: açıklama ve Almanca metin A/B/C diye söz eder
  return `<div class="sik ${sinif}" role="checkbox" aria-checked="${secili}" data-key="${esc(key)}" ${kapali ? 'aria-disabled="true"' : `tabindex="0" onclick="${tikla}" onkeydown="if (event.key === ' ' && event.target === this) { event.preventDefault(); this.click(); }"`}>
    <span class="kare" aria-hidden="true">${ikon(sinif === 'yanlis' ? 'kapat' : 'tik')}</span>
    <div class="sik-metin">${a.img ? `<b class="sik-harf">${harf}</b>` : ''}${sikResmiHtml(a)}${a.text ? `<span>${esc(a.text)}</span>` : ''}${sadeSikHtml(a)}${etiket ? `<small class="sik-not">${etiket}</small>` : ''}</div></div>`;
}
function soruMetniHtml(q, showDE) {
  return `<h1>${esc(q.question_tr)}</h1>${q.pretext_tr ? `<p class="soru-ek">${esc(q.pretext_tr)}</p>` : ''}${sadeSoruHtml(q)}${showDE && q.question_de ? `<p class="soru-de" lang="de">${esc(q.question_de)}</p>` : ''}`;
}
function puanMetni(q) {
  const n = (q.answers_tr || []).filter(a => a.is_correct).length;
  return `${q.points} puan` + (q.type === 'number' || !n ? '' : `<i>, ${isKod95Question(q) ? n + ' doğru şık' : 'çok seçmeli'}</i>`);
}
function sayiGirisHtml(q, vals, { onek, aktif, kapali = false, yaz, enter = '', tus }) {
  const inputs = (Array.isArray(q.number_inputs) && q.number_inputs.length) ? q.number_inputs : [{}];
  return `<div class="number-answer-box">${inputs.map((inp, i) => {
    const once = inp.label_before || inp.label || '', sonra = inp.label_after || inp.unit || '';
    return `<label class="number-input-line">${once ? `<span>${esc(once)}</span>` : ''}<input id="${onek}-num-input-${i}" type="text" inputmode="decimal" autocomplete="off" class="num-field" value="${esc(vals[i] ?? '')}" placeholder="?" aria-label="${esc(`Cevap ${once} ${sonra}`.trim())}" ${kapali ? 'readonly' : `onfocus="${aktif} = ${i}" oninput="${aktif} = ${i}; ${yaz(i)}" ${enter ? `onkeydown="if (event.key === 'Enter') { event.preventDefault(); ${enter} }"` : ''}`} />${sonra ? `<span>${esc(sonra)}</span>` : ''}</label>`;
  }).join('')}${kapali ? '' : `<div class="numpad-grid">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', ',', '⌫'].map(k => `<button type="button" class="numpad-key" ${k === '⌫' ? 'aria-label="Sil"' : ''} onclick="${tus(k)}">${k}</button>`).join('')}</div>`}</div>`;
}
let soruDonus = null; // sorudan ✕ ile çıkınca dönülecek ekran
function soruKapat() { const d = soruDonus || { view: 'dashboard' }; switchView(d.view, d.tab && d.tab !== d.view ? d.tab : null); }
function kontrolDurumu() {
  const b = document.getElementById('kontrol-dugme'); if (!b) return;
  const q = studyFiltered[studyIndex];
  b.disabled = q?.type === 'number' ? !studyNumberValues.some(v => String(v ?? '').trim()) : studySelectedChoices.size === 0;
}
let studyNeden = false;
function panelHtml(q) {
  if (!studyRevealed) return `<div class="iki-d"><button type="button" class="btn btn-outline" onclick="peekStudyCorrectAnswer()">Cevabı gör</button><button type="button" id="kontrol-dugme" class="btn btn-primary dugme" onclick="checkStudyAnswer()" disabled>Kontrol et</button></div>`;
  const s = studySonuc, [uzun, ipucu] = String(q.explanation_tr || '').split('İpucu:').map(x => x.trim());
  const sayi = q.type === 'number' && !(s && s.dogru) ? `<p class="ipucu">Doğru cevap: ${esc(sayiCevabi(q))}</p>` : '';
  const son = studyIndex >= studyFiltered.length - 1;
  return `<div role="status" id="study-sonuc"><h2>${s ? (s.dogru ? 'Doğru' : 'Yanlış') : 'Doğru cevap'}</h2>${sayi}${ipucu && studyNeden ? `<p>${esc(uzun)}</p>` : ''}<p class="${ipucu ? 'ipucu' : ''}">${esc(ipucu || uzun)}</p>
    <small class="tekrar-not">${s ? tekrarNotuHtml(s.tekrar) + ' ' : ''}Soru ${esc(q.code)}</small></div>
    <div class="iki-d">${ipucu ? `<button type="button" class="btn btn-outline" aria-expanded="${studyNeden}" onclick="studyNeden = !studyNeden; panelCiz()">${studyNeden ? 'Kısalt' : 'Neden?'}</button>` : ''}<button type="button" class="btn btn-primary dugme" onclick="selectStudyQuestion(${son ? 0 : studyIndex + 1})">${son ? 'Liste bitti, başa dön' : 'Sıradaki soru'}</button></div>`;
}
function panelCiz() {
  const p = document.getElementById('soru-panel'), q = studyFiltered[studyIndex];
  if (!p || !q) return;
  p.className = 'alt-panel' + (!studyRevealed ? '' : studySonuc && !studySonuc.dogru ? ' kotu' : ' iyi');
  p.innerHTML = panelHtml(q);
  kontrolDurumu();
}

// ── Official Exam Configs ────────────────────────────────────────────────
const EXAM_CONFIG = {
  B: {
    title: 'Klasse B (Otomobil)',
    grundCount: 20,
    classCount: 10,
    total: 30,
    classMatch: 'Klasse B'
  },
  C: {
    title: 'Klasse C (Kamyon)',
    grundCount: 10,
    classCount: 27,
    total: 37,
    classMatch: 'Klasse C'
  },
  CE: {
    title: 'Klasse CE (Tır / Çekici)',
    grundCount: 10,
    classCount: 20,
    total: 30,
    classMatch: 'Klasse CE'
  },
  KOD95: {
    title: 'Kod 95 (IHK LKW Güterkraftverkehr)',
    grundCount: 0,
    classCount: 50,
    total: 50,
    classMatch: 'Kod 95',
    isIHK: true
  },
  MISTAKES: {
    title: 'Hatalarımdan sınav',
    grundCount: 0,
    classCount: 20,
    total: 20,
    classMatch: 'ALL'
  }
};

// ── Initialization ───────────────────────────────────────────────────────
// İçerik kilidi kilit.js'tedir: sorular ve medya şifreli yayınlanır, bu dosya
// ancak kilit açıldıktan sonra yüklenir. Tarayıcıda şifre tutulmaz.
// Eski sürümlerin bıraktığı istemci PIN kayıtlarını temizle.
['FAHRSCHULE_GOLD_PIN_HASH_V2', 'FAHRSCHULE_GOLD_PIN_UNLOCKED_V1'].forEach(k => {
  try { localStorage.removeItem(k); } catch (_) {}
});

// kilit.js bu dosyayı DOMContentLoaded'dan SONRA yükler; o yüzden olayı beklemeden de başlayabilmeli.
// Ama fn hemen ÇALIŞMAMALI: dosyanın aşağısındaki const'lar (SON_KONUM_KEY, FILTRE_KONUM_KEY, senkron…)
// henüz tanımlanmamış olur ("TDZ"); try/catch'ler hatayı yutar ve kayıtlı konum boş okunur.
// setTimeout ile dosyanın tamamı değerlendirildikten sonra başlat.
function onAppReady(fn) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true });
  else setTimeout(fn, 0);
}

onAppReady(() => {
  loadProgress();
  konuSecenekleriEkle();
  updateDynamicCounts();
  document.documentElement.dataset.gorunum = 'dashboard';
  updateGlobalDEButton();
  refreshDashboard();
  applyStudyFilters();

  if ('serviceWorker' in navigator) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
      reg.update();
    }).catch(() => {});
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // Only reload when upgrading from an existing service worker, never on first install!
      if (hadController && !refreshing && !sinavSuruyor()) {
        refreshing = true;
        window.location.reload();
      }
    });
  }

  document.addEventListener('keydown', handleKeyboardShortcuts);
  gecmisiBaslat();
  // Sınav çubuğu, üstteki menü çubuğunun hemen altına yapışsın
  const ustCubukOlc = () => {
    const t = document.querySelector('.topbar');
    if (t) document.documentElement.style.setProperty('--ust-cubuk', (t.offsetHeight + 14) + 'px');
  };
  ustCubukOlc();
  window.addEventListener('resize', ustCubukOlc);
});

function sanitizeLoadedState(parsed) {
  if (!parsed || typeof parsed !== 'object') return;
  if (parsed.qStats && typeof parsed.qStats === 'object' && !Array.isArray(parsed.qStats)) {
    state.qStats = parsed.qStats;
  }
  if (parsed.starred && typeof parsed.starred === 'object' && !Array.isArray(parsed.starred)) {
    state.starred = parsed.starred;
  }
  if (Array.isArray(parsed.examHistory)) {
    const sayi = v => (Number.isFinite(+v) ? +v : 0);
    state.examHistory = parsed.examHistory.filter(h => h && typeof h === 'object').slice(0, 30).map(h => ({
      date: String(h.date ?? ''), mode: String(h.mode ?? ''), passed: !!h.passed, isIHK: !!h.isIHK,
      wrongPoints: sayi(h.wrongPoints), earnedPoints: sayi(h.earnedPoints), totalPointsPossible: sayi(h.totalPointsPossible),
      fivePtWrong: sayi(h.fivePtWrong), correctCount: sayi(h.correctCount), total: sayi(h.total)
    }));
  }
  if (typeof parsed.alwaysShowDE === 'boolean') {
    state.alwaysShowDE = parsed.alwaysShowDE;
  }
  if (parsed.gunluk && typeof parsed.gunluk === 'object' && !Array.isArray(parsed.gunluk)) {
    state.gunluk = gunlukTemizle(parsed.gunluk);
  }
  if (parsed.gunlukCihaz && typeof parsed.gunlukCihaz === 'object' && !Array.isArray(parsed.gunlukCihaz)) {
    const c = {};
    for (const [id, g] of Object.entries(parsed.gunlukCihaz)) {
      if (/^[a-z0-9]{6,32}$/.test(id) && g && typeof g === 'object' && !Array.isArray(g)) c[id] = gunlukTemizle(g);
    }
    state.gunlukCihaz = c;
  }
  if ([10, 20, 30, 50].includes(parsed.gunlukHedef)) {
    state.gunlukHedef = parsed.gunlukHedef;
  }
}

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      sanitizeLoadedState(JSON.parse(raw));
    }
  } catch (e) {
    console.warn('Progress load error:', e);
  }
}

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('Progress save error:', e);
  }
  try { senkronKirlet(); } catch (_) { /* senkron bölümü henüz yüklenmediyse */ }
}

// ── Leitner Mastery Helpers (3-Streak System) ────────────────────────────
function getLeitnerBox(code) {
  const st = state.qStats[code];
  if (!st) return 'unseen';
  const streak = st.correctStreak || 0;
  if (st.status === 'wrong' || streak === 0) return 'wrong';
  if (streak >= 3) return 'learned';
  return 'learning';
}


// ── Tarayıcı geri/ileri tuşuyla gezinme ─────────────────────────────────
// Her sekme değişimi tarayıcı geçmişine yazılır; geri tuşu bir önceki ekrana ve
// oradaki kaydırma konumuna döner. Telefondaki soru çekmecesi ve büyütülmüş resim de
// geçmişe "katman" olarak yazılır, geri tuşu önce onları kapatır.
// (Değişkenler dosyanın başında tanımlı: başlangıç kodu bu satırlardan önce çalışır.)
function gecmiseYaz(durum) {
  if (!gecmisHazir) return;
  try {
    // Ayrılmadan önce bulunduğumuz ekranın kaydırma konumunu sakla
    history.replaceState(Object.assign({}, history.state, { y: window.scrollY }), '');
    const iz = '#' + durum.view + (durum.katman ? '-' + durum.katman : '');
    history.pushState(durum, '', iz);
  } catch (_) { /* geçmiş API'si yoksa sessizce geç */ }
}

function gecmisiBaslat() {
  try { history.scrollRestoration = 'manual'; } catch (_) {}
  const istenen = (location.hash || '').slice(1).split('-')[0];
  const ilk = GORUNUMLER.includes(istenen) ? istenen : 'dashboard';
  try { history.replaceState({ view: ilk, tab: ilk }, '', '#' + ilk); } catch (_) {}
  if (ilk !== 'dashboard') switchView(ilk, null, { gecmis: true });
  gecmisHazir = true;
  window.addEventListener('popstate', e => {
    const s = e.state || { view: 'dashboard', tab: 'dashboard' };
    if (lightboxAcikMi() && s.katman !== 'resim') closeLightbox(true);
    if (cekmeceAcikMi() && s.katman !== 'cekmece') closeStudyDrawer(true);
    if (s.view && (s.view !== aktifGorunum || (s.tab || s.view) !== aktifSekme)) {
      switchView(s.view, s.tab && s.tab !== s.view ? s.tab : null, { gecmis: true, y: s.y });
    }
  });
}

// ── Navigation & View Switching (Pauses Exam Timer When Leaving Exam) ────
function switchView(viewName, highlightTabName = null, secenek = {}) {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  const tabKeyYeni = highlightTabName || viewName;
  if (viewName === 'study' && aktifGorunum !== 'study') soruDonus = { view: aktifGorunum, tab: aktifSekme };
  if (!secenek.gecmis && (viewName !== aktifGorunum || tabKeyYeni !== aktifSekme)) {
    if (cekmeceAcikMi()) closeStudyDrawer(true);
    gecmiseYaz({ view: viewName, tab: tabKeyYeni });
  }
  aktifGorunum = viewName;
  aktifSekme = tabKeyYeni;
  document.documentElement.dataset.gorunum = viewName; // soru ve sınav sırasında menüler gizlenir (styles.css)

  // Pause exam timer when navigating away from exam view; resume when returning
  if (viewName !== 'exam') {
    examPaused = true;
  } else if (document.getElementById('exam-active-view')?.style.display !== 'none') {
    examPaused = false;
  }

  document.querySelectorAll('.view-section').forEach(s => s.classList.toggle('active', s.id === 'view-' + viewName));
  const sekme = viewName === 'study' ? 'konular' : viewName;
  document.querySelectorAll('.nav-tab, .bottom-nav-btn, .kisi').forEach(btn => {
    const on = btn.dataset.view === sekme;
    btn.classList.toggle('active', on);
    if (on) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
  });

  if (viewName === 'dashboard') refreshDashboard();
  if (viewName === 'konular') renderKonular();
  if (viewName === 'exam') { renderSinavKurulum(); sinavDevamKutusu(); }
  if (viewName === 'stats') renderStatsView();
  if (viewName === 'cheatsheet') rehberGoster(tabKeyYeni.startsWith('rehber-') ? tabKeyYeni.slice(7) : null);
  if (typeof secenek.y === 'number') {
    // Geri tuşuyla dönüldü: o ekrandaki eski kaydırma konumuna dön
    const y = secenek.y;
    requestAnimationFrame(() => window.scrollTo(0, y));
  } else {
    window.scrollTo({ top: 0 });
  }
}

function toggleGlobalGerman() {
  state.alwaysShowDE = !state.alwaysShowDE;
  saveProgress();
  updateGlobalDEButton();
  if (document.getElementById('view-study').classList.contains('active')) {
    renderStudyQuestion();
  }
  if (document.getElementById('view-exam').classList.contains('active') &&
      document.getElementById('exam-active-view').style.display !== 'none') {
    renderExamQuestion();
  }
}

function updateGlobalDEButton() {
  const b = document.getElementById('global-de-btn');
  if (!b) return;
  b.setAttribute('aria-checked', !!state.alwaysShowDE);
}

// ── Text-to-Speech (Checks Active View Properly!) ────────────────────────
function speakCurrentQuestion() {
  if (!('speechSynthesis' in window)) {
    alert('Tarayıcınız sesli okuma özelliğini desteklemiyor.');
    return;
  }
  window.speechSynthesis.cancel();

  let q = null;
  let useDE = state.alwaysShowDE;
  const isExamViewActive = document.getElementById('view-exam')?.classList.contains('active') &&
                           document.getElementById('exam-active-view')?.style.display !== 'none';

  if (isExamViewActive) {
    q = examQuestions[examIdx];
    useDE = useDE || examLocalShowDE;
  } else {
    q = studyFiltered[studyIndex];
    useDE = useDE || studyLocalShowDE;
  }
  if (!q) return;

  // Soru ve ardından şıklar (ekrandaki sırayla, harfleriyle) okunur.
  const almanca = useDE && !!q.question_de;
  const parcalar = [almanca ? q.question_de : [q.question_tr, q.pretext_tr].filter(Boolean).join(' ')];
  if (q.type !== 'number') {
    let siklar;
    if (almanca) siklar = q.answers_de || [];
    else siklar = (isExamViewActive ? examOptionOrder.get(q.code) : studyShuffledOptions) || q.answers_tr || [];
    siklar.forEach((a, i) => {
      const harf = String.fromCharCode(65 + i);
      const metin = (a.text || '').replace(/^-\s*/, '') || (almanca ? 'Bild' : 'resim');
      parcalar.push(almanca ? `Antwort ${harf}: ${metin}` : `${harf} şıkkı: ${metin}`);
    });
  }
  parcalar.forEach(t => {
    const utter = new SpeechSynthesisUtterance(t);
    utter.lang = almanca ? 'de-DE' : 'tr-TR';
    utter.rate = 0.96;
    window.speechSynthesis.speak(utter);
  });
}

// ── Dashboard Logic ──────────────────────────────────────────────────────
function refreshDashboard() { renderDashUst(); }

// Bir grubu (Grundstoff ya da bir sınıf) tıklayınca kaldığın yer o GRUBUN kendi filtre
// anahtarında aranırdı; ama kullanıcı çoğu zaman grubun alt konularından birinde (ör. "Trafik
// kuralları") ya da dar bir listede (Tekrar/Hatalarım/puan süzgeçli) çalışır. O yüzden önce HERHANGİ
// bir süzgeçte (dar listeler dahil) en son çalışılan soru bu gruba aitse doğrudan ona gidilir; o
// yoksa grubun kendisinin ya da alt konularının (süzgeçsiz) en son kaydı kullanılır; o da yoksa
// (hiç TAZE kayıt yok — ör. ilerleme yalnız SINAVLARDAN geldiyse, sınav hiç konum kaydetmez, ya da
// tek bir ESKİ kayıt var ama o günden beri hep başka yoldan ilerlenmiş) baştan değil, hiç görülmemiş
// (unseen) ilk soruya açılır. İKİ önemli ayrıntı:
//   1) "öğrenilmemiş" (learned olmayan) yeterli değil — gerçek veride kod sırasındaki ilk soru genelde
//      zaten bir kez denenmiş (gelişiyor/yanlış) olur, o yüzden hâlâ 1. soruda kalınırdı; asıl aranan
//      HİÇ dokunulmamış soru.
//   2) BAYAT bir kayıt (haftalarca önce, bir kerelik tıklanmış, o günden beri hiç güncellenmemiş) var
//      diye "konum bulundu" sayılmaz — yoksa applyStudyFilters() kendi (bayatlığı bilmeyen) iç araması
//      sessizce o eski soruya döner ve hiç görülmemişe hiç geçilmez. O yüzden hem bayat kayıtlar
//      enYakinZamanliKonum'da elenir, HEM DE burada sonuç kendi TAZE kararımıza göre KESİN olarak
//      (applyStudyFilters'ın kendi bulduğuna bakılmaksızın) üzerine yazılır.
const KONUM_BAYATLIK_ESIGI = 7 * 24 * 3600 * 1000; // bir haftadan eski kayıt artık "kaldığın yer" sayılmaz
function openClassStudy(clsName) {
  const en = enYakinZamanliKonum(clsName);
  aramaVeTuruSifirla();
  document.getElementById('study-class-filter').value = (en && en.s) || clsName;
  document.getElementById('study-status-filter').value = 'ALL';
  document.getElementById('study-points-filter').value = 'ALL';
  applyStudyFilters();
  if (en && en.kod) {
    const i = studyFiltered.findIndex(q => q.code === en.kod);
    if (i >= 0) selectStudyQuestion(i);
  } else if (!(en && en.s)) {
    // Taze hiçbir konum yok: applyStudyFilters'ın kendi içinde bulmuş olabileceği bayat kaydı
    // görmezden gel, hiç görülmemiş ilk soruya KESİN olarak geç.
    const ilkGorulmemis = studyFiltered.findIndex(q => getLeitnerBox(q.code) === 'unseen');
    if (ilkGorulmemis >= 0) selectStudyQuestion(ilkGorulmemis);
  }
  switchView('study');
}
function enYakinZamanliKonum(clsName) {
  const grup = konuGruplari().find(([g]) => g === clsName);
  if (!grup) return null; // zaten dar bir süzgeç (konu:... gibi): dokunma
  const taze = ts => (Date.now() - (ts || 0)) <= KONUM_BAYATLIK_ESIGI;
  // 1) Hangi süzgeçte olursa olsun (Tekrar, Hatalarım, puan süzgeçli…) en son çalışılan soru bu gruba
  //    aitse VE bu kayıt bayat değilse.
  const son = sonKonumOku();
  const sonSoru = son && DB.find(q => q.code === son.code);
  if (sonSoru && questionBelongsToClass(sonSoru, clsName) && taze(son.ts)) return { kod: son.code };
  // 2) Grubun kendisinin ya da alt konularının süzgeçsiz (Her durum/puan/tür) en son TAZE kaydı.
  const adaylar = new Set([clsName, ...grup[2].map(k => k[1])]);
  let en = null;
  for (const [anahtar, v] of Object.entries(filtreKonumOku())) {
    const p = anahtar.split('|');
    if (adaylar.has(p[0]) && p[1] === 'ALL' && p[2] === 'ALL' && p[3] === 'ALL' && taze(v.ts) && (!en || v.ts > en.ts)) en = { s: p[0], ts: v.ts };
  }
  return en;
}

// Ana ekran kısayolları önceki aramayı ve soru türünü sıfırlar (yoksa liste eksik/boş görünür)
function aramaVeTuruSifirla() {
  const tur = document.getElementById('study-type-filter'); if (tur) tur.value = 'ALL';
  const ara = document.getElementById('study-search'); if (ara) ara.value = '';
}






// ── Study Mode Logic ─────────────────────────────────────────────────────
function isEskiKod95(q) {
  return !!(q.kaynak && (q.kaynak.durum === 'eski' || q.kaynak.durum === 'bulunamadi'));
}

function isKod95Question(q) {
  return Array.isArray(q.classes) && q.classes.includes('Kod 95');
}

// Counts shown in labels are computed from the data so they never drift out of sync.
function updateDynamicCounts() {
  document.querySelectorAll('#study-class-filter option').forEach(opt => {
    if (!opt.dataset.baseLabel) opt.dataset.baseLabel = opt.textContent.trim();
    opt.textContent = `${opt.dataset.baseLabel}, ${sayiYaz(suzgecHavuzu(opt.value).length)}`;
  });
}

function questionBelongsToClass(q, clsFilter) {
  if (clsFilter === 'ALL') return true;
  if (!Array.isArray(q.classes)) return false;
  if (clsFilter.startsWith('sinav:')) return q.classes.includes('Grundstoff') || q.classes.includes(clsFilter.slice(6));
  if (clsFilter.startsWith('konu:')) { // "konu:Klasse B:2.5,2.6" → o sınıfın bu resmî bölümleri
    const [, sinif, onekler] = clsFilter.split(':');
    return q.classes.includes(sinif) && onekler.split(',').some(o => q.code.startsWith(o + '.'));
  }
  return q.classes.includes(clsFilter);
}

function applyStudyFilters() {
  const searchVal = (document.getElementById('study-search')?.value || '').trim().toLowerCase();
  const clsVal = document.getElementById('study-class-filter')?.value || 'ALL';
  const ptsVal = document.getElementById('study-points-filter')?.value || 'ALL';
  const statusVal = document.getElementById('study-status-filter')?.value || 'ALL';
  const typeVal = document.getElementById('study-type-filter')?.value || 'ALL';

  studyFiltered = DB.filter(q => {
    if (!questionBelongsToClass(q, clsVal)) return false;
    if (ptsVal !== 'ALL' && String(q.points) !== ptsVal) return false;
    if (typeVal !== 'ALL' && q.type !== typeVal) return false;

    const box = getLeitnerBox(q.code);
    // 2026 resmi havuzundan çıkarılmış eski Kod 95 soruları yalnız kendi filtresinde görünür.
    const eskiSoru = isEskiKod95(q);
    if (statusVal === 'eski') return eskiSoru && (!searchVal || `${q.code} ${q.question_tr} ${q.question_de}`.toLowerCase().includes(searchVal));
    if (eskiSoru) return false;
    if (statusVal === 'trap' && !q.is_trap) return false;
    if (statusVal === 'unseen' && box !== 'unseen') return false;
    if (statusVal === 'wrong' && box !== 'wrong') return false;
    if (statusVal === 'learning' && box !== 'learning') return false;
    // Fixed Bug #3: Box 3 ('learned') strictly filters 3/3 mastered questions only!
    if (statusVal === 'learned' && box !== 'learned') return false;
    if (statusVal === 'starred' && !state.starred[q.code]) return false;
    if (statusVal === 'due' && !tekrarZamaniGeldi(q.code)) return false;
    if (statusVal === 'ozel' && ozelListe && !ozelListe.kodlar.has(q.code)) return false;

    if (searchVal) {
      const hay = `${q.code} ${q.question_tr} ${q.question_de}`.toLowerCase();
      if (!hay.includes(searchVal)) return false;
    }
    return true;
  });

  document.getElementById('study-filter-count').textContent = `${studyFiltered.length} soru`;
  // Aynı filtreye (ör. Klasse B) dönüldüğünde baştan değil, o filtrede kalınan sorudan devam et.
  const kayitli = aramaVarMi() ? null : filtreKonumOku()[filtreAnahtari()];
  const devamIdx = kayitli ? studyFiltered.findIndex(q => q.code === kayitli.code) : -1;
  studyIndex = devamIdx >= 0 ? devamIdx : 0;
  renderStudySidebarList();
  selectStudyQuestion(studyIndex);
}

// ── Filtre bazında kaldığın yer (v27) ── her filtre birleşimi kendi son sorusunu hatırlar
const FILTRE_KONUM_KEY = 'FAHRSCHULE_FILTRE_KONUM_V1';
function filtreAnahtari(sinif, puan, durum, tur, arama) {
  const deger = (id, v) => v != null ? v : (document.getElementById(id)?.value || 'ALL');
  // Son alan eskiden arama metniydi; artık hep boş (eski kayıtlarla aynı biçim kalsın diye duruyor).
  return [deger('study-class-filter', sinif), deger('study-points-filter', puan), deger('study-status-filter', durum), deger('study-type-filter', tur), ''].join('|');
}
function aramaVarMi() {
  return !!(document.getElementById('study-search')?.value || '').trim();
}
function filtreKonumOku() {
  try { const m = JSON.parse(localStorage.getItem(FILTRE_KONUM_KEY) || '{}'); return m && typeof m === 'object' && !Array.isArray(m) ? m : {}; } catch (_) { return {}; }
}
function filtreKonumYaz(m) {
  // Eski sürümlerin arama metniyle açtığı kayıtları at (anahtarın son alanı dolu olanlar)
  const temiz = {};
  for (const [k, v] of Object.entries(m || {})) if (k.endsWith('|') && v && typeof v.code === 'string') temiz[k] = { code: v.code, ts: +v.ts || 0 };
  try { localStorage.setItem(FILTRE_KONUM_KEY, JSON.stringify(temiz)); } catch (_) {}
}
// Sınıf kartlarında çalışma satırları (v41): sınavda çıkan her soru grubu ayrı düğme, kendi ilerlemesi ve kaldığın yerle.
// Temel (Grundstoff) sorular eskiden kartlarda yoktu; oysa B sınavının 30 sorusunun 20'si onlardan gelir.

// Fixed Bug #6: Render ALL filtered questions in sidebar using fast DocumentFragment
function renderStudySidebarList() {
  const listEl = document.getElementById('study-q-list');
  if (!listEl) return;
  listEl.innerHTML = '';

  const frag = document.createDocumentFragment();
  for (let i = 0; i < studyFiltered.length; i++) {
    const q = studyFiltered[i];
    const box = getLeitnerBox(q.code);
    const isStarred = !!state.starred[q.code];

    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'q-list-item' + (i === studyIndex ? ' active' : '');
    item.dataset.idx = i;

    item.innerHTML = `<i class="nokta ${box}"></i><span><b>${esc(q.code)}${isStarred ? ', kayıtlı' : ''}</b>${esc(q.question_tr)}</span><small>${q.points} p</small>`;
    item.onclick = () => {
      selectStudyQuestion(i);
      closeStudyDrawer();
    };
    frag.appendChild(item);
  }
  listEl.appendChild(frag);
}

function selectStudyQuestion(idx) {
  if (!studyFiltered.length) {
    document.getElementById('study-question-container').innerHTML = `<div class="soru-ust"><button type="button" class="yuvar" onclick="soruKapat()" aria-label="Kapat">${ikon('kapat')}</button></div>
      <div class="bos-liste"><h1>Bu listede soru yok</h1><p>Aramayı ya da süzgeci değiştir.</p><div class="dugmeler"><button type="button" class="btn btn-outline" onclick="openStudyDrawer()">Süzgeci aç</button><button type="button" class="btn btn-primary" onclick="resetStudyFilters()">Bütün sorular</button></div></div>`;
    return;
  }

  studyIndex = Math.max(0, Math.min(idx, studyFiltered.length - 1));
  const curQ = studyFiltered[studyIndex];
  const numInputsCount = (curQ && Array.isArray(curQ.number_inputs) && curQ.number_inputs.length)
    ? curQ.number_inputs.length
    : 1;
  studySelectedChoices = new Set();
  studyNumberValues = Array(numInputsCount).fill('');
  studyActiveNumIdx = 0;
  studyRevealed = false;
  studySonuc = null;
  studyNeden = false;
  studyBakildi = false;
  studyLocalShowDE = false;
  studyShuffledOptions = curQ && Array.isArray(curQ.answers_tr)
    ? sikSirasi(curQ)
    : [];
  sonKonumKaydet(curQ);

  document.querySelectorAll('#study-q-list .q-list-item').forEach(el => {
    const match = Number(el.dataset.idx) === studyIndex;
    el.classList.toggle('active', match);
    if (match) el.scrollIntoView({ block: 'nearest' });
  });

  renderStudyQuestion();
  if (aktifGorunum === 'study') window.scrollTo({ top: 0 });
}

function resetStudyFilters() {
  document.getElementById('study-search').value = '';
  document.getElementById('study-class-filter').value = 'ALL';
  document.getElementById('study-points-filter').value = 'ALL';
  document.getElementById('study-status-filter').value = 'ALL';
  document.getElementById('study-type-filter').value = 'ALL';
  applyStudyFilters();
}

function renderStudyQuestion() {
  const container = document.getElementById('study-question-container');
  const q = studyFiltered[studyIndex];
  if (!q || !container) return;
  const showDE = state.alwaysShowDE || studyLocalShowDE, kayitli = !!state.starred[q.code], n = studyFiltered.length, medya = buildMediaHtml(q);
  container.innerHTML = `
    <div class="soru-ust"><button type="button" class="yuvar" onclick="soruKapat()" aria-label="Kapat">${ikon('kapat')}</button>${cubukHtml((studyIndex + 1) / n * 100)}
      <div class="gez"><button type="button" onclick="selectStudyQuestion(${studyIndex - 1})" ${studyIndex ? '' : 'disabled'} aria-label="Önceki soru">${ikon('sol')}</button><button type="button" class="kacinci" onclick="openStudyDrawer()" aria-label="Soru listesini aç, ${studyIndex + 1} / ${n}">${studyIndex + 1} / ${n}</button><button type="button" onclick="selectStudyQuestion(${studyIndex + 1})" ${studyIndex < n - 1 ? '' : 'disabled'} aria-label="Sonraki soru">${ikon('sag')}</button></div></div>
    <div class="soru${medya ? '' : ' resimsiz'}">${medya}<div class="govde">${soruMetniHtml(q, showDE)}
      <div class="arac"><span>${studyRevealed ? `${q.points} puan` : puanMetni(q)}</span>${studyRevealed ? '<button type="button" onclick="peekStudyCorrectAnswer()">Yeniden dene</button>' : ''}<button type="button" class="${showDE ? 'on' : ''}" aria-pressed="${showDE}" onclick="toggleStudyLocalDE()">Almanca</button><button type="button" class="ikon" onclick="speakCurrentQuestion()" aria-label="Sesli oku">${ikon('ses')}</button><button type="button" class="ikon${kayitli ? ' kayitli' : ''}" aria-pressed="${kayitli}" onclick="toggleStar('${esc(q.code)}')" aria-label="Soruyu kaydet">${ikon('yildiz')}</button></div>
      ${buildStudyAnswerAreaHtml(q)}${showDE ? buildGermanReferenceHtml(q, studyRevealed) : ''}${buildKaynakNotuHtml(q)}</div>
      <div id="soru-panel" class="alt-panel"></div>${studyRevealed && q.type === 'number' ? sayiAilesiHtml(q) : ''}</div>`;
  panelCiz();
}

function toggleStudyLocalDE() {
  studyLocalShowDE = !studyLocalShowDE;
  renderStudyQuestion();
}

function peekStudyCorrectAnswer() {
  const q = studyFiltered[studyIndex];
  if (!q) return;
  studySonuc = null; // "Doğru cevabı gör" bir deneme değildir; geri bildirim kutusu gösterilmez
  if (studyRevealed) {
    const numCount = (Array.isArray(q.number_inputs) && q.number_inputs.length) ? q.number_inputs.length : 1;
    studyRevealed = false;
    studySelectedChoices.clear();
    studyNumberValues = Array(numCount).fill('');
    renderStudyQuestion();
    return;
  }
  studySelectedChoices.clear();
  studyBakildi = true;
  if (q.type === 'number') {
    const expNums = parseAllNumbers(q.correct_answer_text);
    const numCount = (Array.isArray(q.number_inputs) && q.number_inputs.length) ? q.number_inputs.length : 1;
    studyNumberValues = Array.from({ length: numCount }, (_, i) => expNums[i] != null ? String(expNums[i]) : '');
  } else {
    (q.answers_tr || []).forEach((a, idx) => {
      if (a.is_correct) {
        const key = String(a.num != null ? a.num : idx + 1);
        studySelectedChoices.add(key);
      }
    });
  }
  studyRevealed = true;
  renderStudyQuestion();
}

function openStudyDrawer() {
  if (!document.getElementById('view-study').classList.contains('active')) {
    switchView('study');
  }
  if (cekmeceAcikMi()) return;
  document.getElementById('study-sidebar-drawer')?.classList.add('drawer-open');
  document.getElementById('drawer-backdrop')?.classList.add('open');
  gecmiseYaz({ view: aktifGorunum, tab: aktifSekme, katman: 'cekmece' });
}

function cekmeceAcikMi() {
  return !!document.getElementById('study-sidebar-drawer')?.classList.contains('drawer-open');
}

// gecmistenGeldi=true: geri tuşuyla kapanıyor (geçmişe dokunma)
function closeStudyDrawer(gecmistenGeldi = false) {
  const acikti = cekmeceAcikMi();
  document.getElementById('study-sidebar-drawer')?.classList.remove('drawer-open');
  document.getElementById('drawer-backdrop')?.classList.remove('open');
  if (acikti && !gecmistenGeldi && history.state && history.state.katman === 'cekmece') {
    history.back(); // çekmecenin geçmiş kaydını geri al
  }
}

function toggleStar(code) {
  state.starred[code] = !state.starred[code];
  if (!state.starred[code]) delete state.starred[code];
  saveProgress();
  renderStudyQuestion();
  renderStudySidebarList();
}

// Sade Türkçe (v28): resmi sınav metni aynen kalır, altında anlaşılır anlatımı gösterilir.
function sadeSoruHtml(q) {
  return q && q.question_sade_tr && q.question_sade_tr !== q.question_tr ? `<p class="soru-sade">Kısaca: ${esc(q.question_sade_tr)}</p>` : '';
}
function sadeSikHtml(a) {
  return a && a.sade && a.sade !== a.text ? `<small>${esc(a.sade)}</small>` : '';
}

// Şıklar ezber olmasın diye karıştırılır; levhalı (resimli) şıklarda sıra sabit kalır,
// çünkü açıklama ve Almanca kutusu A/B/C harfleriyle bu sıraya atıf yapar.
function sikSirasi(q) {
  const a = q.answers_tr || [];
  return a.some(x => x && x.img) ? a.slice() : sampleRandom(a, a.length);
}

// Resimli şık (ör. "Hangi trafik işareti…?" sorularında levha seçenekleri)
function sikResmiHtml(a) {
  if (!a || !a.img) return '';
  return `<span class="option-img-kap"><img class="option-img" src="media/${esc(a.img)}" alt="Şık görseli" />`
    + `<button class="sik-buyut" type="button" aria-label="Görseli büyüt" onclick="event.stopPropagation(); openLightbox('media/${esc(a.img)}')">${ikon('buyut')}</button></span>`;
}

function buildMediaHtml(q) {
  const imgs = q.media?.images || [], vids = q.media?.videos || [], posters = q.media?.posters || [];
  if (!imgs.length && !vids.length) return '';
  return `<div class="resim">${vids.length
    ? vids.map((v, i) => `<video controls preload="metadata" playsinline muted ${posters[i] ? `poster="media/${esc(posters[i])}"` : ''}><source src="media/${esc(v)}" type="video/mp4" onerror="videoAcilmadi(this)" /></video>`).join('')
    : imgs.map(img => `<div><img src="media/${esc(img)}" alt="Soru görseli" onclick="openLightbox('media/${esc(img)}')" /><button type="button" onclick="openLightbox('media/${esc(img)}')" aria-label="Resmi büyüt">${ikon('buyut')}</button></div>`).join('')}</div>`;
}

// Fixed Bug #1: Render ALL number_inputs (1 or 2 boxes) and validate all of them!
function buildStudyAnswerAreaHtml(q) {
  if (q.type === 'number') {
    return sayiGirisHtml(q, studyNumberValues, {
      onek: 'study', aktif: 'studyActiveNumIdx', kapali: studyRevealed,
      yaz: i => `studyNumberValues[${i}] = this.value; kontrolDurumu()`, enter: 'checkStudyAnswer()', tus: k => `pressStudyNumpad('${k}')`
    });
  }
  const answers = (studyShuffledOptions && studyShuffledOptions.length) ? studyShuffledOptions : (q.answers_tr || []);
  return `<div class="siklar">${answers.map((a, i) => {
    const key = String(a.num != null ? a.num : i + 1), sec = studySelectedChoices.has(key);
    let sinif = sec ? 'sec' : '', etiket = '';
    if (studyRevealed) {
      sinif = a.is_correct ? (sec ? 'dogru' : 'eksik') : (sec ? 'yanlis' : '');
      if (sinif === 'eksik') etiket = 'Bunu da seçmeliydin';
      if (sinif === 'yanlis') etiket = 'Bu şık yanlış';
    }
    return sikHtml(a, i, { key, sinif, etiket, secili: sec, kapali: studyRevealed, tikla: `toggleStudyChoice('${key}')` });
  }).join('')}</div>`;
}

// Şıklı sorularda puanlama kuralını hatırlatan kısa not.
// TÜV/DEKRA: birden fazla şık doğru olabilir; soru ancak TÜM doğrular işaretlenip hiç yanlış
// işaretlenmezse doğru sayılır. IHK (Kod 95): 1 puanlık soruda 1, 2 puanlıkta 2 doğru şık vardır.

// Kod 95: sorunun resmi DIHK havuzuyla karşılaştırma sonucu + "cevap resmi değil" uyarısı.
function buildKaynakNotuHtml(q) {
  if (!q.kaynak) return '';
  const k = q.kaynak, iyi = k.durum === 'birebir' || k.durum === 'onarildi';
  const yer = k.pdf_no ? ` (DIHK ${k.baski}, Bölüm ${k.pdf_no.replace('.', ', soru ')})` : '';
  return `<details class="kaynak"${iyi && !k.uyari ? '' : ' open'}><summary>Kaynak: cevap resmî değildir</summary>
    <p>${esc(k.not)}${k.resmi_puan ? ` Resmî puan: ${esc(k.resmi_puan)}.` : ''}${esc(yer)}</p>${k.uyari ? `<p><b>${esc(k.uyari)}</b></p>` : ''}<p>DIHK yalnız soruları yayımlar, cevap anahtarı yayımlamaz.</p></details>`;
}

function buildGermanReferenceHtml(q, showCorrectness) {
  const opts = q.answers_de || [];
  if (!opts.length && !(showCorrectness && q.comment_de)) return '';
  return `<div class="almanca" lang="de">${opts.length ? `<ul>${opts.map(o => `<li class="${showCorrectness && o.is_correct ? 'iyi' : ''}"><b>${esc(o.letter)}</b>${o.text ? esc(o.text) : (o.img ? '<span lang="tr">(resim)</span>' : '')}</li>`).join('')}</ul>` : ''}${showCorrectness && q.comment_de ? `<p>${esc(q.comment_de)}</p>` : ''}</div>`;
}

function toggleStudyChoice(key) {
  if (studyRevealed) return;
  const sec = !studySelectedChoices.has(key);
  if (sec) studySelectedChoices.add(key); else studySelectedChoices.delete(key);
  // Soruyu baştan çizmeden yalnız şıkkı güncelle: video başa sarmasın, odak kaybolmasın
  const el = document.querySelector(`#study-question-container .sik[data-key="${key}"]`);
  if (el) { el.classList.toggle('sec', sec); el.setAttribute('aria-checked', sec); }
  kontrolDurumu();
}

function pressStudyNumpad(key) {
  if (studyRevealed) return;
  const idx = studyActiveNumIdx || 0;
  let cur = String(studyNumberValues[idx] || '');
  if (key === '⌫') cur = cur.slice(0, -1);
  else if (key === ',') { if (!cur.includes(',')) cur += ','; }
  else cur += key;
  studyNumberValues[idx] = cur;
  const el = document.getElementById('study-num-input-' + idx); if (el) el.value = cur;
  kontrolDurumu();
}

function checkStudyAnswer() {
  const q = studyFiltered[studyIndex];
  if (!q) return;
  const bos = q.type === 'number'
    ? !(studyNumberValues || []).some(v => String(v ?? '').trim())
    : studySelectedChoices.size === 0;
  if (bos) {
    kisaBildirim(q.type === 'number' ? 'Önce cevabı yaz, sonra kontrol et.' : 'Önce en az bir şık seç, sonra kontrol et.');
    return;
  }

  let isCorrect = false;
  if (q.type === 'number') {
    isCorrect = evaluateNumberQuestion(q, studyNumberValues);
  } else {
    isCorrect = evaluateChoiceQuestion(q, studySelectedChoices);
  }

  // Kontrol sonucunun özeti: ekranın üstünde büyük geri bildirim olarak gösterilir
  if (q.type === 'number') {
    studySonuc = { dogru: isCorrect, sayi: true };
  } else {
    const dogrular = (q.answers_tr || []).filter(a => a.is_correct).map((a, i) => String(a.num != null ? a.num : i + 1));
    const secili = Array.from(studySelectedChoices).map(String);
    studySonuc = {
      dogru: isCorrect,
      eksik: dogrular.filter(k => !secili.includes(k)).length,
      fazla: secili.filter(k => !dogrular.includes(k)).length,
      toplamDogru: dogrular.length
    };
  }
  studyRevealed = true;
  studySonuc.tekrar = recordQuestionAttempt(q.code, isCorrect, { bakildi: studyBakildi });
  gunlukSay();
  renderStudyQuestion();
  renderStudySidebarList();
  document.getElementById('soru-panel')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

// 1) Hızlı geri bildirim: kontrol sonrası sorunun üstünde büyük, renkli sonuç
function tekrarNotuHtml(t) {
  if (!t) return '';
  if (t.bakildi) return `Cevaba baktığın için sayılmadı; ${tekrarMetni(t.tekrar)} yeniden sorulacak.`;
  if (t.erken) return `Tekrar zamanı gelmemişti, aşama ilerlemedi. Sıradaki tekrar: ${tekrarMetni(t.tekrar)}.`;
  if (t.sayildi) return `${t.asama >= 3 ? 'Öğrenildi (3/3).' : `Aşama ${t.asama}/3.`} Sıradaki tekrar: ${tekrarMetni(t.tekrar)}.`;
  return 'Bugünkü tekrar listene eklendi.';
}

// 5) Günlük hedef ve çalışma serisi
function bugunAnahtar(tarih = new Date()) {
  const y = tarih.getFullYear(), m = String(tarih.getMonth() + 1).padStart(2, '0'), g = String(tarih.getDate()).padStart(2, '0');
  return `${y}-${m}-${g}`;
}
function gunlukTemizle(g) {
  const t = {};
  for (const [gun, n] of Object.entries(g || {})) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(gun) && Number.isFinite(+n) && +n > 0) t[gun] = Math.floor(+n);
  }
  return t;
}
function cihazKimligi() {
  try {
    let id = localStorage.getItem('FAHRSCHULE_CIHAZ_ID');
    if (!id || !/^[a-z0-9]{6,32}$/.test(id)) {
      id = [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(36).padStart(2, '0')).join('').slice(0, 12);
      localStorage.setItem('FAHRSCHULE_CIHAZ_ID', id);
    }
    return id;
  } catch (_) { return 'yerel000'; }
}
// v31 öncesi sayaç (state.gunluk) dondurulmuş "eski" kısımdır; yeni sayımlar cihaz kovasına yazılır.
function gunlukDeger(gun) {
  let n = (state.gunluk || {})[gun] || 0;
  for (const g of Object.values(state.gunlukCihaz || {})) n += (g && g[gun]) || 0;
  return n;
}
function gunlukSay(adet = 1) {
  if (!state.gunlukCihaz || typeof state.gunlukCihaz !== 'object') state.gunlukCihaz = {};
  const id = cihazKimligi();
  const k = bugunAnahtar();
  const g = state.gunlukCihaz[id] || (state.gunlukCihaz[id] = {});
  g[k] = (g[k] || 0) + adet;
  saveProgress();
}
function calismaSerisi() {
  const gun = new Date();
  if (!gunlukDeger(bugunAnahtar(gun))) gun.setDate(gun.getDate() - 1); // bugün henüz çalışılmadıysa dünden say
  let seri = 0;
  while (gunlukDeger(bugunAnahtar(gun)) > 0) { seri++; gun.setDate(gun.getDate() - 1); }
  return seri;
}
function gunlukHedefSec(n) {
  state.gunlukHedef = n;
  saveProgress();
  gorunumuTazele();
}

// 4) Kaldığın yerden devam: son çalışılan soru ve filtreler
const SON_KONUM_KEY = 'FAHRSCHULE_SON_KONUM_V1';
function sonKonumKaydet(q) {
  if (!q || !document.getElementById('view-study')?.classList.contains('active')) return;
  const deger = id => document.getElementById(id)?.value || 'ALL';
  try {
    localStorage.setItem(SON_KONUM_KEY, JSON.stringify({
      code: q.code, ts: Date.now(),
      arama: document.getElementById('study-search')?.value || '',
      sinif: deger('study-class-filter'), puan: deger('study-points-filter'),
      durum: deger('study-status-filter'), tur: deger('study-type-filter'),
      sira: studyIndex + 1, toplam: studyFiltered.length
    }));
  } catch (_) {}
  if (aramaVarMi()) return; // aramada gezinmek sınıfta kaldığın yeri değiştirmesin
  const m = filtreKonumOku();
  m[filtreAnahtari()] = { code: q.code, ts: Date.now() };
  filtreKonumYaz(m);
}
function sonKonumOku() {
  try { return JSON.parse(localStorage.getItem(SON_KONUM_KEY) || 'null'); } catch (_) { return null; }
}
function kaldiginYerdenDevam() {
  const k = sonKonumOku();
  if (!k) { switchView('study'); return; }
  const ata = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  ata('study-search', k.arama || '');
  ata('study-class-filter', k.sinif); ata('study-points-filter', k.puan);
  ata('study-status-filter', k.durum); ata('study-type-filter', k.tur);
  applyStudyFilters();
  switchView('study');
  const i = studyFiltered.findIndex(q => q.code === k.code);
  if (i >= 0) selectStudyQuestion(i);
}

function renderDashUst() {
  const kap = document.getElementById('dash-icerik');
  if (!kap) return;
  const h = suzgecHavuzu(sinavSuzgeci()), d = devamBilgisi(), resim = soruResmi(d.q);
  const suren = sinavSuruyor(), yarim = suren ? null : sinavKaydiOku();
  const sinavKart = suren || yarim ? `<section class="kutu yarim"><div><h2>Yarım kalan sınavın var</h2><p>${suren ? 'Süre durdu, kaldığın sorudan devam edersin.' : sinavOzetMetni(yarim)}</p></div><button type="button" class="btn btn-primary" onclick="sinavDevamEt()">Sınava dön</button></section>` : '';
  kap.innerHTML = `${sinavKart}<div class="kol"><button type="button" class="devam" onclick="${d.ac}">${resim ? `<img src="media/${esc(resim)}" alt="" />` : `<q>${esc(d.q.question_tr)}</q>`}<span><b>${esc(konuKisa(d.q))}</b><small>${esc(d.alt)}</small></span><em>${d.ilk ? 'Başla' : 'Devam et'}</em></button>${haftaHtml('Bugün')}</div>
    <div class="kol">${sinifSeciciHtml()}${hazirlikHtml()}<section class="kutu satirlar">${konuGruplari().map(([g, ad]) => konuSatiri(ad, g)).join('')}</section>
    <div class="uc">${karoHtml('tekrar', h.filter(q => tekrarZamaniGeldi(q.code)).length, 'Tekrar', "listeAc('due')")}${karoHtml('hata', h.filter(q => getLeitnerBox(q.code) === 'wrong').length, 'Hatalarım', "listeAc('wrong')", 'kirmizi')}${karoHtml('sayi', sayiKodlari(sayiGruplari(aktifSinif)).length, 'Sayılar', `sayiBolumuAc('${aktifSinif}')`)}</div></div>`;
}

// ── Açık / koyu tema (v23) ── seçim cihazda saklanır; seçim yoksa cihazın ayarı geçerli
function etkinTema() {
  const t = document.documentElement.dataset.tema;
  if (t === 'acik' || t === 'koyu') return t;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'koyu' : 'acik';
}
function temaDugmesiGuncelle() {
  const koyu = etkinTema() === 'koyu', secim = document.documentElement.dataset.tema || '';
  const btn = document.getElementById('tema-btn');
  if (btn) {
    btn.innerHTML = ikon(koyu ? 'gunes' : 'ay');
    btn.setAttribute('aria-label', koyu ? 'Açık temaya geç' : 'Koyu temaya geç');
  }
  document.querySelectorAll('meta[name="theme-color"]').forEach(m =>
    m.setAttribute('content', (secim ? koyu : /dark/.test(m.media)) ? '#0f1115' : '#f4f5f8'));
  document.querySelectorAll('[data-tema-sec]').forEach(b => { const on = b.dataset.temaSec === secim; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
}
function temaDegistir() { temaSec(etkinTema() === 'koyu' ? 'acik' : 'koyu'); }
if (window.matchMedia) {
  try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', temaDugmesiGuncelle); } catch (_) {}
}
temaDugmesiGuncelle();

// ── Aralıklı tekrar (v32) ──────────────────────────────────────────────
// Bir soru, art arda aynı gün 3 kez doğru bilinince "öğrenildi" sayılmaz. Her doğru cevaptan
// sonra soru bir sonraki tekrar gününe kadar bekler: 1. doğru → 1 gün, 2. → 3 gün, 3. → 7 gün
// (3/3 = öğrenildi), sonrası → 30 gün. Vakti gelmeden doğru çözmek aşamayı ilerletmez.
// Yanlış cevap aşamayı sıfırlar ve soru aynı gün yeniden tekrar listesine girer.
// Cevaba bakıp sonra doğru işaretlemek aşamayı ilerletmez; soru ertesi gün yeniden sorulur.
const TEKRAR_ARALIGI = [0, 1, 3, 7, 30]; // yeni aşamaya göre gün
function gunEkle(gun, n) {
  const [y, a, g] = gun.split('-').map(Number);
  return bugunAnahtar(new Date(y, a - 1, g + n));
}
// Bir sorunun sıradaki tekrar günü (YYYY-MM-DD). Eski kayıtlarda alan yoksa son görülme + aralıktan hesaplanır.
function tekrarGunu(st) {
  if (!st) return null;
  if (st.status === 'wrong' || !(st.correctStreak > 0)) return st.tekrar || bugunAnahtar();
  if (typeof st.tekrar === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(st.tekrar)) return st.tekrar;
  const son = st.lastSeen ? bugunAnahtar(new Date(st.lastSeen)) : bugunAnahtar();
  return gunEkle(son, TEKRAR_ARALIGI[Math.min(4, st.correctStreak)]);
}
function tekrarZamaniGeldi(code) {
  const st = state.qStats[code];
  return !!st && tekrarGunu(st) <= bugunAnahtar();
}
function gunFarki(gun) {
  const [y, a, g] = gun.split('-').map(Number);
  const b = new Date(); b.setHours(0, 0, 0, 0);
  return Math.round((new Date(y, a - 1, g) - b) / 86400000);
}
function tekrarMetni(gun) {
  const f = gunFarki(gun);
  if (f <= 0) return 'bugün';
  if (f === 1) return 'yarın';
  const [y, a, g] = gun.split('-').map(Number);
  return `${f} gün sonra (${new Date(y, a - 1, g).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })})`;
}
// Sonuç: { sayildi, erken, bakildi, asama, tekrar }
function recordQuestionAttempt(code, isCorrect, secenek = {}) {
  const prev = state.qStats[code] || { status: 'unseen', correctStreak: 0, wrongCount: 0 };
  const bugun = bugunAnahtar();
  const sonuc = { sayildi: false, erken: false, bakildi: false };
  if (isCorrect && secenek.bakildi) {
    // Cevaba bakarak doğru: bilinmiyor sayılır, aşama değişmez, yarın yeniden sorulur
    sonuc.bakildi = true;
    if (!prev.correctStreak) prev.status = 'wrong'; // aşaması 0 olan soru 'bilinmiyor' kutusunda kalır
    const yarin = gunEkle(bugun, 1);
    const eski = tekrarGunu(state.qStats[code]);
    prev.tekrar = eski && eski < yarin ? eski : yarin;
  } else if (isCorrect) {
    const vakit = !state.qStats[code] || prev.status === 'wrong' || tekrarGunu(prev) <= bugun;
    if (vakit) {
      prev.correctStreak = Math.min(4, (prev.correctStreak || 0) + 1);
      prev.tekrar = gunEkle(bugun, TEKRAR_ARALIGI[prev.correctStreak]);
      sonuc.sayildi = true;
    } else {
      prev.tekrar = tekrarGunu(prev); // eski kayıtlarda tarihi sabitle
      sonuc.erken = true;
    }
    prev.status = prev.correctStreak >= 3 ? 'learned' : 'learning';
  } else {
    prev.correctStreak = 0;
    prev.wrongCount = (prev.wrongCount || 0) + 1;
    prev.status = 'wrong';
    prev.tekrar = bugun;
  }
  prev.lastSeen = Date.now();
  state.qStats[code] = prev;
  saveProgress();
  sonuc.asama = Math.min(3, prev.correctStreak || 0);
  sonuc.tekrar = tekrarGunu(prev);
  return sonuc;
}

// ── Shared Evaluation Helpers (Supports Single & Multi-Input Numbers!) ───
// "Cevap: 3 dakika" → "3 dakika" (önünde zaten "Doğru cevap:" yazıyor)
const sayiCevabi = q => String(q.correct_answer_text || '').replace(/^\s*Cevap:\s*/i, '');

function parseAllNumbers(str) {
  if (!str) return [];
  const norm = String(str).replace(/,/g, '.');
  const matches = norm.match(/-?\d+(?:\.\d+)?/g);
  return matches ? matches.map(Number).filter(Number.isFinite) : [];
}

function evaluateNumberQuestion(q, givenRawOrArray) {
  const expectedNums = parseAllNumbers(q.correct_answer_text);
  if (!expectedNums.length) return false;

  const givenArr = Array.isArray(givenRawOrArray) ? givenRawOrArray : [givenRawOrArray];
  if (expectedNums.length === 1) {
    const g = parseAllNumbers(givenArr[0])[0];
    return g != null && Math.abs(expectedNums[0] - g) < 1e-6;
  }

  // Multi-input question (e.g., 2.2.30-202: [7, 20], 2.2.30-203: [0, 22])
  if (givenArr.length < expectedNums.length) return false;
  for (let i = 0; i < expectedNums.length; i++) {
    const g = parseAllNumbers(givenArr[i])[0];
    if (g == null || Math.abs(expectedNums[i] - g) >= 1e-6) return false;
  }
  return true;
}

function evaluateChoiceQuestion(q, selectedSet) {
  const answers = q.answers_tr || [];
  const expectedKeys = answers
    .filter(a => !!a.is_correct)
    .map((a, idx) => String(a.num != null ? a.num : idx + 1))
    .sort();
  const givenKeys = Array.from(selectedSet).map(String).sort();
  if (expectedKeys.length !== givenKeys.length) return false;
  return expectedKeys.every((val, i) => val === givenKeys[i]);
}

// ── Official TÜV / DEKRA & IHK Exam Simulation Engine ────────────────────
function selectExamMode(mode) { selectedExamMode = mode; }


function startSelectedExam(smartWeighted = false, onayli = false) {
  if (!onayli && !yeniSinavOnayi()) return;
  isMistakesExamActive = false;
  examSmartWeightedActive = smartWeighted;
  if (selectedExamMode === 'COMBO') {
    comboCurrentStageIdx = 0;
    launchExamStage(comboStages[0], true, smartWeighted);
  } else {
    launchExamStage(selectedExamMode, false, smartWeighted);
  }
}

function restartCurrentExamType() {
  if (isMistakesExamActive) {
    startMistakesExam(true);
  } else {
    startSelectedExam(examSmartWeightedActive, true);
  }
}

function sampleSmartWeighted(pool, count) {
  const buckets = { wrong: [], due: [], unseen: [], learning: [], learned: [] };
  pool.forEach(q => {
    const b = getLeitnerBox(q.code);
    buckets[b !== 'wrong' && b !== 'unseen' && tekrarZamaniGeldi(q.code) ? 'due' : b].push(q);
  });
  const ordered = [
    ...sampleRandom(buckets.wrong, buckets.wrong.length),
    ...sampleRandom(buckets.due, buckets.due.length),
    ...sampleRandom(buckets.unseen, buckets.unseen.length),
    ...sampleRandom(buckets.learning, buckets.learning.length),
    ...sampleRandom(buckets.learned, buckets.learned.length)
  ];
  return ordered.slice(0, count);
}

function sampleOfficialQuota(pool, count, smartWeighted, quotas) {
  const baseOrder = smartWeighted ? sampleSmartWeighted(pool, pool.length) : sampleRandom(pool, pool.length);
  const picked = [];
  const usedCodes = new Set();

  function takeMatching(predicate, needed) {
    let got = 0;
    for (const q of baseOrder) {
      if (got >= needed || picked.length >= count) break;
      if (!usedCodes.has(q.code) && predicate(q)) {
        picked.push(q);
        usedCodes.add(q.code);
        got++;
      }
    }
  }

  if (quotas.fivePt) takeMatching(q => q.points === 5, quotas.fivePt);
  if (quotas.video) takeMatching(q => q.type === 'video', quotas.video);
  if (quotas.number) takeMatching(q => q.type === 'number', quotas.number);
  if (quotas.fourPt) takeMatching(q => q.points === 4, quotas.fourPt);

  takeMatching(() => true, count - picked.length);
  return sampleRandom(picked, picked.length);
}

function launchExamStage(clsKey, isCombo, smartWeighted = false) {
  isMistakesExamActive = false;
  activeExamClass = clsKey;
  const cfg = EXAM_CONFIG[clsKey];

  if (cfg.isIHK) {
    // Sınav simülasyonu yalnız güncel (2026) resmi havuzda bulunan sorulardan kurulur;
    // eski baskıdan kalan, bulunamayan ve şıkları uydurulmuş sorular yalnız çalışma modunda görünür.
    const sinavaUygun = q => !q.kaynak || !['eski', 'bulunamadi', 'sik_uydurma'].includes(q.kaynak.durum);
    const kb1Pool = DB.filter(q => q.classes.includes('Kod 95 KB1') && sinavaUygun(q));
    const kb2Pool = DB.filter(q => q.classes.includes('Kod 95 KB2') && sinavaUygun(q));
    const kb3Pool = DB.filter(q => q.classes.includes('Kod 95 KB3') && sinavaUygun(q));
    const sampler = smartWeighted ? sampleSmartWeighted : sampleRandom;
    examQuestions = [
      ...sampler(kb1Pool, 20),
      ...sampler(kb2Pool, 15),
      ...sampler(kb3Pool, 15)
    ];
  } else {
    const grundPool = DB.filter(q => q.classes.includes('Grundstoff'));
    const classPool = DB.filter(q => q.classes.includes(cfg.classMatch));

    const pickedGrund = sampleOfficialQuota(grundPool, cfg.grundCount, smartWeighted, {
      fivePt: clsKey === 'B' ? 3 : 2,
      video: 2,
      number: 1,
      fourPt: clsKey === 'B' ? 6 : 3
    });
    const pickedClass = sampleOfficialQuota(classPool, cfg.classCount, smartWeighted, {
      fivePt: 1,
      video: 1,
      number: 1,
      fourPt: Math.max(3, Math.floor(cfg.classCount * 0.35))
    });

    examQuestions = [...pickedGrund, ...pickedClass];
  }

  examIdx = 0;
  examActiveNumIdx = 0;
  examAnswers.clear();
  examFlags.clear();
  examVideoState.clear();
  examOptionOrder.clear();
  examQuestions.forEach(q => {
    if (Array.isArray(q.answers_tr) && q.answers_tr.length) {
      examOptionOrder.set(q.code, sikSirasi(q));
    }
  });
  examLocalShowDE = false;

  document.getElementById('exam-setup-view').style.display = 'none';
  document.getElementById('exam-result-view').style.display = 'none';
  document.getElementById('exam-active-view').style.display = 'block';

  const stagePrefix = isCombo ? `${comboCurrentStageIdx + 1}. sınav, ` : (smartWeighted ? 'Eksiklerine göre, ' : '');
  document.getElementById('exam-stage-title').textContent = `${stagePrefix}${cfg.title} `;

  startExamTimer(cfg.isIHK ? 90 * 60 : 45 * 60);
  renderExamQuestion();
}

// Fixed Bug #2: Mistakes Exam sets activeExamClass = 'MISTAKES' and isMistakesExamActive = true
function startMistakesExam(onayli = false) {
  if (onayli !== true && !yeniSinavOnayi()) { switchView('exam'); return; }
  const wrongPool = DB.filter(q => getLeitnerBox(q.code) === 'wrong');
  const starredPool = DB.filter(q => state.starred[q.code] && getLeitnerBox(q.code) !== 'wrong');
  // Trap filler questions must match the track the user is studying:
  // Kod 95 (IHK) traps only when the Kod 95 exam is selected, otherwise only TÜV (B/C/CE) traps.
  const wantKod95 = selectedExamMode === 'KOD95';
  const trapPool = DB.filter(q =>
    q.is_trap &&
    !isEskiKod95(q) &&
    isKod95Question(q) === wantKod95 &&
    getLeitnerBox(q.code) !== 'wrong' &&
    !state.starred[q.code]
  );

  let combined = [...sampleRandom(wrongPool, wrongPool.length), ...sampleRandom(starredPool, starredPool.length)];
  let modeLabel = 'Hatalarımdan sınav';
  if (combined.length < 15) {
    combined = [...combined, ...sampleRandom(trapPool, 20 - combined.length)];
    modeLabel = 'Hatalarımdan ve tuzak sorulardan sınav';
  } else {
    combined = combined.slice(0, 30);
  }

  isMistakesExamActive = true;
  activeExamClass = 'MISTAKES';
  EXAM_CONFIG.MISTAKES.title = modeLabel;
  examQuestions = combined;
  examIdx = 0;
  examActiveNumIdx = 0;
  examAnswers.clear();
  examFlags.clear();
  examVideoState.clear();
  examOptionOrder.clear();
  examQuestions.forEach(q => {
    if (Array.isArray(q.answers_tr) && q.answers_tr.length) {
      examOptionOrder.set(q.code, sikSirasi(q));
    }
  });
  examLocalShowDE = false;

  switchView('exam');
  document.getElementById('exam-setup-view').style.display = 'none';
  document.getElementById('exam-result-view').style.display = 'none';
  document.getElementById('exam-active-view').style.display = 'block';
  document.getElementById('exam-stage-title').textContent = `${modeLabel} `;

  startExamTimer(30 * 60);
  renderExamQuestion();
}

function startExamTimer(seconds) {
  if (examTimerInterval) clearInterval(examTimerInterval);
  examSecondsLeft = seconds;
  examPaused = false;
  sinavSonDakikaUyarildi = false;
  updateExamTimerDisplay();
  examTimerInterval = setInterval(() => {
    if (examPaused) return;
    examSecondsLeft--;
    updateExamTimerDisplay();
    if (examSecondsLeft % 5 === 0) sinavKaydet();
    if (examSecondsLeft <= 0) {
      clearInterval(examTimerInterval);
      finalizeExam();
    }
  }, 1000);
}

function updateExamTimerDisplay() {
  const m = Math.floor(Math.max(0, examSecondsLeft) / 60);
  const s = Math.max(0, examSecondsLeft) % 60;
  const el = document.getElementById('exam-timer');
  if (el) {
    el.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    // 2) Son 5 dakika: süre kırmızı yanıp söner ve bir kez uyarı çıkar
    const sonDakikalar = examSecondsLeft <= 300 && examSecondsLeft > 0;
    el.classList.toggle('son-dakikalar', sonDakikalar);
    if (sonDakikalar && !sinavSonDakikaUyarildi && examQuestions.length) {
      sinavSonDakikaUyarildi = true;
      const kalan = examQuestions.length - examQuestions.filter(isExamQuestionAnswered).length;
      kisaBildirim(`Son 5 dakika! ${kalan > 0 ? kalan + ' soru cevaplanmadı.' : 'Tüm sorular cevaplandı.'}`);
    }
  }
}

// Ekranın altında birkaç saniye görünen kısa bildirim
function kisaBildirim(metin) {
  let el = document.getElementById('kisa-bildirim');
  if (!el) {
    el = document.createElement('div');
    el.id = 'kisa-bildirim';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = metin;
  el.classList.add('gorunur');
  clearTimeout(el._zaman);
  el._zaman = setTimeout(() => el.classList.remove('gorunur'), 5000);
}

// 2) Sınav üst çubuğundaki ilerleme göstergesi
function sinavIlerlemeGuncelle() {
  const cubuk = document.getElementById('exam-progress-fill');
  if (!cubuk || !examQuestions.length) return;
  const cevap = examQuestions.filter(isExamQuestionAnswered).length;
  cubuk.style.width = Math.round(cevap / examQuestions.length * 100) + '%';
}

function isExamQuestionAnswered(q) {
  const ans = examAnswers.get(q.code);
  if (!ans) return false;
  if (q.type === 'number') {
    const reqCount = (Array.isArray(q.number_inputs) && q.number_inputs.length) ? q.number_inputs.length : 1;
    const vals = Array.isArray(ans.numberVals) ? ans.numberVals : [];
    for (let i = 0; i < reqCount; i++) {
      if (!String(vals[i] || '').trim()) return false;
    }
    return true;
  }
  return ans.selected && ans.selected.size > 0;
}

function playExamVideo(code) {
  const vState = examVideoState.get(code) || { plays: 0, unlockedOptions: false };
  if (vState.plays >= 5 || vState.unlockedOptions) return;
  vState.plays += 1;
  examVideoState.set(code, vState);
  renderExamQuestion();

  setTimeout(() => {
    const vidEl = document.getElementById('tuv-exam-video-el');
    if (vidEl) {
      vidEl.currentTime = 0;
      vidEl.play().catch(() => {});
    }
  }, 60);
}

// Video yüklenemezse sessizce boş kalmasın: açıklama + yeniden deneme düğmesi göster.
function videoAcilmadi(kaynak) {
  const video = kaynak && kaynak.closest ? kaynak.closest('video') : null;
  if (!video || video.nextElementSibling?.classList?.contains('video-hata')) return;
  const kutu = document.createElement('div');
  kutu.className = 'video-hata';
  kutu.setAttribute('role', 'alert');
  kutu.innerHTML = 'Video açılamadı. Bağlantını kontrol edip yeniden dene. Sorun sürerse sayfayı normal yenile (Ctrl+Shift+R değil). '
    + '<button class="btn btn-outline" type="button">Yeniden dene</button>';
  kutu.querySelector('button').onclick = () => { kutu.remove(); video.load(); };
  video.after(kutu);
}

function unlockExamVideoOptions(code) {
  const vState = examVideoState.get(code) || { plays: 1, unlockedOptions: false };
  vState.unlockedOptions = true;
  examVideoState.set(code, vState);
  renderExamQuestion();
}

function renderExamQuestion() {
  const q = examQuestions[examIdx];
  if (!q) return;
  document.documentElement.classList.add('sinav-acik');
  sinavKaydet();
  const showDE = state.alwaysShowDE || examLocalShowDE, isaretli = examFlags.has(q.code), kod = esc(q.code);
  const kutu = (Array.isArray(q.number_inputs) && q.number_inputs.length) || 1;
  const cevap = examAnswers.get(q.code) || { selected: new Set(), numberVals: Array(kutu).fill('') };
  const video = (q.media?.videos || [])[0], v = examVideoState.get(q.code) || { plays: 0, unlockedOptions: false };
  const son = examIdx >= examQuestions.length - 1;
  const alt = `<div class="alt-panel"><div class="iki-d"><button type="button" class="btn btn-outline" onclick="stepExamQuestion(-1)" ${examIdx ? '' : 'disabled'}>Önceki</button>${son ? '<button type="button" class="btn btn-primary dugme" onclick="confirmFinishExam()">Sınavı bitir</button>' : '<button type="button" class="btn btn-primary dugme" onclick="stepExamQuestion(1)">Sonraki</button>'}</div></div>`;
  const isaret = `<button type="button" class="${isaretli ? 'on' : ''}" aria-pressed="${isaretli}" onclick="toggleExamFlag('${kod}')">${ikon('bayrak')}Sonra bak</button>`;
  const govde = document.getElementById('exam-question-body');
  if (video && !v.unlockedOptions) {
    // Resmî kural: video en fazla 5 kez izlenir; soru metni ve şıklar açılınca video kapanır
    const poster = (q.media.posters || [])[0] || (q.media.images || [])[0] || '', hak = Math.max(0, 5 - v.plays);
    govde.innerHTML = `<div class="soru"><div class="resim"><video id="tuv-exam-video-el" preload="metadata" playsinline muted ${poster ? `poster="media/${esc(poster)}"` : ''}><source src="media/${esc(video)}" type="video/mp4" onerror="videoAcilmadi(this)" /></video></div>
      <div class="govde"><h1>Önce videoyu izle</h1><div class="arac"><span>${q.points} puan</span>${isaret}</div><p class="soru-ek">En fazla 5 kez izleyebilirsin; ${hak} hakkın kaldı. Soruyu açınca video kapanır.</p>
      <div class="video-d"><button type="button" class="btn ${v.plays ? 'btn-outline' : 'btn-primary'}" ${hak ? '' : 'disabled'} onclick="playExamVideo('${kod}')">${v.plays ? 'Yeniden izle' : 'Videoyu başlat'}</button><button type="button" class="btn ${v.plays ? 'btn-primary' : 'btn-outline'}" ${v.plays ? '' : 'disabled'} onclick="unlockExamVideoOptions('${kod}')">Soruyu aç</button></div></div>${alt}</div>`;
  } else {
    const sonKare = video ? soruResmi(q) : '';
    const medya = video ? (sonKare ? buildMediaHtml({ media: { images: [sonKare] } }) : '') : buildMediaHtml(q);
    const cevapHtml = q.type === 'number'
      ? sayiGirisHtml(q, Array.isArray(cevap.numberVals) ? cevap.numberVals : [], { onek: 'exam', aktif: 'examActiveNumIdx', yaz: i => `setExamNumberAnswer('${kod}', ${i}, this.value)`, tus: k => `pressExamNumpad('${kod}', '${k}')` })
      : `<div class="siklar">${(examOptionOrder.get(q.code) || q.answers_tr || []).map((a, i) => {
          const key = String(a.num != null ? a.num : i + 1), sec = !!(cevap.selected && cevap.selected.has(key));
          return sikHtml(a, i, { key, secili: sec, sinif: sec ? 'sec' : '', tikla: `toggleExamChoice('${kod}', '${key}')` });
        }).join('')}</div>`;
    govde.innerHTML = `<div class="soru${medya ? '' : ' resimsiz'}">${medya}<div class="govde">${soruMetniHtml(q, showDE)}
      <div class="arac"><span>${puanMetni(q)}</span>${isaret}<button type="button" class="${showDE ? 'on' : ''}" aria-pressed="${showDE}" onclick="examLocalShowDE = !examLocalShowDE; renderExamQuestion()">Almanca</button><button type="button" class="ikon" onclick="speakCurrentQuestion()" aria-label="Sesli oku">${ikon('ses')}</button></div>
      ${cevapHtml}${showDE ? buildGermanReferenceHtml(q, false) : ''}</div>${alt}</div>`;
  }
  examIlerlemeYaz();
}

function toggleExamChoice(code, key) {
  const cur = examAnswers.get(code) || { selected: new Set(), numberVals: [''] };
  const sec = !cur.selected.has(key);
  if (sec) cur.selected.add(key); else cur.selected.delete(key);
  examAnswers.set(code, cur);
  const el = document.querySelector(`#exam-question-body .sik[data-key="${key}"]`);
  if (el) { el.classList.toggle('sec', sec); el.setAttribute('aria-checked', sec); }
  sinavKaydet();
  examIlerlemeYaz();
}

function setExamNumberAnswer(code, boxIdx, val) {
  const q = examQuestions[examIdx];
  const reqCount = (q && Array.isArray(q.number_inputs) && q.number_inputs.length) ? q.number_inputs.length : 1;
  const cur = examAnswers.get(code) || { selected: new Set(), numberVals: Array(reqCount).fill('') };
  if (!Array.isArray(cur.numberVals)) cur.numberVals = Array(reqCount).fill('');
  cur.numberVals[boxIdx] = val;
  examAnswers.set(code, cur);
  renderExamPills();
  sinavKaydet();
}

function pressExamNumpad(code, key) {
  const idx = examActiveNumIdx || 0, el = document.getElementById('exam-num-input-' + idx);
  if (!el) return;
  let v = el.value;
  if (key === '⌫') v = v.slice(0, -1);
  else if (key === ',') { if (!v.includes(',')) v += ','; }
  else v += key;
  el.value = v;
  setExamNumberAnswer(code, idx, v);
}

function toggleExamFlag(code) {
  if (examFlags.has(code)) examFlags.delete(code);
  else examFlags.add(code);
  renderExamQuestion();
}

function stepExamQuestion(dir) {
  const next = examIdx + dir;
  if (next >= 0 && next < examQuestions.length) {
    examIdx = next;
    examActiveNumIdx = 0;
    renderExamQuestion();
    window.scrollTo({ top: 0 });
  }
}

function renderExamPills() {
  sinavIlerlemeGuncelle();
  const grid = document.getElementById('exam-pills-grid');
  if (!grid) return;
  grid.innerHTML = examQuestions.map((q, i) => {
    const cevapli = isExamQuestionAnswered(q), isaretli = examFlags.has(q.code);
    return `<button type="button" class="tuv-q-pill${i === examIdx ? ' current' : ''}${cevapli ? ' answered' : ''}${isaretli ? ' flagged' : ''}" aria-label="Soru ${i + 1}${cevapli ? ', cevaplandı' : ''}${isaretli ? ', sonra bak' : ''}" onclick="examIdx = ${i}; examActiveNumIdx = 0; renderExamQuestion(); window.scrollTo({ top: 0 })">${i + 1}</button>`;
  }).join('');
}

function confirmFinishExam() {
  const unanswered = examQuestions.length - examQuestions.filter(isExamQuestionAnswered).length;
  const msg = unanswered > 0
    ? `Henüz cevaplanmamış ${unanswered} soru var (Boş sorular yanlış sayılır). Sınavı bitirmek istediğine emin misin?`
    : 'Sınavı bitirip sonucunu görmek istiyor musun?';
  if (confirm(msg)) {
    finalizeExam();
  }
}

function finalizeExam() {
  if (examTimerInterval) clearInterval(examTimerInterval);

  let correctCount = 0;
  let wrongCount = 0;
  let wrongPoints = 0;
  let earnedPoints = 0;
  let totalPointsPossible = 0;
  let fivePtWrong = 0;
  const wrongDetails = [];

  examQuestions.forEach((q, idx) => {
    const ans = examAnswers.get(q.code) || { selected: new Set(), numberVals: [''] };
    const ok = q.type === 'number'
      ? evaluateNumberQuestion(q, ans.numberVals)
      : evaluateChoiceQuestion(q, ans.selected);

    // Boş bırakılan soru sınav puanında yanlış sayılır ama çalışma istatistiğini bozmaz
    // (hiç görülmemiş soru "Hatalarım"a düşmesin, 3/3 bilinen soru sıfırlanmasın).
    if (isExamQuestionAnswered(q)) { recordQuestionAttempt(q.code, ok); gunlukSay(); }
    totalPointsPossible += q.points;

    if (ok) {
      correctCount++;
      earnedPoints += q.points;
    } else {
      wrongCount++;
      wrongPoints += q.points;
      if (q.points === 5) fivePtWrong++;
      wrongDetails.push({ idx: idx + 1, q });
    }
  });

  const isIHK = !!(EXAM_CONFIG[activeExamClass] && EXAM_CONFIG[activeExamClass].isIHK)
    || (isMistakesExamActive && examQuestions.length > 0 && examQuestions.filter(isKod95Question).length * 2 > examQuestions.length);
  const ihkPassThreshold = Math.ceil(totalPointsPossible * 0.5);
  const passed = isIHK
    ? (earnedPoints >= ihkPassThreshold)
    : (wrongPoints <= 10 && fivePtWrong < 2);

  state.examHistory.unshift({
    date: new Date().toLocaleString('tr-TR'),
    mode: EXAM_CONFIG[activeExamClass]?.title || 'Deneme Sınavı',
    passed,
    wrongPoints,
    earnedPoints,
    totalPointsPossible,
    isIHK,
    fivePtWrong,
    correctCount,
    total: examQuestions.length
  });
  if (state.examHistory.length > 30) state.examHistory.pop();
  saveProgress();
  sinavKaydiSil();

  renderExamResult({
    passed,
    isIHK,
    earnedPoints,
    totalPointsPossible,
    ihkPassThreshold,
    correctCount,
    wrongCount,
    wrongPoints,
    fivePtWrong,
    wrongDetails
  });
}

function renderExamResult(res) {
  document.documentElement.classList.remove('sinav-acik');
  document.getElementById('exam-active-view').style.display = 'none';
  const resView = document.getElementById('exam-result-view');
  resView.style.display = 'block';
  let neden = res.isIHK
    ? `Geçmek için ${res.ihkPassThreshold} puan yetiyordu, sen ${res.earnedPoints} puan aldın.`
    : `${res.wrongPoints} hata puanın var, sınır 10.`;
  if (!res.passed) {
    if (res.isIHK) neden = `Geçmek için en az ${res.ihkPassThreshold} puan gerekiyordu, sen ${res.earnedPoints} puan aldın.`;
    else if (res.fivePtWrong >= 2 && res.wrongPoints <= 10) neden = `Hata puanın ${res.wrongPoints}, sınırı aşmadın. Ama 5 puanlık ${res.fivePtWrong} soruyu yanlış yapan kalır.`;
    else if (res.fivePtWrong >= 2) neden = `Hata puanın ${res.wrongPoints}, sınır 10. 5 puanlık ${res.fivePtWrong} soruyu da yanlış yaptın.`;
    else neden = `Hata puanın ${res.wrongPoints}, sınır 10.`;
  }
  // Fixed Bug #2: Never show Combo stage button if this was a Mistakes Exam!
  const isCombo = selectedExamMode === 'COMBO' && !isMistakesExamActive;
  const sonraki = isCombo && res.passed && comboCurrentStageIdx < comboStages.length - 1 ? comboStages[comboCurrentStageIdx + 1] : null;
  const olcu = [[`${res.correctCount} / ${examQuestions.length}`, 'doğru'],
    res.isIHK ? [`${res.earnedPoints} / ${res.totalPointsPossible}`, 'puan'] : [res.wrongPoints, 'hata puanı'],
    res.isIHK ? [`%${Math.round(res.earnedPoints / Math.max(1, res.totalPointsPossible) * 100)}`, 'başarı'] : [res.fivePtWrong, '5 puanlık yanlış']];
  resView.innerHTML = `
    <section class="sonuc ${res.passed ? 'iyi' : 'kotu'}"><p>${esc(adSade(EXAM_CONFIG[activeExamClass]?.title || 'Sınav'))}</p><h1>${res.passed ? 'Geçtin' : 'Kaldın'}</h1><p>${esc(neden)}</p>
      <div class="olcu">${olcu.map(([n, ad]) => `<div><b>${n}</b>${ad}</div>`).join('')}</div>
      <div class="dugmeler">${sonraki ? `<button type="button" class="btn btn-primary" onclick="comboCurrentStageIdx++; launchExamStage('${sonraki}', true, examSmartWeightedActive)">${sonraki} sınavına geç</button>` : ''}<button type="button" class="btn ${sonraki ? 'btn-outline' : 'btn-primary'}" onclick="restartCurrentExamType()">Yeni sınav</button><button type="button" class="btn btn-outline" onclick="returnToExamSetup()">Sınavlara dön</button></div></section>
    ${konuDokumuHtml(res)}
    ${res.wrongDetails.length ? `<h2 class="liste-baslik">Yanlış yaptığın sorular</h2><div class="kutu yanlislar">${res.wrongDetails.map(({ idx, q }) => {
      const dogru = (q.answers_tr || []).map((a, i) => a.is_correct ? (a.text || `${String.fromCharCode(65 + i)} şıkkındaki levha`) : null).filter(Boolean).join(' | ') || sayiCevabi(q);
      return `<article><small>Soru ${idx}, ${q.points} puan, ${esc(q.code)}</small><h3>${esc(q.question_tr)}</h3><p class="iyi">${esc(dogru)}</p>${q.explanation_tr ? `<p>${esc(q.explanation_tr)}</p>` : ''}</article>`;
    }).join('')}</div>` : ''}`;
  window.scrollTo({ top: 0 });
}

// ── Sınav sonrası konu dökümü (v33) ─────────────────────────────────────
// Her soru resmi katalogdaki alt bölümüne (chapter_de) göre gruplanır; Kod 95'te bölüm (KB1–3).
const KONU_TR = {
  'grundformen des verkehrsverhaltens': 'Trafikte temel davranış',
  'verhalten gegenueber fussgaengern': 'Yayalara karşı davranış',
  'fahrbahn und witterungsverhaeltnisse': 'Yol ve hava koşulları',
  'dunkelheit und schlechte sicht': 'Karanlık ve kötü görüş',
  'geschwindigkeit': 'Hız',
  'ueberholen': 'Sollama',
  'besondere verkehrssituationen': 'Özel trafik durumları',
  'alkohol drogen medikamente': 'Alkol, uyuşturucu ve ilaç',
  'gesundheitsrisiken': 'Sağlık riskleri',
  'grundregeln ueber das verhalten im strassenverkehr': 'Trafikte temel kurallar',
  'strassenbenutzung': 'Yolun kullanımı',
  'abstand': 'Takip mesafesi',
  'vorbeifahren': 'Engelin yanından geçme',
  'benutzung von fahrstreifen durch kraftfahrzeuge': 'Şerit kullanımı',
  'abbiegen wenden und rueckwaertsfahren': 'Dönüş, geri dönüş ve geri geri gitme',
  'einfahren und anfahren': 'Yola girme ve kalkış',
  'besondere verkehrslagen': 'Özel trafik hâlleri',
  'halten und parken': 'Durma ve park etme',
  'warnzeichen': 'Uyarı işaretleri (korna, selektör)',
  'beleuchtung': 'Aydınlatma',
  'bahnuebergaenge': 'Hemzemin geçitler',
  'oeffentliche verkehrsmittel und schulbusse': 'Toplu taşıma ve okul servisleri',
  'ladung': 'Yük',
  'sonstige pflichten des fahrzeugfuehrers': 'Sürücünün diğer yükümlülükleri',
  'verhalten an fussgaengerueberwegen und gegenueber fussgaengern': 'Yaya geçitleri ve yayalar',
  'unfall': 'Kaza',
  'zeichen und weisungen der polizeibeamten': 'Polisin işaret ve talimatları',
  'wechsellichtzeichen und dauerlichtzeichen': 'Trafik ışıkları',
  'blaues blinklicht und gelbes blinklicht': 'Mavi ve sarı döner lamba',
  'vorfahrt vorrang': 'Geçiş önceliği',
  'gefahrzeichen': 'Tehlike levhaları',
  'vorschriftzeichen': 'Kural levhaları (yasak / mecburiyet)',
  'richtzeichen': 'Bilgi levhaları',
  'verkehrseinrichtungen': 'Trafik düzenekleri',
  'umweltschutz': 'Çevre koruma',
  'eignung und befaehigung von kraftfahrern': 'Sürücü yeterliliği',
  'autobahn': 'Otoyol',
  'ermuedung ablenkung': 'Yorgunluk ve dikkat dağınıklığı',
  'affektiv emotionales verhalten im strassenverkehr': 'Trafikte duygusal davranış',
  'einrichtungen zur ueberwachung der parkzeit': 'Park süresi denetimi (park saati, disk)',
  'sorgfaltspflichten': 'Özen yükümlülükleri',
  'liegenbleiben und abschleppen von fahrzeugen': 'Arıza ve araç çekme',
  'autobahnen und kraftfahrstrassen': 'Otoyollar ve motorlu taşıt yolları',
  'personenbefoerderung': 'Yolcu taşıma',
  'uebermaessige strassenbenutzung': 'Özel izinli yol kullanımı',
  'sonntagsfahrverbot': 'Pazar günü sürüş yasağı',
  'verkehrshindernisse': 'Trafik engelleri',
  'fahrzeuge mit vorfahrt': 'Geçiş üstünlüğü olan araçlar',
  'untersuchung der fahrzeuge': 'Araç muayenesi',
  'zulassung zum strassenverkehr fahrzeugpapiere fahrerlaubnis': 'Tescil, araç belgeleri ve ehliyet',
  'anhaengerbetrieb': 'Römorklu sürüş',
  'lenk und ruhezeiten': 'Sürüş ve dinlenme süreleri',
  'eg kontrollgeraet': 'Takograf',
  'abmessungen gewichte und geschwindigkeitsbegrenzer': 'Ölçüler, ağırlıklar ve hız sınırlayıcı',
  'lesen einer strassenkarte und streckenplanung': 'Harita okuma ve rota planlama',
  'fahrbetrieb fahrphysik fahrtechnik': 'Sürüş tekniği ve fizik',
  'maengelerkennung lokalisierung von stoerungen': 'Arıza tespiti',
  'verbrennungsmaschine fluessigkeiten kraftstoffsystem elektrische anlage zuendung kraftuebertragung': 'Motor, sıvılar, yakıt ve elektrik sistemi',
  'schmier und frostschutzmittel': 'Yağlar ve antifriz',
  'verwendung und wartung von reifen': 'Lastik kullanımı ve bakımı',
  'bremsanlagen und geschwindigkeitsregler': 'Fren sistemleri ve hız sabitleyici',
  'anhaengekupplungssysteme': 'Römork bağlantı sistemleri',
  'wartung von kraftfahrzeugen und rechtzeitige veranlassung von reparaturen': 'Araç bakımı ve zamanında onarım',
  'entgegennahme transport und ablieferung der gueter': 'Yükün teslim alınması, taşınması ve teslimi'
};
function konuNormal(metin) {
  return String(metin || '').toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function konuAnahtari(q) {
  if (isKod95Question(q)) return 'ihk:' + (q.theme_tr || 'Kod 95');
  const n = konuNormal(q.chapter_de);
  return n ? 'k:' + n : 't:' + (q.theme_tr || 'Diğer');
}
function konuAdi(anahtar, q) {
  if (anahtar.startsWith('k:')) return KONU_TR[anahtar.slice(2)] || (q && q.chapter_de) || anahtar.slice(2);
  return anahtar.slice(anahtar.indexOf(':') + 1);
}
let sonSinavKonular = [];   // son sınavın konu dökümü (düğmeler dizinle çağırır)
let sonSinavYanlislar = []; // son sınavın yanlış soru kodları
let sonSinavSiniflar = [];  // son sınavdaki soruların sınıfları
function konuDokumuHesapla(yanlisKodlar) {
  const yanlis = new Set(yanlisKodlar);
  const gruplar = new Map();
  examQuestions.forEach(q => {
    const k = konuAnahtari(q);
    const g = gruplar.get(k) || { anahtar: k, ad: konuAdi(k, q), toplam: 0, yanlis: 0, kayipPuan: 0, toplamPuan: 0 };
    g.toplam++; g.toplamPuan += q.points;
    if (yanlis.has(q.code)) { g.yanlis++; g.kayipPuan += q.points; }
    gruplar.set(k, g);
  });
  return [...gruplar.values()].sort((a, b) => b.kayipPuan - a.kayipPuan || b.yanlis - a.yanlis || b.toplam - a.toplam);
}
function konuDokumuHtml(res) {
  sonSinavYanlislar = res.wrongDetails.map(w => w.q.code);
  sonSinavSiniflar = [...new Set(examQuestions.flatMap(q => q.classes || []))];
  sonSinavKonular = konuDokumuHesapla(sonSinavYanlislar);
  const zayif = sonSinavKonular.filter(g => g.yanlis > 0), iyi = sonSinavKonular.filter(g => !g.yanlis);
  const satir = g => `<button type="button" class="konu" onclick="konuCalis(${sonSinavKonular.indexOf(g)})"><span>${esc(g.ad)}</span><small>${g.toplam - g.yanlis} / ${g.toplam} doğru${g.kayipPuan ? `, ${g.kayipPuan} puan gitti` : ''}</small>${cubukHtml((g.toplam - g.yanlis) / g.toplam * 100, g.yanlis ? '' : 'tam')}</button>`;
  return `${zayif.length ? `<h2 class="liste-baslik">Hangi konuda zorlandın?</h2><div class="kutu satirlar">${zayif.map(satir).join('')}</div>` : ''}
    ${sonSinavYanlislar.length ? `<button type="button" class="btn btn-outline genis" onclick="sinavYanlislariniCalis()">Bu sınavın ${sonSinavYanlislar.length} yanlışını çalış</button>` : ''}
    ${iyi.length ? `<details class="kutu satirlar hatasiz"><summary>Hatasız konular (${iyi.length})</summary>${iyi.map(satir).join('')}</details>` : ''}`;
}
// Çalış ekranında geçici özel liste (son sınavın yanlışları ya da bir konu)
let ozelListe = null; // { ad, kodlar: Set }
function ozelListeAc(ad, kodlar) {
  ozelListe = { ad, kodlar: new Set(kodlar) };
  const sec = document.getElementById('study-status-filter');
  if (sec) {
    let opt = sec.querySelector('option[value="ozel"]');
    if (!opt) { opt = document.createElement('option'); opt.value = 'ozel'; sec.appendChild(opt); }
    opt.textContent = `${ad} (${kodlar.length})`;
  }
  aramaVeTuruSifirla();
  document.getElementById('study-class-filter').value = 'ALL';
  document.getElementById('study-points-filter').value = 'ALL';
  document.getElementById('study-status-filter').value = 'ozel';
  applyStudyFilters();
  selectStudyQuestion(0);
  switchView('study');
}
function sinavYanlislariniCalis() {
  if (!sonSinavYanlislar.length) return;
  ozelListeAc('Son sınavın yanlışları', sonSinavYanlislar);
}
function konuCalis(i) {
  const g = sonSinavKonular[i];
  if (!g) return;
  const siniflar = new Set(sonSinavSiniflar);
  const kodlar = DB.filter(q => !isEskiKod95(q) && konuAnahtari(q) === g.anahtar && (q.classes || []).some(c => siniflar.has(c))).map(q => q.code);
  ozelListeAc(g.ad, kodlar);
}

// ── Yarım kalan sınav: kaydet / geri yükle ───────────────────────────────
// Sınav yalnız bellekte durursa sayfa yenilenince, güncelleme gelince ya da yanlışlıkla
// başka sınav başlatılınca kaybolur. Her değişiklikte localStorage'a yazılır.
const SINAV_KAYIT_KEY = 'FAHRSCHULE_SINAV_V1';
function sinavSuruyor() {
  return examQuestions.length > 0 && document.getElementById('exam-active-view')?.style.display === 'block';
}
function sinavKaydet() {
  if (!sinavSuruyor()) return;
  const cevaplar = {};
  examAnswers.forEach((a, kod) => { cevaplar[kod] = { s: [...(a.selected || [])], n: a.numberVals || [] }; });
  const sira = {};
  examOptionOrder.forEach((dizi, kod) => { sira[kod] = dizi.map(a => a.num); });
  const video = {};
  examVideoState.forEach((v, kod) => { video[kod] = v; });
  try {
    localStorage.setItem(SINAV_KAYIT_KEY, JSON.stringify({
      v: 1, ts: Date.now(), sinif: activeExamClass, mod: selectedExamMode, hatalar: isMistakesExamActive,
      akilli: examSmartWeightedActive, kombo: comboCurrentStageIdx,
      baslik: document.getElementById('exam-stage-title')?.textContent || '',
      hatalarBaslik: EXAM_CONFIG.MISTAKES.title,
      kodlar: examQuestions.map(q => q.code), idx: examIdx, cevaplar, bayrak: [...examFlags], video, sira,
      kalan: examSecondsLeft
    }));
  } catch (_) {}
}
function sinavKaydiOku() {
  try {
    const k = JSON.parse(localStorage.getItem(SINAV_KAYIT_KEY) || 'null');
    if (!k || k.v !== 1 || !Array.isArray(k.kodlar) || !k.kodlar.length || !(k.kalan > 0)) return null;
    if (Date.now() - (k.ts || 0) > 7 * 24 * 3600 * 1000) return null; // bir haftadan eski yarım sınav unutulur
    return k;
  } catch (_) { return null; }
}
function sinavKaydiSil() {
  try { localStorage.removeItem(SINAV_KAYIT_KEY); } catch (_) {}
  document.documentElement.classList.remove('sinav-acik');
}
// Yeni sınav başlatmadan önce yarım kalan sınavı sessizce silme
function yeniSinavOnayi() {
  const bellekte = sinavSuruyor();
  if (!bellekte && !sinavKaydiOku()) return true;
  const ok = confirm('Yarım kalan bir sınavın var. Onu silip yeni sınav başlatılsın mı?\n\n"İptal" dersen yarım kalan sınava dönersin.');
  if (ok) {
    if (examTimerInterval) clearInterval(examTimerInterval);
    examQuestions = [];
    sinavKaydiSil();
  } else if (!bellekte) {
    sinavDevamEt();
  }
  return ok;
}
function sinavDevamEt() {
  if (sinavSuruyor()) { switchView('exam'); return; }
  const k = sinavKaydiOku();
  if (!k) return;
  const sorular = k.kodlar.map(kod => DB.find(q => q.code === kod)).filter(Boolean);
  if (!sorular.length) { sinavKaydiSil(); return; }
  activeExamClass = k.sinif; selectedExamMode = k.mod || selectedExamMode;
  isMistakesExamActive = !!k.hatalar; examSmartWeightedActive = !!k.akilli; comboCurrentStageIdx = k.kombo | 0;
  if (k.hatalar && k.hatalarBaslik) EXAM_CONFIG.MISTAKES.title = k.hatalarBaslik;
  examQuestions = sorular;
  examIdx = Math.min(Math.max(k.idx | 0, 0), sorular.length - 1);
  examActiveNumIdx = 0;
  examAnswers.clear(); examFlags.clear(); examVideoState.clear(); examOptionOrder.clear();
  sorular.forEach(q => {
    const c = k.cevaplar && k.cevaplar[q.code];
    if (c) examAnswers.set(q.code, { selected: new Set(c.s || []), numberVals: Array.isArray(c.n) ? c.n : [''] });
    if (k.video && k.video[q.code]) examVideoState.set(q.code, k.video[q.code]);
    if (Array.isArray(q.answers_tr) && q.answers_tr.length) {
      const nums = k.sira && k.sira[q.code];
      const dizi = Array.isArray(nums) ? nums.map(n => q.answers_tr.find(a => a.num === n)).filter(Boolean) : [];
      examOptionOrder.set(q.code, dizi.length === q.answers_tr.length ? dizi : sikSirasi(q));
    }
  });
  (k.bayrak || []).forEach(kod => examFlags.add(kod));
  examLocalShowDE = false;
  switchView('exam');
  document.getElementById('exam-setup-view').style.display = 'none';
  document.getElementById('exam-result-view').style.display = 'none';
  document.getElementById('exam-active-view').style.display = 'block';
  document.getElementById('exam-stage-title').textContent = k.baslik || `${EXAM_CONFIG[k.sinif]?.title || 'Sınav'}`;
  startExamTimer(k.kalan);
  renderExamQuestion();
}
function sinavKaydiniSilSor() {
  if (!confirm('Yarım kalan sınav silinsin mi? Bu sınavın cevapları kaybolur.')) return;
  sinavKaydiSil();
  sinavDevamKutusu();
  try { renderDashUst(); } catch (_) {}
}
function sinavOzetMetni(k) {
  const cevaplanan = Object.values(k.cevaplar || {}).filter(c => (c.s && c.s.length) || (c.n || []).some(x => String(x || '').trim())).length;
  const dk = Math.floor(k.kalan / 60), sn = k.kalan % 60;
  return `${esc((k.baslik || 'Sınav').replace(/\s+—.*$/, ''))} · ${cevaplanan} / ${k.kodlar.length} cevaplandı · ${dk}:${String(sn).padStart(2, '0')} kaldı`;
}
// Sınav kurulum ekranında "yarım kalan sınav" kutusu
function sinavDevamKutusu() {
  const kurulum = document.getElementById('exam-setup-view');
  if (!kurulum) return;
  let kutu = document.getElementById('sinav-devam-kutu');
  const k = sinavSuruyor() ? null : sinavKaydiOku();
  if (!k) { if (kutu) kutu.remove(); return; }
  if (!kutu) {
    kutu = document.createElement('section');
    kutu.id = 'sinav-devam-kutu';
    kutu.className = 'kutu yarim';
    kurulum.prepend(kutu);
  }
  kutu.innerHTML = `<div><h2>Yarım kalan sınavın var</h2><p>${sinavOzetMetni(k)}</p></div><div class="dugmeler"><button class="btn btn-outline" type="button" onclick="sinavKaydiniSilSor()">Sil</button><button class="btn btn-primary" type="button" onclick="sinavDevamEt()">Devam et</button></div>`;
}
window.addEventListener('pagehide', () => { try { sinavKaydet(); } catch (_) {} });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { try { sinavKaydet(); } catch (_) {} } });

function returnToExamSetup() {
  document.getElementById('exam-result-view').style.display = 'none';
  document.getElementById('exam-active-view').style.display = 'none';
  document.getElementById('exam-setup-view').style.display = 'block';
  selectedExamMode = SINIFLAR[aktifSinif][1];
  renderSinavKurulum();
  sinavDevamKutusu();
  window.scrollTo({ top: 0 });
}

// ── Cheatsheet Interactive Formula Calculator ────────────────────────────
// ── Rehber (v40) ── aynı anda tek konu görünür
function rehberSec(bolum) { switchView('cheatsheet', 'rehber-' + bolum); }

let mesafeHiz = 50, mesafeTehlike = false;
function mesafeAyarla(hiz, tehlike = mesafeTehlike) {
  mesafeHiz = Math.min(130, Math.max(10, Number(hiz) || 50)); mesafeTehlike = tehlike;
  mesafeGuncelle();
}
function renderMesafe() {
  const kap = document.getElementById('mesafe-icerik');
  if (!kap) return;
  kap.innerHTML = `
    <div class="mesafe-ust"><output id="mesafe-hiz"></output>
      <input id="mesafe-kaydir" type="range" min="10" max="130" step="10" value="${mesafeHiz}" aria-label="Hız" oninput="mesafeAyarla(this.value)" /></div>
    <div class="sayi-dugmeler" role="group" aria-label="Fren türü">
      <button type="button" class="hedef-btn mesafe-fren" onclick="mesafeAyarla(mesafeHiz, false)">Normal fren</button>
      <button type="button" class="hedef-btn mesafe-fren" onclick="mesafeAyarla(mesafeHiz, true)">Tehlike freni</button></div>
    <div class="mesafe-yol" id="mesafe-yol" role="img"><span class="mesafe-araba" aria-hidden="true">🚗</span><i class="tepki"></i><i class="fren"></i></div>
    <div class="mesafe-olcek" aria-hidden="true"><span>0 m</span><span>50</span><span>100</span><span>150</span><span>200</span></div>
    <div class="mesafe-adimlar" id="mesafe-adimlar"></div>
    <p class="sayi-ipucu" style="margin-top:14px;">Hızın sonundaki sıfırı at, kalan sayıyla hesapla. Hız iki katına çıkınca fren mesafesi dört katına çıkar.</p>
    <div class="sayi-dugmeler"><button class="btn btn-primary" type="button" onclick="sayiSinifSec('Klasse B'); sayiSorulariniCoz('hesap')">Bu hesabın sorularını çöz</button></div>`;
  mesafeGuncelle();
}
function mesafeGuncelle() {
  const yol = document.getElementById('mesafe-yol');
  if (!yol) return;
  const n = mesafeHiz / 10, tepki = n * 3, fren = n * n / (mesafeTehlike ? 2 : 1), durus = tepki + fren;
  const y = x => String(+x.toFixed(1)).replace('.', ',');
  const kaydir = document.getElementById('mesafe-kaydir'); if (kaydir && Number(kaydir.value) !== mesafeHiz) kaydir.value = mesafeHiz;
  document.getElementById('mesafe-hiz').innerHTML = `<b>${mesafeHiz}</b> km/sa`;
  yol.querySelector('.tepki').style.width = tepki / 2.1 + '%';
  yol.querySelector('.fren').style.width = fren / 2.1 + '%';
  yol.setAttribute('aria-label', `${mesafeHiz} km/sa hızda duruş mesafesi ${y(durus)} metre`);
  document.querySelectorAll('.mesafe-fren').forEach((b, i) => { const sec = !!i === mesafeTehlike; b.classList.toggle('secili', sec); b.setAttribute('aria-pressed', sec); });
  const kutu = (sinif, ad, hesap, sonuc, not) => `<div class="${sinif}"><h3>${ad}</h3><p>${hesap}</p><b>${sonuc} m</b><small>${not}</small></div>`;
  document.getElementById('mesafe-adimlar').innerHTML =
    kutu('tepki', 'Tepki', `${n} × 3`, y(tepki), 'Frene basana kadar giden yol')
    + kutu('fren', mesafeTehlike ? 'Tehlike freni' : 'Fren', `${n} × ${n}${mesafeTehlike ? ' ÷ 2' : ''}`, y(fren), mesafeTehlike ? 'Var gücünle basınca yarısı' : 'Frene bastıktan sonra')
    + kutu('durus', 'Duruş', `${y(tepki)} + ${y(fren)}`, y(durus), 'İkisinin toplamı')
    + (mesafeHiz > 50 ? kutu('takip', 'Takip mesafesi', `${mesafeHiz} ÷ 2`, y(mesafeHiz / 2), 'Şehir dışında hızın yarısı') : '');
}

// ── Sayılar bölümü (v39) ── sayı sorularını konu ailesi hâlinde öğretir (veri: window.SAYI_GRUPLARI,
// kaynağı dogrulama/araclar/sayi_gruplari.py; her değer sorunun doğru cevabıyla denetlenir).
const SAYI_SINIF_KEY = 'FAHRSCHULE_SAYI_SINIF_V1';
const SAYI_SINIFLARI = [['Klasse B', 'B'], ['Klasse C', 'C'], ['Klasse CE', 'CE'], ['Kod 95', 'Kod 95'], ['ALL', 'Tümü']];
let sayiSinif = (() => { try { return localStorage.getItem(SAYI_SINIF_KEY) || 'Klasse B'; } catch (_) { return 'Klasse B'; } })();
if (!SAYI_SINIFLARI.some(([id]) => id === sayiSinif)) sayiSinif = 'Klasse B';
let sayiGizli = false;
let sayiTest = null; // { kuyruk, simdi, secenekler, secilen, dogru, yanlislar:Map, toplam, baslik }
// B, C ve CE sınavlarında temel (Grundstoff) soruları da çıkar
function sayiSinifaUyar(q, sinif) {
  if (!q || isEskiKod95(q)) return false;
  if (sinif === 'ALL') return true;
  return q.classes.includes(sinif) || (sinif !== 'Kod 95' && q.classes.includes('Grundstoff'));
}
function sayiGruplari(sinif = sayiSinif) {
  return (Array.isArray(window.SAYI_GRUPLARI) ? window.SAYI_GRUPLARI : []).map(g => ({
    ...g, ipucu: (sinif === 'Klasse B' && g.ipucuB) || g.ipucu, satir: g.satir.map(r => ({ ...r, k: r.k.filter(c => sayiSinifaUyar(DB.find(q => q.code === c), sinif)) })).filter(r => r.k.length)
  })).filter(g => g.satir.length);
}
const sayiKodlari = gruplar => gruplar.flatMap(g => g.satir.flatMap(r => r.k));
function sayiBolumuAc(sinif) {
  if (sinif) sayiSinifSec(sinif);
  rehberSec('sayilar');
}
function sayiSinifSec(sinif) {
  sayiSinif = sinif; sayiTest = null;
  try { localStorage.setItem(SAYI_SINIF_KEY, sinif); } catch (_) {}
  renderSayilar();
}
function sayiGizleDegistir() { sayiGizli = !sayiGizli; renderSayilar(); }
let sayiAcik = 'park'; // açık konu (aynı anda bir tane)
function sayiKonuAc(id) {
  sayiAcik = sayiAcik === id ? null : id; sayiGizli = false;
  renderSayilar();
  const dugme = document.querySelector(`.sayi-konu button[data-konu="${id}"]`);
  if (!dugme) return;
  dugme.focus({ preventScroll: true }); // yeniden çizilince klavye odağı kaybolmasın
  // Üstteki konu kapanınca açılan başlık menünün altında kalabilir: görünür yere getir
  const konu = dugme.closest('.sayi-konu');
  if (konu.getBoundingClientRect().top < 140) konu.scrollIntoView({ block: 'start' });
}
// Aynı sayıya giden durumlar tek satırda: "5 m → yaya geçidi, kavşak, hemzemin geçit"
function sayiDegerGruplari(g) {
  const m = new Map();
  g.satir.forEach(r => { if (!m.has(r.v)) m.set(r.v, []); m.get(r.v).push(r); });
  // aynı birimler yan yana, küçükten büyüğe (metreler, sonra dakikalar…)
  const birimler = [...new Set(g.satir.map(x => sayiBirim(x.v)))], sayi = v => parseFloat(v.replace(/[^\d,]*/, '').replace(',', '.')) || 0;
  return [...m.entries()].sort(([a], [b]) => birimler.indexOf(sayiBirim(a)) - birimler.indexOf(sayiBirim(b)) || sayi(a) - sayi(b));
}
function sayiKonuHtml(g) {
  const acik = g.id === sayiAcik, degerler = sayiDegerGruplari(g);
  const cip = degerler.slice(0, 6).map(([v]) => `<i>${esc(v)}</i>`).join('') + (degerler.length > 6 ? `<i class="fazla">+${degerler.length - 6}</i>` : '');
  return `<section class="sayi-konu${acik ? ' acik' : ''}">
    <h3><button type="button" data-konu="${g.id}" aria-expanded="${acik}" onclick="sayiKonuAc('${g.id}')"><span class="sayi-konu-ad">${esc(adSade(g.ad))}</span>
      ${acik ? '' : `<span class="sayi-cipler" aria-hidden="true">${cip}</span>`}<span class="sayi-ok" aria-hidden="true"></span></button></h3>
    ${acik ? `<div class="sayi-konu-ic">
      <p class="sayi-ipucu">${esc(g.ipucu)}</p>
      ${sayiGizli ? `<ul>${g.satir.map(r => sayiSatirHtml(r)).join('')}</ul>`
        : `<dl class="sayi-tablo">${degerler.map(([v, L]) => `<div><dt>${esc(v)}</dt><dd>${L.map(r => `<span>${esc(r.t)}${r.n ? `<small>${esc(r.n)}</small>` : ''}</span>`).join('')}</dd></div>`).join('')}</dl>`}
      <div class="sayi-dugmeler">
        ${g.id !== 'resim' ? `<button class="btn btn-primary" type="button" onclick="sayiTestBaslat('${g.id}')">Alıştır</button>
        <button class="btn btn-outline" type="button" aria-pressed="${sayiGizli}" onclick="sayiGizleDegistir()">${sayiGizli ? 'Sayıları göster' : 'Sayıları gizle'}</button>` : ''}
        <button class="btn btn-outline" type="button" onclick="sayiSorulariniCoz('${g.id}')">Sorularını çöz (${sayiKodlari([g]).length})</button>
      </div></div>` : ''}
  </section>`;
}
function sayiSorulariniCoz(grupId) {
  const g = sayiGruplari().filter(x => !grupId || x.id === grupId);
  if (g.length) ozelListeAc(grupId ? adSade(g[0].ad) : 'Sayı soruları', sayiKodlari(g));
}
function sayiSatirHtml(r, secili = false) {
  return `<li class="sayi-satir${secili ? ' secili' : ''}"><span>${esc(r.t)}${r.n ? `<small>${esc(r.n)}</small>` : ''}</span>`
    + (sayiGizli && !secili ? `<button type="button" class="sayi-deger gizli" aria-label="Sayıyı göster" data-v="${esc(r.v)}" onclick="this.textContent=this.dataset.v;this.classList.remove('gizli')">?</button>`
      : `<b class="sayi-deger">${esc(r.v)}</b>`) + '</li>';
}
function renderSayilar() {
  const kap = document.getElementById('sayi-icerik');
  if (!kap) return;
  if (sayiTest) { kap.innerHTML = sayiTestHtml(); return; }
  const gruplar = sayiGruplari();
  const n = sayiKodlari(gruplar).length;
  if (sayiAcik && !gruplar.some(g => g.id === sayiAcik)) sayiAcik = null;
  kap.innerHTML = `
    <div class="sayi-siniflar" role="group" aria-label="Sınıf">${SAYI_SINIFLARI.map(([id, ad]) =>
      `<button type="button" class="hedef-btn${id === sayiSinif ? ' secili' : ''}" aria-pressed="${id === sayiSinif}" onclick="sayiSinifSec('${id}')">${ad}</button>`).join('')}</div>
    <div class="sayi-konular">${gruplar.map(sayiKonuHtml).join('')}</div>
    <div class="sayi-dugmeler sayi-alt">
      <button class="btn btn-primary" type="button" onclick="sayiTestBaslat()">Hepsinden hızlı alıştırma</button>
      <button class="btn btn-outline" type="button" onclick="sayiSorulariniCoz()">Sınavdaki gibi çöz (${n} soru)</button>
    </div>`;
}

// Hızlı alıştırma: kısa durum + 4 sayı. Yanlış bilinen, 3 soru sonra yeniden gelir; hepsi bir kez bilinince biter.
// İstatistiklere yazılmaz (gerçek soru değil, ezber turu).
const sayiBirim = v => v.replace(/[\d.,–−]+/g, '').trim();
function sayiSecenekleri(r, g, gruplar) {
  const birim = sayiBirim(r.v), sayi = parseFloat(r.v.replace(',', '.'));
  const ayni = L => [...new Set(L.map(x => x.v))].filter(v => v !== r.v && sayiBirim(v) === birim);
  const secilen = sampleRandom(ayni(g.satir), 3);
  const diger = sampleRandom(ayni(gruplar.flatMap(x => x.id === 'resim' ? [] : x.satir)).filter(v => !secilen.includes(v)), 3);
  while (secilen.length < 3 && diger.length) secilen.push(diger.pop());
  if (/–/.test(r.v)) sampleRandom(['0–20', '0–22', '6–22', '7–20', '8–18'], 5).forEach(v => { if (secilen.length < 3 && v !== r.v && !secilen.includes(v)) secilen.push(v); });
  for (const c of [2, 0.5, 1.5, 3, 4]) { // aynı birimden yeterli sayı yoksa yakın değer türet
    if (secilen.length >= 3) break;
    const x = sayi * c, v = `${String(Number.isInteger(sayi) ? Math.max(1, Math.round(x)) : +x.toFixed(2)).replace('.', ',')} ${birim}`.trim();
    if (v !== r.v && !secilen.includes(v)) secilen.push(v);
  }
  return sampleRandom([r.v, ...secilen], 4);
}
function sayiTestBaslat(grupId) {
  const gruplar = sayiGruplari(), kaynak = gruplar.filter(g => g.id !== 'resim' && (!grupId || g.id === grupId));
  const kuyruk = sampleRandom(kaynak.flatMap(g => g.satir.map(r => ({ r, g }))), 999);
  if (!kuyruk.length) return;
  sayiTest = { kuyruk, simdi: null, secenekler: [], secilen: null, dogru: 0, yanlislar: new Map(), toplam: kuyruk.length, baslik: grupId ? adSade(kaynak[0].ad) : 'Bütün sayılar', grupId, gruplar };
  sayiTestIleri();
}
function sayiTestIleri() {
  const t = sayiTest;
  t.simdi = t.kuyruk.shift() || null; t.secilen = null;
  if (t.simdi) t.secenekler = sayiSecenekleri(t.simdi.r, t.simdi.g, t.gruplar);
  renderSayilar();
}
function sayiTestSec(i) {
  const t = sayiTest;
  if (!t || !t.simdi || t.secilen !== null) return;
  t.secilen = i;
  if (t.secenekler[i] === t.simdi.r.v) t.dogru++;
  else { t.yanlislar.set(t.simdi.r.t, t.simdi); t.kuyruk.splice(Math.min(3, t.kuyruk.length), 0, t.simdi); }
  renderSayilar();
}
function sayiTestBitir() { sayiTest = null; renderSayilar(); }
function sayiTestYanlislar() {
  const kodlar = [...sayiTest.yanlislar.values()].flatMap(x => x.r.k);
  sayiTest = null; ozelListeAc('Zorlandığım sayılar', kodlar);
}
function sayiTestHtml() {
  const t = sayiTest;
  const ust = `<div class="sayi-test-ust"><strong>${esc(t.baslik)}</strong><span>${t.dogru} / ${t.toplam} bilindi</span><button class="btn btn-outline" type="button" onclick="sayiTestBitir()">Kapat</button></div>
    <div class="progress-track"><div class="progress-fill" style="width:${Math.round(t.dogru / t.toplam * 100)}%"></div></div>`;
  if (!t.simdi) {
    const y = [...t.yanlislar.values()];
    return `${ust}<div class="sayi-test"><h3>${y.length ? 'Tur bitti' : 'Hepsini ilk seferde bildin!'}</h3>
      ${y.length ? `<p>Şunlarda takıldın, bir daha bak:</p><ul>${y.map(x => `<li class="sayi-satir"><span>${esc(x.r.t)}${x.r.n ? `<small>${esc(x.r.n)}</small>` : ''}</span><b class="sayi-deger">${esc(x.r.v)}</b></li>`).join('')}</ul>` : ''}
      <div class="sayi-dugmeler">
        ${y.length ? '<button class="btn btn-primary" type="button" onclick="sayiTestYanlislar()">Bunları sınavdaki gibi çöz</button>' : ''}
        <button class="btn btn-outline" type="button" onclick="sayiTestBaslat(${t.grupId ? `'${t.grupId}'` : ''})">Baştan</button>
      </div></div>`;
  }
  const { r, g } = t.simdi, cevaplandi = t.secilen !== null, bildi = cevaplandi && t.secenekler[t.secilen] === r.v;
  return `${ust}<div class="sayi-test"><small>${esc(adSade(g.ad))}</small><h3>${esc(r.t)}</h3>
    <div class="sayi-secenekler">${t.secenekler.map((v, i) => `<button type="button" class="sayi-secenek${cevaplandi ? (v === r.v ? ' dogru' : i === t.secilen ? ' yanlis' : '') : ''}" ${cevaplandi ? 'disabled' : ''} onclick="sayiTestSec(${i})">${esc(v)}</button>`).join('')}</div>
    ${cevaplandi ? `<p role="status" class="sayi-sonuc">${bildi ? 'Doğru!' : `Doğrusu <b>${esc(r.v)}</b>. Birazdan yeniden soracağım.`}${r.n ? ` <span>${esc(r.n)}</span>` : ''}</p>
      ${bildi ? '' : `<p class="sayi-ipucu">${esc(g.ipucu)}</p>`}
      <button class="btn btn-primary" type="button" onclick="sayiTestIleri()">${t.kuyruk.length ? 'Sıradaki →' : 'Sonucu gör →'}</button>` : ''}</div>`;
}
// Çalış ekranı: sayı sorusu kontrol edilince aynı ailenin sayıları yan yana gösterilir (karışmasın)
function sayiAilesiHtml(q) {
  const g = (window.SAYI_GRUPLARI || []).find(x => x.id !== 'resim' && x.satir.some(r => r.k.includes(q.code)));
  if (!g) return '';
  const sinif = isKod95Question(q) ? 'Kod 95' : (q.classes.includes('Grundstoff') || q.classes.includes('Klasse B')) ? 'Klasse B' : q.classes[0];
  const grup = sayiGruplari(sinif).find(x => x.id === g.id);
  if (!grup) return '';
  const eski = sayiGizli; sayiGizli = false;
  const satirlar = grup.satir.map(r => sayiSatirHtml(r, r.k.includes(q.code))).join('');
  sayiGizli = eski;
  return `<section class="sayi-grup sayi-aile"><h3>Karıştırma: ${esc(adSade(g.ad))}</h3><p class="sayi-ipucu">${esc(grup.ipucu)}</p><ul>${satirlar}</ul>
    <div class="sayi-dugmeler"><button class="btn btn-outline" type="button" onclick="sayiBolumuAc('${sinif}')">Sayılar bölümünü aç</button></div></section>`;
}

// ── Görsel kartlar (v37) ── soru bankasından üretilir: sabit liste ve sayı sınırı yok.
// (Eskiden 120'de kesilmiş SIGN_FLASHCARDS listesi vardı ve ekranda yalnız ilk 60'ı çiziliyordu.)
const KART_GRUPLARI = [
  ['tehlike', 'Tehlike levhaları', q => /^[12]\.4\.40-/.test(q.code) || ['1.4.41-164', '1.2.19-113'].includes(q.code)],
  ['yasak', 'Yasak ve mecburiyet', q => (/^[12]\.4\.41-/.test(q.code) && q.code !== '1.4.41-164') || ['1.2.19-109', '2.5.01-012'].includes(q.code)],
  ['bilgi', 'Bilgi levhaları', q => /^[12]\.4\.4[23]-/.test(q.code)],
  ['isik', 'Işıklar ve polis', q => /^[12]\.2\.3[67]-/.test(q.code) || q.code === '1.2.19-110'],
  ['oncelik', 'Geçiş önceliği', q => /^1\.3\.01-/.test(q.code)],
  ['sembol', 'Gösterge, etiket, sembol', q => ['1.2.34-010', '2.2.22-201', '2.6.05-226', '2.6.05-227', '2.6.05-228', '2.7.05-001', '2.7.05-103', '2.7.05-107', '2.7.05-220', '2.7.05-221', '2.7.05-223', '2.7.09-231'].includes(q.code)
    || (isKod95Question(q) && /Symbol|Schild|Handzeichen|Etikett|Zurrgurt/i.test(q.question_de || ''))]
];
const KART_ADIM = 24;
let kartGrubu = 'tehlike';
let kartSiniri = KART_ADIM; // önce 24 kart; kalan sayısı düğmede yazar
let kartBellek = null;
function gorselKartlar() {
  if (kartBellek) return kartBellek;
  const uygun = DB.filter(q => q.type !== 'video' && !isEskiKod95(q)
    && ((q.media?.images || []).length || (q.answers_tr || []).some(a => a.img)));
  kartBellek = KART_GRUPLARI.flatMap(([grup, , test]) => uygun.filter(test).map(q => ({ q, grup })));
  return kartBellek;
}
function kartGrubuSec(grup) {
  kartGrubu = grup; kartSiniri = KART_ADIM;
  renderSignFlashcards();
}
function kartAc(el) {
  const cevap = el.querySelector('.fc-ans');
  const acik = cevap.style.display !== 'none';
  cevap.style.display = acik ? 'none' : 'block';
  el.querySelector('.fc-ipucu').textContent = acik ? 'Cevabı göster' : 'Cevabı gizle';
  el.classList.toggle('acik', !acik);
}
function gorselKartHtml({ q }) {
  const sikHarf = a => String.fromCharCode(65 + (q.answers_tr || []).indexOf(a));
  const dogru = (q.answers_tr || []).filter(a => a.is_correct);
  const cevapTr = q.type === 'number' ? q.correct_answer_text
    : dogru.map(a => a.text || `${sikHarf(a)} levhası`).join(' | ');
  const cevapDe = (q.answers_de || []).filter(a => a.is_correct && a.text).map(a => a.text).join(' | ');
  const resim = (q.media?.images || [])[0];
  const gorsel = resim
    ? `<img src="media/${esc(resim)}" alt="" loading="lazy" />`
    : `<div class="fc-siklar">${q.answers_tr.filter(a => a.img).map(a =>
        `<span><img src="media/${esc(a.img)}" alt="${sikHarf(a)} levhası" loading="lazy" /><b>${sikHarf(a)}</b></span>`).join('')}</div>`;
  return `
    <div class="levha-kart" role="button" tabindex="0" onclick="kartAc(this)" onkeydown="if ((event.key === 'Enter' || event.key === ' ') && event.target === this) { event.preventDefault(); kartAc(this); }">
      <div class="levha-resim">${gorsel}</div>
      <div class="levha-soru">${esc([q.question_tr, q.pretext_tr].filter(Boolean).join(' '))}</div>
      <div class="fc-ans" style="display:none;">
        <p>${esc(cevapTr)}</p>
        ${q.question_de ? `<small lang="de">${esc(q.question_de)}${cevapDe ? ` → ${esc(cevapDe)}` : ''}</small>` : ''}
        <button class="btn btn-outline" type="button" onclick="event.stopPropagation(); jumpToQuestionByCode('${esc(q.code)}')">Soruya git (${esc(q.code)})</button>
      </div>
      <div class="fc-ipucu">Cevabı göster</div>
    </div>`;
}
function renderSignFlashcards() {
  const grid = document.getElementById('sign-flashcards-grid');
  if (!grid) return;
  const tum = gorselKartlar();
  const ara = (document.getElementById('sign-search-inp')?.value || '').trim().toLowerCase();
  const bulunan = !ara ? tum : tum.filter(({ q }) =>
    [q.code, q.question_tr, q.question_de, q.question_sade_tr, q.correct_answer_text,
      ...(q.answers_tr || []).filter(a => a.is_correct).flatMap(a => [a.text, a.sade]),
      ...(q.answers_de || []).filter(a => a.is_correct).map(a => a.text)].join(' ').toLowerCase().includes(ara));
  if (ara && kartGrubu !== 'ALL' && !bulunan.some(k => k.grup === kartGrubu)) kartGrubu = 'ALL'; // aranan başka konudaysa boş ekran gösterme
  const goster = kartGrubu === 'ALL' ? bulunan : bulunan.filter(k => k.grup === kartGrubu);

  const sayi = document.getElementById('sign-kart-sayisi');
  if (sayi) sayi.textContent = goster.length > kartSiniri ? `${goster.length} karttan ilk ${kartSiniri} tanesi` : `${goster.length} kart`;
  const gruplar = document.getElementById('sign-gruplar');
  if (gruplar) {
    const kaydirma = gruplar.scrollLeft; // telefonda yana kaydırılan satır başa sarmasın
    gruplar.innerHTML = [...KART_GRUPLARI, ['ALL', 'Tümü']].map(([id, ad]) => {
      const n = id === 'ALL' ? bulunan.length : bulunan.filter(k => k.grup === id).length;
      return `<button type="button" class="hedef-btn${id === kartGrubu ? ' secili' : ''}" aria-pressed="${id === kartGrubu}" onclick="kartGrubuSec('${id}')">${ad} (${n})</button>`;
    }).join('');
    gruplar.scrollLeft = kaydirma;
  }
  grid.innerHTML = goster.slice(0, kartSiniri).map(gorselKartHtml).join('') || '<p style="color:var(--muted);">Aramana uyan kart yok.</p>';
  const devam = document.getElementById('sign-devam'), kalan = goster.length - kartSiniri;
  if (devam) devam.innerHTML = kalan > 0 ? `<button class="btn btn-primary" type="button" onclick="kartSiniri = Infinity; renderSignFlashcards()">Kalan ${kalan} kartı göster</button>` : '';
}

function jumpToQuestionByCode(code) {
  resetStudyFilters();
  const idx = studyFiltered.findIndex(q => q.code === code);
  switchView('study');
  if (idx >= 0) selectStudyQuestion(idx);
}

// ── Statistics & Leitner Box Breakdown View ──────────────────────────────
function renderStatsView() {
  const ozet = document.getElementById('ilerleme-ozet');
  if (!ozet) return;
  ozet.innerHTML = `<h1>İlerleme</h1>${sinifSeciciHtml()}${hazirlikHtml()}${haftaHtml('Bu hafta')}`;
  const m = new Map();
  suzgecHavuzu(sinavSuzgeci()).forEach(q => {
    const b = getLeitnerBox(q.code); if (b === 'unseen') return;
    const ad = konuKisa(q), g = m.get(ad) || { ad, cozulen: 0, yanlis: 0 };
    g.cozulen++; if (b === 'wrong') g.yanlis++;
    m.set(ad, g);
  });
  zayifKonular = [...m.values()].filter(g => g.yanlis).sort((a, b) => b.yanlis - a.yanlis || b.yanlis / b.cozulen - a.yanlis / a.cozulen).slice(0, 4);
  document.getElementById('ilerleme-zayif').innerHTML = `<h2>En çok hata yaptıkların</h2>${zayifKonular.length
    ? `<div class="kutu satirlar zayif">${zayifKonular.map((g, i) => `<button type="button" class="konu" onclick="zayifKonuAc(${i})"><span>${esc(g.ad)}</span><small>${g.cozulen} sorudan ${g.yanlis} yanlış</small>${cubukHtml(g.yanlis / g.cozulen * 100)}</button>`).join('')}</div>`
    : '<p class="bos">Şu an yanlış kalan sorun yok. Soru çözdükçe zorlandığın konular burada görünür.</p>'}`;
  const hedef = state.gunlukHedef || 30;
  document.getElementById('hedef-sec').innerHTML = [10, 20, 30, 50].map(n => `<button type="button" class="${n === hedef ? 'on' : ''}" aria-pressed="${n === hedef}" onclick="gunlukHedefSec(${n})">${n}</button>`).join('');
  updateGlobalDEButton();
  temaDugmesiGuncelle();
}

function exportProgressData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ehliyet_2026_ilerleme_${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function triggerImportProgress() {
  document.getElementById('import-file-input')?.click();
}

function importProgressData(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Invalid root schema');
      }
      sanitizeLoadedState(parsed);
      saveProgress();
      refreshDashboard();
      renderStatsView();
      alert('İlerleme yedeğin başarıyla doğrulandı ve yüklendi!');
    } catch (err) {
      alert('Geçersiz veya bozuk yedek dosyası.');
    }
  };
  reader.readAsText(file);
}

function resetAllProgress() {
  if (!confirm('Tüm çözdüğün soru kayıtları, favorilerin ve sınav geçmişin sıfırlanacak. Emin misin?')) return;
  state.qStats = {};
  state.starred = {};
  state.examHistory = [];
  saveProgress();
  gorunumuTazele();
}

// ── Utilities & Lightbox (Fixed Bug #7: Ignore Enter on BUTTON/A) ────────
function openLightbox(src) {
  const modal = document.getElementById('lightbox-modal');
  const img = document.getElementById('lightbox-img');
  if (!modal || !img) return;
  img.src = src;
  yakinlikSifirla();
  const zatenAcik = lightboxAcikMi();
  modal.classList.add('open');
  if (!zatenAcik) gecmiseYaz({ view: aktifGorunum, tab: aktifSekme, katman: 'resim' });
}

// ── Büyük görselde yakınlaştırma (iki parmak, çift dokunma, fare tekerleği, sürükleme) ──
const yakinlik = { s: 1, x: 0, y: 0, parmaklar: new Map(), bas: null, sonDokunma: 0, hareket: null };
function yakinlikUygula() {
  const img = document.getElementById('lightbox-img');
  if (!img) return;
  img.style.transform = `translate(${yakinlik.x}px, ${yakinlik.y}px) scale(${yakinlik.s})`;
  img.style.cursor = yakinlik.s > 1 ? 'grab' : 'zoom-in';
}
function yakinlikSifirla() { yakinlik.s = 1; yakinlik.x = 0; yakinlik.y = 0; yakinlik.parmaklar.clear(); yakinlik.bas = null; yakinlikUygula(); }
// Ekrandaki p noktası sabit kalacak şekilde ölçeği yeni değere getir (p: sahne merkezine göre)
function yakinlikOlcekle(yeniS, px, py) {
  yeniS = Math.min(6, Math.max(1, yeniS));
  const f = yeniS / yakinlik.s;
  yakinlik.x = px - (px - yakinlik.x) * f;
  yakinlik.y = py - (py - yakinlik.y) * f;
  yakinlik.s = yeniS;
  if (yakinlik.s === 1) { yakinlik.x = 0; yakinlik.y = 0; }
  yakinlikUygula();
}
function sahneNoktasi(e) {
  const r = document.getElementById('lightbox-sahne').getBoundingClientRect();
  return { x: e.clientX - (r.left + r.width / 2), y: e.clientY - (r.top + r.height / 2) };
}
function yakinlikKur() {
  const img = document.getElementById('lightbox-img');
  if (!img || img.dataset.yakinlik) return;
  img.dataset.yakinlik = '1';
  img.addEventListener('pointerdown', e => {
    e.preventDefault();
    try { img.setPointerCapture(e.pointerId); } catch (_) {}
    yakinlik.parmaklar.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = [...yakinlik.parmaklar.values()];
    if (p.length === 1) yakinlik.hareket = { x: e.clientX, y: e.clientY, coklu: false };
    if (p.length === 2) {
      if (yakinlik.hareket) yakinlik.hareket.coklu = true;
      yakinlik.bas = { mesafe: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), s: yakinlik.s };
    }
  });
  img.addEventListener('pointermove', e => {
    if (!yakinlik.parmaklar.has(e.pointerId)) return;
    const onceki = yakinlik.parmaklar.get(e.pointerId);
    yakinlik.parmaklar.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = [...yakinlik.parmaklar.values()];
    if (p.length === 2 && yakinlik.bas) {
      const m = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      const orta = sahneNoktasi({ clientX: (p[0].x + p[1].x) / 2, clientY: (p[0].y + p[1].y) / 2 });
      yakinlikOlcekle(yakinlik.bas.s * m / yakinlik.bas.mesafe, orta.x, orta.y);
    } else if (p.length === 1 && yakinlik.s > 1) {
      yakinlik.x += e.clientX - onceki.x;
      yakinlik.y += e.clientY - onceki.y;
      yakinlikUygula();
    }
  });
  const birak = e => {
    const tekti = yakinlik.parmaklar.size === 1;
    yakinlik.parmaklar.delete(e.pointerId);
    if (yakinlik.parmaklar.size < 2) yakinlik.bas = null;
    const h = yakinlik.hareket;
    const dokunma = h && !h.coklu && Math.hypot(e.clientX - h.x, e.clientY - h.y) < 12;
    if (e.type === 'pointerup' && tekti && !dokunma) yakinlik.sonDokunma = 0;
    if (e.type === 'pointerup' && tekti && dokunma) {
      const simdi = Date.now();
      if (simdi - yakinlik.sonDokunma < 300) {
        const n = sahneNoktasi(e);
        yakinlikOlcekle(yakinlik.s > 1 ? 1 : 2.5, n.x, n.y);
        yakinlik.sonDokunma = 0;
      } else yakinlik.sonDokunma = simdi;
    }
  };
  img.addEventListener('pointerup', birak);
  img.addEventListener('pointercancel', birak);
  img.addEventListener('wheel', e => {
    e.preventDefault();
    const n = sahneNoktasi(e);
    yakinlikOlcekle(yakinlik.s * (e.deltaY < 0 ? 1.2 : 1 / 1.2), n.x, n.y);
  }, { passive: false });
}
onAppReady(yakinlikKur);

function lightboxAcikMi() {
  return !!document.getElementById('lightbox-modal')?.classList.contains('open');
}

// gecmistenGeldi=true: geri tuşuyla kapanıyor (geçmişe dokunma)
function closeLightbox(gecmistenGeldi = false) {
  const modal = document.getElementById('lightbox-modal');
  const acikti = lightboxAcikMi();
  if (modal) modal.classList.remove('open');
  if (acikti && !gecmistenGeldi && history.state && history.state.katman === 'resim') {
    history.back();
  }
}

function handleKeyboardShortcuts(e) {
  if (e.key === 'Escape') {
    closeLightbox();
    closeStudyDrawer();
    return;
  }
  const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
  // Enter on a focused button/link already triggers its own click; don't double-fire.
  // Arrow keys must keep working even when a button (e.g. a nav tab) has focus.
  if (e.key === 'Enter' && (tag === 'BUTTON' || tag === 'A')) return;

  if (document.getElementById('view-study').classList.contains('active')) {
    if (e.key === 'ArrowRight') { if (studyIndex < studyFiltered.length - 1) selectStudyQuestion(studyIndex + 1); }
    else if (e.key === 'ArrowLeft') { if (studyIndex > 0) selectStudyQuestion(studyIndex - 1); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (!studyRevealed) checkStudyAnswer();
      else if (studyIndex < studyFiltered.length - 1) selectStudyQuestion(studyIndex + 1);
    }
  }
}

function sampleRandom(arr, count) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ═══════════════════════════════════════════════════════════════════════════
   CİHAZLAR ARASI SENKRON (senkron kodu)
   - Bir cihaz 12 haneli kod üretir; diğer cihazlara aynı kod girilir.
   - Koddan HKDF ile iki şey türetilir: sunucudaki kayıt adı (kimlik) ve AES-256-GCM
     anahtarı. Sunucu yalnız şifreli veri görür; kodu bilmeyen ilerlemeyi okuyamaz.
   - Her değişiklik birkaç saniye sonra gönderilir; uygulama açılınca / öne gelince çekilir.
   - Çakışmada (iki cihaz çevrimdışı çalıştıysa) soru bazında en yeni kayıt kazanır.
═══════════════════════════════════════════════════════════════════════════ */
const SENKRON_URL = (/^(127\.0\.0\.1|localhost)$/.test(location.hostname) && (() => { try { return localStorage.getItem('SENKRON_TEST_URL'); } catch (_) { return null; } })())
  || 'https://34-134-47-203.sslip.io/ehliyet-senkron/v1/k/';
const SENKRON_KEY = 'FAHRSCHULE_SENKRON_V1';
const SENKRON_ALFABE = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // 32 karakter: 0/1/I/O yok (karışmasın)
const SENKRON_KOD_UZUNLUK = 12; // 60 bit

let senkron = senkronOku();       // { kod, surum, kirli, son, hata }
let senkronAnahtarBellek = null;  // { kod, id, anahtar }
let senkronZamanlayici = null;
let senkronCalisiyor = false;
let senkronTekrar = false;
let senkronUyguluyor = false;     // uzaktan gelen veri yazılırken "kirli" işaretleme
let senkronDegisiklik = 0;        // gönderim sırasında yeni değişiklik oldu mu?
let senkronSonCekim = 0;
let senkronZorla = '';           // '' | 'acilis' (yalnız birleştir) | 'elle' (birleştir + gönder)
let senkronUzakSayi = null;       // son çekilen kayıttaki çözülmüş soru sayısı (tanı için)

function senkronOku() {
  try {
    const s = JSON.parse(localStorage.getItem(SENKRON_KEY) || 'null');
    if (s && typeof s.kod === 'string') return { kod: s.kod, surum: s.surum | 0, kirli: !!s.kirli, son: s.son || 0, hata: '' };
  } catch (_) {}
  return { kod: '', surum: 0, kirli: false, son: 0, hata: '' };
}
function senkronYaz() {
  try {
    if (senkron.kod) localStorage.setItem(SENKRON_KEY, JSON.stringify({ kod: senkron.kod, surum: senkron.surum, kirli: senkron.kirli, son: senkron.son }));
    else localStorage.removeItem(SENKRON_KEY);
  } catch (_) {}
}

function senkronKodBicim(kod) { return kod.replace(/(.{4})(?=.)/g, '$1-'); }
function senkronKodTemizle(girdi) { return String(girdi || '').toUpperCase().replace(/[\s-]/g, ''); }
function senkronKodGecerli(kod) {
  return kod.length === SENKRON_KOD_UZUNLUK && [...kod].every(c => SENKRON_ALFABE.includes(c));
}
function senkronKodUret() {
  const r = crypto.getRandomValues(new Uint8Array(SENKRON_KOD_UZUNLUK));
  return [...r].map(b => SENKRON_ALFABE[b & 31]).join('');
}

// ── Kripto ──────────────────────────────────────────────────────────────
async function senkronAnahtarAl() {
  if (senkronAnahtarBellek && senkronAnahtarBellek.kod === senkron.kod) return senkronAnahtarBellek;
  const te = new TextEncoder();
  const temel = await crypto.subtle.importKey('raw', te.encode(senkron.kod), 'HKDF', false, ['deriveBits', 'deriveKey']);
  const tuz = te.encode('ehliyet-senkron-v1');
  const idBit = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: tuz, info: te.encode('kimlik') }, temel, 256);
  const anahtar = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: tuz, info: te.encode('anahtar') },
    temel, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const id = [...new Uint8Array(idBit)].map(b => b.toString(16).padStart(2, '0')).join('');
  senkronAnahtarBellek = { kod: senkron.kod, id, anahtar };
  return senkronAnahtarBellek;
}
function senkronB64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
function senkronB64Coz(s) {
  const bin = atob(s);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}
async function senkronAkis(u8, akis) {
  return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(akis)).arrayBuffer());
}
// Biçim: base64( [12 bayt IV][şifreli: 1 bayt bayrak (1=gzip, 0=düz) + JSON] )
async function senkronSifrele(anahtar, nesne) {
  let govde = new TextEncoder().encode(JSON.stringify(nesne));
  let bayrak = 0;
  if (typeof CompressionStream === 'function') {
    try { govde = await senkronAkis(govde, new CompressionStream('gzip')); bayrak = 1; } catch (_) {}
  }
  const duz = new Uint8Array(govde.length + 1);
  duz[0] = bayrak; duz.set(govde, 1);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, anahtar, duz));
  const cikti = new Uint8Array(12 + ct.length);
  cikti.set(iv); cikti.set(ct, 12);
  return senkronB64(cikti);
}
async function senkronCoz(anahtar, b64) {
  if (!b64) return null;
  const u8 = senkronB64Coz(b64);
  const duz = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8.slice(0, 12) }, anahtar, u8.slice(12)));
  let govde = duz.subarray(1);
  if (duz[0] === 1) {
    if (typeof DecompressionStream !== 'function') throw new Error('Bu tarayıcı sıkıştırılmış veriyi açamıyor; tarayıcını güncelle.');
    govde = await senkronAkis(govde, new DecompressionStream('gzip'));
  }
  return JSON.parse(new TextDecoder().decode(govde));
}

// ── Veri paketi, uygulama ve birleştirme ────────────────────────────────
function senkronPaketi() {
  return {
    v: 1,
    durum: {
      qStats: state.qStats, starred: state.starred, examHistory: state.examHistory,
      alwaysShowDE: state.alwaysShowDE, gunluk: state.gunluk || {}, gunlukCihaz: state.gunlukCihaz || {}, gunlukHedef: state.gunlukHedef
    },
    sonKonum: sonKonumOku(),
    filtreKonum: filtreKonumOku()
  };
}
function senkronFiltreKonumAl(uzak) {
  const u = uzak && uzak.filtreKonum;
  if (!u || typeof u !== 'object') return;
  const m = filtreKonumOku();
  for (const [k, v] of Object.entries(u)) {
    if (v && typeof v.code === 'string' && (!m[k] || (v.ts || 0) > (m[k].ts || 0))) m[k] = { code: v.code, ts: v.ts || 0 };
  }
  filtreKonumYaz(m);
}
function senkronSonKonumAl(uzak) {
  senkronFiltreKonumAl(uzak);
  const k = uzak && uzak.sonKonum;
  if (!k || typeof k !== 'object' || typeof k.code !== 'string') return;
  const yerel = sonKonumOku();
  if (!yerel || (k.ts || 0) > (yerel.ts || 0)) {
    try { localStorage.setItem(SON_KONUM_KEY, JSON.stringify(k)); } catch (_) {}
  }
}
// Yerelde gönderilmemiş değişiklik yoksa: uzaktaki hali olduğu gibi al (silmeler de gelsin).
function senkronUygula(uzak) {
  if (!uzak || !uzak.durum) return;
  state.qStats = {}; state.starred = {}; state.examHistory = []; state.gunluk = {}; state.gunlukCihaz = {};
  sanitizeLoadedState(uzak.durum);
  senkronSonKonumAl(uzak);
}
function senkronSinavZamani(h) {
  const m = /(\d{1,2})\.(\d{1,2})\.(\d{4})\D+(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(h && h.date || '');
  return m ? new Date(+m[3], m[2] - 1, +m[1], +m[4], +m[5], +(m[6] || 0)).getTime() : 0;
}
// İki cihaz da çevrimdışı değişiklik yaptıysa: soru bazında en son görülen kazanır.
function senkronBirlestir(uzak) {
  if (!uzak || !uzak.durum) return;
  const u = uzak.durum;
  if (u.qStats && typeof u.qStats === 'object') {
    for (const [kod, us] of Object.entries(u.qStats)) {
      const ys = state.qStats[kod];
      if (!us || typeof us !== 'object') continue;
      if (!ys || (us.lastSeen || 0) > (ys.lastSeen || 0)) state.qStats[kod] = us;
    }
  }
  if (u.starred && typeof u.starred === 'object') {
    for (const [kod, v] of Object.entries(u.starred)) if (v) state.starred[kod] = true;
  }
  if (Array.isArray(u.examHistory)) {
    const anahtar = h => [h.date, h.mode, h.correctCount, h.total].join('|');
    const var_ = new Set(state.examHistory.map(anahtar));
    const tum = state.examHistory.concat(u.examHistory.filter(h => h && !var_.has(anahtar(h))));
    tum.sort((a, b) => senkronSinavZamani(b) - senkronSinavZamani(a));
    state.examHistory = tum.slice(0, 30);
    sanitizeLoadedState({ examHistory: state.examHistory }); // uzaktan gelen kayıtları da temizle
  }
  if (u.gunlukCihaz && typeof u.gunlukCihaz === 'object' && !Array.isArray(u.gunlukCihaz)) {
    if (!state.gunlukCihaz || typeof state.gunlukCihaz !== 'object') state.gunlukCihaz = {};
    for (const [id, g] of Object.entries(u.gunlukCihaz)) {
      if (!/^[a-z0-9]{6,32}$/.test(id) || !g || typeof g !== 'object') continue;
      const yerel = state.gunlukCihaz[id] || (state.gunlukCihaz[id] = {});
      for (const [gun, n] of Object.entries(gunlukTemizle(g))) if (n > (yerel[gun] || 0)) yerel[gun] = n;
    }
  }
  if (u.gunluk && typeof u.gunluk === 'object') {
    if (!state.gunluk || typeof state.gunluk !== 'object') state.gunluk = {};
    for (const [gun, n] of Object.entries(gunlukTemizle(u.gunluk))) {
      if (typeof n === 'number' && n > (state.gunluk[gun] || 0)) state.gunluk[gun] = n;
    }
  }
  senkronSonKonumAl(uzak);
}
function senkronYenidenCiz() {
  try { gorunumuTazele(); } catch (_) {}
  try { updateGlobalDEButton(); } catch (_) {}
  try { updateDynamicCounts(); } catch (_) {}
  try {
    // Çalış ekranı açık değilse, başka cihazdan gelen "kaldığın yer"i hemen uygula;
    // açıksa kullanıcının o anki sorusunu bozma, yalnız listeyi tazele.
    if (document.getElementById('view-study')?.classList.contains('active')) renderStudySidebarList();
    else applyStudyFilters();
  } catch (_) {}
}
function senkronDurumuKaydet() {
  senkronUyguluyor = true;
  try { saveProgress(); } finally { senkronUyguluyor = false; }
}

// saveProgress her çağrıldığında
function senkronKirlet() {
  if (!senkron.kod || senkronUyguluyor) return;
  senkronDegisiklik++;
  if (!senkron.kirli) { senkron.kirli = true; senkronYaz(); }
  clearTimeout(senkronZamanlayici);
  senkronZamanlayici = setTimeout(senkronCalistir, 2500);
  senkronArayuz();
}

// ── Ana döngü: çek → (birleştir) → gönder ───────────────────────────────
async function senkronCalistir() {
  if (!senkron.kod) return;
  if (senkronCalisiyor) { senkronTekrar = true; return; }
  senkronCalisiyor = true;
  clearTimeout(senkronZamanlayici);
  senkronArayuz('calisiyor');
  try {
    const { id, anahtar } = await senkronAnahtarAl();
    const r = await fetch(SENKRON_URL + id, { cache: 'no-store' });
    let uzak = null;
    if (r.status === 200) uzak = await r.json();
    else if (r.status !== 404) throw new Error('Sunucu yanıtı ' + r.status);
    senkronSonCekim = Date.now();
    if (!uzak && senkron.surum > 0) { senkron.surum = 0; senkron.kirli = true; } // sunucudaki kayıt kaybolduysa yeniden yükle

    // Zorla: sürüm numarası aynı görünse bile sunucudaki veriyi bu cihazdakiyle BİRLEŞTİR.
    // (Sürüm sayacı bir şekilde ilerlemiş ama veri bu cihaza işlenmemişse kendiliğinden düzelsin.)
    let zorla = senkronZorla; senkronZorla = '';
    for (let deneme = 0; deneme < 5; deneme++) {
      if (uzak && (zorla || uzak.surum !== senkron.surum)) {
        const veri = await senkronCoz(anahtar, uzak.veri);
        if (veri) {
          senkronUzakSayi = veri.durum && veri.durum.qStats ? Object.keys(veri.durum.qStats).length : 0;
          if (senkron.kirli || zorla) senkronBirlestir(veri); else senkronUygula(veri);
          if (zorla === 'elle') { senkron.kirli = true; senkronDegisiklik++; } // birleşik hali geri gönder
          senkronDurumuKaydet();
          senkronYenidenCiz();
        }
        zorla = '';
        senkron.surum = uzak.surum;
        senkronYaz();
      }
      if (!senkron.kirli) break;
      const anlik = senkronDegisiklik;
      const veri = await senkronSifrele(anahtar, senkronPaketi());
      const p = await fetch(SENKRON_URL + id, {
        method: 'PUT', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ onceki: senkron.surum, veri })
      });
      if (p.status === 200) {
        senkron.surum = (await p.json()).surum;
        senkron.kirli = senkronDegisiklik !== anlik; // gönderim sırasında yeni değişiklik olduysa yine gönder
        senkronYaz();
        if (senkron.kirli) senkronTekrar = true;
        break;
      }
      if (p.status === 409) { uzak = await p.json(); continue; }
      throw new Error('Sunucu yanıtı ' + p.status);
    }
    senkron.son = Date.now();
    senkron.hata = '';
    senkronYaz();
  } catch (e) {
    senkron.hata = (e && e.name === 'OperationError')
      ? 'Kod bu kayıtla eşleşmedi.'
      : (navigator.onLine === false ? 'Çevrimdışı — internet gelince eşitlenecek.' : 'Eşitlenemedi, birazdan yeniden denenecek.');
    if (senkron.kirli) { clearTimeout(senkronZamanlayici); senkronZamanlayici = setTimeout(senkronCalistir, 30000); }
  } finally {
    senkronCalisiyor = false;
    senkronArayuz();
    if (senkronTekrar) { senkronTekrar = false; senkronCalistir(); }
  }
}

// ── Kullanıcı eylemleri ─────────────────────────────────────────────────
function senkronBaslat() {
  if (!(window.crypto && crypto.subtle)) { alert('Bu tarayıcı senkronu desteklemiyor.'); return; }
  senkron = { kod: senkronKodUret(), surum: 0, kirli: true, son: 0, hata: '' };
  senkronAnahtarBellek = null;
  senkronYaz();
  senkronArayuz();
  senkronCalistir();
}
async function senkronKodlaBaglan() {
  const kutu = document.getElementById('senkron-kod-girdi');
  const kod = senkronKodTemizle(kutu && kutu.value);
  if (!senkronKodGecerli(kod)) { senkronArayuz('', 'Kod 12 karakter olmalı (ör. ABCD-EFGH-2345).'); return; }
  const yereldeVar = Object.keys(state.qStats).length > 0 || Object.keys(state.starred).length > 0 || state.examHistory.length > 0;
  senkron = { kod, surum: 0, kirli: false, son: 0, hata: '' };
  senkronAnahtarBellek = null;
  senkronArayuz('calisiyor');
  try {
    const { id, anahtar } = await senkronAnahtarAl();
    const r = await fetch(SENKRON_URL + id, { cache: 'no-store' });
    if (r.status === 404) { senkron = senkronOku(); senkronArayuz('', 'Bu kodla kayıt bulunamadı. Kodu diğer cihazdaki gibi yazdığından emin ol.'); return; }
    if (r.status !== 200) throw new Error('Sunucu yanıtı ' + r.status);
    const uzak = await r.json();
    await senkronCoz(anahtar, uzak.veri); // kod doğru mu? (yanlışsa burada hata verir)
  } catch (e) {
    senkron = senkronOku();
    senkronArayuz('', navigator.onLine === false ? 'İnternet bağlantısı yok.' : 'Bağlanılamadı. Kodu kontrol edip tekrar dene.');
    return;
  }
  // Bu cihazda da ilerleme varsa ikisi birleştirilir; yoksa diğer cihazdaki ilerleme aynen gelir.
  senkron.kirli = yereldeVar;
  senkronYaz();
  await senkronCalistir();
}
function senkronElle() {
  if (!senkron.kod) return;
  senkronZorla = 'elle';
  senkronSonCekim = 0;
  senkronCalistir();
}
function senkronKapat() {
  if (!confirm('Bu cihazda senkron kapatılsın mı? Bu cihazdaki ilerleme kalır ama artık diğer cihazlarla eşitlenmez.')) return;
  senkron = { kod: '', surum: 0, kirli: false, son: 0, hata: '' };
  senkronAnahtarBellek = null;
  senkronYaz();
  senkronArayuz();
}
function senkronKodKopyala() {
  const metin = senkronKodBicim(senkron.kod);
  const bitti = () => senkronArayuz('', 'Kod kopyalandı.');
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(metin).then(bitti, () => prompt('Kodu kopyala:', metin));
  else prompt('Kodu kopyala:', metin);
}

// ── Arayüz ──────────────────────────────────────────────────────────────
function senkronSaat(ts) {
  return ts ? new Date(ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : '';
}
function senkronArayuz(durum = '', mesaj = '') {
  const kap = document.getElementById('senkron-icerik');
  if (!kap) return;
  if (!senkron.kod) {
    if (durum === 'calisiyor') { kap.innerHTML = '<p class="senkron-durum">Bağlanıyor...</p>'; return; }
    const eskiGirdi = document.getElementById('senkron-kod-girdi')?.value || '';
    kap.innerHTML = `
      <p class="senkron-aciklama">PC, telefon ve tablette aynı ilerlemeyi görmek için cihazları tek bir kodla bağla. Hesap ya da e-posta gerekmez.</p>
      <div class="senkron-secenek">
        <strong>İlk cihaz mı?</strong>
        <button class="btn btn-primary" type="button" onclick="senkronBaslat()">Senkron kodu oluştur</button>
      </div>
      <div class="senkron-secenek">
        <strong>Başka cihazda kodun var mı?</strong>
        <div class="senkron-giris">
          <input id="senkron-kod-girdi" class="senkron-girdi" type="text" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false"
            placeholder="ABCD-EFGH-2345" maxlength="14" value="${esc(eskiGirdi)}" onkeydown="if(event.key==='Enter')senkronKodlaBaglan()" />
          <button class="btn btn-outline" type="button" onclick="senkronKodlaBaglan()">Bağlan</button>
        </div>
      </div>
      ${mesaj ? `<p class="senkron-mesaj" role="status">${esc(mesaj)}</p>` : ''}`;
    return;
  }
  let satir;
  if (durum === 'calisiyor' || senkronCalisiyor) satir = 'Eşitleniyor...';
  else if (senkron.hata) satir = '' + senkron.hata;
  else if (senkron.kirli) satir = 'Değişiklikler gönderilecek...';
  else if (senkron.son) satir = 'Eşit — son eşitleme ' + senkronSaat(senkron.son);
  else satir = 'Eşitleniyor...';
  kap.innerHTML = `
    <p class="senkron-aciklama">Bu kodu diğer cihazında <b>İlerleme</b> ekranındaki eşitleme bölümüne yaz. Kodu kimseyle paylaşma: kodu bilen ilerlemeni görebilir.</p>
    <div class="senkron-kod" aria-label="Senkron kodu">${esc(senkronKodBicim(senkron.kod))}</div>
    <p class="senkron-durum" role="status">${esc(satir)}</p>
    <p class="senkron-bilgi">Bu cihazda çözülen: <b>${Object.keys(state.qStats || {}).length}</b> soru${senkronUzakSayi !== null ? ` · sunucudaki kayıtta: <b>${senkronUzakSayi}</b>` : ''} · kayıt sürümü ${senkron.surum}</p>
    <div class="senkron-dugmeler">
      <button class="btn btn-outline" type="button" onclick="senkronKodKopyala()">Kodu kopyala</button>
      <button class="btn btn-outline" type="button" onclick="senkronElle()">Şimdi eşitle</button>
      <button class="btn btn-outline" type="button" onclick="senkronKapat()">Bu cihazda kapat</button>
    </div>
    ${mesaj ? `<p class="senkron-mesaj" role="status">${esc(mesaj)}</p>` : ''}`;
}

// ── Başlangıç ───────────────────────────────────────────────────────────
onAppReady(() => {
  senkronArayuz();
  if (senkron.kod) { senkronZorla = 'acilis'; senkronCalistir(); }
  document.addEventListener('visibilitychange', () => {
    if (!senkron.kod) return;
    if (document.visibilityState === 'visible') {
      if (Date.now() - senkronSonCekim > 15000 || senkron.kirli) senkronCalistir();
    } else if (senkron.kirli) {
      senkronCalistir(); // sekme kapanmadan önce bekleyen değişiklikleri gönder
    }
  });
  window.addEventListener('online', () => { if (senkron.kod) senkronCalistir(); });
  window.addEventListener('focus', () => {
    if (senkron.kod && Date.now() - senkronSonCekim > 15000) senkronCalistir();
  });
});

function examIlerlemeYaz() {
  document.getElementById('exam-progress-sub').textContent = `${examIdx + 1} / ${examQuestions.length}`;
  renderExamPills();
}
function rehberGoster(bolum) {
  const var_ = bolum && document.querySelector(`.rehber-bolum[data-bolum="${bolum}"]`);
  document.getElementById('rehber-raf').hidden = !!var_;
  document.getElementById('rehber-icerik').hidden = !var_;
  if (!var_) { renderRehberRaf(); return; }
  document.querySelectorAll('.rehber-bolum').forEach(b => { b.hidden = b !== var_; });
  if (bolum === 'sayilar') renderSayilar();
  if (bolum === 'levhalar') renderSignFlashcards();
  if (bolum === 'mesafe') renderMesafe();
}
let zayifKonular = [];
function zayifKonuAc(i) {
  const g = zayifKonular[i]; if (!g) return;
  ozelListeAc(g.ad, suzgecHavuzu(sinavSuzgeci()).filter(q => konuKisa(q) === g.ad && getLeitnerBox(q.code) === 'wrong').map(q => q.code));
}
// '' = cihazın ayarı, 'acik', 'koyu'
function temaSec(secim) {
  if (secim) document.documentElement.dataset.tema = secim; else delete document.documentElement.dataset.tema;
  try { if (secim) localStorage.setItem('FAHRSCHULE_TEMA', secim); else localStorage.removeItem('FAHRSCHULE_TEMA'); } catch (_) {}
  temaDugmesiGuncelle();
}
