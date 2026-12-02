// ============================================================
// VERGİ VE SGK RAPORU (/VergiRaporu, 1 Ara 2026) — veri /VergiRaporu/Veri (Data/VergiRaporKayit.cs → App_Data/vergi-rapor.json).
//   Kaynak şablon: Şirket Vergi SGK Raporu 2026 (Excel). Şablon boş olduğu için örnek kayıt yoktur; tutarlar bu ekrandan girilir / hesaplanır.
//   Sekmeler: Yönetim Özeti · Aylık Ödemeler · Vergi Detayı | Hesaplama · Vade Takvimi · Geçmiş Dönem Borçları | Ayarlar · İşlem Günlüğü.
//   Takvim: her şirket × yükümlülük × rapor ayı (vadenin ait olduğu ay) için satır; kesin vade = vade günü, hafta sonu / resmi tatile gelirse izleyen ilk iş günü.
//   Durum (şablondaki formül): Uygulanmaz · Kontrol Edilecek · Vadesi Gelmedi · Veri Bekleniyor · Fazla Ödeme · Kapandı · Vade Bekleniyor · Gecikmiş · Kısmi Ödeme · Açık.
//   Kalan Borç = Tahakkuk + Ceza / Faiz − Nakit Ödenen − Mahsup. Ödenen tabloları ödemeyi ÖDEME TARİHİNİN ayına yazar.
//   Her tutar / satır tıklanır → inceleme penceresi (kim girdi, ne zaman, tutar nasıl oluştu, ödemeler, kayıt geçmişi).
// ============================================================
(() => {
  'use strict';
  const kok = document.getElementById('vr'); if (!kok) return;
  const $ = (s, k) => (k || document).querySelector(s), $$ = (s, k) => Array.from((k || document).querySelectorAll(s));
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const TR = 'tr-TR', NB = ' ', tire = '<span class="text-muted">—</span>';
  const n2 = v => (Number(v) || 0).toLocaleString(TR, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const tlM = v => n2(v) + NB + '₺';
  const tl = v => v == null ? tire : `<span class="${v < -0.004 ? 'eksi' : ''}">${n2(v)}${NB}₺</span>`;
  const tl0 = v => v == null || Math.abs(v) < 0.005 ? tire : tl(v);
  const trh = s => s ? s.slice(8, 10) + '.' + s.slice(5, 7) + '.' + s.slice(0, 4) : '—';
  const zmn = s => s ? trh(s) + ' ' + s.slice(11, 16) : '—';
  const yuvarla = v => Math.round((Number(v) || 0) * 100) / 100;
  const yuzde = (a, b) => b ? '%' + NB + (a / b * 100).toLocaleString(TR, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '—';
  const kucuk = s => String(s ?? '').toLocaleLowerCase(TR), topla = (l, f) => l.reduce((s, x) => s + (Number(f(x)) || 0), 0);
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'], AY12 = AYLAR.map((_, i) => i + 1);
  const BUGUN = iso(new Date()), BU_YIL = new Date().getFullYear(), BU_AY = new Date().getMonth() + 1;
  const gunFark = t => Math.round((Date.parse(t) - Date.parse(BUGUN)) / 86400000);
  /** "1.234,56" · "1234,56" · "1234.56" → sayı; boş → null; okunamazsa NaN */
  function sayiOku(s) {
    s = String(s ?? '').replace(/[\s₺%]/g, ''); if (s === '') return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
  }
  const sayiYaz = v => v == null ? '' : (Number(v) || 0).toLocaleString(TR, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // ---------- yükümlülükler (şablonun Ayarlar + Vergi Takvimi sayfaları) ----------
  const aylik = y => AY12.map(a => ({ ay: a, donem: a === 1 ? `Aralık ${y - 1}` : `${AYLAR[a - 2]} ${y}` }));
  const herAy = () => AY12.map(a => ({ ay: a, donem: 'İşleme Göre' }));
  const YUK = [
    { ad: 'KDV 1', kurum: 'GİB', gun: 28, durum: 'Uygulanır', periyot: 'Aylık', standart: 'Sonraki Ayın 28\'i', aylar: aylik },
    { ad: 'KDV 2', kurum: 'GİB', gun: 25, durum: 'Uygulanır', periyot: 'Aylık', standart: 'Sonraki Ayın 25\'i', aylar: aylik },
    { ad: 'Muhtasar (Stopaj)', kurum: 'GİB', gun: 26, durum: 'Uygulanır', periyot: 'Aylık', standart: 'Sonraki Ayın 26\'sı (MUHSGK)', aylar: aylik },
    { ad: 'SGK (İşsizlik Dahil)', kurum: 'SGK', gun: 'son', durum: 'Uygulanır', periyot: 'Aylık', standart: 'Sonraki Ayın Son Günü', aylar: aylik },
    { ad: 'Damga Vergisi', kurum: 'GİB', gun: 26, durum: 'Uygulanır', periyot: 'Aylık / İşlem', standart: 'Sürekli Mükellefiyette Sonraki Ayın 26\'sı', aylar: aylik },
    { ad: 'Geçici Kurumlar Vergisi', kurum: 'GİB', gun: 17, durum: 'Uygulanır', periyot: '3 Aylık', standart: '17 Mayıs / Ağustos / Kasım', aylar: y => [/* 1 Ara 2026: IV. dönem (17 Şubat) satırı kaldırıldı — 7338 sayılı Kanunla 2022 hesap döneminden itibaren dördüncü dönem geçici vergi beyanı yok (şablondan gelmişti; eski kayıt varsa ek satır olarak görünür) */ { ay: 5, donem: `${y} / I. Dönem` }, { ay: 8, donem: `${y} / II. Dönem` }, { ay: 11, donem: `${y} / III. Dönem` }] },
    { ad: 'Kurumlar Vergisi', kurum: 'GİB', gun: 'son', durum: 'Uygulanır', periyot: 'Yıllık', standart: 'Normal Hesap Dönemi: Nisan Sonu', aylar: y => [{ ay: 4, donem: `${y - 1} Hesap Dönemi` }] },
    { ad: 'Motorlu Taşıtlar Vergisi', kurum: 'GİB', gun: 'son', durum: 'Kontrol Edilecek', periyot: '6 Aylık', standart: 'Ocak Ve Temmuz Sonu', aylar: y => [{ ay: 1, donem: `${y} / 1. Taksit` }, { ay: 7, donem: `${y} / 2. Taksit` }] },
    { ad: 'Emlak Vergisi', kurum: 'Belediye', gun: 'son', durum: 'Kontrol Edilecek', periyot: '6 Aylık', standart: 'Mayıs Ve Kasım Sonu', aylar: y => [{ ay: 5, donem: `${y} / 1. Taksit` }, { ay: 11, donem: `${y} / 2. Taksit` }] },
    { ad: 'Geri Kazanım Katılım Payı (GEKAP)', kurum: 'GİB', gun: null, durum: 'Kontrol Edilecek', periyot: '3 Aylık (Uygunsa)', standart: 'Tahakkuka Göre', aylar: y => [{ ay: 1, donem: `${y - 1} / IV. Dönem` }, { ay: 4, donem: `${y} / I. Dönem` }, { ay: 7, donem: `${y} / II. Dönem` }, { ay: 10, donem: `${y} / III. Dönem` }] },
    { ad: 'ÖTV', kurum: 'GİB', gun: null, durum: 'Kontrol Edilecek', periyot: 'Faaliyete Göre', standart: 'Mal Grubuna Göre Değişir', aylar: herAy },
    { ad: 'Gümrük Vergileri', kurum: 'Gümrük', gun: null, durum: 'Kontrol Edilecek', periyot: 'İşlem Bazlı', standart: 'İthalat İşlemi / Tahakkuka Göre', aylar: herAy },
    { ad: 'Diğer Vergi ve Harçlar', kurum: 'İlgili Kurum', gun: null, durum: 'Kontrol Edilecek', periyot: 'İşlem / Faaliyete Göre', standart: 'İlgili Tahakkuka Göre', aylar: herAy }
  ];
  const YUKM = {}; YUK.forEach((y, i) => { YUKM[y.ad] = y; y.sira = i; });
  const KURUMLAR = ['GİB', 'SGK', 'Belediye', 'Gümrük', 'İlgili Kurum'], DURUM_AYAR = ['Uygulanır', 'Kontrol Edilecek', 'Uygulanmaz'];
  // hesaplama şablonları: [kalem adı, işaret, oranlı mı, varsayılan oran]; oranlı kalemde tutar = matrah × oran / 100. Oranlar öneridir, ekranda değiştirilir.
  const SABLON = {
    'KDV 1': [['391 Hesaplanan KDV', 1, false, null, '391'], ['191 İndirilecek KDV', -1, false, null, '191'], ['190 Devreden KDV', -1, false, null, '190'], ['İlave Edilecek KDV', 1, false, null, '391']],
    'KDV 2': [['Tevkifat Uygulanan Alımların KDV\'si (Sorumlu Sıfatıyla)', 1, false, null, '360'], ['Yurt Dışından Alınan Hizmetlerin KDV\'si', 1, false, null, '360']],
    // 1 Ara 2026: kullanıcının verdiği sekiz muhtasar kalemi (sıra sabit); her kalem kaynak belgelerine bağlanır (belge.kalem)
    'Muhtasar (Stopaj)': [['Personel Gelir Vergisi', 1, false, null, '360'], ['Personel Damga Vergisi', 1, false, null, '360'], ['İşyeri Kira Stopajı', 1, false, null, '360'], ['Serbest Meslek Stopajı', 1, false, null, '360'], ['Huzur Hakkı Stopajı', 1, false, null, '360'], ['Kâr Dağıtımı Stopajı', 1, false, null, '360'], ['Diğer Stopaj Ödemeleri', 1, false, null, '360'], ['Beyanname Damga Vergisi', 1, false, null, '770']],
    'SGK (İşsizlik Dahil)': [['SGK Primi İşçi Payı', 1, false, null, '361'], ['SGK Primi İşveren Payı', 1, false, null, '361'], ['İşsizlik Sigortası İşçi Payı', 1, false, null, '361'], ['İşsizlik Sigortası İşveren Payı', 1, false, null, '361'], ['Teşvik / İndirim', -1]],
    'Damga Vergisi': [['Ücret Ödemeleri Damga Vergisi', 1, false, null, '360'], ['Sözleşme / Kâğıt Damga Vergisi', 1, false, null, '360']],
    'Geçici Kurumlar Vergisi': [['Geçici Vergi Matrahı × Oran', 1, true, 25], ['Önceki Dönemlerde Ödenen Geçici Vergi', -1], ['Kesinti Yoluyla Ödenen Vergi', -1]],
    'Kurumlar Vergisi': [['Kurumlar Vergisi Matrahı × Oran', 1, true, 25], ['Mahsup Edilecek Geçici Vergi', -1], ['Kesinti Yoluyla Ödenen Vergi', -1]]
  };
  const sablonKalem = ad => (SABLON[ad] || [['Tahakkuk Tutarı', 1]]).map(x => ({ ad: x[0], isaret: x[1], matrah: null, oran: x[2] ? x[3] : null, tutar: null, oranli: !!x[2], hesap: x[4] || '' }));

  // ---------- muhasebe hesapları (1 Ara 2026, kullanıcı: "bu kalemlere bağlı muhasebe hesapları var, onlar da rahatlıkla seçilebilsin") ----------
  //   Tek Düzen Hesap Planı'nın vergi / SGK ile ilgili ana hesapları; şirketin alt hesapları Ayarlar › Muhasebe Hesapları'ndan eklenir. Yükümlülük → hesap eşlemesi öneridir, Ayarlar'dan değiştirilir.
  const HESAP_STD = [['150', 'İlk Madde ve Malzeme'], ['153', 'Ticari Mallar'], ['190', 'Devreden KDV'], ['191', 'İndirilecek KDV'], ['192', 'Diğer KDV'], ['193', 'Peşin Ödenen Vergiler ve Fonlar'],
    ['360', 'Ödenecek Vergi ve Fonlar'], ['361', 'Ödenecek Sosyal Güvenlik Kesintileri'], ['368', 'Vadesi Geçmiş Ertelenmiş veya Taksitlendirilmiş Vergi ve Diğer Yükümlülükler'],
    ['370', 'Dönem Kârı Vergi ve Diğer Yasal Yükümlülük Karşılıkları'], ['371', 'Dönem Kârının Peşin Ödenen Vergi ve Diğer Yükümlülükleri'], ['391', 'Hesaplanan KDV'], ['392', 'Diğer KDV'],
    ['438', 'Kamuya Olan Ertelenmiş veya Taksitlendirilmiş Borçlar'], ['689', 'Diğer Olağandışı Gider ve Zararlar'], ['691', 'Dönem Kârı Vergi ve Diğer Yasal Yükümlülük Karşılıkları'], ['770', 'Genel Yönetim Giderleri'], ['780', 'Finansman Giderleri']];
  const HESAP_VARS = { 'KDV 1': ['391', '191', '190', '360'], 'KDV 2': ['360', '191'], 'Muhtasar (Stopaj)': ['360'], 'SGK (İşsizlik Dahil)': ['361'], 'Damga Vergisi': ['360'], 'Geçici Kurumlar Vergisi': ['193', '371'], 'Kurumlar Vergisi': ['370', '371', '691'],
    'Motorlu Taşıtlar Vergisi': ['360', '770'], 'Emlak Vergisi': ['360', '770'], 'Geri Kazanım Katılım Payı (GEKAP)': ['360'], 'ÖTV': ['360'], 'Gümrük Vergileri': ['191', '150', '153'], 'Diğer Vergi ve Harçlar': ['360', '770'] };
  const YAP_HESAP = ['368', '438'];
  const hesapListe = () => HESAP_STD.map(h => ({ kod: h[0], ad: h[1] })).concat((A ? A.ozel : V.ozelHesaplar).filter(o => !HESAP_STD.some(h => h[0] === o.kod))).sort((a, b) => a.kod.localeCompare(b.kod, TR, { numeric: true }));
  const hesapAd = kod => { const o = V.ozelHesaplar.find(x => x.kod === kod) || (A && A.ozel.find(x => x.kod === kod)); if (o) return o.ad; const h = HESAP_STD.find(x => x[0] === kod); return h ? h[1] : ''; };
  const hesapTam = kod => (kod + ' ' + hesapAd(kod)).trim();
  const yukHesap = yuk => { const a = V.hesaplar.find(x => x.yukumluluk === yuk); return a ? a.kodlar : (HESAP_VARS[yuk] || []); };
  const hesapHucre = l => l.length ? `<span title="${esc(l.map(hesapTam).join('\n'))}">${esc(l.join(' · '))}</span>` : tire;

  // ---------- durum ----------
  const yapSec = new Set();
  let NAKIT = {}, NAKIT_SIRKET = [], YAP = [], yapSecili = 0, aylikSatir = 'tur', odAlt = 'aylik';
  let V = null, SIRKET = [], KULLANICI = '', yil = BU_YIL, SZ = null, aktif = kok.dataset.sekme || 'ozet', yalnizDolu = false;
  let TAT = new Set(), ROWS = [], GEC = [], KR = new Map(), RM = new Map(), acilir = [];
  const durum = {}, D = id => durum[id] || (durum[id] = { k: null, y: 1 });
  let acik = null;   // açık inceleme penceresinin satırı (yeniden yüklemeden sonra tazelenir)
  const H = { sirket: '', yuk: 'KDV 1', ay: BU_AY, kalemler: [], not: '', anahtar: '' };   // Hesaplama formu
  let A = null;   // Ayarlar taslağı { durumlar: Map("şirket|yükümlülük" → durum), tatiller: [{tarih, ad}] }
  function mesaj(tip, m) { const s = $('#vrSonuc'); s.className = 'alert py-2 px-3 mb-2 alert-' + tip; s.textContent = m; s.style.display = 'block'; clearTimeout(mesaj.z); mesaj.z = setTimeout(() => { s.style.display = 'none'; }, 8000); }

  function vadeHesap(y, ay, gun) {
    if (gun == null) return '';
    const d = gun === 'son' ? new Date(y, ay, 0) : new Date(y, ay - 1, gun);
    while (d.getDay() === 0 || d.getDay() === 6 || TAT.has(iso(d))) d.setDate(d.getDate() + 1);
    return iso(d);
  }
  const durumAyar = (sirket, yuk) => { const a = V.durumlar.find(x => x.sirket === sirket && x.yukumluluk === yuk); return a ? a.durum : (YUKM[yuk] ? YUKM[yuk].durum : 'Uygulanır'); };
  function satirYap(s, k) {
    const tip = k ? k.tip : 'cari', od = k ? (k.odemeler || []).filter(o => o.tur !== 'Sayılmaz') : [];   // "Sayılmaz" hareketler (ters kayıt, virman, netleştirme) borcu düşürmez
    const r = { k, tip, sirket: s.sirket, yil: s.yil, ay: s.ay, yuk: s.yuk, kurum: (k && k.kurum) || s.kurum || '', donem: (k && k.donem) || s.donem || '', elle: !!(k && k.elle), vadeTakvim: s.vade || '' };
    r.rid = k ? 'k' + k.id : ['s', s.sirket, s.yil, s.ay, s.yuk].join('|');
    r.uyg = tip === 'gecmis' ? 'Uygulanır' : durumAyar(r.sirket, r.yuk);
    r.vade = (k && k.vade) || r.vadeTakvim;
    r.tah = k ? k.tahakkuk : null; r.ceza = k ? k.ceza : null;
    r.nakit = yuvarla(topla(od.filter(o => o.tur !== 'Mahsup'), o => o.tutar)); r.mahsup = yuvarla(topla(od.filter(o => o.tur === 'Mahsup'), o => o.tutar)); r.odSay = od.length;
    r.veri = r.tah != null || r.ceza != null || od.length > 0;
    r.kalan = r.veri ? yuvarla((r.tah || 0) + (r.ceza || 0) - r.nakit - r.mahsup) : null;
    r.sonOdeme = od.reduce((m, o) => o.tarih > m ? o.tarih : m, '');
    const odendi = r.nakit + r.mahsup > 0;
    r.durum = r.uyg === 'Uygulanmaz' ? 'Uygulanmaz'
      : !r.veri ? (tip === 'gecmis' ? 'Veri Bekleniyor' : r.uyg === 'Kontrol Edilecek' ? 'Kontrol Edilecek' : r.vade && r.vade > BUGUN ? 'Vadesi Gelmedi' : 'Veri Bekleniyor')
      : r.kalan < 0 ? 'Fazla Ödeme' : r.kalan === 0 ? 'Kapandı'
      : tip === 'gecmis' ? (odendi ? 'Kısmi Ödeme' : 'Açık')
      : !r.vade ? 'Vade Bekleniyor' : r.vade < BUGUN ? 'Gecikmiş' : odendi ? 'Kısmi Ödeme' : 'Açık';
    r.gun = r.kalan > 0 && r.vade ? gunFark(r.vade) : null;
    r.sayilir = r.uyg !== 'Uygulanmaz';
    r.hesap = tip === 'yap' ? ((V.yapilandirmalar.find(p => p.id === k.yapId) || {}).hesaplar || []) : yukHesap(r.yuk);
    RM.set(r.rid, r); if (k) KR.set(k.id, r);
    return r;
  }
  function islemBul(r, fazla) {
    const h = r.k && r.k.hesap; r.mahsupImkan = 0;
    if (!r.sayilir) return 'Uygulanmaz';
    if (r.durum === 'Veri Bekleniyor') return 'Tahakkuk Girilecek';
    if (r.durum === 'Kontrol Edilecek') return 'Kontrol Edilecek';
    if (r.durum === 'Vadesi Gelmedi') return 'Beyan Bekleniyor';
    if (r.durum === 'Fazla Ödeme') return 'Mahsup / İade';
    if (r.durum === 'Kapandı') return h && h.devreden > 0 ? 'Devreden' : 'İşlem Yok';
    if (fazla > 0) { r.mahsupImkan = Math.min(fazla, r.kalan); return 'Mahsup Edilebilir'; }
    return r.durum === 'Gecikmiş' ? 'Gecikti · Ödenecek' : 'Ödeme Yapılacak';
  }
  const kayitSlot = k => ({ sirket: k.sirket, yil: k.yil, ay: k.ay, yuk: k.yukumluluk, kurum: k.kurum, donem: k.donem, vade: k.tip === 'cari' && YUKM[k.yukumluluk] && k.ay ? vadeHesap(k.yil, k.ay, YUKM[k.yukumluluk].gun) : '' });
  function hazirla() {
    TAT = new Set(V.tatiller.map(t => t.tarih)); RM = new Map(); KR = new Map(); ROWS = [];
    const dizin = new Map(); V.kayitlar.forEach(k => { if (k.tip === 'cari' && !k.elle) dizin.set([k.sirket, k.yil, k.ay, k.yukumluluk].join('|'), k); });
    SIRKET.forEach(s => YUK.forEach(y => y.aylar(yil).forEach(a => {
      ROWS.push(satirYap({ sirket: s, yil, ay: a.ay, yuk: y.ad, kurum: y.kurum, donem: a.donem, vade: vadeHesap(yil, a.ay, y.gun) }, dizin.get([s, yil, a.ay, y.ad].join('|')) || null));
    })));
    V.kayitlar.forEach(k => { if (KR.has(k.id)) return; const r = satirYap(kayitSlot(k), k); if (k.tip === 'cari' && k.yil === yil) ROWS.push(r); });   // elle satırlar bu yılın listesine; öbür yıllar ve geçmiş dönem yalnız dizine
    const ss = s => { const i = SIRKET.indexOf(s); return i < 0 ? 99 : i; }, ys = y => YUKM[y] ? YUKM[y].sira : 99;
    ROWS.sort((a, b) => a.ay - b.ay || ss(a.sirket) - ss(b.sirket) || ys(a.yuk) - ys(b.yuk) || (a.k ? a.k.id : 0) - (b.k ? b.k.id : 0));
    GEC = V.kayitlar.filter(k => k.tip === 'gecmis').map(k => KR.get(k.id));
    YAP = V.kayitlar.filter(k => k.tip === 'yap').map(k => KR.get(k.id));
    // YAPILACAK İŞLEM (1 Ara 2026, kullanıcı: "ödeme mi yapılacak veya mahsup mu yapılacak"): aynı şirketin aynı kurumda fazla ödemesi (eksi kalan) varsa açık borç "Mahsup Edilebilir" olur
    const fazla = new Map(); KR.forEach(r => { if (r.sayilir && r.kalan < 0) { const a = r.sirket + '|' + r.kurum; fazla.set(a, yuvarla((fazla.get(a) || 0) - r.kalan)); } });
    RM.forEach(r => { r.islem = islemBul(r, fazla.get(r.sirket + '|' + r.kurum) || 0); });
    if (!A) ayarTaslak();
  }

  // ---------- süzgeç ----------
  const ALANLAR = [{ k: 'sirket', ad: 'Şirket', bos: 'Tümü (Konsolide)' }, { k: 'ay', ad: 'Ay' }, { k: 'yuk', ad: 'Yükümlülük' }, { k: 'hesap', ad: 'Muhasebe Hesabı' }, { k: 'durum', ad: 'Durum' }, { k: 'kurum', ad: 'Kurum' }, { k: 'islem', ad: 'Yapılacak İşlem' }];
  const F = () => SZ.F, uy = (k, v) => !F()[k].length || F()[k].includes(String(v));
  const uyH = l => !F().hesap.length || l.some(v => F().hesap.includes(v));   // satırın bağlı hesaplarından biri seçiliyse uyar
  const araUy = (...m) => { const a = kucuk(F().ara); return !a || kucuk(m.join(' ')).includes(a); };
  /** yılın satırları (haric: bu süzgeç uygulanmaz → kademeli seçenek listesi) */
  function suz(haric) {
    const u = (k, v) => k === haric || uy(k, v);
    return ROWS.filter(r => u('sirket', r.sirket) && u('ay', r.ay) && u('yuk', r.yuk) && u('kurum', r.kurum) && u('durum', r.durum) && u('islem', r.islem) && (haric === 'hesap' || uyH(r.hesap)) && (!yalnizDolu || r.veri)
      && araUy(r.sirket, r.yuk, r.donem, r.kurum, r.durum, AYLAR[r.ay - 1], r.k ? r.k.fisNo : '', r.k ? r.k.aciklama : ''));
  }
  const sayilan = () => suz().filter(r => r.sayilir);
  /** seçili yılda ÖDEME TARİHİ olan ödemeler (cari kayıtlar; Uygulanmaz hariç); ay süzgeci ödeme ayına uygulanır */
  function odemeler(sayilmaz) {
    const l = [], yillar = sayilmaz === 'yillar';
    KR.forEach(r => { if ((r.tip !== 'cari' && r.tip !== 'yap') || !r.sayilir || !uy('sirket', r.sirket) || !uy('yuk', r.yuk) || !uy('kurum', r.kurum) || !uyH(r.hesap)) return;   // yapılandırma taksit ödemeleri de "ne ödemişiz"e girer
      r.k.odemeler.forEach(o => { if ((o.tur === 'Sayılmaz') !== (sayilmaz === true)) return; if (!yillar && +o.tarih.slice(0, 4) !== yil) return; const ay = +o.tarih.slice(5, 7); if (!uy('ay', ay)) return;
        if (araUy(r.sirket, r.yuk, r.donem, r.kurum, o.tur, o.kanal, o.belgeNo, o.aciklama, o.giren, trh(o.tarih))) l.push({ r, o, ay }); }); });
    return l.sort((a, b) => a.o.tarih.localeCompare(b.o.tarih) || a.o.id - b.o.id);
  }
  const gecmisSuz = () => GEC.filter(r => uy('sirket', r.sirket) && uy('kurum', r.kurum) && uy('durum', r.durum) && araUy(r.sirket, r.yuk, r.donem, r.kurum, r.durum, r.k.fisNo, r.k.aciklama));
  const yapSuz = () => V.yapilandirmalar.filter(p => uy('sirket', p.sirket) && uy('kurum', p.kurum) && uyH(p.hesaplar || []) && araUy(p.sirket, p.ad, p.kurum, p.dosyaNo, p.aciklama));
  function secenekler(k) {
    const say = new Map();
    if (k === 'hesap') { (aktif === 'gecmis' ? GEC : aktif === 'yap' ? YAP : suz(k)).forEach(r => r.hesap.forEach(v => say.set(v, (say.get(v) || 0) + 1))); return [...say.entries()].map(([v, n]) => ({ v, ad: hesapTam(v), n })).sort((a, b) => a.v.localeCompare(b.v, TR, { numeric: true })); }
    (aktif === 'gecmis' ? GEC : aktif === 'yap' ? YAP : suz(k)).forEach(r => { const v = String(k === 'sirket' ? r.sirket : k === 'ay' ? r.ay : k === 'yuk' ? r.yuk : k === 'kurum' ? r.kurum : k === 'islem' ? r.islem : r.durum); say.set(v, (say.get(v) || 0) + 1); });
    const l = [...say.entries()].map(([v, n]) => ({ v, ad: k === 'ay' ? (AYLAR[+v - 1] || v) : v, n }));
    return k === 'ay' ? l.sort((a, b) => +a.v - +b.v) : k === 'sirket' ? l.sort((a, b) => SIRKET.indexOf(a.v) - SIRKET.indexOf(b.v)) : k === 'yuk' ? l.sort((a, b) => (YUKM[a.v] ? YUKM[a.v].sira : 99) - (YUKM[b.v] ? YUKM[b.v].sira : 99)) : l.sort((a, b) => a.v.localeCompare(b.v, TR));
  }
  const kapsam = () => `${yil} · ${F().sirket.length ? F().sirket.join(', ') : 'Tüm Şirketler'}`;

  // ---------- çizim yardımcıları ----------
  const RZ = { 'Kapandı': 'kapandi', 'Gecikmiş': 'gecikmis', 'Açık': 'acik', 'Kısmi Ödeme': 'kismi', 'Fazla Ödeme': 'fazla', 'Kontrol Edilecek': 'kontrol', 'Uygulanmaz': 'yok', 'Nakit': 'kapandi', 'Mahsup': 'kismi', 'Başka Şirket': 'kontrol', 'Banka / Kasa': 'kapandi', 'Başka Şirket / Cari Ödedi': 'kontrol', 'Ödeme Sayılmaz': 'yok',
    'Ödeme Yapılacak': 'acik', 'Gecikti · Ödenecek': 'gecikmis', 'Mahsup Edilebilir': 'kismi', 'Mahsup / İade': 'fazla', 'Devreden': 'fazla', 'İşlem Yok': 'kapandi' };
  const islemHucre = r => rozet(r.islem) + (r.mahsupImkan ? `<small class="vr-alt">Fazla Ödemeden ${tlM(r.mahsupImkan)}</small>` : r.gun != null ? `<small class="vr-alt">${r.gun < 0 ? -r.gun + ' Gün Gecikti' : r.gun + ' Gün Kaldı'}</small>` : '');
  const rozet = d => `<span class="vr-rz ${RZ[d] || ''}">${esc(d)}</span>`;
  const kart = (baslik, say, icerik, o) => { o = o || {}; return `<div class="vr-kart${o.genis ? ' genis' : ''}"><div class="vr-kart-b"><span class="b">${esc(baslik)}</span><span class="say">${esc(say || '')}</span>${o.sag ? `<span class="sag">${o.sag}</span>` : ''}</div><section class="vr-kaydir"${o.tam ? ' data-tam' : ''}>${icerik}</section></div>`; };
  /** kolon: { k, ad, v: sıralama değeri, h: hücre html'i (yoksa v), s: hücre sınıfı }; o: { rid, sinif, sirasiz, ex: Excel sayfa adı } */
  function tabloHtml(id, kol, satirlar, dip, o) {
    o = o || {}; const d = id && !o.sirasiz ? D(id) : null; let l = satirlar;
    const sk = d && d.k ? kol.find(c => c.k === d.k) : null;
    if (sk) l = satirlar.slice().sort((a, b) => { const x = sk.v(a), y = sk.v(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), TR, { numeric: true })) * d.y; });
    return `<table class="vr-tablo" data-dinamik="kapali"${id ? ` data-t="${id}"` : ''}${o.ex ? ` data-ex="${esc(o.ex)}"` : ''}><thead><tr>${kol.map(c => `<th${d ? ` data-k="${c.k}"` : ''} class="${d && d.k === c.k ? 'sirali' + (d.y < 0 ? ' azalan' : '') : ''}">${c.adHtml || esc(c.ad)}</th>`).join('')}</tr></thead>`
      + `<tbody>${l.map(r => `<tr${o.rid ? ` data-rid="${esc(o.rid(r))}"` : ''} class="${o.sinif ? o.sinif(r) : ''}">${kol.map(c => `<td class="${c.s || ''}">${c.h ? c.h(r) : esc(c.v(r))}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${kol.length}" class="vr-bos">Kayıt yok.</td></tr>`}</tbody>`
      + (dip ? `<tfoot><tr>${kol.map(c => `<td>${dip[c.k] ?? ''}</td>`).join('')}</tr></tfoot>` : '') + '</table>';
  }
  const ac = fn => acilir.push(fn) - 1;
  /** ay matrisi: sat [{ ad, deger: ay → sayı, ac: ay → pencere (0 = yıl), adet }]; o: { pay, dip, ex } — sıfır olmayan her hücre tıklanır */
  function matris(baslik, ilk, sat, o) {
    o = o || {}; const tlK = v => v == null || Math.abs(v) < 0.5 ? tire : `<span class="${v < 0 ? 'eksi' : ''}" title="${tlM(v)}">${Math.round(v).toLocaleString(TR)}${NB}₺</span>`;   // dar ekranda kuruşsuz (VR.kurussuz; tam değer ipucunda ve tıklayınca)
    const tlB = v => v == null || Math.abs(v) < 500 ? tire : `<span class="${v < 0 ? 'eksi' : ''}" title="${tlM(v)}">${Math.round(v / 1000).toLocaleString(TR)}</span>`;   // çok dar ekranda bin ₺ (VR.kurussuz === 2; kart başlığında "Bin ₺" yazar)
    const bic = (s, v) => s.adet ? (v ? v.toLocaleString(TR) : tire) : o.kdv ? kdvBic(v) : VR.kurussuz === 2 ? tlB(v) : VR.kurussuz ? tlK(v) : tl0(v);
    const hucre = (s, v, ay) => Math.abs(v) >= 0.005 && s.ac ? `<a class="vr-git" data-ac="${ac(() => s.ac(ay))}" title="Tıklayınca ayrıntı">${bic(s, v)}</a>` : bic(s, v);
    const dipT = AY12.map(() => 0), deg = sat.map(s => AY12.map(a => s.deger(a))), sTop = deg.map(l => yuvarla(l.reduce((t, v) => t + v, 0))), genel = sTop.reduce((t, v) => t + v, 0);
    const buay = a => yil === BU_YIL && a === BU_AY ? 'buay' : '';
    const govde = sat.map((s, i) => { deg[i].forEach((v, j) => { dipT[j] += v; }); return `<tr><td class="ad">${s.ac && Math.abs(sTop[i]) >= 0.005 ? `<a class="vr-git" data-ac="${ac(() => s.ac(0))}" title="Tıklayınca ayrıntı">${esc(s.ad)}</a>` : esc(s.ad)}</td>${deg[i].map((v, j) => `<td class="${buay(j + 1)}">${hucre(s, v, j + 1)}</td>`).join('')}<td><b>${hucre(s, sTop[i], 0)}</b></td>${o.paysiz ? '' : `<td>${o.pay ? yuzde(sTop[i], genel) : tire}</td>`}</tr>`; }).join('');
    const dip = o.dip === false ? '' : `<tfoot><tr><td>Toplam</td>${dipT.map(v => `<td>${bic({}, yuvarla(v))}</td>`).join('')}<td>${bic({}, yuvarla(genel))}</td>${o.paysiz ? '' : `<td>${o.pay && genel ? yuzde(1, 1) : '—'}</td>`}</tr></tfoot>`;
    return kart(baslik, (o.say || '') + (VR.kurussuz === 2 && !o.kdv ? ' · Bin ₺' : ''), `<table class="vr-tablo vr-matris${o.kdv ? ' kdvm' : ''}" data-dinamik="kapali" data-ex="${esc(o.ex || baslik)}"><thead><tr><th>${esc(ilk)}</th>${AYLAR.map((a, j) => `<th class="${buay(j + 1)}">${a}</th>`).join('')}<th>Yıllık Toplam</th>${o.paysiz ? '' : '<th>Pay</th>'}</tr></thead><tbody>${govde}</tbody>${dip}</table>`, { genis: true, sag: o.sag });
  }
  /** aylık tablolar: aynı sekmedeki bütün tablolarda ay sütunları alt alta aynı hizada ve eşit genişlikte (kullanıcı: "aylar hizalı olsun") — doğal genişlikler ölçülür, en genişi hepsine uygulanır */
  function matrisHizala() {
    const ts = $$('.vr-panel.aktif table.vr-matris'); if (!ts.length) return;
    ts.forEach(t => { const cg = t.querySelector('colgroup'); if (cg) cg.remove(); t.style.tableLayout = 'auto'; t.style.width = 'auto'; });
    const gruplar = {}; ts.forEach(t => { const n = t.tHead.rows[0].cells.length; (gruplar[n] = gruplar[n] || []).push(t); });
    Object.values(gruplar).forEach(l => {
      const n = l[0].tHead.rows[0].cells.length, w = []; for (let i = 0; i < n; i++) w[i] = Math.max(...l.map(t => Math.ceil(t.tHead.rows[0].cells[i].getBoundingClientRect().width)));
      const alan = Math.min(...l.map(t => t.parentElement.clientWidth)), topla_ = x => x.reduce((a, b) => a + b, 0), ILK = 100;
      // aylar eşit genişlikte; sığmazsa önce ilk sütun daralır (ad iki satıra iner), yine sığmazsa aylar kendi genişliğinde kalır (tablolar arası hiza korunur)
      const esit = w.slice(), ay = Math.max(...w.slice(1, 13)); for (let i = 1; i <= 12 && i < n; i++) esit[i] = ay;
      if (topla_(esit) - Math.max(0, esit[0] - ILK) <= alan) for (let i = 0; i < n; i++) w[i] = esit[i];
      if (topla_(w) > alan) w[0] = Math.max(Math.min(ILK, w[0]), w[0] - (topla_(w) - alan));
      const top = topla_(w), kat = top < alan || (top - alan) / top < 0.03 ? alan / top : 1;
      l.forEach(t => { t.insertAdjacentHTML('afterbegin', '<colgroup>' + w.map(x => `<col style="width:${(x * kat).toFixed(2)}px">`).join('') + '</colgroup>'); t.style.tableLayout = 'fixed'; t.style.width = Math.max(alan, top * kat) + 'px'; });
    });
  }
  function boyut() { $$('.vr-panel.aktif section[data-tam]').forEach(s => { const ust = s.getBoundingClientRect().top + window.scrollY; s.style.height = Math.max(280, window.innerHeight - ust - 14) + 'px'; }); }

  // ---------- kolon kümeleri ----------
  const kisi = (ad, z) => ad ? `${esc(ad)}<small class="vr-alt">${zmn(z)}</small>` : tire;
  const KOL_DETAY = [
    { k: 'sirket', ad: 'Şirket', v: r => r.sirket, s: 'ad' }, { k: 'ay', ad: 'Rapor Ayı', v: r => r.ay, h: r => AYLAR[r.ay - 1] || '—' }, { k: 'donem', ad: 'Vergi Dönemi', v: r => r.donem },
    { k: 'yuk', ad: 'Yükümlülük', v: r => r.yuk, h: r => esc(r.yuk) + (r.elle ? ' <span class="vr-rz">Ek Satır</span>' : '') }, { k: 'kurum', ad: 'Kurum', v: r => r.kurum },
    { k: 'uyg', ad: 'Uygulanabilirlik', v: r => r.uyg }, { k: 'vade', ad: 'Kesin Vade', v: r => r.vade, h: r => trh(r.vade) },
    { k: 'tah', ad: 'Tahakkuk', v: r => r.tah ?? -1, h: r => tl(r.tah) }, { k: 'ceza', ad: 'Ceza / Faiz', v: r => r.ceza ?? -1, h: r => tl(r.ceza) },
    { k: 'nakit', ad: 'Nakit Ödenen', v: r => r.nakit, h: r => tl0(r.nakit) }, { k: 'mahsup', ad: 'Mahsup', v: r => r.mahsup, h: r => tl0(r.mahsup) },
    { k: 'kalan', ad: 'Kalan Borç', v: r => r.kalan ?? -1, h: r => r.kalan == null ? tire : `<b>${tl(r.kalan)}</b>` },
    { k: 'sonOdeme', ad: 'Ödeme Tarihi', v: r => r.sonOdeme, h: r => r.sonOdeme ? trh(r.sonOdeme) : tire }, { k: 'durum', ad: 'Durum', v: r => r.durum, h: r => rozet(r.durum) },
    { k: 'islem', ad: 'Yapılacak İşlem', v: r => r.islem, h: islemHucre },
    { k: 'gun', ad: 'Vadeye Kalan Gün', v: r => r.gun ?? 99999, h: r => r.gun == null ? tire : `<span class="${r.gun < 0 ? 'eksi' : ''}">${r.gun}</span>` },
    { k: 'fis', ad: 'Fiş No / Açıklama', v: r => r.k ? (r.k.fisNo || '') + ' ' + (r.k.aciklama || '') : '', h: r => r.k && (r.k.fisNo || r.k.aciklama) ? esc([r.k.fisNo, r.k.aciklama].filter(Boolean).join(' · ')) : tire, s: 'kir' },
    { k: 'hesap', ad: 'Muhasebe Hesabı', v: r => r.hesap.join(' '), h: r => hesapHucre(r.hesap), s: 'hs' },
    { k: 'giren', ad: 'Kaydı Giren', v: r => r.k ? r.k.giren : '', h: r => r.k ? kisi(r.k.giren, r.k.girisZamani) : tire }
  ];
  const dipDetay = l => { const s = l.filter(r => r.sayilir); return { sirket: 'Toplam', tah: tl(yuvarla(topla(s, r => r.tah))), ceza: tl(yuvarla(topla(s, r => r.ceza))), nakit: tl(yuvarla(topla(s, r => r.nakit))), mahsup: tl(yuvarla(topla(s, r => r.mahsup))), kalan: tl(yuvarla(topla(s, r => r.kalan))) }; };
  const KOL_PEN = ['sirket', 'ay', 'donem', 'yuk', 'vade', 'tah', 'ceza', 'nakit', 'mahsup', 'kalan', 'durum'].map(k => KOL_DETAY.find(c => c.k === k));
  const KOL_ODEME = [
    // hareket penceresi (eski rapordaki düzen): Tarih · Şirket · Vergi Türü · Vergi Hesabı · Kaynak (nereden ödendi + karşı hesap / cari) · Kaydeden · Fiş · Açıklama · Tutar
    { k: 'tarih', ad: 'Tarih', v: x => x.o.tarih, h: x => trh(x.o.tarih) }, { k: 'sirket', ad: 'Şirket', v: x => x.r.sirket, s: 'ad' },
    { k: 'yuk', ad: 'Vergi Türü', v: x => x.r.yuk, h: x => `<span class="vr-rz">${esc(x.r.yuk)}</span><small class="vr-alt">${esc(x.r.donem)}</small>` },
    { k: 'hesap', ad: 'Vergi Hesabı', v: x => x.o.hesapKod || x.r.hesap.join(' '), h: x => x.o.hesapKod ? `<b>${esc(x.o.hesapKod.split(' ')[0])}</b><small class="vr-alt">${esc(x.o.hesapKod.split(' ').slice(1).join(' '))}</small>` : hesapHucre(x.r.hesap) },
    { k: 'tur', ad: 'Kaynak', v: x => x.o.tur + ' ' + (x.o.kanal || ''), h: x => rozet(kaynakAd(x.o.tur)) + (x.o.kanal || x.o.karsiKod ? `<small class="vr-alt">${esc([x.o.kanal, x.o.karsiKod].filter(Boolean).join(' · '))}</small>` : ''), s: 'kir' },
    { k: 'giren', ad: 'Kaydeden', v: x => x.o.giren, h: x => kisi(x.o.giren, x.o.zaman) },
    { k: 'belge', ad: 'Fiş', v: x => x.o.belgeNo || '', h: x => x.o.belgeNo ? `<i class="fas fa-file-lines" style="opacity:.6"></i> ${esc(x.o.belgeNo)}` : tire }, { k: 'aciklama', ad: 'Açıklama', v: x => x.o.aciklama || '', h: x => x.o.aciklama ? esc(x.o.aciklama) : tire, s: 'kir' },
    { k: 'tutar', ad: 'Tutar', v: x => x.o.tutar, h: x => `<b>${tl(x.o.tutar)}</b>` }
  ];
  const kaynakAd = t => t === 'Nakit' ? 'Banka / Kasa' : t === 'Başka Şirket' ? 'Başka Şirket / Cari Ödedi' : t === 'Sayılmaz' ? 'Ödeme Sayılmaz' : t;
  // KAYNAK BELGELER (1 Ara 2026, kullanıcı: "Muhtasar'a tıkladığımda kalem kalem hangi gider faturalarından nasıl çıktığını görebilmeliyim"): satır = { b: belge, r: vergi satırı }
  const BELGE_TUR = ['Ücret Bordrosu', 'Huzur Hakkı Bordrosu', 'Kâr Dağıtım Kararı', 'Yurt Dışı Hizmet Faturası', 'Beyanname', 'Kira Faturası / Makbuzu', 'Serbest Meslek Makbuzu', 'Tevkifatlı Alış Faturası', 'Gider Faturası', 'Sözleşme / Kâğıt', 'SGK Aylık Prim ve Hizmet Belgesi', 'İthalat Beyannamesi', 'Diğer'];
  const kolBelge = (ust, sil) => (ust ? [{ k: 'sirket', ad: 'Şirket', v: x => x.r.sirket, s: 'ad' }, { k: 'donem', ad: 'Vergi Dönemi', v: x => x.r.donem }] : []).concat([
    { k: 'tur', ad: 'Belge Türü', v: x => x.b.tur, h: x => `<span class="vr-rz">${esc(x.b.tur)}</span>` }, { k: 'kalem', ad: 'Kalem', v: x => x.b.kalem || '—' }, { k: 'no', ad: 'Belge No', v: x => x.b.belgeNo || '—', s: 'ad' }, { k: 'tarih', ad: 'Belge Tarihi', v: x => x.b.tarih || '', h: x => trh(x.b.tarih) },
    { k: 'cari', ad: 'Cari / Kişi', v: x => x.b.cari || '—', s: 'kir' }, { k: 'acik', ad: 'Açıklama', v: x => x.b.aciklama || '—', s: 'kir' }, { k: 'matrah', ad: 'Matrah', v: x => x.b.matrah ?? 0, h: x => x.b.matrah == null ? tire : tl(x.b.matrah) },
    { k: 'oran', ad: 'Oran', v: x => x.b.oran ?? 0, h: x => x.b.oran == null ? tire : '%' + NB + Number(x.b.oran).toLocaleString(TR, { maximumFractionDigits: 3 }) }, { k: 'tutar', ad: 'Vergi Tutarı', v: x => x.b.tutar, h: x => `<b>${tl(x.b.tutar)}</b>` },
    { k: 'hesap', ad: 'Hesap', v: x => x.b.hesap || '—', h: x => x.b.hesap ? `<span title="${esc(hesapAd(x.b.hesap))}">${esc(x.b.hesap)}</span>` : tire }, { k: 'giren', ad: 'Kaydeden', v: x => x.b.giren, h: x => kisi(x.b.giren, x.b.zaman) }],
    sil ? [{ k: 'sil', ad: '', v: () => '', h: x => `<button type="button" class="vr-sil" data-is="bel-sil" data-o="${x.b.id}" title="Belgeyi sil"><i class="fas fa-xmark"></i></button>` }] : []);
  const dipBelge = l => ({ sirket: 'Toplam', tur: l.length && !('sirket' in {}) ? `${l.length}${NB}Belge` : '', matrah: tl(yuvarla(topla(l, x => x.b.matrah))), tutar: tl(yuvarla(topla(l, x => x.b.tutar))) });
  /** satırların kaynak belgeleri: türe göre özet + kalem kalem liste (belge yoksa boş metin) */
  const belKalem = x => x.b.kalem || x.b.tur;
  function penKalem(baslik, alt, bl, geri) { acik = null; penAc(esc(baslik), `${alt} · ${tlM(topla(bl, x => x.b.tutar))}`, kart('Kaynak Belgeler · ' + baslik, 'Satıra Tıklayınca İlgili Vergi Kaydı', tabloHtml(null, kolBelge(true), bl.slice().sort((a, b) => b.b.tutar - a.b.tutar), dipBelge(bl), { rid: x => x.r.rid })), geri ? `<button type="button" class="vr-dgm" data-ac="${ac(geri)}"><i class="fas fa-arrow-left"></i>Geri</button>` : ''); }
  function belgeKartlari(rows, geri) {
    const bl = rows.flatMap(r => r.k ? (r.k.dayanaklar || []).map(b => ({ b, r })) : []); if (!bl.length) return '';
    // kaleme göre özet (belgede kalem yoksa belge türü); kalem adına tıklayınca yalnız o kalemin belgeleri (ör. Huzur Hakkı Stopajı → hangi bordro / karar, matrah, oran)
    const m = new Map(); bl.forEach(x => { const a = belKalem(x), g = m.get(a) || { tur: a, l: [] }; g.l.push(x); m.set(a, g); });
    const sira = a => { const i = (SABLON['Muhtasar (Stopaj)'] || []).findIndex(s => s[0] === a); return i < 0 ? 99 : i; };
    const ozet = [...m.values()].map(g => ({ tur: g.tur, l: g.l, n: g.l.length, matrah: yuvarla(topla(g.l, x => x.b.matrah)), tutar: yuvarla(topla(g.l, x => x.b.tutar)) })).sort((a, b) => sira(a.tur) - sira(b.tur) || b.tutar - a.tutar), top = topla(ozet, g => g.tutar);
    const kolO = [{ k: 'tur', ad: 'Kalem', v: g => g.tur, h: g => `<a class="vr-git" data-ac="${ac(() => penKalem(g.tur, `${g.n} Belge`, g.l, geri))}" title="Tıklayınca bu kalemi oluşturan belgeler">${esc(g.tur)}</a>`, s: 'ad' }, { k: 'belgeTur', ad: 'Belge Türü', v: g => [...new Set(g.l.map(x => x.b.tur))].join(' · '), s: 'kir' }, { k: 'n', ad: 'Belge', v: g => g.n }, { k: 'matrah', ad: 'Matrah', v: g => g.matrah, h: g => tl(g.matrah) }, { k: 'tutar', ad: 'Vergi Tutarı', v: g => g.tutar, h: g => `<b>${tl(g.tutar)}</b>` }, { k: 'pay', ad: 'Pay', v: g => g.tutar, h: g => yuzde(g.tutar, top) }];
    return kart('Tutar Nereden Oluştu · Kaleme Göre', `${bl.length} Belge · ${tlM(top)}`, tabloHtml(null, kolO, ozet, { tur: 'Toplam', belgeTur: '', n: String(bl.length), matrah: tl(yuvarla(topla(ozet, g => g.matrah))), tutar: tl(yuvarla(top)), pay: yuzde(1, 1) }))
      + kart('Kaynak Belgeler · Kalem Kalem', 'Satıra Tıklayınca İlgili Vergi Kaydı', tabloHtml(null, kolBelge(true), bl.slice().sort((a, b) => b.b.tutar - a.b.tutar), dipBelge(bl), { rid: x => x.r.rid }));
  }
  const dipOdeme = l => ({ tarih: 'Toplam', tur: `${l.length.toLocaleString(TR)}${NB}Ödeme`, tutar: tl(yuvarla(topla(l, x => x.o.tutar))) });

  // ---------- KPI ----------
  function kpi() {
    const kap = $('#vrKpi'); kap.style.display = VR.kpiGizle.includes(aktif) ? 'none' : '';
    // 1 Ara 2026: bütün sekmelerde Yönetim Özeti'ndeki sade gösterge kartları (aynı yedi kart; içerik vergi-raporu-ek.js › kpiCiz)
    if (kap.style.display === 'none') return; kap.className = 'vr-oz-kpi'; kap.innerHTML = VR.kpiCiz ? VR.kpiCiz() : '';
  }

  // ---------- PANO (1 Ara 2026, kullanıcı örnek bir vergi panosu gösterdi: "sen de geliştir rapor sayfanı") ----------
  //   Kartlar: toplam ödeme ve nereden ödendiği (Banka / Kasa · Mahsup · Başka Şirket) + gecikmiş borç. Grafikler: aylık ödemeler (vergi türüne göre yığılmış), vergi türü dağılımı,
  //   nereden ödendi, aylık tahakkuk ↔ ödenen, şirket bazında ödenen. Renk seriye sabit bağlıdır (süzgeç değişince renk değişmez); 7 seriden sonrası "Diğer"de toplanır. Tek eksen; tablo karşılığı altta.
  const SERI = [['KDV 1', '#2a78d6'], ['KDV 2', '#eb6834'], ['Muhtasar (Stopaj)', '#1baf7a'], ['SGK (İşsizlik Dahil)', '#eda100'], ['Damga Vergisi', '#e87ba4'], ['Geçici Kurumlar Vergisi', '#008300'], ['Kurumlar Vergisi', '#6250d6']], DIGER_RENK = '#8a8a85';
  const seriAd = y => SERI.some(s => s[0] === y) ? y : 'Diğer', seriRenk = ad => (SERI.find(s => s[0] === ad) || [0, DIGER_RENK])[1], SERI_AD = SERI.map(s => s[0]).concat(['Diğer']);
  const KAYNAK = [['Nakit', 'Banka / Kasa', '#2a78d6'], ['Mahsup', 'Mahsup', '#1baf7a'], ['Başka Şirket', 'Başka Şirket Ödedi', '#6250d6']];
  // 1 Ara 2026: kısaltmalar "Bin / Mn / Mr" ("B" bin yerine milyar okunabiliyordu)
  const kisa = v => { const a = Math.abs(v); return a >= 1e9 ? (v / 1e9).toLocaleString(TR, { maximumFractionDigits: 2 }) + NB + 'Mr' + NB + '₺' : a >= 1e6 ? (v / 1e6).toLocaleString(TR, { maximumFractionDigits: 2 }) + NB + 'Mn' + NB + '₺' : a >= 1e3 ? (v / 1e3).toLocaleString(TR, { maximumFractionDigits: 1 }) + NB + 'Bin' + NB + '₺' : n2(v) + NB + '₺'; };
  const lejant = l => `<div class="vr-lejant">${l.map(x => `<span><i style="background:${x.renk}"></i>${esc(x.ad)}${x.ek ? ' <b>' + x.ek + '</b>' : ''}</span>`).join('')}</div>`;
  const olcek = max => { if (max <= 0) return [1, [0, 1]]; const ham = max / 4, us = Math.pow(10, Math.floor(Math.log10(ham))), ad = [1, 2, 2.5, 5, 10].map(k => k * us).find(k => k >= ham), t = []; for (let v = 0; v < max + ad * 0.999; v += ad) t.push(v); return [t[t.length - 1], t]; };
  /** aylık yığılmış sütun: veri[ay-1] = { seri adı → tutar }; sütuna tıklayınca o ayın ödemeleri */
  function grafikSutun(veri) {
    const W = 760, H = 250, sol = 52, alt = 24, ust = 18, gw = (W - sol - 8) / 12, bw = Math.min(38, gw - 14), top = veri.map(d => SERI_AD.reduce((t, s) => t + (d[s] || 0), 0)), [mx, tik] = olcek(Math.max(...top)), y = v => ust + (H - ust - alt) * (1 - v / mx);
    let s = tik.map(v => `<line x1="${sol}" x2="${W - 4}" y1="${y(v)}" y2="${y(v)}" class="iz"/><text x="${sol - 6}" y="${y(v) + 4}" text-anchor="end" class="ek">${v ? kisa(v).replace(NB + '₺', '') : '0'}</text>`).join('');
    veri.forEach((d, i) => { const x = sol + gw * i + (gw - bw) / 2; let taban = 0; const dolu = SERI_AD.filter(a => (d[a] || 0) > 0);
      s += `<g class="sutun" data-pay="${i + 1}">` + dolu.map((a, j) => { const y1 = y(taban + d[a]), y0 = y(taban), h = Math.max(1, y0 - y1 - (j < dolu.length - 1 ? 2 : 0)), yy = y0 - h, son = j === dolu.length - 1, r = son ? Math.min(4, h) : 0; taban += d[a];
        return `<path d="M${x},${yy + h}V${yy + r}${r ? `q0,-${r} ${r},-${r}` : ''}H${x + bw - r}${r ? `q${r},0 ${r},${r}` : ''}V${yy + h}Z" fill="${seriRenk(a)}"><title>${AYLAR[i]} ${yil} · ${a}: ${tlM(d[a])}</title></path>`; }).join('')
        + (top[i] > 0 ? `<text x="${x + bw / 2}" y="${y(top[i]) - 5}" text-anchor="middle" class="deger">${kisa(top[i]).replace(NB + '₺', '')}</text>` : '') + `<rect x="${sol + gw * i}" y="${ust}" width="${gw}" height="${H - ust - alt}" fill="transparent"><title>${AYLAR[i]} ${yil}: ${tlM(top[i])} · tıklayınca ödemeler</title></rect></g>`
        + `<text x="${x + bw / 2}" y="${H - 7}" text-anchor="middle" class="ek">${AYLAR[i].slice(0, 3)}</text>`; });
    return `<svg viewBox="0 0 ${W} ${H}" class="vr-svg" role="img" aria-label="Aylık vergi ödemeleri">${s}</svg>` + lejant(SERI_AD.filter(a => veri.some(d => d[a] > 0)).map(a => ({ ad: a, renk: seriRenk(a) })));
  }
  /** halka: parcalar [{ ad, v, renk }] */
  function grafikHalka(parcalar, ortaEtiket) {
    const top = topla(parcalar, p => p.v), R = 56, C = 2 * Math.PI * R; let bas = 0;
    const yay = parcalar.filter(p => p.v > 0).map(p => { const uz = p.v / top * C, d = `<circle cx="80" cy="80" r="${R}" fill="none" stroke="${p.renk}" stroke-width="22"${p.ac ? ` data-ac="${ac(p.ac)}" style="cursor:pointer"` : ''} stroke-dasharray="${Math.max(0.5, uz - 2)} ${C}" stroke-dashoffset="${-bas}" transform="rotate(-90 80 80)"><title>${p.ad}: ${tlM(p.v)} (${yuzde(p.v, top)})</title></circle>`; bas += uz; return d; }).join('');
    return `<div class="vr-halka"><svg viewBox="0 0 160 160" class="vr-svg" role="img" aria-label="${esc(ortaEtiket)}">${top > 0 ? yay : `<circle cx="80" cy="80" r="${R}" fill="none" stroke="#e2e8f0" stroke-width="22"/>`}<text x="80" y="74" text-anchor="middle" class="ek">${esc(ortaEtiket)}</text><text x="80" y="94" text-anchor="middle" class="orta">${kisa(top)}</text></svg>${lejant(parcalar.filter(p => p.v > 0).map(p => ({ ad: p.ad, renk: p.renk, ek: yuzde(p.v, top) })))}</div>`;
  }
  /** çizgi: seriler [{ ad, renk, v[12] }] — tek eksen */
  function grafikCizgi(seriler) {
    const W = 760, H = 230, sol = 52, alt = 24, ust = 14, sag = 12, [mx, tik] = olcek(Math.max(...seriler.flatMap(s => s.v))), x = i => sol + (W - sol - sag) * i / 11, y = v => ust + (H - ust - alt) * (1 - v / mx);
    return `<svg viewBox="0 0 ${W} ${H}" class="vr-svg" role="img" aria-label="Aylık tahakkuk ve ödenen">` + tik.map(v => `<line x1="${sol}" x2="${W - sag}" y1="${y(v)}" y2="${y(v)}" class="iz"/><text x="${sol - 6}" y="${y(v) + 4}" text-anchor="end" class="ek">${v ? kisa(v).replace(NB + '₺', '') : '0'}</text>`).join('')
      + AYLAR.map((a, i) => `<text x="${x(i)}" y="${H - 7}" text-anchor="middle" class="ek">${a.slice(0, 3)}</text>`).join('')
      + seriler.map(s => `<polyline points="${s.v.map((v, i) => x(i) + ',' + y(v)).join(' ')}" fill="none" stroke="${s.renk}" stroke-width="2" stroke-linejoin="round"/>` + s.v.map((v, i) => `<g><circle cx="${x(i)}" cy="${y(v)}" r="4" fill="${s.renk}" stroke="#fff" stroke-width="2"/><circle cx="${x(i)}" cy="${y(v)}" r="11" fill="transparent"><title>${AYLAR[i]} ${yil} · ${s.ad}: ${tlM(v)}</title></circle></g>`).join('')).join('')
      + '</svg>' + lejant(seriler.map(s => ({ ad: s.ad, renk: s.renk, ek: kisa(topla(s.v, v => v)) })));
  }
  /** yatay çubuk: satirlar [{ ad, v }] tek seri (başlık adını taşır, lejant gerekmez) */
  function grafikCubuk(satirlar, renk) {
    const mx = Math.max(1, ...satirlar.map(s => s.v));
    return `<div class="vr-cubuk">${satirlar.map(s => `<div title="${esc(s.ad)}: ${tlM(s.v)}"${s.ac ? ` data-ac="${ac(s.ac)}" style="cursor:pointer"` : ''}><span class="ad">${esc(s.ad)}</span><span class="iz"><i style="width:${Math.max(0.5, s.v / mx * 100)}%;background:${renk}"></i></span><span class="dg">${kisa(s.v)}</span></div>`).join('') || '<div class="vr-bos">Ödeme yok.</div>'}</div>`;
  }
  // YÖNETİM ÖZETİ (1 Ara 2026, kullanıcı: "Yönetim Özeti sekmesini geliştir, kurumsallaştır, sadeleştir, tasarımını geliştir"): tek sıra altı gösterge (üstteki genel şerit bu sekmede gizlenir —
  //   aynı rakam iki kez yazılmaz), solda tek grafik (Ödemeler ↔ Tahakkuk Ve Ödenen görünümü), sağda Dikkat Gerektirenler; altında Şirket Özeti + dağılımlar; en altta tek aylık tablo (dört görünüm).
  //   Renk yalnız durumda (gecikmiş kırmızı) ve grafik serilerinde; kartlar beyaz, başlıklar sade. Her rakam tıklanır.
  let ozGrafik = 'odeme', ozMatris = 0;
  function ozetPano(l, odTum, matrisler) {
    const tah = topla(l, r => (r.tah || 0) + (r.ceza || 0)), od = topla(odTum, x => x.o.tutar), odRow = topla(l, r => r.nakit + r.mahsup), kalan = topla(l, r => r.kalan);
    const gec = l.filter(r => r.durum === 'Gecikmiş'), yakin = l.filter(r => r.kalan > 0 && r.gun != null && r.gun >= 0 && r.gun <= 30), enYakin = yakin.reduce((m, r) => !m || r.vade < m ? r.vade : m, '');
    const yapR = YAP.filter(r => uy('sirket', r.sirket)), yapGec = yapR.filter(r => r.durum === 'Gecikmiş'), yapSay = new Set(yapR.map(r => r.k.yapId)).size;
    const kay = KAYNAK.map(k => ({ ad: k[1], renk: k[2], v: yuvarla(topla(odTum.filter(x => x.o.tur === k[0]), x => x.o.tutar)), ac: () => penOdeme(k[1], String(yil), odTum.filter(x => x.o.tur === k[0])) }));
    // 1 Ara 2026 (kullanıcı: "Toplam Ödenen'i ikiye bölelim: Mahsup ve Banka / Kasa — başka şirket benim adıma ödemiş olsa bile ödeme yapılmıştır; ödeme mi yapılmış mahsup mu edilmiş onu görmeliyim"):
    //   ödeme = Nakit + Başka Şirket (banka / kasadan çıkan para), mahsup ayrı kart; başka şirket üzerinden ödenen tutar yalnız alt satırda bilgi
    const bkL = odTum.filter(x => x.o.tur !== 'Mahsup'), mhL = odTum.filter(x => x.o.tur === 'Mahsup'), bkT = yuvarla(topla(bkL, x => x.o.tutar)), mhT = yuvarla(topla(mhL, x => x.o.tutar)), bsT = yuvarla(topla(odTum.filter(x => x.o.tur === 'Başka Şirket'), x => x.o.tutar));
    const ikiKaynak = [{ ad: 'Ödeme (Banka / Kasa)', v: bkT, ac: () => penOdeme('Ödenen (Banka / Kasa)', String(yil), bkL) }, { ad: 'Mahsup', v: mhT, ac: () => penOdeme('Mahsup Edilen', String(yil), mhL) }].filter(x => x.v > 0);
    const kutu = (ad, v, tam, alt, o) => { o = o || {}; return `<div class="vr-oz-k${o.kotu ? ' kotu' : ''}"${o.ac ? ` data-ac="${ac(o.ac)}"` : ` data-kpi="${o.kpi || ''}"`} title="${esc(tam)}"><div class="l">${ad}</div><div class="v">${v}</div><div class="t">${tam}</div>${o.ek || ''}<div class="s">${alt}</div></div>`; };
    const oran = tah ? Math.min(1, odRow / tah) : 0;
    const kpis = `<div class="vr-oz-kpi">${kutu('Toplam Tahakkuk', kisa(tah), tlM(tah), `${l.filter(r => r.veri).length.toLocaleString(TR)} Kayıt · Ceza / Faiz ${kisa(topla(l, r => r.ceza))}`, { kpi: 'detay' })}
      ${kutu('Ödenen (Banka / Kasa)', kisa(bkT), tlM(bkT), `${yuzde(bkT, od)} · ${bkL.length.toLocaleString(TR)} Ödeme${bsT ? ' · Başka Şirket Üzerinden ' + kisa(bsT) : ''}`, { ac: () => penOdeme('Ödenen (Banka / Kasa)', String(yil), bkL), ek: `<div class="cub"><i style="width:${od ? bkT / od * 100 : 0}%;background:#2a78d6"></i></div>` })}
      ${kutu('Mahsup Edilen', kisa(mhT), tlM(mhT), `${yuzde(mhT, od)} · ${mhL.length.toLocaleString(TR)} Mahsup`, { ac: () => penOdeme('Mahsup Edilen', String(yil), mhL), ek: `<div class="cub"><i style="width:${od ? mhT / od * 100 : 0}%;background:#1baf7a"></i></div>` })}
      ${kutu('Kalan Net Borç', kisa(kalan), tlM(kalan), `Ödeme Oranı ${yuzde(odRow, tah)}`, { kpi: 'acik', ek: `<div class="cub"><i style="width:${oran * 100}%;background:#1f2937"></i></div>` })}
      ${kutu('Vadesi Geçmiş Borç', kisa(topla(gec, r => r.kalan)), tlM(topla(gec, r => r.kalan)), `${gec.length} Satır Ödenmedi`, { kpi: 'gecikmis', kotu: gec.length > 0 })}
      ${kutu('30 Gün İçinde Vadesi Gelen', kisa(topla(yakin, r => r.kalan)), tlM(topla(yakin, r => r.kalan)), yakin.length ? `${yakin.length} Satır · En Yakın ${trh(enYakin)}` : 'Yaklaşan Vade Yok', { kpi: 'yakin' })}
      ${kutu('Yapılandırma Kalan Borç', kisa(topla(yapR, r => r.kalan)), tlM(topla(yapR, r => r.kalan)), `${yapSay} Yapılandırma · ${yapGec.length} Geciken Taksit`, { kpi: 'yap', kotu: yapGec.length > 0 })}</div>`;
    // grafik (tek kart, iki görünüm)
    const seriX = x => seriAd(x.r.tip === 'yap' ? 'Diğer' : x.r.yuk), ayVeri = AY12.map(a => { const d = {}; odTum.filter(x => x.ay === a).forEach(x => { const s = seriX(x); d[s] = (d[s] || 0) + x.o.tutar; }); return d; });
    const grafik = ozGrafik === 'odeme' ? grafikSutun(ayVeri) : grafikCizgi([{ ad: 'Tahakkuk + Ceza / Faiz', renk: '#2a78d6', v: AY12.map(a => yuvarla(topla(l.filter(r => r.ay === a), r => (r.tah || 0) + (r.ceza || 0)))) }, { ad: 'Ödenen (Mahsup Dahil)', renk: '#1baf7a', v: AY12.map(a => yuvarla(topla(odTum.filter(x => x.ay === a), x => x.o.tutar))) }]);
    const gDgm = `<span class="vr-yil">${[['odeme', 'Aylık Ödemeler'], ['karsi', 'Tahakkuk ↔ Ödenen']].map(g => `<button type="button" data-ozg="${g[0]}" class="${g[0] === ozGrafik ? 'aktif' : ''}">${g[1]}</button>`).join('')}</span>`;
    const gk = (baslik, say, ic, sag) => `<div class="vr-kart"><div class="vr-kart-b"><span class="b">${baslik}</span><span class="say">${say || ''}</span>${sag ? `<span class="sag">${sag}</span>` : ''}</div><div class="vr-grafik">${ic}</div></div>`;
    // dikkat gerektirenler: gecikmiş vergi satırları + geciken yapılandırma taksitleri (en büyük tutar üstte), ardından 7 gün içinde vadesi gelenler
    const dikkat = gec.concat(yapGec).sort((a, b) => b.kalan - a.kalan).slice(0, 7).map(r => ({ r, d: 'Gecikmiş' })).concat(l.filter(r => r.kalan > 0 && r.gun != null && r.gun >= 0 && r.gun <= 7).sort((a, b) => a.gun - b.gun).slice(0, 3).map(r => ({ r, d: 'Yaklaşıyor' })));
    const kolD = [{ k: 'd', ad: 'Durum', v: x => x.d, h: x => `<span class="vr-rz ${x.d === 'Gecikmiş' ? 'gecikmis' : 'acik'}">${x.d}</span>` }, { k: 's', ad: 'Şirket', v: x => x.r.sirket, s: 'ad' }, { k: 'y', ad: 'Yükümlülük', v: x => x.r.yuk, h: x => esc(x.r.yuk) + `<small class="vr-alt">${esc(x.r.donem)}</small>`, s: 'kir' },
      { k: 'v', ad: 'Vade', v: x => x.r.vade, h: x => trh(x.r.vade) + `<small class="vr-alt">${x.r.gun < 0 ? -x.r.gun + ' Gün Gecikti' : x.r.gun + ' Gün Kaldı'}</small>` }, { k: 'k', ad: 'Kalan', v: x => x.r.kalan, h: x => `<b>${tl(x.r.kalan)}</b>` }];
    const dikkatKart = kart('Dikkat Gerektirenler', `${gec.length + yapGec.length} Gecikmiş · ${tlM(topla(gec.concat(yapGec), r => r.kalan))}`, tabloHtml(null, kolD, dikkat, null, { rid: x => x.r.rid }), { sag: gec.length ? '<a class="vr-dgm" data-kpi="gecikmis">Tümünü Gör</a>' : '' });
    // şirket özeti
    const sr = SIRKET.filter(s => uy('sirket', s)).map(s => { const rs = l.filter(r => r.sirket === s), g = rs.filter(r => r.durum === 'Gecikmiş'), t = topla(rs, r => (r.tah || 0) + (r.ceza || 0)), o = topla(rs, r => r.nakit + r.mahsup); return { s, rs, g, t, o, k: yuvarla(topla(rs, r => r.kalan)), gk: yuvarla(topla(g, r => r.kalan)) }; }).filter(x => x.t > 0 || x.o > 0);
    const kolS = [{ k: 's', ad: 'Şirket', v: x => x.s, s: 'ad' }, { k: 't', ad: 'Tahakkuk', v: x => x.t, h: x => `<a class="vr-git" data-ac="${ac(() => penListe(`Tahakkuk · ${x.s}`, String(yil), x.rs.filter(r => r.veri)))}">${tl(yuvarla(x.t))}</a>` }, { k: 'n', ad: 'Ödenen (Banka / Kasa)', v: x => topla(x.rs, r => r.nakit), h: x => { const v = yuvarla(topla(x.rs, r => r.nakit)); return v ? `<a class="vr-git" data-ac="${ac(() => penListe(`Ödenen (Banka / Kasa) · ${x.s}`, String(yil), x.rs.filter(r => r.nakit > 0)))}">${tl(v)}</a>` : tire; } },
      { k: 'm', ad: 'Mahsup Edilen', v: x => topla(x.rs, r => r.mahsup), h: x => { const v = yuvarla(topla(x.rs, r => r.mahsup)); return v ? `<a class="vr-git" data-ac="${ac(() => penListe(`Mahsup Edilen · ${x.s}`, String(yil), x.rs.filter(r => r.mahsup > 0)))}">${tl(v)}</a>` : tire; } },
      { k: 'k', ad: 'Kalan Borç', v: x => x.k, h: x => x.k ? `<a class="vr-git" data-ac="${ac(() => penListe(`Kalan Borç · ${x.s}`, String(yil), x.rs.filter(r => r.kalan)))}">${tl(x.k)}</a>` : tire }, { k: 'g', ad: 'Vadesi Geçmiş', v: x => x.gk, h: x => x.gk ? `<a class="vr-git" data-ac="${ac(() => penListe(`Vadesi Geçmiş · ${x.s}`, String(yil), x.g))}"><span class="eksi">${n2(x.gk)}${NB}₺</span></a>` : tire },
      { k: 'or', ad: 'Ödeme Oranı', v: x => x.t ? x.o / x.t : 0, h: x => `<span class="vr-oz-oran"><i><b style="width:${Math.min(100, x.t ? x.o / x.t * 100 : 0)}%"></b></i>${yuzde(x.o, x.t)}</span>` }];
    const sirketKart = kart('Şirket Özeti', `${sr.length} Şirket`, tabloHtml('ozSirket', kolS, sr, { s: 'Toplam', t: tl(yuvarla(tah)), n: tl(yuvarla(topla(l, r => r.nakit))), m: tl(yuvarla(topla(l, r => r.mahsup))), k: tl(yuvarla(kalan)), g: tl(yuvarla(topla(gec, r => r.kalan))), or: yuzde(odRow, tah) }, { ex: 'Şirket Özeti' }));
    const tur = SERI_AD.map(a => ({ ad: a, v: yuvarla(topla(ayVeri, d => d[a] || 0)), ac: () => penOdeme(a, String(yil), odTum.filter(x => seriX(x) === a)) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
    const dagilim = `<div class="vr-kart"><div class="vr-kart-b"><span class="b">Ödemelerin Dağılımı</span><span class="say">${kisa(od)}</span></div><div class="vr-grafik"><div class="vr-oz-alt">Vergi Türüne Göre</div>${grafikCubuk(tur, 'var(--vr-cubuk)')}<div class="vr-oz-alt" style="margin-top:12px">Ödeme Mi, Mahsup Mu</div>${grafikCubuk(ikiKaynak, 'var(--vr-cubuk)')}</div></div>`;
    const mAd = ['Tahakkuk', 'Ödenen', 'Kurum Bazında Ödenen', 'Kontrol'], mDgm = `<div class="vr-oz-bas"><span class="b">Aylık Tablolar</span><span class="vr-yil">${mAd.map((a, i) => `<button type="button" data-ozm="${i}" class="${i === ozMatris ? 'aktif' : ''}">${a}</button>`).join('')}</span></div>`;
    return kpis + `<div class="vr-oz-iki">${gk(ozGrafik === 'odeme' ? 'Aylık Vergi Ödemeleri' : 'Aylık Tahakkuk Ve Ödenen', ozGrafik === 'odeme' ? 'Ödeme Tarihine Göre' : 'Tahakkuk Rapor Ayına, Ödeme Tarihine Göre', grafik, gDgm)}${dikkatKart}</div><div class="vr-oz-iki">${sirketKart}${dagilim}</div>` + mDgm + (matrisler[ozMatris] || matrisler[0]);
  }

  // ---------- sekmeler ----------
  function cizOzet() {
    const odTum = odemeler(), l = sayilan(), od = odTum.filter(x => x.o.tur !== 'Mahsup');
    const rs = (f, ay) => l.filter(r => f(r) && (!ay || r.ay === ay)), os = (f, ay) => od.filter(x => f(x) && (!ay || x.ay === ay));
    const ayAd = ay => ay ? AYLAR[ay - 1] : 'Yıllık';
    const yukler = YUK.map(y => y.ad).filter(y => uy('yuk', y)), yukOd = yukler.concat([...new Set(od.filter(x => x.r.tip === 'yap').map(x => x.r.yuk))].filter(y => !yukler.includes(y)));   // ödenen tablosunda yapılandırma taksitleri kendi adıyla ayrı satır
    const html = [
      matris('Tahakkuk', 'Yükümlülük', yukler.map(y => ({ ad: y, deger: a => topla(rs(r => r.yuk === y, a), r => r.tah), ac: a => penListe(`Tahakkuk · ${y}`, `${ayAd(a)} ${yil}`, rs(r => r.yuk === y && r.tah != null, a)) })), { say: 'Rapor Ayına Göre' }),
      matris('Ödenen (Nakit)', 'Yükümlülük', yukOd.map(y => ({ ad: y, deger: a => topla(os(x => x.r.yuk === y, a), x => x.o.tutar), ac: a => penOdeme(`Ödenen (Nakit) · ${y}`, `${ayAd(a)} ${yil}`, os(x => x.r.yuk === y, a)) })), { pay: true, say: 'Ödeme Tarihine Göre' }),
      matris('Kurum Bazında Ödenen (Nakit)', 'Kurum', KURUMLAR.filter(c => uy('kurum', c)).map(c => ({ ad: c, deger: a => topla(os(x => x.r.kurum === c, a), x => x.o.tutar), ac: a => penOdeme(`Ödenen (Nakit) · ${c}`, `${ayAd(a)} ${yil}`, os(x => x.r.kurum === c, a)) })), { pay: true, say: 'Ödeme Tarihine Göre' }),
      matris('Kontrol', 'Kalem', [
        { ad: 'Ceza / Gecikme Faizi', deger: a => topla(rs(() => true, a), r => r.ceza), ac: a => penListe('Ceza / Gecikme Faizi', `${ayAd(a)} ${yil}`, rs(r => r.ceza > 0, a)) },
        { ad: 'Toplam Mahsup', deger: a => topla(rs(() => true, a), r => r.mahsup), ac: a => penListe('Toplam Mahsup', `${ayAd(a)} ${yil}`, rs(r => r.mahsup > 0, a)) },
        { ad: 'Kalan Net Borç', deger: a => topla(rs(() => true, a), r => r.kalan), ac: a => penListe('Kalan Net Borç', `${ayAd(a)} ${yil}`, rs(r => r.kalan != null && r.kalan !== 0, a)) },
        { ad: 'Gecikmiş Borç', deger: a => topla(rs(r => r.durum === 'Gecikmiş', a), r => r.kalan), ac: a => penListe('Gecikmiş Borç', `${ayAd(a)} ${yil}`, rs(r => r.durum === 'Gecikmiş', a)) },
        { ad: 'Veri Bekleyen Satır (Adet)', adet: true, deger: a => rs(r => r.durum === 'Veri Bekleniyor', a).length, ac: a => penListe('Veri Bekleyen Satırlar', `${ayAd(a)} ${yil}`, rs(r => r.durum === 'Veri Bekleniyor', a)) },
        { ad: 'Kontrol Edilecek Satır (Adet)', adet: true, deger: a => rs(r => r.durum === 'Kontrol Edilecek', a).length, ac: a => penListe('Kontrol Edilecek Satırlar', `${ayAd(a)} ${yil}`, rs(r => r.durum === 'Kontrol Edilecek', a)) }
      ], { dip: false, say: 'Rapor Ayına Göre' })
    ];
    $('#vrP-ozet').innerHTML = ozetPano(l, odTum, html);
  }
  function cizAylik() {
    const od = odemeler(), nakit = od.filter(x => x.o.tur !== 'Mahsup'), ayAd = ay => ay ? AYLAR[ay - 1] : 'Yıllık';
    // SATIRLAR görünümü: Şirket · Vergi Türü · Kaynak (nereden ödendi) · Kullanıcı (ödemeyi kim girdi). Kaynak ve Kullanıcı görünümünde mahsup da sayılır.
    const G = { sirket: ['Şirket', x => x.r.sirket, nakit, SIRKET.filter(s => uy('sirket', s))], tur: ['Vergi Türü', x => x.r.yuk, nakit, null], kaynak: ['Kaynak', x => (KAYNAK.find(k => k[0] === x.o.tur) || [0, x.o.tur])[1], od, KAYNAK.map(k => k[1])], kullanici: ['Kullanıcı', x => x.o.giren || '—', od, null] }[aylikSatir];
    const adlar = G[3] || [...new Set(G[2].map(G[1]))].sort((a, b) => (YUKM[a] ? YUKM[a].sira : 99) - (YUKM[b] ? YUKM[b].sira : 99) || a.localeCompare(b, TR));
    const dgm = `<span class="vr-yil">${[['sirket', 'Şirket'], ['tur', 'Vergi Türü'], ['kaynak', 'Kaynak'], ['kullanici', 'Kullanıcı']].map(g => `<button type="button" data-asatir="${g[0]}" class="${g[0] === aylikSatir ? 'aktif' : ''}">${g[1]}</button>`).join('')}</span>`;
    const seriOf = x => seriAd(x.r.tip === 'yap' ? 'Diğer' : x.r.yuk), tikla = (l, baslik) => { const v = topla(l, x => x.o.tutar); return v ? `<a class="vr-git" data-ac="${ac(() => penOdeme(baslik, String(yil), l))}" title="Tıklayınca hareketler">${tl0(v)}</a>` : tire; };
    const kolST = [{ k: 'sirket', ad: 'Şirket', v: s => s, s: 'ad' }].concat(SERI_AD.map(a => ({ k: a, ad: a, v: s => topla(nakit.filter(x => x.r.sirket === s && seriOf(x) === a), x => x.o.tutar), h: s => tikla(nakit.filter(x => x.r.sirket === s && seriOf(x) === a), `${s} · ${a}`) })), [{ k: 'top', ad: 'Toplam', v: s => topla(nakit.filter(x => x.r.sirket === s), x => x.o.tutar), h: s => `<b>${tikla(nakit.filter(x => x.r.sirket === s), s)}</b>` }]);
    const dipST = { sirket: 'Toplam', top: tl(yuvarla(topla(nakit, x => x.o.tutar))) }; SERI_AD.forEach(a => { dipST[a] = tl0(yuvarla(topla(nakit.filter(x => seriAd(x.r.tip === 'yap' ? 'Diğer' : x.r.yuk) === a), x => x.o.tutar))); });
    // ALT SEKMELER (eski rapordaki düzen): Aylık · Yıllık · Şirket × Tür · Kullanıcı · Nereden Ödendi · Hareketler · Ödeme Sayılmayanlar — her rakam tıklanır, hareket penceresi açılır
    const ALT = [['aylik', 'Aylık', 'fa-calendar-days'], ['yillik', 'Yıllık', 'fa-calendar'], ['sirketTur', 'Şirket × Tür', 'fa-table-cells'], ['kullanici', 'Kullanıcı', 'fa-user-pen'], ['nereden', 'Nereden Ödendi', 'fa-building-columns'], ['hareket', 'Hareketler', 'fa-list'], ['sayilmaz', 'Ödeme Sayılmayanlar', 'fa-filter-circle-xmark']];
    const serit = `<div class="vr-sekme vr-alt-sekme">${ALT.map(a => `<button type="button" data-oalt="${a[0]}" class="${a[0] === odAlt ? 'aktif' : ''}"><i class="fas ${a[2]}"></i>${a[1]}</button>`).join('')}</div>`;
    const grupla = (l, f) => { const m = new Map(); l.forEach(x => { const a = f(x); if (!m.has(a)) m.set(a, []); m.get(a).push(x); }); return m; };
    const icerik = {
      aylik: () => matris(`${G[0]} Bazında Aylık Ödenen${aylikSatir === 'sirket' || aylikSatir === 'tur' ? ' (Nakit)' : ' (Mahsup Dahil)'}`, G[0], adlar.map(s => ({ ad: s, deger: a => topla(G[2].filter(x => G[1](x) === s && x.ay === a), x => x.o.tutar), ac: a => penOdeme(`Ödenen · ${s}`, `${ayAd(a)} ${yil}`, G[2].filter(x => G[1](x) === s && (!a || x.ay === a))) })), { pay: true, say: 'Ödeme Tarihine Göre', sag: dgm }),
      yillik: () => { const tum = odemeler('yillar'), yillar = [...new Set(tum.map(x => x.o.tarih.slice(0, 4)))].sort(), turler = [...new Set(tum.map(x => x.r.yuk))].sort((a, b) => (YUKM[a] ? YUKM[a].sira : 99) - (YUKM[b] ? YUKM[b].sira : 99) || a.localeCompare(b, TR));
        const kol = [{ k: 'tur', ad: 'Vergi Türü', v: t => t, s: 'ad' }].concat(yillar.map(y => ({ k: 'y' + y, ad: y, v: t => topla(tum.filter(x => x.r.yuk === t && x.o.tarih.startsWith(y)), x => x.o.tutar), h: t => tikla(tum.filter(x => x.r.yuk === t && x.o.tarih.startsWith(y)), `${t} · ${y}`) })), [{ k: 'top', ad: 'Toplam', v: t => topla(tum.filter(x => x.r.yuk === t), x => x.o.tutar), h: t => `<b>${tikla(tum.filter(x => x.r.yuk === t), t)}</b>` }]);
        const dip = { tur: 'Toplam', top: tl(yuvarla(topla(tum, x => x.o.tutar))) }; yillar.forEach(y => { dip['y' + y] = tl0(yuvarla(topla(tum.filter(x => x.o.tarih.startsWith(y)), x => x.o.tutar))); });
        return kart('Yıllara Göre Ödenen (Mahsup Dahil)', `${yillar.length} Yıl · Ödeme Tarihine Göre`, tabloHtml('yillik', kol, turler, dip, { ex: 'Yıllık' })); },
      sirketTur: () => kart('Şirket × Vergi Türü Ödenen (Nakit)', `${yil} Toplamı`, tabloHtml('sirketTur', kolST, SIRKET.filter(s => uy('sirket', s) && nakit.some(x => x.r.sirket === s)), dipST, { ex: 'Şirket × Vergi Türü' })),
      kullanici: () => { const top = topla(od, x => x.o.tutar), g = [...grupla(od, x => x.o.giren || '—').entries()].map(([ad, l]) => ({ ad, l, v: topla(l, x => x.o.tutar) })).sort((a, b) => b.v - a.v);
        return `<div class="vr-kisiler">${g.map(u => { const tur = [...grupla(u.l, seriOf).entries()].map(([a, l]) => ({ a, l, v: topla(l, x => x.o.tutar) })).sort((a, b) => b.v - a.v), son = u.l.reduce((m, x) => x.o.tarih > m ? x.o.tarih : m, ''), sir = [...new Set(u.l.map(x => x.r.sirket))];
          return `<div class="vr-kisi"><div class="ust"><span class="av">${esc(u.ad.slice(0, 1))}</span><div><div class="ad">${esc(u.ad)}</div><div class="alt">${u.l.length} Fiş · ${esc(sir.slice(0, 3).join(', '))}${sir.length > 3 ? ' +' + (sir.length - 3) : ''} · Son ${trh(son)}</div></div><a class="vr-git top" data-ac="${ac(() => penOdeme(`Kaydeden · ${u.ad}`, String(yil), u.l))}">${tlM(u.v)}</a></div>
            <div class="cubuk">${tur.map(t => `<i style="width:${t.v / u.v * 100}%;background:${seriRenk(t.a)}" title="${esc(t.a)}: ${tlM(t.v)}"></i>`).join('')}</div><div class="pay">${yuzde(u.v, top)} Pay</div>
            <div class="turler">${tur.map(t => `<a class="vr-git" data-ac="${ac(() => penOdeme(`${u.ad} · ${t.a}`, String(yil), t.l))}"><i style="background:${seriRenk(t.a)}"></i>${esc(t.a)} <b>${kisa(t.v)}</b></a>`).join('')}</div></div>`; }).join('') || '<div class="vr-bos">Ödeme yok.</div>'}</div>`; },
      nereden: () => { const g = [...grupla(od, x => [x.o.tur, x.r.sirket, x.o.kanal || '—', x.o.karsiKod || ''].join('|')).values()].map(l => ({ l, o: l[0].o, sirket: l[0].r.sirket, v: topla(l, x => x.o.tutar) })).sort((a, b) => b.v - a.v);
        const kol = [{ k: 'kaynak', ad: 'Kaynak', v: z => z.o.tur, h: z => rozet(kaynakAd(z.o.tur)) }, { k: 'sirket', ad: 'Şirket', v: z => z.sirket, s: 'ad' }, { k: 'hesap', ad: 'Hesap / Cari', v: z => z.o.kanal || '', h: z => `<b>${esc(z.o.kanal || '—')}</b>${z.o.karsiKod ? `<small class="vr-alt">${esc(z.o.karsiKod)}</small>` : ''}`, s: 'kir' },
          { k: 'turler', ad: 'Vergi Türleri', v: z => z.l.length, h: z => [...new Set(z.l.map(x => x.r.yuk))].map(t => `<span class="vr-rz">${esc(t)}</span>`).join(' '), s: 'kir' }, { k: 'adet', ad: 'Hareket', v: z => z.l.length }, { k: 'tutar', ad: 'Tutar', v: z => z.v, h: z => `<b>${tikla(z.l, `${kaynakAd(z.o.tur)} · ${z.o.kanal || ''}`)}</b>` }];
        return kart('Nereden Ödendi', `${g.length} Kaynak · ${od.length.toLocaleString(TR)} Hareket`, tabloHtml('nereden', kol, g, { kaynak: 'Toplam', adet: od.length.toLocaleString(TR), tutar: tl(yuvarla(topla(od, x => x.o.tutar))) }, { ex: 'Nereden Ödendi' }), { tam: true }); },
      hareket: () => kart('Ödeme Hareketleri', `${od.length.toLocaleString(TR)} Hareket · Nakit ${tlM(topla(nakit, x => x.o.tutar))} · Mahsup ${tlM(topla(od.filter(x => x.o.tur === 'Mahsup'), x => x.o.tutar))}`, tabloHtml('odeme', KOL_ODEME, od, dipOdeme(od), { rid: x => x.r.rid, ex: 'Ödeme Hareketleri' }), { tam: true }),
      sayilmaz: () => { const s = odemeler(true); return kart('Ödeme Sayılmayan Hareketler', `${s.length} Hareket · ${tlM(topla(s, x => x.o.tutar))} · Ters Kayıt, 368 Virmanı, Teşvik Ve Bordro Netleştirmeleri Toplamlara Girmez`, tabloHtml('sayilmaz', KOL_ODEME, s, dipOdeme(s), { rid: x => x.r.rid, ex: 'Ödeme Sayılmayanlar' }), { tam: true }); }
    };
    $('#vrP-aylik').innerHTML = serit + (icerik[odAlt] || icerik.aylik)();
  }
  function cizDetay() {
    const l = suz(), dolu = l.filter(r => r.veri).length;
    // Uygulanabilirlik sütunu listede yok (yatay kaydırma olmasın): Durum sütunu "Kontrol Edilecek" / "Uygulanmaz"ı zaten taşır; değer inceleme penceresinde ve Ayarlar'da
    $('#vrP-detay').innerHTML = kart('Tahakkuk ve Ödeme Detayı', `${l.length.toLocaleString(TR)} Satır · ${dolu.toLocaleString(TR)} Kayıtlı`, tabloHtml('detay', KOL_DETAY.filter(c => !['uyg', 'gun', 'ay', 'sonOdeme', 'kurum', 'ceza'].includes(c.k)).map(c =>
      c.k === 'yuk' ? Object.assign({}, c, { h: r => esc(r.yuk) + (r.elle ? ' <span class="vr-rz">Ek Satır</span>' : '') + `<small class="vr-alt">${esc(r.kurum)}</small>` })
      : c.k === 'tah' ? Object.assign({}, c, { h: r => tl(r.tah) + (r.ceza ? `<small class="vr-alt">+ Ceza / Faiz ${tlM(r.ceza)}</small>` : '') }) :
      // yatay kaydırma olmasın diye bilgi silinmez, taşınır: rapor ayı vergi döneminin, son ödeme tarihi ödenen tutarın, kalan gün vadenin altında
      c.k === 'donem' ? Object.assign({}, c, { v: r => r.ay * 100 + (YUKM[r.yuk] ? YUKM[r.yuk].sira : 99), h: r => esc(r.donem) + `<small class="vr-alt">Rapor Ayı ${AYLAR[r.ay - 1] || '—'}</small>` })
      : c.k === 'nakit' ? Object.assign({}, c, { h: r => tl0(r.nakit) + (r.sonOdeme ? `<small class="vr-alt">${trh(r.sonOdeme)}</small>` : '') })
      : c.k === 'vade' ? Object.assign({}, c, { h: r => trh(r.vade) + (r.gun != null ? `<small class="vr-alt">${r.gun < 0 ? -r.gun + ' Gün Gecikti' : r.gun + ' Gün Kaldı'}</small>` : '') })
      : c.k === 'islem' ? Object.assign({}, c, { h: r => r.mahsupImkan ? `<span title="Aynı kurumdaki fazla ödemeden ${tlM(r.mahsupImkan)} mahsup edilebilir">${rozet(r.islem)}</span>` : rozet(r.islem) }) : c), l, dipDetay(l), { rid: r => r.rid, sinif: r => r.sayilir ? '' : 'pasif', ex: 'Vergi Detayı' }), { tam: true });
  }
  function cizTakvim() {
    const l = suz().filter(r => r.sayilir), yukler = YUK.filter(y => uy('yuk', y.ad) && uy('kurum', y.kurum)), buay = a => yil === BU_YIL && a === BU_AY ? 'buay' : '';
    const hucre = (y, a) => { if (!y.aylar(yil).some(x => x.ay === a)) return ''; const v = vadeHesap(yil, a, y.gun), rs = l.filter(r => r.yuk === y.ad && r.ay === a); return rs.length ? `<a class="vr-git" data-ac="${ac(() => penListe(`${y.ad} · ${AYLAR[a - 1]} ${yil}`, v ? `Kesin Vade ${trh(v)}` : 'Otomatik Vade Yok', rs))}" title="Tıklayınca şirket şirket durum">${v ? v.slice(8, 10) + '.' + v.slice(5, 7) : 'İşlem'}</a>` : (v ? v.slice(8, 10) + '.' + v.slice(5, 7) : 'İşlem'); };
    const t1 = `<table class="vr-tablo vr-matris" data-dinamik="kapali" data-ex="Vade Takvimi"><thead><tr><th>Yükümlülük</th>${AYLAR.map((a, j) => `<th class="${buay(j + 1)}">${a}</th>`).join('')}</tr></thead><tbody>${yukler.map(y => `<tr><td class="ad">${esc(y.ad)}</td>${AY12.map(a => `<td class="${buay(a)}">${hucre(y, a) || tire}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    const yakin = l.filter(r => r.uyg === 'Uygulanır' && r.vade && gunFark(r.vade) >= 0 && gunFark(r.vade) <= 30 && r.durum !== 'Kapandı' && r.durum !== 'Fazla Ödeme').sort((a, b) => a.vade.localeCompare(b.vade));
    const kolY = ['sirket', 'yuk', 'donem', 'vade', 'tah', 'kalan', 'durum'].map(k => KOL_DETAY.find(c => c.k === k)).concat([{ k: 'kg', ad: 'Kalan Gün', v: r => gunFark(r.vade), h: r => String(gunFark(r.vade)) }]);
    const esas = [{ k: 'ad', ad: 'Yükümlülük', v: y => y.ad, s: 'ad' }, { k: 'periyot', ad: 'Periyot', v: y => y.periyot }, { k: 'standart', ad: 'Standart Vade', v: y => y.standart }, { k: 'kurum', ad: 'Kurum', v: y => y.kurum }];
    $('#vrP-takvim').innerHTML = `<div>${kart(`Vade Takvimi ${yil}`, 'Hafta Sonu Ve Resmi Tatil Kaydırmalı', t1, { genis: true })}${kart('30 Gün İçinde Vadesi Gelenler', `${yakin.length} Satır · Kalan ${tlM(topla(yakin, r => r.kalan))}`, tabloHtml('yakin', kolY, yakin, { sirket: 'Toplam', tah: tl(yuvarla(topla(yakin, r => r.tah))), kalan: tl(yuvarla(topla(yakin, r => r.kalan))) }, { rid: r => r.rid, ex: 'Yaklaşan Vadeler' }))}${kart('Genel Esaslar', 'Standart Süreler', tabloHtml(null, esas, YUK, null, { ex: 'Genel Esaslar' }))}</div>`;
  }
  function cizGecmis() {
    const l = gecmisSuz();
    const kol = [KOL_DETAY[0], KOL_DETAY[2], { k: 'yuk', ad: 'Yükümlülük Türü', v: r => r.yuk }, KOL_DETAY[4], KOL_DETAY[6], { k: 'tah', ad: 'Devreden Anapara', v: r => r.tah ?? -1, h: r => tl(r.tah) }, { k: 'ceza', ad: 'Ceza / Gecikme Zammı', v: r => r.ceza ?? -1, h: r => tl(r.ceza) }]
      .concat(['nakit', 'mahsup', 'kalan', 'durum', 'fis', 'giren'].map(k => KOL_DETAY.find(c => c.k === k)));
    $('#vrP-gecmis').innerHTML = kart('Geçmiş Dönem Vergi ve SGK Borçları', `${l.length} Kayıt · Cari Dönem Toplamlarına Dahil Değildir`, tabloHtml('gecmis', kol, l, Object.assign(dipDetay(l), { sirket: 'Geçmiş Dönem Toplamı' }), { rid: r => r.rid, ex: 'Geçmiş Dönem Borçları' }),
      { tam: true, sag: '<button type="button" class="vr-dgm" data-is="ekle-gecmis"><i class="fas fa-plus"></i>Borç Ekle</button>' });
  }
  /** YAPILANDIRMALAR: üstte yapılandırma listesi (tıklanınca seçilir), altta seçili yapılandırmanın taksit planı (satıra tıklayınca inceleme / ödeme) */
  function cizYap() {
    const l = yapSuz(), ozet = p => { const t = YAP.filter(r => r.k.yapId === p.id), acikT = t.filter(r => r.kalan > 0); return { t, odenen: yuvarla(topla(t, r => r.nakit + r.mahsup)), kalan: yuvarla(topla(t, r => r.kalan)), borc: yuvarla(topla(t, r => (r.tah || 0) + (r.ceza || 0))), geciken: t.filter(r => r.durum === 'Gecikmiş').length, sonraki: acikT.reduce((m, r) => !m || r.vade < m ? r.vade : m, ''), odenenT: t.filter(r => r.kalan <= 0).length }; };
    const O = new Map(l.map(p => [p.id, ozet(p)])); if (!l.some(p => p.id === yapSecili)) yapSecili = l.length ? l[0].id : 0;
    const kol = [{ k: 'sirket', ad: 'Şirket', v: p => p.sirket, s: 'ad' }, { k: 'kurum', ad: 'Kurum', v: p => p.kurum }, { k: 'ad', ad: 'Yapılandırma', v: p => p.ad, s: 'ad' }, { k: 'dosya', ad: 'Dosya / Karar No', v: p => p.dosyaNo || '—', h: p => { const b = p.belgeler || [], on = b.filter(x => x.onaylayan).length; return `<a class="vr-git" data-ac="${ac(() => penBelge(p.id))}" title="Tıklayınca belge incelemesi: yapılandırma belgesi, kim yükledi, kim onayladı">${esc(p.dosyaNo || 'Belgeler')}</a><small class="vr-alt">${b.length ? `${b.length} Belge · ${on === b.length ? 'Onaylı' : (b.length - on) + ' Onay Bekliyor'}` : 'Belge Yok'}</small>`; } }, { k: 'tarih', ad: 'Yapılandırma Tarihi', v: p => p.tarih || '', h: p => trh(p.tarih) },
      { k: 'toplam', ad: 'Yapılandırılan Borç', v: p => p.toplam, h: p => tl(p.toplam) }, { k: 'borc', ad: 'Güncel Borç', v: p => O.get(p.id).borc, h: p => tl(O.get(p.id).borc) }, { k: 'taksit', ad: 'Ödenen / Toplam Taksit', v: p => O.get(p.id).odenenT, h: p => `${O.get(p.id).odenenT}${NB}/${NB}${O.get(p.id).t.length}` },
      { k: 'odenen', ad: 'Ödenen', v: p => O.get(p.id).odenen, h: p => tl0(O.get(p.id).odenen) }, { k: 'kalan', ad: 'Kalan Borç', v: p => O.get(p.id).kalan, h: p => `<b>${tl(O.get(p.id).kalan)}</b>` }, { k: 'geciken', ad: 'Geciken Taksit', v: p => O.get(p.id).geciken, h: p => O.get(p.id).geciken ? `<span class="eksi"><b>${O.get(p.id).geciken}</b></span>` : tire },
      { k: 'ihlal', ad: 'Tecil Durumu', v: p => VR.ihlal ? VR.ihlal(p).sira : 0, h: p => VR.ihlal ? VR.ihlal(p).html : tire }, { k: 'sonraki', ad: 'Sıradaki Vade', v: p => O.get(p.id).sonraki, h: p => O.get(p.id).sonraki ? trh(O.get(p.id).sonraki) : tire }, { k: 'hesap', ad: 'Muhasebe Hesabı', v: p => (p.hesaplar || []).join(' '), h: p => hesapHucre(p.hesaplar || []) }, { k: 'giren', ad: 'Kaydı Giren', v: p => p.giren, h: p => kisi(p.giren, p.girisZamani) }];
    const dip = { sirket: 'Toplam', toplam: tl(yuvarla(topla(l, p => p.toplam))), borc: tl(yuvarla(topla(l, p => O.get(p.id).borc))), odenen: tl(yuvarla(topla(l, p => O.get(p.id).odenen))), kalan: tl(yuvarla(topla(l, p => O.get(p.id).kalan))), geciken: String(topla(l, p => O.get(p.id).geciken) || '—') };
    const p = l.find(x => x.id === yapSecili), t = p ? O.get(p.id).t.slice().sort((a, b) => a.k.taksitNo - b.k.taksitNo) : [];
    const kolT = [{ k: 'no', ad: 'Taksit', v: r => r.k.taksitNo, h: r => esc(r.donem) }].concat(['vade', 'tah', 'ceza', 'nakit', 'mahsup', 'kalan', 'sonOdeme', 'durum', 'gun', 'fis'].map(k => Object.assign({}, KOL_DETAY.find(c => c.k === k), k === 'tah' ? { ad: 'Taksit Tutarı' } : {})));
    // Nakit Akış sütunu: taksit Nakit Akış Planlama'ya gönderildiyse oradaki durumu (Onay Bekliyor → Planlı Ödemeler'de onaylanınca Planlandı → Ödendi)
    const nakitAd = r => NAKIT['VRG-' + String(r.k.yapId).padStart(3, '0') + '|' + String(r.k.taksitNo).padStart(3, '0')] || '';
    kolT.splice(kolT.length - 1, 0, { k: 'nakitAkis', ad: 'Nakit Akış', v: r => nakitAd(r), h: r => nakitAd(r) ? `<span class="vr-rz ${nakitAd(r) === 'Ödendi' ? 'kapandi' : nakitAd(r) === 'Onay Bekliyor' ? 'acik' : 'kismi'}">${esc(nakitAd(r))}</span>` : tire });
    // SEÇİM (1 Ara 2026, kullanıcı: "seçim yapabilmeliyim, öyle nakite gönderebilmeliyim; kutucuk koy, tümü de kolaylıkla seçilsin, seçtiğimi toplasın"): açık taksitlerde kutu, başlıkta Tümü; seçililerin toplamı dipte ve düğmede
    const acikT = t.filter(r => r.kalan > 0); [...yapSec].forEach(id => { if (!t.some(r => r.k.id === id)) yapSec.delete(id); });
    const secT = t.filter(r => yapSec.has(r.k.id)), gonderilen = t.filter(r => r.k.nakitAkis), secGonderilen = secT.filter(r => r.k.nakitAkis);
    kolT.unshift({ k: 'sec', ad: 'Seç', adHtml: `<label style="display:inline-flex;gap:5px;align-items:center;margin:0;cursor:pointer" title="Bütün taksitleri seç / bırak"><input type="checkbox" data-tsec-tum${t.length && secT.length === t.length ? ' checked' : ''}>Tümü</label>`, v: r => yapSec.has(r.k.id) ? 0 : 1, h: r => `<input type="checkbox" data-tsec="${r.k.id}"${yapSec.has(r.k.id) ? ' checked' : ''} title="Seç">` });
    const nakitDgm = (secT.length ? `<span class="vr-rz acik" style="font-size:.78rem">Seçili ${secT.length} Taksit · ${tlM(topla(secT, r => r.kalan))}</span>` : '')
      + `<button type="button" class="vr-dgm${secT.length ? ' acik' : ''}" data-is="yap-nakit" data-aktar="1" title="Seçili taksitleri Nakit Akış Planlama › Planlı Ödemeler'e gönderir; orada onaylanınca rapora geçer"><i class="fas fa-paper-plane"></i>Seçilenleri Nakit Akışa Gönder</button>`
      + (gonderilen.length ? `<a class="vr-dgm" href="/Rapor79" target="_blank" rel="noopener" title="${gonderilen.length} taksit gönderildi${p.nakitSirket ? ' · ödeyen ' + esc(p.nakitSirket) : ''} · Nakit Akış Planlama › Yeni Ödeme Kaydı › Planlı Ödemeler'de onaylayın"><i class="fas fa-arrow-up-right-from-square"></i>Planlı Ödemeler'de Aç</a><button type="button" class="vr-dgm" data-is="yap-nakit" data-aktar="0" title="Seçili gönderilmiş taksitleri (seçim yoksa hepsini) Nakit Akış'tan geri alır"><i class="fas fa-rotate-left"></i>${secGonderilen.length ? 'Seçilenleri Geri Al' : 'Gönderilenleri Geri Al'}</button>` : '');
    const dipT = Object.assign(dipDetay(t), { sirket: undefined, no: 'Toplam' });
    const secDip = secT.length ? `<tr class="vr-secili"><td></td><td>Seçili · ${secT.length} Taksit</td><td></td><td>${tl(yuvarla(topla(secT, r => r.tah)))}</td><td>${tl(yuvarla(topla(secT, r => r.ceza)))}</td><td>${tl0(yuvarla(topla(secT, r => r.nakit)))}</td><td>${tl0(yuvarla(topla(secT, r => r.mahsup)))}</td><td>${tl(yuvarla(topla(secT, r => r.kalan)))}</td><td colspan="${kolT.length - 8}"></td></tr>` : '';
    $('#vrP-yap').innerHTML = kart('Vergi ve SGK Yapılandırmaları', `${l.length} Yapılandırma · Kalan ${tlM(topla(l, x => O.get(x.id).kalan))}`, tabloHtml('yap', kol, l, dip, { rid: x => 'yap' + x.id, sinif: x => x.id === yapSecili ? 'toplam' : '', ex: 'Yapılandırmalar' }), { sag: '<button type="button" class="vr-dgm" data-is="ekle-yap"><i class="fas fa-plus"></i>Yapılandırma Ekle</button>' })
      + (p ? kart(`Taksit Planı · ${p.sirket} · ${p.ad}`, `${t.length} Taksit · ${p.periyotAy} Ayda Bir${p.dosyaNo ? ' · Dosya ' + p.dosyaNo : ''}${p.aciklama ? ' · ' + p.aciklama : ''}`, tabloHtml('yapT', kolT, t, dipT, { rid: r => r.rid, sinif: r => yapSec.has(r.k.id) ? 'secili' : '', ex: 'Taksit Planı' }).replace('</tfoot>', secDip + '</tfoot>'),
        { sag: `${nakitDgm}<button type="button" class="vr-dgm" data-is="belge-ac"><i class="fas fa-file-pdf"></i>Belgeler</button><button type="button" class="vr-dgm" data-is="duzelt-yap"><i class="fas fa-pen"></i>Bilgileri Düzelt</button><button type="button" class="vr-dgm" data-is="sil-yap" style="color:#b91c1c;border-color:#fecaca"><i class="fas fa-trash"></i>Yapılandırmayı Sil</button>` }) : '');
  }
  /** BELGE İNCELEMESİ (dosya no'ya tıklayınca): solda yapılandırma bilgileri + belgeler (kim yükledi, kim onayladı) + yükleme, sağda seçili belgenin görüntüsü (PDF / resim) */
  let belgeSecili = 0;
  function penBelge(id, sec) {
    const p = V.yapilandirmalar.find(x => x.id === id); if (!p) return; acik = null; const bl = p.belgeler || [];
    if (sec) belgeSecili = sec; if (!bl.some(b => b.id === belgeSecili)) belgeSecili = bl.length ? bl[0].id : 0;
    const t = YAP.filter(r => r.k.yapId === p.id), kv = (a, v, tam) => `<div class="${tam ? 'tam' : ''}"><span class="k">${a}</span><span class="v">${v || '—'}</span></div>`;
    const bilgi = kart('Yapılandırma Bilgileri', p.kurum, `<div class="vr-kv">${kv('Şirket', esc(p.sirket))}${kv('Dosya / Karar No', esc(p.dosyaNo))}${kv('Yapılandırma Tarihi', trh(p.tarih))}${kv('Taksit', `${p.taksitSayisi} · ${p.periyotAy} Ayda Bir`)}
      ${kv('Yapılandırılan Borç', tlM(p.toplam))}${kv('Güncel Borç (Faiz Dahil)', tlM(topla(t, r => (r.tah || 0) + (r.ceza || 0))))}${kv('Ödenen', tlM(topla(t, r => r.nakit + r.mahsup)))}${kv('Kalan Borç', tlM(topla(t, r => r.kalan)))}
      ${kv('Kaydı Giren', `${esc(p.giren)} · ${zmn(p.girisZamani)}`)}${kv('Nakit Akış', p.nakitAkisaAktar ? `Gönderildi · ${esc(p.aktaranKisi || '')} · ${zmn(p.aktarimZamani)}` : 'Gönderilmedi')}${kv('Muhasebe Hesapları', (p.hesaplar || []).map(esc).join(' · '))}${kv('Açıklama', esc(p.aciklama), true)}</div>`);
    const kol = [{ k: 'ad', ad: 'Belge', v: b => b.ad, h: b => `<a class="vr-git" data-ac="${ac(() => penBelge(p.id, b.id))}">${esc(b.ad)}</a><small class="vr-alt">${esc(b.tur)} · ${Math.max(1, Math.round(b.boyut / 1024)).toLocaleString(TR)} KB</small>`, s: 'kir' },
      { k: 'yuk', ad: 'Yükleyen', v: b => b.yukleyen, h: b => kisi(b.yukleyen, b.yuklemeZamani) }, { k: 'onay', ad: 'Onaylayan', v: b => b.onaylayan || '', h: b => b.onaylayan ? kisi(b.onaylayan, b.onayZamani) : '<span class="vr-rz acik">Onay Bekliyor</span>' },
      { k: 'is', ad: '', v: () => '', h: b => `${b.onaylayan ? `<button type="button" class="vr-dgm" data-is="bel-islem" data-i="onayKaldir" data-o="${b.id}">Onayı Kaldır</button>` : `<button type="button" class="vr-dgm ana" data-is="bel-islem" data-i="onay" data-o="${b.id}"><i class="fas fa-check"></i>Onayla</button>`} <button type="button" class="vr-sil" data-is="bel-islem" data-i="sil" data-o="${b.id}" title="Belgeyi sil"><i class="fas fa-xmark"></i></button>` }];
    const liste = kart('Belgeler', bl.length ? `${bl.length} Belge · ${bl.filter(b => b.onaylayan).length} Onaylı` : 'Belge Yüklenmedi', tabloHtml(null, kol, bl, null, { sinif: b => b.id === belgeSecili ? 'toplam' : '' })
      + `<div class="vr-form-alt" style="padding-top:10px" data-yapbelge="${p.id}"><select class="vr-gir" id="vdTur" style="width:auto"><option>Tecil / Yapılandırma Ödeme Planı</option><option>Başvuru Dilekçesi</option><option>Tahakkuk Fişi</option><option>Ödeme Dekontu</option><option>Diğer</option></select><input type="file" id="vdDosya" accept=".pdf,.png,.jpg,.jpeg" class="vr-gir" style="width:auto;flex:1"><button type="button" class="vr-dgm ana" data-is="bel-yukle"><i class="fas fa-upload"></i>Yükle</button></div>`);
    const b = bl.find(x => x.id === belgeSecili), gor = b ? kart(b.ad, `${b.tur} · Yükleyen ${b.yukleyen} · ${b.onaylayan ? 'Onaylayan ' + b.onaylayan : 'Onay Bekliyor'}`, /\.pdf$/i.test(b.ad) ? `<iframe src="/VergiRaporu/Belge?id=${b.id}" title="${esc(b.ad)}" style="width:100%;height:72vh;border:0;display:block"></iframe>` : `<img src="/VergiRaporu/Belge?id=${b.id}" alt="${esc(b.ad)}" style="max-width:100%;display:block;margin:0 auto">`, { sag: `<a class="vr-dgm" href="/VergiRaporu/Belge?id=${b.id}" target="_blank" rel="noopener"><i class="fas fa-arrow-up-right-from-square"></i>Yeni Sekmede Aç</a>` })
      : kart('Belge Görüntüsü', '', '<div class="vr-bos">Görüntülenecek belge yok; soldan yükleyin.</div>');
    penAc(`Belge İncelemesi · ${esc(p.ad)}`, `${p.sirket} · Dosya ${p.dosyaNo || '—'}`, `<div class="vr-iki" style="grid-template-columns:1fr 1.25fr"><div>${bilgi}${liste}</div><div>${gor}</div></div>`);
  }
  /** hesap seçici: ortak süzgeç bileşeninin onay kutulu açılır listesi (arama + çoklu seçim) */
  function hesapSec(dugme, secili, uygula) { window.SuzgecCubuk.popAc(dugme, hesapListe().map(h => ({ v: h.kod, ad: h.kod + ' ' + h.ad })), secili, uygula, { bosAd: 'Hesap Seçin' }); }
  let yapHesap = [];   // yapılandırma formunda seçili hesaplar
  function penYap(p) {
    acik = null; yapHesap = p ? (p.hesaplar || []).slice() : YAP_HESAP.slice(); const sv = F().sirket[0] || SIRKET[0];
    const salt = (ad, v) => `<label>${ad}<span class="salt">${v}</span></label>`;
    penAc(p ? 'Yapılandırma Bilgilerini Düzelt' : 'Yapılandırma Ekle', p ? `${p.sirket} · ${p.ad}` : 'Taksitler Eşit Tutarda Üretilir; Tutar Ve Vade Sonradan Taksit Bazında Düzeltilebilir', `<div class="vr-kart"><div class="vr-form" data-yap="${p ? p.id : 0}">
      ${p ? salt('Şirket', esc(p.sirket)) + salt('Kurum', esc(p.kurum)) : `<label>Şirket<select id="vySirket">${SIRKET.map(s => `<option${s === sv ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label><label>Kurum<select id="vyKurum">${KURUMLAR.map(c => `<option${c === 'SGK' ? ' selected' : ''}>${c}</option>`).join('')}</select></label>`}
      <label>Yapılandırma Adı<input id="vyAd" maxlength="80" value="${esc(p ? p.ad : 'SGK Yapılandırması')}"></label><label>Dosya / Karar No<input id="vyDosya" maxlength="60" value="${esc(p ? p.dosyaNo : '')}"></label>
      <label>Yapılandırma Tarihi<input type="date" id="vyTarih" value="${esc(p ? p.tarih : '')}"></label>
      ${p ? salt('Yapılandırılan Borç', tlM(p.toplam)) + salt('Taksit', `${p.taksitSayisi} · ${p.periyotAy} Ayda Bir`) + salt('İlk Taksit Vadesi', trh(p.ilkTaksit))
        : `<label>Yapılandırılan Toplam Borç (₺)<input class="vr-gir sayi" id="vyToplam" inputmode="decimal" placeholder="0,00"></label><label>Taksit Sayısı<input class="vr-gir sayi" id="vyTaksit" inputmode="numeric" placeholder="18"></label>
           <label>Taksit Aralığı<select id="vyPeriyot"><option value="1">Her Ay</option><option value="2">2 Ayda Bir</option><option value="3">3 Ayda Bir</option></select></label><label>İlk Taksit Vadesi<input type="date" id="vyIlk"></label>`}
      <label class="genis">Muhasebe Hesapları<button type="button" class="vr-gir" id="vyHesap" data-is="yap-hesap" style="text-align:left"></button></label><label class="${p ? 'tam' : 'genis'}">Açıklama<input id="vyAcik" maxlength="400" value="${esc(p ? p.aciklama : '')}"></label></div>
      <div class="vr-form-alt"><button type="button" class="vr-dgm ana" data-is="kaydet-yap"><i class="fas fa-floppy-disk"></i>Kaydet</button><button type="button" class="vr-dgm" data-is="pen-kapat">Vazgeç</button><span class="sonuc" id="vyOzet"></span></div></div>`);
    $('#vyHesap').textContent = yapHesap.length ? yapHesap.map(hesapTam).join(' · ') : 'Hesap Seçin';
  }
  function cizGunluk() {
    const l = V.gunluk.filter(o => (!o.sirket || uy('sirket', o.sirket)) && (!o.yukumluluk || uy('yuk', o.yukumluluk)) && araUy(o.kisi, o.islem, o.sirket, o.yukumluluk, o.donem, o.detay));
    const kol = [{ k: 'zaman', ad: 'Zaman', v: o => o.zaman, h: o => zmn(o.zaman) }, { k: 'kisi', ad: 'Kişi', v: o => o.kisi, s: 'ad' }, { k: 'islem', ad: 'İşlem', v: o => o.islem, h: o => `<span class="vr-rz">${esc(o.islem)}</span>` },
      { k: 'sirket', ad: 'Şirket', v: o => o.sirket || '—' }, { k: 'yuk', ad: 'Yükümlülük', v: o => o.yukumluluk || '—' }, { k: 'donem', ad: 'Vergi Dönemi', v: o => o.donem || '—' }, { k: 'detay', ad: 'Ayrıntı', v: o => o.detay, s: 'kir' }];
    $('#vrP-gunluk').innerHTML = kart('İşlem Günlüğü', `${l.length.toLocaleString(TR)} İşlem`, tabloHtml('gunluk', kol, l, null, { rid: o => KR.has(o.kayitId) ? 'k' + o.kayitId : '', ex: 'İşlem Günlüğü' }), { tam: true });
  }

  // ---------- KDV Durumu (1 Ara 2026, kullanıcı KDV Durum Raporu ekranını gösterdi: "bu tarz bilgiler de eklenebilir, ödeme mi yapılacak mahsup mu") ----------
  //   Şirket şirket 190 Devreden · 191 İndirilecek · 391 Hesaplanan → KDV Durumu = 391 − 191 − 190 (artı: ödenecek, eksi: sonraki döneme devreden). Tutarlar ekrandan girilir;
  //   Kaydet, seçili rapor ayının KDV 1 satırına hesaplama dökümü olarak yazar (Hesaplama sekmesiyle aynı kayıt). 190 eksi girilebilir (kullanıcının raporundaki bakiye işaretiyle aynı sonuç).
  let kdvAy = BU_AY; const KD = {};   // taslak: şirket → { 190, 191, 391 } (kaydedilmemiş giriş metinleri)
  const KDV_KOD = ['190', '191', '391'];
  const kdvBic = v => Math.abs(v) < 0.005 ? tire : v > 0 ? `<span class="eksi">↑${NB}${n2(v)}${NB}₺</span>` : `<span class="arti">↓${NB}${n2(-v)}${NB}₺</span>`;
  const kdvSatir = (s, ay) => ROWS.find(r => !r.elle && r.sirket === s && r.ay === ay && r.yuk === 'KDV 1');
  const kdvKayitli = (r, kod) => { const h = r && r.k && r.k.hesap; if (!h) return null; const l = h.kalemler.filter(x => x.hesap === kod); return l.length ? yuvarla(topla(l, x => x.tutar)) : null; };
  const kdvMetin = (s, r, kod) => KD[s] && KD[s][kod] !== undefined ? KD[s][kod] : sayiYaz(kdvKayitli(r, kod));
  function kdvYaz() {
    const top = { 190: 0, 191: 0, 391: 0 }; let net = 0, var_ = false;
    $$('#vrP-kdv tr[data-kds]').forEach(tr => { const v = {}; KDV_KOD.forEach(k => { v[k] = sayiOku($(`[data-kd="${k}"]`, tr).value); });
      const dolu = KDV_KOD.some(k => v[k] != null && !Number.isNaN(v[k])), n = yuvarla((v[391] || 0) - (v[191] || 0) - (v[190] || 0));
      $('.vr-kd-net', tr).innerHTML = !dolu ? tire : Math.abs(n) < 0.005 ? tl(0) : n > 0 ? `<b>${kdvBic(n)} (Ödenecek)</b>` : `<b>${kdvBic(n)} (Devreden)</b>`;
      if (dolu) { var_ = true; KDV_KOD.forEach(k => { top[k] += v[k] || 0; }); net += n; } });
    const dip = $('#vrP-kdv tr[data-kd-dip]'); if (!dip) return;
    KDV_KOD.forEach(k => { $(`[data-kdt="${k}"]`, dip).innerHTML = var_ ? tl(yuvarla(top[k])) : tire; });
    $('[data-kdt="net"]', dip).innerHTML = !var_ ? tire : `${kdvBic(yuvarla(net))} ${net > 0 ? '(Net Ödenecek)' : net < 0 ? '(Net Devreden)' : ''}`;
  }
  function cizKdv() {
    const sirketler = SIRKET.filter(s => uy('sirket', s) && araUy(s)), gir = (s, r, k) => `<input class="vr-gir sayi" data-kd="${k}" value="${esc(kdvMetin(s, r, k))}" inputmode="decimal" placeholder="—">`;
    const govde = sirketler.map(s => { const r = kdvSatir(s, kdvAy); return `<tr data-kds="${esc(s)}"><td class="ad">${esc(s)}</td>${KDV_KOD.map(k => `<td>${gir(s, r, k)}</td>`).join('')}<td class="vr-kd-net"></td><td>${r ? islemHucre(r) : tire}</td><td>${r ? trh(r.vade) : '—'}</td><td>${r ? tl(r.tah) : tire}</td><td>${r ? tl0(r.nakit + r.mahsup) : tire}</td><td>${r && r.kalan != null ? `<b>${tl(r.kalan)}</b>` : tire}</td><td>${r ? rozet(r.durum) : tire}</td><td>${r ? `<a class="vr-git" data-ac="${ac(() => penDetay(r.rid))}">İncele</a>` : ''}</td></tr>`; }).join('');
    const r0 = sirketler.length ? kdvSatir(sirketler[0], kdvAy) : null;
    const tablo = `<table class="vr-tablo" data-dinamik="kapali"><thead><tr><th>Şirket</th><th>190 Devreden KDV</th><th>191 İndirilecek KDV</th><th>391 Hesaplanan KDV</th><th>KDV Durumu</th><th>Yapılacak İşlem</th><th>Kesin Vade</th><th>Tahakkuk</th><th>Ödenen</th><th>Kalan Borç</th><th>Durum</th><th></th></tr></thead><tbody>${govde || '<tr><td colspan="12" class="vr-bos">Şirket yok.</td></tr>'}</tbody>
      <tfoot><tr data-kd-dip><td>Genel Toplam</td><td data-kdt="190"></td><td data-kdt="191"></td><td data-kdt="391"></td><td data-kdt="net"></td><td></td><td></td><td>${tl(yuvarla(topla(sirketler, s => (kdvSatir(s, kdvAy) || {}).tah)))}</td><td>${tl(yuvarla(topla(sirketler, s => { const r = kdvSatir(s, kdvAy); return r ? r.nakit + r.mahsup : 0; })))}</td><td>${tl(yuvarla(topla(sirketler, s => (kdvSatir(s, kdvAy) || {}).kalan)))}</td><td></td><td></td></tr></tfoot></table>`;
    const aylar = `<span class="vr-yil">${AY12.map(a => `<button type="button" data-kday="${a}" class="${a === kdvAy ? 'aktif' : ''}">${AYLAR[a - 1]}</button>`).join('')}</span><button type="button" class="vr-dgm acik" data-is="kdv-kaydet"><i class="fas fa-floppy-disk"></i>Kaydet</button>`;
    $('#vrP-kdv').innerHTML = kart('Grup Şirketleri KDV Durumu', `Rapor Ayı ${AYLAR[kdvAy - 1]} ${yil}${r0 ? ' · Vergi Dönemi ' + r0.donem : ''} · KDV Durumu = 391 − 191 − 190`, tablo, { sag: aylar })
      + matris(`KDV Durumu ${yil}`, 'Şirket', sirketler.map(s => ({ ad: s, deger: a => { const r = kdvSatir(s, a), h = r && r.k && r.k.hesap; return h ? h.sonuc : 0; }, ac: a => { if (a) { kdvAy = a; ciz(); window.scrollTo({ top: 0, behavior: 'smooth' }); } } })), { kdv: true, paysiz: true, say: '↑ Ödenecek · ↓ Devreden · Rapor Ayına Göre', ex: 'KDV Durumu' });
    kdvYaz();
  }
  async function kdvKaydet() {
    const isler = [];
    for (const tr of $$('#vrP-kdv tr[data-kds]')) {
      const s = tr.dataset.kds; if (!KD[s]) continue; const r = kdvSatir(s, kdvAy); if (!r) continue;
      const v = {}; KDV_KOD.forEach(k => { v[k] = sayiOku($(`[data-kd="${k}"]`, tr).value); });
      if (KDV_KOD.some(k => Number.isNaN(v[k]))) { mesaj('warning', `${s}: sayı olarak okunamayan bir alan var.`); return; }
      if (KDV_KOD.every(k => v[k] == null)) continue;
      const k0 = r.k, diger = k0 && k0.hesap ? k0.hesap.kalemler.filter(x => !KDV_KOD.includes(x.hesap)).map(x => ({ ad: x.ad, isaret: x.isaret, matrah: x.matrah, oran: x.oran, tutar: x.tutar, hesap: x.hesap || '' })) : [];
      isler.push(Object.assign(slotGovde(r), { hesapKaydet: true, ceza: k0 ? k0.ceza : null, fisNo: k0 ? k0.fisNo : '', aciklama: k0 ? k0.aciklama : '',
        hesap: { sablon: 'KDV 1', not: k0 && k0.hesap ? k0.hesap.not : '', kalemler: [{ ad: '391 Hesaplanan KDV', isaret: 1, tutar: v[391] || 0, hesap: '391' }, { ad: '191 İndirilecek KDV', isaret: -1, tutar: v[191] || 0, hesap: '191' }, { ad: '190 Devreden KDV', isaret: -1, tutar: v[190] || 0, hesap: '190' }].concat(diger) } }));
    }
    if (!isler.length) { mesaj('info', 'Değişen satır yok.'); return; }
    let tamam = 0; for (const g of isler) { if (await gonder('Kaydet', g)) { tamam++; delete KD[g.sirket]; } else break; }
    if (tamam === isler.length) { ciz(); mesaj('success', `${tamam} şirketin KDV durumu kaydedildi.`); }
  }

  // ---------- VERGİ PLANLAMA (1 Ara 2026, kullanıcı: "bir sekme olsa — nasıl indirimler yapılabilir, ne kadar fatura alırsam sıfırlanır") ----------
  //   Üç hesap örneği; hepsi rapordaki kayıtlardan, aritmetik: (1) KDV'yi sıfırlamak için gereken ek indirilecek KDV ve karşılığı alış faturası (KDV hariç) + "şu kadar alış yaparsam" denemesi,
  //   (2) mahsup imkânı: fazla ödeme ve (iade alınırsa) devreden KDV ile açık vergi / SGK borcunun ne kadarı kapanır, (3) geçici / kurumlar vergisinde ek giderin vergiye etkisi (oran değiştirilebilir).
  //   Mevzuat yorumu değildir; hangi belgenin indirilebildiği / iadenin alınıp alınamayacağı mali müşavirle doğrulanır.
  const PL = { oran: 20, ek: {}, kvOran: 25 };
  function planYaz() {
    let top = 0;
    $$('#vrP-plan tr[data-pls]').forEach(tr => { const od = +tr.dataset.od, g = sayiOku($('input', tr).value), ek = g && !Number.isNaN(g) ? g * PL.oran / 100 : 0, son = yuvarla(od - ek); top += son > 0 ? son : 0;
      $('.vr-pl-son', tr).innerHTML = !ek ? tire : son > 0.004 ? `<b>${kdvBic(son)} (Ödenecek)</b>` : son < -0.004 ? `<b>${kdvBic(son)} (Devreden)</b>` : '<b class="arti">Sıfırlandı</b>'; });
    const d = $('#vrPlDip'); if (d) d.innerHTML = tl(yuvarla(top));
  }
  function cizPlan() {
    const sirketler = SIRKET.filter(s => uy('sirket', s) && araUy(s)), aylar = `<span class="vr-yil">${AY12.map(a => `<button type="button" data-kday="${a}" class="${a === kdvAy ? 'aktif' : ''}">${AYLAR[a - 1]}</button>`).join('')}</span>`;
    // (1) KDV sıfırlama
    const kd = sirketler.map(s => { const r = kdvSatir(s, kdvAy), h = r && r.k && r.k.hesap; return { s, r, h, od: h && h.sonuc > 0 ? h.sonuc : 0 }; }).filter(x => x.h);
    const gerek = (x, o) => x.od > 0 ? tl(yuvarla(x.od / o * 100)) : tire, odTop = topla(kd, x => x.od);
    const t1 = `<table class="vr-tablo" data-dinamik="kapali"><thead><tr><th>Şirket</th><th>391 Hesaplanan KDV</th><th>191 İndirilecek KDV</th><th>190 Devreden KDV</th><th>KDV Durumu</th><th>Sıfırlamak İçin Gereken Ek İndirilecek KDV</th><th>Gereken Alış Faturası (KDV Hariç) · % 20</th><th>% 10</th><th>% 1</th><th>Planlanan Ek Alış (KDV Hariç)</th><th>Planla Sonuç</th></tr></thead><tbody>${kd.map(x => `<tr data-pls="${esc(x.s)}" data-od="${x.h.sonuc}"><td class="ad">${esc(x.s)}</td>${KDV_KOD.slice().reverse().map(k => `<td>${tl(kdvKayitli(x.r, k) || 0)}</td>`).join('')}<td><a class="vr-git" data-ac="${ac(() => penDetay(x.r.rid))}">${x.h.sonuc > 0 ? kdvBic(x.h.sonuc) + ' (Ödenecek)' : x.h.sonuc < 0 ? kdvBic(x.h.sonuc) + ' (Devreden)' : tl(0)}</a></td><td><b>${x.od > 0 ? tl(x.od) : tire}</b></td><td><b>${gerek(x, 20)}</b></td><td>${gerek(x, 10)}</td><td>${gerek(x, 1)}</td><td><input class="vr-gir sayi" data-pl="${esc(x.s)}" value="${esc(PL.ek[x.s] || '')}" inputmode="decimal" placeholder="—"></td><td class="vr-pl-son"></td></tr>`).join('') || '<tr><td colspan="11" class="vr-bos">Bu ay için KDV kaydı yok; KDV Durumu sekmesinden girin.</td></tr>'}</tbody>
      <tfoot><tr><td>Toplam</td><td></td><td></td><td></td><td></td><td>${tl(yuvarla(odTop))}</td><td>${tl(yuvarla(odTop / 20 * 100))}</td><td>${tl(yuvarla(odTop / 10 * 100))}</td><td>${tl(yuvarla(odTop * 100))}</td><td>Kalan Ödenecek</td><td id="vrPlDip"></td></tr></tfoot></table>`;
    const oranDgm = `<span class="vr-yil" title="Planlanan ek alışın KDV oranı">${[20, 10, 1].map(o => `<button type="button" data-ploran="${o}" class="${o === PL.oran ? 'aktif' : ''}">% ${o}</button>`).join('')}</span>`;
    // (2) mahsup imkânı (yılın bütün satırları)
    const yilRows = ROWS.filter(r => r.sayilir && uy('sirket', r.sirket));
    const mh = sirketler.map(s => { const rs = yilRows.filter(r => r.sirket === s), acikR = rs.filter(r => r.kalan > 0), fazlaR = rs.filter(r => r.kalan < 0), r = kdvSatir(s, kdvAy), dev = r && r.k && r.k.hesap ? r.k.hesap.devreden || 0 : 0;
      const acikB = yuvarla(topla(acikR, x => x.kalan)), fazla = yuvarla(-topla(fazlaR, x => x.kalan)), m1 = Math.min(fazla, acikB), m2 = Math.min(dev, acikB - m1); return { s, acikR, fazlaR, acikB, fazla, dev, m1, m2, nakit: yuvarla(acikB - m1 - m2) }; }).filter(x => x.acikB > 0 || x.fazla > 0 || x.dev > 0);
    const kolM = [{ k: 's', ad: 'Şirket', v: x => x.s, s: 'ad' }, { k: 'acik', ad: 'Açık Vergi / SGK Borcu', v: x => x.acikB, h: x => x.acikB ? `<a class="vr-git" data-ac="${ac(() => penListe(`Açık Borç · ${x.s}`, String(yil), x.acikR))}">${tl(x.acikB)}</a>` : tire },
      { k: 'fazla', ad: 'Fazla Ödeme', v: x => x.fazla, h: x => x.fazla ? `<a class="vr-git" data-ac="${ac(() => penListe(`Fazla Ödeme · ${x.s}`, String(yil), x.fazlaR))}">${tl(x.fazla)}</a>` : tire }, { k: 'm1', ad: 'Fazla Ödemeyle Kapanabilecek', v: x => x.m1, h: x => tl0(x.m1) },
      { k: 'dev', ad: `Devreden KDV (${AYLAR[kdvAy - 1]})`, v: x => x.dev, h: x => tl0(x.dev) }, { k: 'm2', ad: 'KDV İadesi Alınırsa Mahsup Edilebilecek', v: x => x.m2, h: x => tl0(x.m2) }, { k: 'nakit', ad: 'Kalan Nakit İhtiyacı', v: x => x.nakit, h: x => `<b>${tl(x.nakit)}</b>` }];
    const dipM = { s: 'Toplam' }; ['acikB:acik', 'fazla:fazla', 'm1:m1', 'dev:dev', 'm2:m2', 'nakit:nakit'].forEach(a => { const [f, k] = a.split(':'); dipM[k] = tl(yuvarla(topla(mh, x => x[f]))); });
    // (3) geçici / kurumlar vergisi: ek giderin etkisi
    const kv = yilRows.filter(r => /Kurumlar/.test(r.yuk) && r.tah > 0);
    const kolK = ['sirket', 'donem', 'yuk'].map(k => KOL_DETAY.find(c => c.k === k)).concat([{ k: 'tah', ad: 'Vergi', v: r => r.tah, h: r => `<a class="vr-git" data-ac="${ac(() => penDetay(r.rid))}">${tl(r.tah)}</a>` }, { k: 'matrah', ad: `Karşılığı Matrah (% ${PL.kvOran})`, v: r => r.tah / PL.kvOran * 100, h: r => tl(yuvarla(r.tah / PL.kvOran * 100)) },
      { k: 'gider', ad: 'Vergiyi Sıfırlayan Ek Gider', v: r => r.tah / PL.kvOran * 100, h: r => `<b>${tl(yuvarla(r.tah / PL.kvOran * 100))}</b>` }, { k: 'etki', ad: 'Her 100.000 ₺ Giderin Etkisi', v: () => PL.kvOran * 1000, h: () => tl(PL.kvOran * 1000) }, KOL_DETAY.find(c => c.k === 'durum')]);
    const kvDgm = `<span class="vr-yil" title="Vergi oranı">${[20, 23, 25, 30].map(o => `<button type="button" data-plkv="${o}" class="${o === PL.kvOran ? 'aktif' : ''}">% ${o}</button>`).join('')}</span>`;
    $('#vrP-plan').innerHTML = kart('KDV Nasıl Sıfırlanır · Ne Kadar Alış Faturası Gerekir', `Rapor Ayı ${AYLAR[kdvAy - 1]} ${yil} · Gereken Alış = Ödenecek KDV ÷ Oran · Hesap Örneğidir`, t1, { sag: aylar + oranDgm })
      + kart('Mahsup İmkânı · Ödeme Mi, Mahsup Mu', `${yil} · Aynı Şirketin Fazla Ödemesi Ve Devreden KDV'si Açık Borca Karşı`, tabloHtml('planM', kolM, mh, dipM, { ex: 'Mahsup İmkânı' }))
      + kart('Geçici / Kurumlar Vergisi · Ek Giderin Etkisi', `${kv.length} Kayıt · Ek Gider × Oran = Azalan Vergi`, tabloHtml('planK', kolK, kv, { sirket: 'Toplam', tah: tl(yuvarla(topla(kv, r => r.tah))), gider: tl(yuvarla(topla(kv, r => r.tah) / PL.kvOran * 100)) }, { rid: r => r.rid, ex: 'Kurumlar Vergisi Planı' }), { sag: kvDgm });
    planYaz();
  }

  // ---------- Hesaplama ----------
  const hesapSatir = () => ROWS.find(r => !r.elle && r.sirket === H.sirket && r.ay === +H.ay && r.yuk === H.yuk);
  /** seçili şirket / yükümlülük / ay için kayıtlı hesaplama varsa onu, yoksa şablonu yükler */
  function hesapYukle(zorlaSablon) {
    if (!H.sirket) H.sirket = (F().sirket[0] || SIRKET[0] || '');
    const aylar = YUKM[H.yuk].aylar(yil).map(a => a.ay); if (!aylar.includes(+H.ay)) H.ay = aylar.find(a => a >= BU_AY) || aylar[aylar.length - 1];
    const r = hesapSatir(), h = r && r.k && r.k.hesap;
    if (h && !zorlaSablon) { H.kalemler = h.kalemler.map(x => ({ ad: x.ad, isaret: x.isaret, matrah: x.matrah, oran: x.oran, tutar: x.tutar, oranli: x.matrah != null && x.oran != null, hesap: x.hesap || '' })); H.not = h.not || ''; }
    else { H.kalemler = sablonKalem(H.yuk); H.not = ''; }
    H.anahtar = [yil, H.sirket, H.yuk, H.ay].join('|');
  }
  const kalemTutar = x => x.oranli ? (x.matrah != null && x.oran != null && !isNaN(x.matrah) && !isNaN(x.oran) ? yuvarla(x.matrah * x.oran / 100) : 0) : (x.tutar != null && !isNaN(x.tutar) ? yuvarla(x.tutar) : 0);
  function hesapSonuc() {
    const arti = topla(H.kalemler.filter(x => x.isaret > 0), kalemTutar), eksi = topla(H.kalemler.filter(x => x.isaret < 0), kalemTutar), sonuc = yuvarla(arti - eksi);
    return { arti, eksi, sonuc, tah: Math.max(0, sonuc), dev: sonuc < 0 ? -sonuc : 0 };
  }
  function hesapSonucYaz() {
    const s = hesapSonuc(), k = $('#vrHesSonuc'); if (!k) return;
    k.innerHTML = `<span>Eklenen <b>${tlM(s.arti)}</b></span><span>Düşülen <b>${tlM(s.eksi)}</b></span><span>Sonuç <b class="${s.sonuc < 0 ? 'eksi' : ''}">${tlM(s.sonuc)}</b></span><span>Tahakkuk <b>${tlM(s.tah)}</b></span>${s.dev ? `<span>Sonraki Döneme Devreden <b>${tlM(s.dev)}</b></span>` : ''}`;
  }
  function cizHesap() {
    if (H.anahtar.split('|')[0] !== String(yil) || !H.kalemler.length) hesapYukle();
    const r = hesapSatir(), y = YUKM[H.yuk], sec = (l, v, ad) => l.map(x => `<option value="${esc(x)}"${String(x) === String(v) ? ' selected' : ''}>${esc(ad ? ad(x) : x)}</option>`).join('');
    const form = `<div class="vr-form"><label>Şirket<select data-h="sirket">${sec(SIRKET, H.sirket)}</select></label><label>Yükümlülük<select data-h="yuk">${sec(YUK.map(x => x.ad), H.yuk)}</select></label>
      <label>Rapor Ayı<select data-h="ay">${sec(y.aylar(yil).map(a => a.ay), H.ay, a => `${AYLAR[a - 1]} ${yil}`)}</select></label><label>Vergi Dönemi<span class="salt">${esc(r ? r.donem : '—')}</span></label>
      <label>Kurum<span class="salt">${esc(y.kurum)}</span></label><label>Kesin Vade<span class="salt">${r ? trh(r.vade) : '—'}</span></label><label>Kayıtlı Tahakkuk<span class="salt">${r && r.tah != null ? tlM(r.tah) : '—'}</span></label><label>Durum<span class="salt">${r ? rozet(r.durum) : '—'}</span></label></div>`;
    const kalem = (x, i) => `<tr><td>${i + 1}</td><td class="kalem-ad"><input class="vr-gir" data-i="${i}" data-a="ad" value="${esc(x.ad)}" maxlength="120"></td><td><select class="vr-gir" data-i="${i}" data-a="isaret" style="min-width:110px"><option value="1"${x.isaret > 0 ? ' selected' : ''}>Eklenir (+)</option><option value="-1"${x.isaret < 0 ? ' selected' : ''}>Düşülür (−)</option></select></td><td><select class="vr-gir" data-i="${i}" data-a="hesap" style="min-width:90px;max-width:220px"><option value="">—</option>${hesapListe().concat(x.hesap && !hesapListe().some(h => h.kod === x.hesap) ? [{ kod: x.hesap, ad: '' }] : []).map(h => `<option value="${esc(h.kod)}"${h.kod === x.hesap ? ' selected' : ''}>${esc((h.kod + ' ' + h.ad).trim())}</option>`).join('')}</select></td>
      <td><input class="vr-gir sayi" data-i="${i}" data-a="matrah" value="${sayiYaz(x.matrah)}" inputmode="decimal" placeholder="—"></td><td><input class="vr-gir sayi" data-i="${i}" data-a="oran" value="${x.oran == null ? '' : String(x.oran).replace('.', ',')}" inputmode="decimal" placeholder="—" style="min-width:70px"></td>
      <td><input class="vr-gir sayi" data-i="${i}" data-a="tutar" value="${x.oranli ? sayiYaz(kalemTutar(x)) : sayiYaz(x.tutar)}" inputmode="decimal" placeholder="0,00"${x.oranli ? ' readonly title="Matrah × Oran / 100"' : ''}></td><td><button type="button" class="vr-sil" data-is="kalem-sil" data-i="${i}" title="Kalemi sil"><i class="fas fa-xmark"></i></button></td></tr>`;
    const tablo = `<table class="vr-tablo" data-dinamik="kapali"><thead><tr><th>#</th><th>Kalem</th><th>İşlem</th><th>Muhasebe Hesabı</th><th>Matrah (₺)</th><th>Oran %</th><th>Tutar (₺)</th><th></th></tr></thead><tbody>${H.kalemler.map(kalem).join('')}</tbody></table>`;
    const alt = `<div class="vr-sonuc-kutu" id="vrHesSonuc"></div><div class="vr-form" style="grid-template-columns:1fr"><label>Hesaplama Notu<input data-h="not" value="${esc(H.not)}" maxlength="400" placeholder="Beyanname no, kaynak belge, varsayım…"></label></div>
      <div class="vr-form-alt"><button type="button" class="vr-dgm" data-is="kalem-ekle"><i class="fas fa-plus"></i>Kalem Ekle</button><button type="button" class="vr-dgm" data-is="hesap-sablon"><i class="fas fa-rotate-left"></i>Şablona Dön</button><button type="button" class="vr-dgm ana" data-is="hesap-kaydet" style="background:#1f2937;color:#fff;border-color:#1f2937"><i class="fas fa-floppy-disk"></i>Tahakkuka Kaydet</button>${r && r.k && r.k.hesap ? `<span class="sonuc">Son Hesaplama: <b>${esc(r.k.hesap.hesaplayan)}</b> · ${zmn(r.k.hesap.zaman)}</span>` : ''}</div>`;
    const kayitli = suz().filter(x => x.k && x.k.hesap);
    const kolK = ['sirket', 'ay', 'donem', 'yuk'].map(k => KOL_DETAY.find(c => c.k === k)).concat([{ k: 'sonuc', ad: 'Hesap Sonucu', v: x => x.k.hesap.sonuc, h: x => tl(x.k.hesap.sonuc) }, { k: 'dev', ad: 'Devreden', v: x => x.k.hesap.devreden, h: x => tl0(x.k.hesap.devreden) }, KOL_DETAY.find(c => c.k === 'tah'), { k: 'kalemSay', ad: 'Kalem', v: x => x.k.hesap.kalemler.length }, { k: 'hesaplayan', ad: 'Hesaplayan', v: x => x.k.hesap.hesaplayan, h: x => kisi(x.k.hesap.hesaplayan, x.k.hesap.zaman) }]);
    $('#vrP-hesap').innerHTML = `<div class="vr-kart"><div class="vr-kart-b"><span class="b">Hesaplama</span><span class="say">${esc(H.sirket)} · ${esc(H.yuk)} · ${AYLAR[H.ay - 1]} ${yil}</span></div>${form}<section class="vr-kaydir">${tablo}</section>${alt}</div>`
      + kart('Kayıtlı Hesaplamalar', `${kayitli.length} Kayıt`, tabloHtml('hesapK', kolK, kayitli, { sirket: 'Toplam', sonuc: tl(yuvarla(topla(kayitli, x => x.k.hesap.sonuc))), tah: tl(yuvarla(topla(kayitli, x => x.tah))) }, { rid: x => x.rid, ex: 'Kayıtlı Hesaplamalar' }));
    hesapSonucYaz();
  }
  async function hesapKaydet() {
    const r = hesapSatir(); if (!r) { mesaj('warning', 'Bu şirket / yükümlülük / ay için takvim satırı yok.'); return; }
    const kal = H.kalemler.filter(x => x.ad.trim() !== '' && (x.oranli ? x.matrah != null : x.tutar != null));
    if (!kal.length) { mesaj('warning', 'En az bir kalemin tutarı girilmeli.'); return; }
    if (kal.some(x => isNaN(x.tutar ?? 0) || isNaN(x.matrah ?? 0) || isNaN(x.oran ?? 0))) { mesaj('warning', 'Sayı olarak okunamayan bir alan var.'); return; }
    const s = hesapSonuc(), k = r.k;
    if (k && k.tahakkuk != null && Math.abs(k.tahakkuk - s.tah) > 0.004 && !window.confirm(`Kayıtlı tahakkuk ${tlM(k.tahakkuk)}; hesaplama sonucu ${tlM(s.tah)} olarak yazılacak. Devam edilsin mi?`)) return;
    const govde = Object.assign(slotGovde(r), { hesapKaydet: true, ceza: k ? k.ceza : null, fisNo: k ? k.fisNo : '', aciklama: k ? k.aciklama : '',
      hesap: { sablon: H.yuk, not: H.not, kalemler: kal.map(x => ({ ad: x.ad.trim(), isaret: x.isaret, matrah: x.oranli ? x.matrah : null, oran: x.oranli ? x.oran : null, tutar: kalemTutar(x), hesap: x.hesap || '' })) } });
    if (await gonder('Kaydet', govde)) { H.anahtar = ''; H.kalemler = []; ciz(); }
  }

  // ---------- Ayarlar ----------
  function ayarTaslak() { A = { durumlar: new Map(V.durumlar.map(x => [x.sirket + '|' + x.yukumluluk, x.durum])), tatiller: V.tatiller.map(t => ({ tarih: t.tarih, ad: t.ad })), hesaplar: new Map(V.hesaplar.map(x => [x.yukumluluk, x.kodlar.slice()])), ozel: V.ozelHesaplar.map(o => ({ kod: o.kod, ad: o.ad })) }; }
  function cizAyar() {
    const sec = (s, y) => { const v = A.durumlar.get(s + '|' + y.ad) || y.durum; return `<select class="vr-gir" data-ayar="${esc(s + '|' + y.ad)}">${DURUM_AYAR.map(d => `<option${d === v ? ' selected' : ''}>${d}</option>`).join('')}</select>`; };
    const t1 = `<table class="vr-tablo" data-dinamik="kapali"><thead><tr><th>Yükümlülük</th><th>Kurum</th><th>Vade Günü</th>${SIRKET.map(s => `<th>${esc(s)}</th>`).join('')}</tr></thead><tbody>${YUK.map(y => `<tr><td class="ad kir">${esc(y.ad)}</td><td>${esc(y.kurum)}</td><td>${y.gun == null ? tire : y.gun === 'son' ? 'Ay Sonu' : y.gun}</td>${SIRKET.map(s => `<td>${sec(s, y)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    const tat = A.tatiller.slice().sort((a, b) => a.tarih.localeCompare(b.tarih));
    const t2 = `<table class="vr-tablo" data-dinamik="kapali"><thead><tr><th>Tarih</th><th>Gün</th><th>Açıklama</th><th></th></tr></thead><tbody>${tat.map(t => `<tr><td>${trh(t.tarih)}</td><td>${new Date(t.tarih + 'T00:00:00').toLocaleDateString(TR, { weekday: 'long' })}</td><td>${esc(t.ad)}</td><td><button type="button" class="vr-sil" data-is="tatil-sil" data-t="${t.tarih}" title="Tatili kaldır"><i class="fas fa-xmark"></i></button></td></tr>`).join('') || '<tr><td colspan="4" class="vr-bos">Tatil yok.</td></tr>'}</tbody>
      <tfoot><tr><td><input type="date" class="vr-gir" id="vrTatTarih"></td><td></td><td><input class="vr-gir" id="vrTatAd" maxlength="80" placeholder="Tatil Adı"></td><td><button type="button" class="vr-dgm" data-is="tatil-ekle"><i class="fas fa-plus"></i>Ekle</button></td></tr></tfoot></table>`;
    const kaydet = '<button type="button" class="vr-dgm acik" data-is="ayar-kaydet"><i class="fas fa-floppy-disk"></i>Ayarları Kaydet</button>';
    // Muhasebe Hesapları: yükümlülük → bağlı hesaplar (çoklu seçim, aramalı); şirketin alt hesapları alttaki satırdan eklenir
    const hk = y => A.hesaplar.get(y.ad) || HESAP_VARS[y.ad] || [];
    const t3 = `<table class="vr-tablo" data-dinamik="kapali"><thead><tr><th>Yükümlülük</th><th>Bağlı Muhasebe Hesapları</th><th></th></tr></thead><tbody>${YUK.map(y => `<tr><td class="ad">${esc(y.ad)}</td><td class="kir vr-hs" style="max-width:none">${hk(y).map(k => `<span class="vr-rz" title="${esc(hesapAd(k))}">${esc(hesapTam(k))}</span>`).join(' ') || tire}</td><td><button type="button" class="vr-dgm" data-is="hesap-sec" data-y="${esc(y.ad)}"><i class="fas fa-list-check"></i>Hesap Seç</button></td></tr>`).join('')}</tbody></table>`;
    const t4 = `<table class="vr-tablo" data-dinamik="kapali"><thead><tr><th>Hesap Kodu</th><th>Hesap Adı</th><th></th></tr></thead><tbody>${A.ozel.map(o => `<tr><td class="ad">${esc(o.kod)}</td><td>${esc(o.ad)}</td><td><button type="button" class="vr-sil" data-is="ozel-sil" data-k="${esc(o.kod)}" title="Alt hesabı kaldır"><i class="fas fa-xmark"></i></button></td></tr>`).join('') || '<tr><td colspan="3" class="vr-bos">Alt hesap eklenmedi; listede Tek Düzen Hesap Planı ana hesapları var.</td></tr>'}</tbody>
      <tfoot><tr><td><input class="vr-gir" id="vrOzKod" maxlength="30" placeholder="360.01.001"></td><td><input class="vr-gir" id="vrOzAd" maxlength="120" placeholder="Hesap Adı" style="text-align:left"></td><td><button type="button" class="vr-dgm" data-is="ozel-ekle"><i class="fas fa-plus"></i>Ekle</button></td></tr></tfoot></table>`;
    $('#vrP-ayar').innerHTML = kart('Şirkette Uygulanır Mı?', 'Uygulanmaz Seçilen Yükümlülük Tüm Tablolardan Düşer', t1, { sag: kaydet }) + kart('Muhasebe Hesapları', 'Yükümlülüğe Bağlı Hesaplar', t3, { sag: kaydet }) + kart('Şirket Alt Hesapları', `${A.ozel.length} Hesap`, t4)
      + kart('Örnek Veri', `${VT.kayitlar.filter(k => k.ornek).length} Örnek Kayıt · ${VT.kayitlar.filter(k => !k.ornek).length} Gerçek Kayıt`, '', { sag: '<button type="button" class="vr-dgm" data-is="ornek-yukle"><i class="fas fa-wand-magic-sparkles"></i>Örnek Veri Yükle</button><button type="button" class="vr-dgm" data-is="ornek-sil" style="color:#b91c1c;border-color:#fecaca"><i class="fas fa-trash"></i>Örnek Verileri Sil</button>' })
      + kart('Resmi Tatiller (Tam Gün)', `${tat.length} Gün · Vade Bu Günlere Ya Da Hafta Sonuna Gelirse İzleyen İlk İş Gününe Kayar`, t2);
  }

  // ---------- inceleme penceresi ----------
  const pen = $('#vrPen'), penKapat = () => { pen.hidden = true; acik = null; };
  function penAc(ad, alt, govde, dgm) { $('#vrPenAd').innerHTML = ad; $('#vrPenAlt').textContent = alt || ''; $('#vrPenDgm').innerHTML = dgm || ''; $('#vrPenGovde').innerHTML = govde; pen.hidden = false; $('#vrPenGovde').scrollTop = 0; }
  function penListe(baslik, alt, rows) { acik = null; penAc(esc(baslik), `${alt} · ${rows.length} Satır`, belgeKartlari(rows, () => penListe(baslik, alt, rows)) + kart(baslik + ' · Vergi Kayıtları', kapsam(), tabloHtml(null, KOL_PEN, rows, dipDetay(rows), { rid: r => r.rid, sinif: r => r.sayilir ? '' : 'pasif' }))); }
  function penOdeme(baslik, alt, ods) { acik = null; penAc(esc(baslik), `${alt} · ${ods.length} Ödeme`, kart(baslik, kapsam(), tabloHtml(null, KOL_ODEME, ods, dipOdeme(ods), { rid: x => x.r.rid }))); }
  const slotGovde = r => ({ id: r.k ? r.k.id : 0, tip: r.tip, sirket: r.sirket, yil: r.yil, ay: r.ay, yukumluluk: r.yuk, kurum: r.kurum, donem: r.donem, elle: r.elle, vade: r.k ? (r.k.vade || '') : '' });
  function penDetay(rid) {
    const r = RM.get(rid); if (!r) return; acik = r; const k = r.k, gecmis = r.tip === 'gecmis', h = k && k.hesap, od = k ? k.odemeler.slice().sort((a, b) => a.tarih.localeCompare(b.tarih) || a.id - b.id) : [];
    const kv = (a, v, tam) => `<div class="${tam ? 'tam' : ''}"><span class="k">${a}</span><span class="v">${v || '—'}</span></div>`;
    const kutu = (c, l, v, s) => `<div style="--k:${c}"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
    const kpis = `<div class="vr-kpi">${kutu('#1f2937', gecmis ? 'Devreden Anapara' : 'Tahakkuk', r.tah == null ? '—' : tlM(r.tah), h ? 'Hesaplamadan' : k && r.tah != null ? 'Elle Girildi' : 'Henüz Girilmedi')}${kutu('#b45309', gecmis ? 'Ceza / Gecikme Zammı' : 'Ceza / Faiz', r.ceza == null ? '—' : tlM(r.ceza), 'Tahakkuka Eklenir')}
      ${kutu('#15803d', 'Nakit Ödenen', tlM(r.nakit), `${od.filter(o => o.tur !== 'Mahsup').length} Ödeme`)}${kutu('#1d4ed8', 'Mahsup', tlM(r.mahsup), `${od.filter(o => o.tur === 'Mahsup').length} Mahsup`)}
      ${kutu(r.kalan > 0 ? '#b91c1c' : '#15803d', 'Kalan Borç', r.kalan == null ? '—' : tlM(r.kalan), r.kalan == null ? 'Veri Yok' : r.kalan > 0 ? 'Ödenmedi' : r.kalan < 0 ? 'Fazla Ödeme' : 'Tamamı Ödendi')}
      ${kutu(r.gun != null && r.gun < 0 ? '#b91c1c' : '#6d28d9', 'Kesin Vade', trh(r.vade), r.gun == null ? (r.sonOdeme ? `Son Ödeme ${trh(r.sonOdeme)}` : '—') : r.gun < 0 ? `${-r.gun} Gün Gecikti` : `${r.gun} Gün Kaldı`)}</div>`;
    const baslik = kart('Kayıt Bilgileri', r.elle && !gecmis ? 'Ek Satır' : gecmis ? 'Geçmiş Dönem Borcu' : 'Takvim Satırı', `<div class="vr-kv">${kv('Şirket', esc(r.sirket))}${kv(gecmis ? 'Yükümlülük Türü' : 'Yükümlülük', esc(r.yuk))}${kv('Kurum', esc(r.kurum))}${kv('Vergi Dönemi', esc(r.donem))}
      ${gecmis ? '' : kv('Rapor Ayı', `${AYLAR[r.ay - 1]} ${r.yil}`)}${kv('Kesin Vade', trh(r.vade))}${gecmis ? '' : kv('Takvim Vadesi', r.vadeTakvim ? trh(r.vadeTakvim) : 'Otomatik Vade Yok')}${gecmis ? '' : kv('Uygulanabilirlik', esc(r.uyg))}
      ${kv('Fiş No', k ? esc(k.fisNo) : '')}${kv('Kaydı Giren', k ? esc(k.giren) : '')}${kv('Giriş Zamanı', k ? zmn(k.girisZamani) : '')}${kv('Son Düzelten', k && k.guncelleyen ? `${esc(k.guncelleyen)} · ${zmn(k.guncellemeZamani)}` : '')}${kv('Yapılacak İşlem', islemHucre(r))}${kv('Muhasebe Hesapları', r.hesap.map(x => `<span class="vr-rz">${esc(hesapTam(x))}</span>`).join(' '), true)}${kv('Açıklama', k ? esc(k.aciklama) : '', true)}</div>`);
    let olusum;
    if (h) {
      const elleDegisti = r.tah != null && Math.abs(r.tah - Math.max(0, h.sonuc)) > 0.004;
      olusum = `<table class="vr-tablo" data-dinamik="kapali"><thead><tr><th>#</th><th>Kalem</th><th>İşlem</th><th>Muhasebe Hesabı</th><th>Matrah</th><th>Oran</th><th>Tutar</th></tr></thead><tbody>${h.kalemler.map((x, i) => `<tr><td>${i + 1}</td><td class="ad">${(() => { const kb = (k.dayanaklar || []).filter(b => (b.kalem || b.tur) === x.ad); return kb.length ? `<a class="vr-git" data-ac="${ac(() => penKalem(x.ad, `${r.sirket} · ${r.yuk} · ${r.donem} · ${kb.length} Belge`, kb.map(b => ({ b, r })), () => penDetay(r.rid)))}" title="Tıklayınca bu kalemi oluşturan belgeler">${esc(x.ad)}</a><small class="vr-alt">${kb.length} Belge</small>` : esc(x.ad); })()}</td><td>${x.isaret < 0 ? 'Düşülür (−)' : 'Eklenir (+)'}</td><td>${x.hesap ? `<span title="${esc(hesapAd(x.hesap))}">${esc(x.hesap)}</span>` : tire}</td><td>${x.matrah == null ? tire : tl(x.matrah)}</td><td>${x.oran == null ? tire : '%' + NB + String(x.oran).replace('.', ',')}</td><td><span class="${x.isaret < 0 ? 'eksi' : ''}">${x.isaret < 0 ? '−' + NB : ''}${n2(x.tutar)}${NB}₺</span></td></tr>`).join('')}</tbody>
        <tfoot><tr><td></td><td>Hesap Sonucu</td><td></td><td></td><td></td><td></td><td>${tl(h.sonuc)}</td></tr></tfoot></table>
        <div class="vr-kv">${kv('Hesaplayan', esc(h.hesaplayan))}${kv('Hesaplama Zamanı', zmn(h.zaman))}${kv('Sonraki Döneme Devreden', h.devreden ? tlM(h.devreden) : '')}${kv('Tahakkuka Yazılan', tlM(Math.max(0, h.sonuc)) + (elleDegisti ? ' · Sonradan Elle Değiştirildi' : ''))}${kv('Hesaplama Notu', esc(h.not), true)}</div>`;
    } else olusum = `<div class="vr-bos">${k && r.tah != null ? `Tahakkuk elle girildi: <b>${esc(k.giren)}</b> · ${zmn(k.girisZamani)}. Hesaplama dökümü yok.` : 'Tahakkuk henüz girilmedi.'}</div>`;
    olusum += `<div class="vr-formul"><span><small>${gecmis ? 'Devreden Anapara' : 'Tahakkuk'}</small><b>${tlM(r.tah || 0)}</b></span><span class="op">+</span><span><small>Ceza / Faiz</small><b>${tlM(r.ceza || 0)}</b></span><span class="op">−</span><span><small>Nakit Ödenen</small><b>${tlM(r.nakit)}</b></span><span class="op">−</span><span><small>Mahsup</small><b>${tlM(r.mahsup)}</b></span><span class="op">=</span><span><small>Kalan Borç</small><b class="${r.kalan > 0 ? 'eksi' : ''}">${tlM(r.kalan || 0)}</b></span></div>`;
    const kolOd = [{ k: 'tarih', ad: 'Ödeme Tarihi', v: o => o.tarih, h: o => trh(o.tarih) }, { k: 'tur', ad: 'Tür', v: o => o.tur, h: o => rozet(o.tur) }, { k: 'tutar', ad: 'Tutar', v: o => o.tutar, h: o => `<b>${tl(o.tutar)}</b>` }, { k: 'kanal', ad: 'Banka / Kanal', v: o => o.kanal || '—' }, { k: 'belge', ad: 'Dekont / Belge No', v: o => o.belgeNo || '—' },
      { k: 'aciklama', ad: 'Açıklama', v: o => o.aciklama || '—', s: 'kir' }, { k: 'giren', ad: 'Kaydı Giren', v: o => o.giren, h: o => kisi(o.giren, o.zaman) }, { k: 'sil', ad: '', v: () => '', h: o => `<button type="button" class="vr-sil" data-is="odeme-sil" data-o="${o.id}" title="Ödemeyi sil"><i class="fas fa-xmark"></i></button>` }];
    const odKart = kart('Ödemeler', od.length ? `${od.length} Kayıt` : 'Ödeme Yok', tabloHtml(null, kolOd, od, od.length ? { tarih: 'Toplam', tutar: tl(yuvarla(r.nakit + r.mahsup)) } : null));
    const gun = k ? V.gunluk.filter(o => o.kayitId === k.id) : [];
    const bel = k ? (k.dayanaklar || []).map(b => ({ b, r })) : [], belTop = yuvarla(topla(bel, x => x.b.tutar));
    const belKart = kart('Kaynak Belgeler', bel.length ? `${bel.length} Belge · ${tlM(belTop)} · ${r.tah != null && Math.abs(belTop - r.tah) > 0.004 ? 'Tahakkukla Fark ' + tlM(belTop - r.tah) : 'Tahakkukla Eşit'}` : 'Bu Tutarı Oluşturan Belge Girilmedi',
      tabloHtml(null, kolBelge(false, true), bel, bel.length ? { tur: 'Toplam', matrah: tl(yuvarla(topla(bel, x => x.b.matrah))), tutar: tl(belTop) } : null), { sag: '<button type="button" class="vr-dgm" data-is="form-bel"><i class="fas fa-plus"></i>Belge Ekle</button>' });
    const gecKart =kart('Kayıt Geçmişi', gun.length ? `${gun.length} İşlem` : '', gun.length ? `<ul class="vr-akis">${gun.map(o => `<li><span class="kim">${esc(o.kisi)}</span><span class="zaman">${zmn(o.zaman)}</span><span class="islem vr-rz">${esc(o.islem)}</span><div class="detay">${esc(o.detay)}</div></li>`).join('')}</ul>` : '<div class="vr-bos">Bu satıra henüz kayıt girilmedi.</div>');
    const dgm = `<button type="button" class="vr-dgm ana" data-is="form-tah"><i class="fas fa-pen"></i>${k && r.tah != null ? 'Tahakkuku Düzelt' : 'Tahakkuk Gir'}</button>${!gecmis && !r.elle ? '<button type="button" class="vr-dgm" data-is="hesaba-git"><i class="fas fa-calculator"></i>Hesapla</button>' : ''}<button type="button" class="vr-dgm" data-is="form-ode"><i class="fas fa-money-bill-transfer"></i>Ödeme / Mahsup Ekle</button>${k ? '<button type="button" class="vr-dgm sil" data-is="kayit-sil"><i class="fas fa-trash"></i>Kaydı Sil</button>' : ''}`;
    penAc(`${gecmis ? 'Geçmiş Dönem Borcu' : r.tip === 'yap' ? 'Yapılandırma Taksiti' : 'Vergi İncelemesi'} ·${esc(r.yuk)} · ${esc(r.donem)} ${rozet(r.durum)}`, `${r.sirket} · ${r.kurum}${gecmis ? '' : ` · Rapor Ayı ${AYLAR[r.ay - 1]} ${r.yil}`}`,
      `${kpis}<div id="vrForm"></div><div class="vr-iki"><div>${baslik}${kart('Tutar Nasıl Oluştu', h ? `Şablon: ${h.sablon}` : '', olusum)}${belKart}${odKart}</div><div>${VR.penSag ? VR.penSag(r) : ''}${gecKart}</div></div>`, dgm + (VR.penDgm ? VR.penDgm(r) : ''));
  }
  function formTah() {
    const r = acik, k = r.k, gecmis = r.tip === 'gecmis', serbest = gecmis || r.elle;
    $('#vrForm').innerHTML = `<div class="vr-kart"><div class="vr-kart-b"><span class="b">${gecmis ? 'Borç Bilgileri' : 'Tahakkuk Girişi'}</span><span class="say">Tahakkuk Fişindeki Toplam</span></div><div class="vr-form">
      <label>${gecmis ? 'Devreden Anapara (₺)' : 'Tahakkuk (₺)'}<input class="vr-gir sayi" id="vfTah" value="${sayiYaz(k ? k.tahakkuk : null)}" inputmode="decimal" placeholder="0,00"></label><label>${gecmis ? 'Ceza / Gecikme Zammı (₺)' : 'Ceza / Faiz (₺)'}<input class="vr-gir sayi" id="vfCeza" value="${sayiYaz(k ? k.ceza : null)}" inputmode="decimal" placeholder="0,00"></label>
      <label>Kesin Vade${r.vadeTakvim ? ` (Takvim ${trh(r.vadeTakvim)})` : ''}<input type="date" id="vfVade" value="${esc(k ? k.vade || '' : '')}"></label><label>Fiş No<input id="vfFis" value="${esc(k ? k.fisNo : '')}" maxlength="60"></label>
      ${serbest ? `<label>Vergi Dönemi<input id="vfDonem" value="${esc(r.donem)}" maxlength="60"></label><label>Kurum<select id="vfKurum">${KURUMLAR.map(c => `<option${c === r.kurum ? ' selected' : ''}>${c}</option>`).join('')}</select></label>` : ''}
      <label class="${serbest ? 'genis' : 'tam'}">Açıklama<input id="vfAcik" value="${esc(k ? k.aciklama : '')}" maxlength="400"></label></div>
      <div class="vr-form-alt"><button type="button" class="vr-dgm ana" data-is="kaydet-tah"><i class="fas fa-floppy-disk"></i>Kaydet</button><button type="button" class="vr-dgm" data-is="form-kapat">Vazgeç</button></div></div>`;
    $('#vfTah').focus();
  }
  function formBel() {
    const r = acik;
    $('#vrForm').innerHTML = `<div class="vr-kart"><div class="vr-kart-b"><span class="b">Kaynak Belge Ekle</span><span class="say">Matrah Ve Oran Girilirse Vergi Tutarı = Matrah × Oran / 100</span></div><div class="vr-form">
      <label>Kalem<select id="vbKalem"><option value="">—</option>${(r.k && r.k.hesap ? r.k.hesap.kalemler.map(x => x.ad) : (SABLON[r.yuk] || []).map(x => x[0])).map(a => `<option>${esc(a)}</option>`).join('')}</select></label><label>Belge Türü<select id="vbTur">${BELGE_TUR.map(t => `<option>${t}</option>`).join('')}</select></label><label>Belge No<input id="vbNo" maxlength="60"></label><label>Belge Tarihi<input type="date" id="vbTarih"></label><label>Cari / Kişi<input id="vbCari" maxlength="120"></label>
      <label>Matrah (₺)<input class="vr-gir sayi" id="vbMatrah" inputmode="decimal" placeholder="—"></label><label>Oran %<input class="vr-gir sayi" id="vbOran" inputmode="decimal" placeholder="—"></label><label>Vergi Tutarı (₺)<input class="vr-gir sayi" id="vbTutar" inputmode="decimal" placeholder="0,00"></label>
      <label>Muhasebe Hesabı<select id="vbHesap"><option value="">—</option>${hesapListe().map(h => `<option value="${esc(h.kod)}"${h.kod === r.hesap[0] ? ' selected' : ''}>${esc(h.kod + ' ' + h.ad)}</option>`).join('')}</select></label><label class="tam">Açıklama<input id="vbAcik" maxlength="300"></label></div>
      <div class="vr-form-alt"><button type="button" class="vr-dgm ana" data-is="kaydet-bel"><i class="fas fa-floppy-disk"></i>Kaydet</button><button type="button" class="vr-dgm" data-is="form-kapat">Vazgeç</button></div></div>`;
    $('#vrPenGovde').scrollTop = 0; $('#vbNo').focus();
  }
  function formOde() {
    const r = acik;
    $('#vrForm').innerHTML = `<div class="vr-kart"><div class="vr-kart-b"><span class="b">Ödeme / Mahsup Kaydı</span><span class="say">${r.kalan > 0 ? `Kalan Borç ${tlM(r.kalan)}` : ''}</span></div><div class="vr-form">
      <label>Ödeme Tarihi<input type="date" id="voTarih" value="${BUGUN}"></label><label>Tutar (₺)<input class="vr-gir sayi" id="voTutar" value="${r.kalan > 0 ? sayiYaz(r.kalan) : ''}" inputmode="decimal" placeholder="0,00"></label>
      <label>Tür<select id="voTur"><option>Nakit</option><option>Mahsup</option><option>Başka Şirket</option><option value="Sayılmaz">Ödeme Sayılmaz (Ters Kayıt / Virman / Netleştirme)</option></select></label><label>Vergi Hesabı<input id="voHesap" maxlength="80" placeholder="360.04.0001"></label><label>Karşı Hesap / Cari Kodu<input id="voKarsi" maxlength="40" placeholder="102.01.0001"></label><label>Banka / Kanal<input id="voKanal" maxlength="80" placeholder="Banka, İnternet Vergi Dairesi…"></label>
      <label>Dekont / Belge No<input id="voBelge" maxlength="60"></label><label class="genis">Açıklama<input id="voAcik" maxlength="300"></label></div>
      <div class="vr-form-alt"><button type="button" class="vr-dgm ana" data-is="kaydet-ode"><i class="fas fa-floppy-disk"></i>Kaydet</button><button type="button" class="vr-dgm" data-is="form-kapat">Vazgeç</button></div></div>`;
    $('#voTutar').focus();
  }
  /** takvimde olmayan satır (tip: cari) ya da geçmiş dönem borcu (tip: gecmis) ekleme penceresi */
  function penEkle(tip) {
    acik = null; const gecmis = tip === 'gecmis', sv = F().sirket[0] || SIRKET[0];
    penAc(gecmis ? 'Geçmiş Dönem Borcu Ekle' : 'Satır Ekle', gecmis ? 'Rapor Dönemi Öncesinden Devreden Borç' : `Takvimde Olmayan Tahakkuk · ${yil}`, `<div class="vr-kart"><div class="vr-form" data-ekle="${tip}">
      <label>Şirket<select id="veSirket">${SIRKET.map(s => `<option${s === sv ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
      ${gecmis ? '<label>Yükümlülük Türü<input id="veYuk" maxlength="80" placeholder="KDV, Muhtasar, SGK…"></label><label>Vergi Dönemi<input id="veDonem" maxlength="60" placeholder="2025 / Kasım"></label>'
        : `<label>Yükümlülük<select id="veYuk">${YUK.map(y => `<option${y.ad === 'Gümrük Vergileri' ? ' selected' : ''}>${esc(y.ad)}</option>`).join('')}</select></label><label>Rapor Ayı<select id="veAy">${AY12.map(a => `<option value="${a}"${a === BU_AY ? ' selected' : ''}>${AYLAR[a - 1]} ${yil}</option>`).join('')}</select></label><label>Vergi Dönemi<input id="veDonem" maxlength="60" placeholder="Beyanname / İşlem"></label>`}
      <label>Kurum<select id="veKurum">${KURUMLAR.map(c => `<option${!gecmis && c === 'Gümrük' ? ' selected' : ''}>${c}</option>`).join('')}</select></label><label>Vade Tarihi<input type="date" id="veVade"></label>
      <label>${gecmis ? 'Devreden Anapara (₺)' : 'Tahakkuk (₺)'}<input class="vr-gir sayi" id="veTah" inputmode="decimal" placeholder="0,00"></label><label>${gecmis ? 'Ceza / Gecikme Zammı (₺)' : 'Ceza / Faiz (₺)'}<input class="vr-gir sayi" id="veCeza" inputmode="decimal" placeholder="0,00"></label>
      <label>Fiş No<input id="veFis" maxlength="60"></label><label class="genis">Açıklama<input id="veAcik" maxlength="400"></label></div>
      <div class="vr-form-alt"><button type="button" class="vr-dgm ana" data-is="kaydet-ekle"><i class="fas fa-floppy-disk"></i>Kaydet</button><button type="button" class="vr-dgm" data-is="pen-kapat">Vazgeç</button></div></div>`);
    $('#veSirket').focus();
  }

  // ---------- sunucu ----------
  // ÖRNEK / GERÇEK VERİ ANAHTARI: VT = sunucudan gelen bütün kayıtlar; "Yalnız Gerçek Veri" seçiliyse V'de örnek kayıtlar (ornek = true) yer almaz → bütün toplamlar gerçek kayıtlardan oluşur (tercih tarayıcıda saklanır)
  let SON = null, VT = null, EK = {}, ornekGoster = (() => { try { return localStorage.getItem('vrOrnek') !== '0'; } catch (e) { return true; } })();
  function veriAl(res) { SON = res; NAKIT = res.nakit || {}; NAKIT_SIRKET = res.nakitSirketler || []; EK = res.ek || {}; VT = res.veri; V = ornekGoster ? VT : Object.assign({}, VT, { kayitlar: VT.kayitlar.filter(k => !k.ornek) }); SIRKET = res.sirketler; KULLANICI = res.kullanici; A = null; hazirla(); }
  /** başarılı sunucu yanıtından sonra: veri tazelenir, ekran çizilir, açık inceleme penceresi aynı satırla yeniden açılır */
  function sonrasi(res) {
    const onceki = acik; veriAl(res); yilDugme(); ciz(); if (res.mesaj) mesaj('success', res.mesaj);
    if (onceki && !pen.hidden) {
      const r = onceki.k ? KR.get(onceki.k.id) : ROWS.find(x => !x.elle && x.tip === 'cari' && x.sirket === onceki.sirket && x.ay === onceki.ay && x.yuk === onceki.yuk && x.yil === onceki.yil);
      if (r) penDetay(r.rid); else penKapat();
    }
    return true;
  }
  /** değişikliği gönderir; başarılıysa veri tazelenir ve açık inceleme penceresi yeniden çizilir */
  async function gonder(uc, govde) {
    let res; try { res = await fetch('/VergiRaporu/' + uc, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(govde) }).then(r => r.json()); } catch (e) { mesaj('danger', 'Kaydedilemedi: ' + e.message); return false; }
    if (!res.ok) { mesaj('danger', res.mesaj || 'Kaydedilemedi.'); if (!pen.hidden) window.alert(res.mesaj || 'Kaydedilemedi.'); return false; }
    return sonrasi(res);
  }
  const oku =(id, ad) => { const v = sayiOku($(id).value); if (Number.isNaN(v)) { window.alert(`${ad} sayı olarak okunamadı.`); throw new Error('sayi'); } return v; };
  async function islem(ad, el) {
    try {
      if (VR.islemler[ad]) { await VR.islemler[ad](el); return; }
      if (ad === 'form-tah') formTah();
      else if (ad === 'form-ode') formOde();
      else if (ad === 'form-bel') formBel();
      else if (ad === 'kaydet-bel') {
        const matrah = oku('#vbMatrah', 'Matrah'), oran = oku('#vbOran', 'Oran'), tutar = oku('#vbTutar', 'Vergi tutarı'); if (tutar == null && (matrah == null || oran == null)) { window.alert('Vergi tutarı ya da matrah + oran girilmeli.'); return; }
        await gonder('DayanakEkle', { kayit: slotGovde(acik), dayanak: { tur: $('#vbTur').value, kalem: $('#vbKalem').value, belgeNo: $('#vbNo').value, tarih: $('#vbTarih').value, cari: $('#vbCari').value, aciklama: $('#vbAcik').value, matrah, oran, tutar: tutar || 0, hesap: $('#vbHesap').value } });
      }
      else if (ad === 'bel-sil') { if (window.confirm('Bu kaynak belge silinsin mi? Silme işlemi günlüğe yazılır.')) await gonder('DayanakSil', { id: acik.k.id, odemeId: +el.dataset.o }); }
      else if (ad === 'form-kapat') $('#vrForm').innerHTML = '';
      else if (ad === 'pen-kapat') penKapat();
      else if (ad === 'kaydet-tah') {
        const r = acik, g = Object.assign(slotGovde(r), { tahakkuk: oku('#vfTah', 'Tahakkuk'), ceza: oku('#vfCeza', 'Ceza / Faiz'), vade: $('#vfVade').value, fisNo: $('#vfFis').value, aciklama: $('#vfAcik').value });
        if ($('#vfDonem')) { g.donem = $('#vfDonem').value; g.kurum = $('#vfKurum').value; }
        await gonder('Kaydet', g);
      }
      else if (ad === 'kaydet-ode') {
        const r = acik, tutar = oku('#voTutar', 'Tutar'); if (!tutar || tutar <= 0) { window.alert('Ödeme tutarı girilmeli.'); return; }
        if (r.kalan != null && tutar - Math.max(0, r.kalan) > 0.004 && !window.confirm(`Tutar kalan borçtan (${tlM(Math.max(0, r.kalan))}) büyük; fazla ödeme olarak kaydedilecek. Devam edilsin mi?`)) return;
        await gonder('OdemeEkle', { kayit: slotGovde(r), odeme: { tarih: $('#voTarih').value, tutar, tur: $('#voTur').value, kanal: $('#voKanal').value, belgeNo: $('#voBelge').value, hesapKod: $('#voHesap').value, karsiKod: $('#voKarsi').value, aciklama: $('#voAcik').value } });
      }
      else if (ad === 'odeme-sil') { if (window.confirm('Bu ödeme kaydı silinsin mi? Silme işlemi günlüğe yazılır.')) await gonder('OdemeSil', { id: acik.k.id, odemeId: +el.dataset.o }); }
      else if (ad === 'kayit-sil') {
        const r = acik; if (!window.confirm(`${r.sirket} · ${r.yuk} · ${r.donem} kaydı (tahakkuk, hesaplama ve ${r.odSay} ödeme) silinsin mi? Silme işlemi günlüğe yazılır.`)) return;
        const takvim = r.tip === 'cari' && !r.elle; acik = takvim ? Object.assign({}, r, { k: null }) : null; if (!takvim) pen.hidden = true;
        await gonder('Sil', { id: r.k.id });
      }
      else if (ad === 'hesaba-git') { const r = acik; H.sirket = r.sirket; H.yuk = r.yuk; H.ay = r.ay; if (r.yil !== yil) { yil = r.yil; hazirla(); yilDugme(); } hesapYukle(); penKapat(); sekme('hesap'); }
      else if (ad === 'ekle-gecmis') penEkle('gecmis');
      else if (ad === 'kaydet-ekle') {
        const gecmis = $('[data-ekle]').dataset.ekle === 'gecmis', tah = oku('#veTah', 'Tutar'), ceza = oku('#veCeza', 'Ceza'); if (tah == null && ceza == null) { window.alert('Tutar girilmeli.'); return; }
        const g = { id: 0, tip: gecmis ? 'gecmis' : 'cari', elle: true, sirket: $('#veSirket').value, yil, ay: gecmis ? 0 : +$('#veAy').value, yukumluluk: $('#veYuk').value, donem: $('#veDonem').value.trim() || (gecmis ? '' : 'İşleme Göre'), kurum: $('#veKurum').value, vade: $('#veVade').value, tahakkuk: tah, ceza, fisNo: $('#veFis').value, aciklama: $('#veAcik').value };
        if (await gonder('Kaydet', g)) penKapat();
      }
      else if (ad === 'kdv-kaydet') await kdvKaydet();
      else if (ad === 'ornek-yukle') { if (window.confirm('Örnek veriler yüklensin mi? Önceki örnek kayıtlar yenilenir; gerçek kayıtlara (ör. tecil planları) dokunulmaz.')) await gonder('OrnekYukle', {}); }
      else if (ad === 'ornek-sil') { if (window.confirm('Bütün örnek kayıtlar silinsin mi? Gerçek kayıtlar kalır.')) await gonder('OrnekSil', {}); }
      else if (ad === 'belge-ac') penBelge(yapSecili);
      else if (ad === 'yap-nakit') {
        const p = V.yapilandirmalar.find(x => x.id === yapSecili); if (!p) return;
        const secIds = YAP.filter(r => r.k.yapId === p.id && yapSec.has(r.k.id)).map(r => r.k.id);
        if (el.dataset.aktar !== '1') { const geri = YAP.filter(r => r.k.yapId === p.id && r.k.nakitAkis && (!secIds.length || secIds.includes(r.k.id))); if (!geri.length) { mesaj('info', 'Seçili taksitler arasında Nakit Akış\'a gönderilmiş olan yok.'); return; }
          if (window.confirm(`${p.ad}: ${geri.length} taksit Nakit Akış'tan geri alınsın mı? Ödenmemiş satırlar kaldırılır.`) && await gonder('NakitAktar', { id: p.id, aktar: false, taksitler: geri.map(r => r.k.id) })) { yapSec.clear(); ciz(); } return; }
        if (!secIds.length) { mesaj('warning', 'Önce gönderilecek taksitleri seçin; hepsi için başlıktaki "Tümü" kutusunu işaretleyin.'); return; }
        // gönderme penceresi: taksitler hangi şirketin nakit akışına yazılacak (yapılandırma şirketi Nakit Akış'ta tanımlı değilse ödeyen grup şirketi seçilir)
        const acikT = YAP.filter(r => r.k.yapId === p.id && r.kalan > 0 && yapSec.has(r.k.id)), sec = NAKIT_SIRKET.includes(p.nakitSirket) ? p.nakitSirket : NAKIT_SIRKET.includes(p.sirket) ? p.sirket : '';
        acik = null; penAc('Nakit Akışa Gönder', `${p.sirket} · ${p.ad}`, `<div class="vr-kart"><div class="vr-form" data-yapnakit="${p.id}">
          <label>Gönderilecek Taksit<span class="salt">${acikT.length} Açık Taksit · ${tlM(topla(acikT, r => r.kalan))}</span></label><label>İlk / Son Vade<span class="salt">${acikT.length ? trh(acikT.reduce((m, r) => !m || r.vade < m ? r.vade : m, '')) + ' → ' + trh(acikT.reduce((m, r) => r.vade > m ? r.vade : m, '')) : '—'}</span></label>
          <label class="genis">Ödeyen Şirket (Nakit Akış)<select id="vnSirket">${sec ? '' : '<option value="">Seçin…</option>'}${NAKIT_SIRKET.map(s => `<option${s === sec ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
          <label class="tam">Akış<span class="salt">Taksitler Havale / EFT Satırı Olarak Nakit Akış Planlama › Yeni Ödeme Kaydı › Planlı Ödemeler'e Düşer; Orada Onaylanınca Rapora Geçer</span></label></div>
          <div class="vr-form-alt"><button type="button" class="vr-dgm ana" data-is="yap-nakit-onay"><i class="fas fa-paper-plane"></i>Gönder</button><button type="button" class="vr-dgm" data-is="pen-kapat">Vazgeç</button>${NAKIT_SIRKET.includes(p.sirket) ? '' : `<span class="sonuc">${esc(p.sirket)} Nakit Akış Planlama'da tanımlı değil; ödemeyi yapacak grup şirketini seçin.</span>`}</div></div>`);
      }
      else if (ad === 'yap-nakit-onay') { const id = +$('[data-yapnakit]').dataset.yapnakit, s = $('#vnSirket').value; if (!s) { window.alert('Ödeyen şirket seçilmeli.'); return; } if (await gonder('NakitAktar', { id, aktar: true, sirket: s, taksitler: YAP.filter(r => r.k.yapId === id && yapSec.has(r.k.id)).map(r => r.k.id) })) { yapSec.clear(); penKapat(); ciz(); } }
      else if (ad === 'bel-islem') { const yid = +$('[data-yapbelge]').dataset.yapbelge, i = el.dataset.i; if (i === 'sil' && !window.confirm('Belge silinsin mi? Silme işlemi günlüğe yazılır.')) return; if (await gonder('BelgeIslem', { id: +el.dataset.o, islem: i })) penBelge(yid); }
      else if (ad === 'bel-yukle') {
        const yid = +$('[data-yapbelge]').dataset.yapbelge, f = $('#vdDosya').files[0]; if (!f) { window.alert('Dosya seçilmedi.'); return; }
        const fd = new FormData(); fd.append('yapId', yid); fd.append('tur', $('#vdTur').value); fd.append('dosya', f);
        let res; try { res = await fetch('/VergiRaporu/BelgeYukle', { method: 'POST', body: fd }).then(r => r.json()); } catch (e) { window.alert('Yüklenemedi: ' + e.message); return; }
        if (!res.ok) { window.alert(res.mesaj || 'Yüklenemedi.'); return; }
        veriAl(res); ciz(); mesaj('success', res.mesaj); const p = V.yapilandirmalar.find(x => x.id === yid); penBelge(yid, Math.max(0, ...(p.belgeler || []).map(b => b.id)));
      }
      else if (ad === 'ekle-yap') penYap(null);
      else if (ad === 'duzelt-yap') penYap(V.yapilandirmalar.find(x => x.id === yapSecili));
      else if (ad === 'yap-hesap') hesapSec(el, yapHesap, l => { yapHesap = l; el.textContent = l.length ? l.map(hesapTam).join(' · ') : 'Hesap Seçin'; });
      else if (ad === 'kaydet-yap') {
        const id = +$('[data-yap]').dataset.yap, g = { id, ad: $('#vyAd').value, dosyaNo: $('#vyDosya').value, tarih: $('#vyTarih').value, aciklama: $('#vyAcik').value, hesaplar: yapHesap };
        if (!id) { const top = oku('#vyToplam', 'Toplam borç'), ts = oku('#vyTaksit', 'Taksit sayısı'); if (!top || top <= 0) { window.alert('Yapılandırılan toplam borç girilmeli.'); return; } if (!ts || ts < 1 || ts !== Math.floor(ts)) { window.alert('Taksit sayısı tam sayı olmalı.'); return; } if (!$('#vyIlk').value) { window.alert('İlk taksit vadesi girilmeli.'); return; }
          Object.assign(g, { sirket: $('#vySirket').value, kurum: $('#vyKurum').value, toplam: top, taksitSayisi: ts, periyotAy: +$('#vyPeriyot').value, ilkTaksit: $('#vyIlk').value }); }
        window.SuzgecCubuk.popKapat();
        if (await gonder('YapKaydet', g)) { if (!id) yapSecili = Math.max(0, ...V.yapilandirmalar.map(x => x.id)); penKapat(); ciz(); }
      }
      else if (ad === 'sil-yap') { const p = V.yapilandirmalar.find(x => x.id === yapSecili); if (p && window.confirm(`${p.sirket} · ${p.ad} yapılandırması, taksitleri ve ödeme kayıtlarıyla birlikte silinsin mi? Silme işlemi günlüğe yazılır.`)) await gonder('YapSil', { id: p.id }); }
      else if (ad === 'hesap-sec') { const y = el.dataset.y; hesapSec(el, A.hesaplar.get(y) || HESAP_VARS[y] || [], l => { A.hesaplar.set(y, l); el.closest('tr').querySelector('.vr-hs').innerHTML = l.map(k => `<span class="vr-rz" title="${esc(hesapAd(k))}">${esc(hesapTam(k))}</span>`).join(' ') || tire; }); }
      else if (ad === 'ozel-ekle') { const k = $('#vrOzKod').value.trim(), a = $('#vrOzAd').value.trim(); if (!k || !a) { mesaj('warning', 'Hesap kodu ve adı girilmeli.'); return; } if (!A.ozel.some(x => x.kod === k) && !HESAP_STD.some(h => h[0] === k)) A.ozel.push({ kod: k, ad: a }); cizAyar(); }
      else if (ad === 'ozel-sil') { A.ozel = A.ozel.filter(x => x.kod !== el.dataset.k); A.hesaplar.forEach((l, y) => A.hesaplar.set(y, l.filter(k => k !== el.dataset.k))); cizAyar(); }
      else if (ad === 'kalem-ekle') { H.kalemler.push({ ad: '', isaret: 1, matrah: null, oran: null, tutar: null, oranli: false, hesap: '' }); cizHesap(); }
      else if (ad === 'kalem-sil') { H.kalemler.splice(+el.dataset.i, 1); cizHesap(); }
      else if (ad === 'hesap-sablon') { hesapYukle(true); cizHesap(); }
      else if (ad === 'hesap-kaydet') await hesapKaydet();
      else if (ad === 'tatil-sil') { A.tatiller = A.tatiller.filter(t => t.tarih !== el.dataset.t); cizAyar(); }
      else if (ad === 'tatil-ekle') { const t = $('#vrTatTarih').value; if (!t) { mesaj('warning', 'Tatil tarihi seçilmeli.'); return; } if (!A.tatiller.some(x => x.tarih === t)) A.tatiller.push({ tarih: t, ad: $('#vrTatAd').value.trim() }); cizAyar(); }
      else if (ad === 'ayar-kaydet') await gonder('AyarKaydet', { durumlar: [...A.durumlar.entries()].map(([a, d]) => ({ sirket: a.split('|')[0], yukumluluk: a.split('|')[1], durum: d })), tatiller: A.tatiller, hesaplar: [...A.hesaplar.entries()].map(([y, l]) => ({ yukumluluk: y, kodlar: l })), ozelHesaplar: A.ozel });
    } catch (e) { if (e.message !== 'sayi') throw e; }
  }

  // ---------- çizim / sekme ----------
  function ciz() {
    if (!V) return; acilir = []; kpi();
    { const sz = $('#vrSuzgec'), kapali = aktif === 'ayar'; sz.classList.toggle('pasif', kapali); sz.toggleAttribute('inert', kapali); sz.title = kapali ? 'Ayarlar Sekmesinde Süzgeç Uygulanmaz' : ''; } $('#vrDolu').style.display = ['detay', 'ozet', 'hesap', 'takvim'].includes(aktif) ? '' : 'none'; $('#vrEkle').style.display = aktif === 'detay' ? '' : 'none';
    (VR.sekmeler[aktif] || { ozet: cizOzet, aylik: cizAylik, detay: cizDetay, hesap: cizHesap, takvim: cizTakvim, gecmis: cizGecmis, yap: cizYap, kdv: cizKdv, plan: cizPlan, ayar: cizAyar, gunluk: cizGunluk }[aktif] || cizOzet)(); if (VR.cizSonra) VR.cizSonra();
    $('#vrBilgi').textContent = `${V.kayitlar.length.toLocaleString(TR)} Kayıt · ${KULLANICI}`;
    matrisHizala(); boyut();
  }
  function sekme(p) {
    if (!$(`.vr-panel[data-p="${p}"]`)) p = 'ozet'; aktif = p;
    $$('#vrSekmeler button').forEach(b => b.classList.toggle('aktif', b.dataset.p === p)); $$('.vr-panel').forEach(d => d.classList.toggle('aktif', d.dataset.p === p));
    if (SZ) SZ.kapat();
    ciz();
    try { const u = new URL(location.href); if (p === 'ozet') u.searchParams.delete('sekme'); else u.searchParams.set('sekme', p); history.replaceState(null, '', u); } catch (e) { /* çerçeve içinde yoksay */ }
  }
  function yilDugme() {
    const yillar = [...new Set([BU_YIL - 1, BU_YIL, BU_YIL + 1, yil].concat(V.kayitlar.filter(k => k.tip === 'cari').map(k => k.yil)))].sort();
    $('#vrYil').innerHTML = yillar.map(y => `<button type="button" data-yil="${y}" class="${y === yil ? 'aktif' : ''}">${y}</button>`).join('');
  }
  function disa(bicim) {
    if (!window.TabloExcel) { mesaj('danger', 'Dışa aktarma bileşeni yüklenemedi; sayfayı yenileyin.'); return; }
    if (VR.disaOnce) VR.disaOnce();   // kısaltılmış listeler açılır
    const tablolar = $$('.vr-panel.aktif table[data-ex]').filter(t => t.offsetParent !== null); if (!tablolar.length) { mesaj('warning', 'Bu sekmede dışa aktarılacak tablo yok.'); return; }
    const pdf = bicim === 'pdf', sayfalar = tablolar.map(t => ({ tablo: t, ad: t.dataset.ex.slice(0, 28), baslik: 'Vergi ve SGK Raporu · ' + t.dataset.ex, altBaslik: kapsam() }));
    mesaj('info', (pdf ? 'PDF' : 'Excel') + ' hazırlanıyor…');
    // dışa aktarma hücre renklerini ekrandan okur: koyu temada dosyaya koyu zemin gitmesin diye okuma sırasında açık tema renkleri zorlanır (okuma eşzamanlıdır)
    const kokEl = document.documentElement, tema = kokEl.getAttribute('data-theme'); kokEl.classList.add('vr-acik-zorla'); if (tema === 'dark') kokEl.setAttribute('data-theme', 'light');
    let is_; try { is_ = (pdf ? window.TabloExcel.pdf : window.TabloExcel.indir)('vergi_sgk_' + aktif + '_' + yil, sayfalar); } finally { if (tema === 'dark') kokEl.setAttribute('data-theme', 'dark'); kokEl.classList.remove('vr-acik-zorla'); }
    is_.then(() => { $('#vrSonuc').style.display = 'none'; }).catch(e => mesaj('danger', (pdf ? 'PDF' : 'Excel') + ' indirilemedi: ' + e.message));
  }

  async function yukle() {
    let res; try { res = await fetch('/VergiRaporu/Veri').then(r => r.json()); } catch (e) { mesaj('danger', 'Veri yüklenemedi: ' + e.message); return; }
    veriAl(res); yilDugme();
    SZ = window.SuzgecCubuk.kur({ kap: $('#vrSuzgec'), alanlar: ALANLAR, hizli: ['sirket', 'ay', 'yuk', 'hesap', 'durum'], secenekler, deger: (k, d) => k === 'ay' ? AYLAR[+d - 1] : k === 'hesap' ? hesapTam(d) : null, araYer: 'Şirket, yükümlülük, dönem, fiş no, açıklama ara…', degisti: () => ciz() });
    sekme(aktif);
  }

  // DIŞ PARÇA ARAYÜZÜ (vergi-raporu-ek.js): yeni sekmeler, işlemler ve tıklama / giriş dinleyicileri buradan bağlanır; durum değişkenleri okunur (get) erişilir
  const VR = window.VergiRaporu = {
    $, $$, esc, n2, tl, tl0, tlM, trh, zmn, yuvarla, yuzde, topla, kisa, kisi, rozet, kart, tabloHtml, matris, ac, penAc, penKapat, penDetay, penListe, penOdeme, gonder, sonrasi, mesaj, sayiOku, sayiYaz, slotGovde, uy, uyH, araUy, suz, sayilan, odemeler, gecmisSuz,
    AYLAR, AY12, YUK, YUKM, KOL_DETAY, KOL_ODEME, dipDetay, hesapTam, hesapAd, hesapHucre, hesapListe, grafikCizgi, grafikCubuk, islemHucre, iso, BUGUN, BU_YIL, BU_AY, KAYNAK, SERI_AD, seriAd, seriRenk, kapsam, gunFark, yilDugme,
    cizAyar, cizHesap, cizPlan, cizDetay, ciz, sekme, veriAl, cizOzet, cizTakvim, cizAylik, cizGecmis, cizYap, vadeHesap, durumAyar, yukHesap, hazirla, matrisHizala, boyut,
    get V() { return V; }, get VT() { return VT; }, get EK() { return EK; }, get SON() { return SON; }, get yil() { return yil; }, get ROWS() { return ROWS; }, get YAP() { return YAP; }, get GEC() { return GEC; }, get KR() { return KR; }, get RM() { return RM; },
    get NAKIT() { return NAKIT; }, get NAKIT_SIRKET() { return NAKIT_SIRKET; }, get SIRKET() { return SIRKET; }, get KULLANICI() { return KULLANICI; }, get F() { return SZ.F; }, get SZ() { return SZ; }, get aktif() { return aktif; }, get acik() { return acik; }, set acik(v) { acik = v; }, get kdvAy() { return kdvAy; }, get ornekGoster() { return ornekGoster; },
    ornekDegistir() { ornekGoster = !ornekGoster; try { localStorage.setItem('vrOrnek', ornekGoster ? '1' : '0'); } catch (e) { /* saklanamazsa yalnız bu oturumda geçerli */ } veriAl(SON); yilDugme(); ciz(); },
    sekmeler: {}, islemler: {}, tiklama: [], girdi: [], kpiGizle: ['ayar', 'gunluk', 'hesap', 'ozet']
  };
  document.addEventListener('click', e => {
    const t = e.target; if (!t.closest) return;
    if (t === pen || t.closest('#vrPenKapat')) { penKapat(); return; }
    if (!t.closest('#vr, #vrPen')) return;
    for (const f of VR.tiklama) if (f(t, e)) return;
    const is = t.closest('[data-is]'); if (is) { islem(is.dataset.is, is); return; }
    const a = t.closest('[data-ac]'); if (a) { e.preventDefault(); const fn = acilir[+a.dataset.ac]; if (fn) fn(); return; }
    const b = t.closest('#vrSekmeler button'); if (b) { sekme(b.dataset.p); return; }
    const og = t.closest('[data-ozg]'); if (og) { ozGrafik = og.dataset.ozg; ciz(); return; }
    const om = t.closest('[data-ozm]'); if (om) { ozMatris = +om.dataset.ozm; ciz(); return; }
    const oa = t.closest('[data-oalt]'); if (oa) { odAlt = oa.dataset.oalt; ciz(); return; }
    const as = t.closest('[data-asatir]'); if (as) { aylikSatir = as.dataset.asatir; ciz(); return; }
    const sp = t.closest('[data-pay]'); if (sp) { F().ay = [sp.dataset.pay]; SZ.yaz(); sekme('aylik'); return; }
    const po = t.closest('[data-ploran]'); if (po) { PL.oran = +po.dataset.ploran; ciz(); return; }
    const pk = t.closest('[data-plkv]'); if (pk) { PL.kvOran = +pk.dataset.plkv; ciz(); return; }
    const ka = t.closest('[data-kday]'); if (ka) { kdvAy = +ka.dataset.kday; Object.keys(KD).forEach(s => delete KD[s]); ciz(); return; }
    const yb = t.closest('[data-yil]'); if (yb) { yil = +yb.dataset.yil; hazirla(); yilDugme(); H.anahtar = ''; H.kalemler = []; ciz(); return; }
    const th = t.closest('th[data-k]'); if (th && !t.closest('input, label')) { const d = D(th.closest('table').dataset.t); if (d.k === th.dataset.k) d.y = -d.y; else { d.k = th.dataset.k; d.y = 1; } ciz(); return; }
    const kp = t.closest('[data-kpi]'); if (kp) {
      const k = kp.dataset.kpi, F_ = F();
      if (k === 'acik') { F_.durum = ['Açık', 'Kısmi Ödeme', 'Gecikmiş', 'Vade Bekleniyor']; SZ.yaz(); sekme('detay'); }
      else if (k === 'gecikmis') { F_.durum = ['Gecikmiş']; SZ.yaz(); sekme('detay'); }
      else if (k === 'yakin') penListe('30 Gün İçinde Vadesi Gelen Açık Borç', String(yil), sayilan().filter(r => r.kalan > 0 && r.gun != null && r.gun >= 0 && r.gun <= 30));
      else sekme(k);
      return;
    }
    if (t.closest('#vrDolu')) { yalnizDolu = !yalnizDolu; $('#vrDolu').classList.toggle('acik', yalnizDolu); ciz(); return; }
    if (t.closest('#vrEkle')) { penEkle('cari'); return; }
    if (t.closest('#vrExcel')) { disa('xlsx'); return; }
    if (t.closest('#vrPdf')) { disa('pdf'); return; }
    if (t.closest('input, select, textarea, button, label')) return;
    const yt = t.closest('tr[data-rid^="yap"]'); if (yt) { yapSecili = +yt.dataset.rid.slice(3); yapSec.clear(); ciz(); return; }
    const tr = t.closest('tr[data-rid]'); if (tr && tr.dataset.rid) { if (aktif === 'hesap' && !t.closest('#vrPen')) { const r = RM.get(tr.dataset.rid); if (r) { H.sirket = r.sirket; H.yuk = r.yuk; H.ay = r.ay; hesapYukle(); cizHesap(); window.scrollTo({ top: 0, behavior: 'smooth' }); } } else penDetay(tr.dataset.rid); }
  });
  // Hesaplama formu: yazarken yalnız sonuç kutusu ve oranlı kalemin tutarı tazelenir (odak kaybolmasın)
  kok.addEventListener('input', e => {
    const el = e.target; for (const f of VR.girdi) if (f(el, e)) return;
    if (el.dataset.h === 'not') { H.not = el.value; return; }
    if (el.dataset.pl) { PL.ek[el.dataset.pl] = el.value; planYaz(); return; }
    if (el.dataset.kd) { const s = el.closest('tr').dataset.kds; (KD[s] = KD[s] || {})[el.dataset.kd] = el.value; kdvYaz(); return; }
    if (el.dataset.i === undefined || !el.dataset.a) return; const x = H.kalemler[+el.dataset.i], a = el.dataset.a; if (!x) return;
    if (a === 'ad') x.ad = el.value;
    else if (a === 'matrah' || a === 'oran') { x[a] = sayiOku(el.value); x.oranli = x.matrah != null || x.oran != null; const tu = $(`[data-i="${el.dataset.i}"][data-a="tutar"]`, kok); tu.readOnly = x.oranli; if (x.oranli) tu.value = sayiYaz(kalemTutar(x)); }
    else if (a === 'tutar' && !x.oranli) x.tutar = sayiOku(el.value);
    hesapSonucYaz();
  });
  kok.addEventListener('change', e => {
    const el = e.target; for (const f of VR.girdi) if (f(el, e)) return;
    if (el.dataset.tsec) { if (el.checked) yapSec.add(+el.dataset.tsec); else yapSec.delete(+el.dataset.tsec); ciz(); return; }
    if (el.dataset.tsecTum !== undefined) { const acikT = YAP.filter(r => r.k.yapId === yapSecili); yapSec.clear(); if (el.checked) acikT.forEach(r => yapSec.add(r.k.id)); ciz(); return; }
    if (el.dataset.h && el.dataset.h !== 'not') { H[el.dataset.h] = el.dataset.h === 'ay' ? +el.value : el.value; hesapYukle(); cizHesap(); return; }
    if (el.dataset.a === 'isaret') { H.kalemler[+el.dataset.i].isaret = +el.value; hesapSonucYaz(); return; }
    if (el.dataset.a === 'hesap') { H.kalemler[+el.dataset.i].hesap = el.value; return; }
    if (el.dataset.ayar) { const y = YUKM[el.dataset.ayar.split('|')[1]]; if (el.value === y.durum) A.durumlar.delete(el.dataset.ayar); else A.durumlar.set(el.dataset.ayar, el.value); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pen.hidden) penKapat(); });
  window.addEventListener('resize', () => { matrisHizala(); boyut(); });
  yukle();
})();
