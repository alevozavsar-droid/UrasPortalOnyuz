// ============================================================
// MÜŞTERİ FİYAT VE KÂR ORANLARI — ekran betiği (Views/FiyatYonetimi/Index.cshtml; veri /FiyatYonetimi/Veri; kayıt SaticiKaydet / MusteriKaydet; Data/FiyatOrnek.cs)
// Sekme 1 Yetkili Satıcı Fiyatları : satıcı seç → genel (toplu) oran, ürün grubu oranları, ürün tablosunda kalem oranı; uygulanan oran (Kalem > Grup > Genel), satıcı alış fiyatı,
//                                    satıcı alış fiyatı ($ ve ₺ — ₺ fiyatlandırma kuruyla); Kaydet (yalnız değişenler gönderilir), Vazgeç, Excel
// Sütun adları (anlam karışmasın diye): "Satıcı Alış Fiyatı" = Uras Kimya → satıcı ($ / ₺); "Müşteriye Satış Fiyatı" = satıcı → müşteri ($ / € / ₺). Liste fiyatı kavramı yoktur (kaldırıldı).
// Tablolarda üst başlık satırı (tr.fy-grp) sütun gruplarını "kimden kime" ile yazar; grup etiketleri seçili satıcı / müşteri adıyla betikte doldurulur.
// Sekme 2 Müşteri Fiyatları        : kur kartı (USD/TL, EUR/TL piyasa + döviz kâr marjı → fiyatlandırma kuru / paritesi; yalnız yönetici kaydeder); satıcı + müşteri seç (sol liste:
//                                    cari kodu, ad, sınıf, genel %, grup / kalem tanım sayısı) → cari kart özeti, genel oran, grup oranları, ürün tablosunda kalem oranı; satıcı alış
//                                    fiyatı ($, 1. katman) × (1 + oran) = müşteri satış fiyatı ($) + EUR / TL karşılığı; uçtan uca marj; Kaydet, Vazgeç, Excel
// Para birimi: maliyet ve fiyatlar USD (V.paraBirimi); TL / EUR karşılığı yalnız 2. sekmede, kurdaki kaydedilmemiş değerlerle anlık hesaplanır.
// Sekme 3 Özet ve Günlük           : satıcı × grup ve müşteri × grup oran matrisleri; değişiklik günlüğü
// 13 Kas 2026 — dört salt okunur sekme daha (ayrıntı aşağıda "YENİ SEKMELER"): Müşteri Fiyat Ortalamaları · Kâr Oranı Sorgusu · Ürün Fiyat Karşılaştırması · Satış Uyarıları
// Yetki: V.ben.yonetici değilse tüm girişler kilitli (salt okunur). Boş oran = tanım yok (silme). Kaydedince veri yeniden çekilir.
// Yazım kuralı: etiketler Title Case ("Genel Oran", "Kalem", "Tanımsız").
// ============================================================
(() => {
  'use strict';
  const kok = document.getElementById('fy'); if (!kok) return;
  const $ = (s, k) => (k || document).querySelector(s), $$ = (s, k) => Array.from((k || document).querySelectorAll(s));
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const tl = v => (Number(v) || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pct = v => (Number(v) || 0).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 2 }) + '%';
  const iso = d => d.toISOString().slice(0, 10);
  const sekmeli = kok.dataset.sekme === '1';
  let V = null, YONETICI = false, URETICI = '';
  function mesaj(tip, m) { const s = $('#naSonuc'); s.className = 'alert py-2 px-3 mb-2 alert-' + tip; s.innerHTML = m; s.style.display = 'block'; clearTimeout(mesaj.z); mesaj.z = setTimeout(() => s.style.display = 'none', 8000); }
  const csvIndir = (ad, basliklar, satirlar) => { const t = [basliklar, ...satirlar].map(r => r.map(x => `"${String(x ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n'); const b = new Blob(['﻿' + t], { type: 'text/csv;charset=utf-8' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = ad + '_' + iso(new Date()) + '.csv'; a.click(); };
  const sayi = v => (Number(v) || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\./g, '');
  const post = async (url, g) => { const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(g) }); return r.json(); };
  const kaynakRozet = k => `<span class="fy-kaynak ${esc(k)}">${esc(k)}</span>`;
  const sinifRozet = s => `<span class="ck-tip ${s === 'Özel Takip' ? 'ozel' : ''}">${esc(s || '—')}</span>`;
  const iliskiRozet = i => `<span class="ck-tip ${i === 'Grup İçi' ? 'grup' : i === 'İlişkili Cari' ? 'iliskili' : ''}">${esc(i || '—')}</span>`;
  const oranGiris = (id, deger, k, kapsam) => `<input type="number" step="0.01" class="form-control fy-oran" data-k="${esc(k)}" data-kapsam="${kapsam}" data-eski="${deger ?? ''}" value="${deger ?? ''}" placeholder="—" ${YONETICI ? '' : 'disabled'}>`;
  const sayiMi = v => v !== '' && v !== null && v !== undefined && !isNaN(Number(v));

  // ---- oran çözümleme (sunucudaki OranCoz ile aynı kural): Kalem > Grup > Genel
  function oranCoz(oranlar, u) {
    let o = oranlar.find(x => x.kapsam === 'Urun' && x.anahtar.toLowerCase() === u.kod.toLowerCase()); if (o) return { oran: o.oran, kaynak: 'Kalem' };
    o = oranlar.find(x => x.kapsam === 'Grup' && x.anahtar === u.grupAnahtari); if (o) return { oran: o.oran, kaynak: 'Grup' };
    o = oranlar.find(x => x.kapsam === 'Genel'); if (o) return { oran: o.oran, kaynak: 'Genel' };
    return { oran: 0, kaynak: 'Tanımsız' };
  }
  /// Ekrandaki girişlerden (kaydedilmemiş) oran listesi kurar
  function ekranOranlari(genelId, grupKok, tabloId) {
    const l = []; const g = $(genelId).value; if (sayiMi(g)) l.push({ kapsam: 'Genel', anahtar: '', oran: Number(g) });
    $$(grupKok + ' input').forEach(i => { if (sayiMi(i.value)) l.push({ kapsam: 'Grup', anahtar: i.dataset.k, oran: Number(i.value) }); });
    $$(tabloId + ' input.fy-oran').forEach(i => { if (sayiMi(i.value)) l.push({ kapsam: 'Urun', anahtar: i.dataset.k, oran: Number(i.value) }); });
    return l;
  }
  // 13 Kas 2026 — ZİNCİR DİNAMİK: üretici de seçilir (URETICI). Oranlar üretici → satıcı çiftine aittir: varsayılan üreticide st.oranlar, öbürlerinde st.zincir[].
  const saticiOranlari = ad => { const st = V.saticilar.find(x => x.ad === ad); if (!st) return []; if (URETICI === V.uretici) return st.oranlar; const z = (st.zincir || []).find(x => x.uretici === URETICI); return z ? z.oranlar : []; };
  const sOr = s => saticiOranlari(s.ad);
  // müşteri katmanında risk payı %: satıcı alış fiyatının üstüne, kâr oranından ÖNCE eklenir; kalem değeri müşterinin toplu değerini ezer
  const mRisk = (t, u) => { if (!t) return 0; const k = (t.urunRisk || []).find(x => x.kod === u.kod); return k ? Number(k.oran) : Number(t.risk ?? 0); };
  /** zincirde yetkili satıcı olabilen şirketler: üreticinin kendisi hariç */
  const zincirSaticilar = () => V.saticilar.filter(s => s.ad !== URETICI);
  // 13 Kas 2026 — MALİYET BİLEŞENLERİ: Toplam Maliyet = (Üretim Maliyeti + Ambalaj Maliyeti) × (1 + Risk Payı %). Ambalaj ve risk payı toplu (tüm ürünler) ya da kalem kalem
  // girilir; kalem değeri toplu değeri ezer. u.maliyet her zaman GEÇERLİ TOPLAM MALİYETTİR (bütün sekmeler bunu kullanır); u.uretim ham üretim maliyetidir.
  const malEkran = () => { const m = {}; $$('#fyUrunTablo input.fy-mal').forEach(i => { (m[i.dataset.k] = m[i.dataset.k] || {})[i.dataset.alan] = i.value; }); return m; };
  function maliyetUygula(ekran) {
    const ga = sayiMi($('#fyGenelAmbalaj').value) ? Number($('#fyGenelAmbalaj').value) : ambalajOto().usdKg, gr = sayiMi($('#fyGenelRisk').value) ? Number($('#fyGenelRisk').value) : 0;
    V.urunler.forEach(u => {
      const e = ekran && ekran[u.kod], a = e && 'ambalaj' in e ? e.ambalaj : (u.ambalajMaliyeti ?? ''), r = e && 'risk' in e ? e.risk : (u.riskPayi ?? '');
      u.ambalajGiris = a; u.riskGiris = r; u.ambalaj = sayiMi(a) ? Number(a) : ga; u.risk = sayiMi(r) ? Number(r) : gr;
      u.maliyet = Math.round((u.uretim + u.ambalaj) * (1 + u.risk / 100) * 10000) / 10000;
    });
  }
  // toplu ambalaj maliyeti OTOMATİK: seçili ambalaj tipinin son alış fiyatı (KDV DAHİL) ÷ kap kapasitesi ÷ USD/TL; kutuya değer yazılırsa o geçerli olur
  const ambalajOto = () => (V.maliyet.ambalajTipleri || []).find(x => x.kod === $('#fyAmbalajTipi').value) || { usdKg: 0 };
  function ambalajBilgi() { const a = ambalajOto(), elle = sayiMi($('#fyGenelAmbalaj').value); $('#fyGenelAmbalaj').placeholder = sayi(a.usdKg || 0); $('#fyAmbalajBilgi').innerHTML = a.kod ? `<b>${elle ? 'Elle girildi' : 'Otomatik'}</b> · ${esc(a.ad)}: ${tl(a.birimFiyat)} ₺ + KDV % ${Number(a.kdv)} = <b>${tl(a.kdvDahil)} ₺</b> ÷ ${Number(a.kapasiteKg)} kg ÷ USD/TL ${k4(a.kur)} = <b>${k4(a.usdKg)} $ / kg</b>${a.tedarikci ? ' · ' + esc(a.tedarikci) : ''}${a.tarih ? ' · son alış ' + esc(a.tarih) : ' · fiyat listesi'}` : 'Ambalaj alış fiyatı bulunamadı.'; }
  const malDegisen = () => $$('[data-p=satici] .fy-mal').filter(i => (i.value || '') !== (i.dataset.eski || ''));
  /** tablo kaplarını ekranın altına kadar uzatır (yarım ekran boş kalmasın): etkin paneldeki her .fy-kap kendi üst konumundan pencere altına kadar */
  function kapBoyut() { $$('#fy > .na-panel.aktif .fy-kap').forEach(k => { const alt = k.dataset.alt ? Number(k.dataset.alt) : 26; k.style.maxHeight = Math.max(200, window.innerHeight - k.getBoundingClientRect().top - alt) + 'px'; }); }
  const musteriTanimi = (satici, kod) => V.musteriTanimlari.find(m => m.satici === satici && m.cariKodu === kod);
  const saticiFiyati = (oranlar, u) => Math.round(u.maliyet * (1 + oranCoz(oranlar, u).oran / 100) * 100) / 100;
  // Kur: ekrandaki (kaydedilmemiş) değerlerle fiyatlandırma kuru — TL = $ × USD/TL × (1 + marj); EUR = $ ÷ (parite ÷ (1 + marj))
  const r4 = v => Math.round(v * 10000) / 10000;   // sunucudaki FyKur ile aynı 4 hane yuvarlama (parite önce yuvarlanır, sonra marj uygulanır)
  const kurDegerleri = () => { const usd = Number($('#fyKurUsd').value) || V.kur.usdTl, eur = Number($('#fyKurEur').value) || V.kur.eurTl, marj = sayiMi($('#fyKurMarj').value) ? Number($('#fyKurMarj').value) : V.kur.marj; const parite = usd ? r4(eur / usd) : 0; return { usd, eur, marj, fiyatUsdTl: r4(usd * (1 + marj / 100)), parite, fiyatParite: r4(parite / (1 + marj / 100)) }; };
  const tlKarsiligi = usd => { const k = kurDegerleri(); return Math.round(usd * k.fiyatUsdTl * 100) / 100; };
  const eurKarsiligi = usd => { const k = kurDegerleri(); return k.fiyatParite ? Math.round(usd / k.fiyatParite * 100) / 100 : 0; };
  // Kur kutusu "kirli" sayımı sayısal karşılaştırmayla yapılır (41.350 = 41.35); boş kutu kayıtlı değere döner, değişiklik sayılmaz
  const kurKirli = () => $$('.fy-kur-giris').filter(i => sayiMi(i.value) && Number(i.value) !== Number(i.dataset.eski));
  const kurIsaretle = i => i.classList.toggle('degisti', sayiMi(i.value) && Number(i.value) !== Number(i.dataset.eski));
  const k4 = v => (Number(v) || 0).toLocaleString('tr-TR', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  function kurYukle() {
    const k = V.kur; $('#fyKurUsd').value = k.usdTl; $('#fyKurEur').value = k.eurTl; $('#fyKurMarj').value = k.marj;
    $$('.fy-kur-giris').forEach(i => { i.disabled = !YONETICI; i.dataset.eski = i.value; i.classList.remove('degisti'); }); $('#fyKurKaydet').disabled = true; $('#fyKurVazgec').disabled = true;
    kurHesapla();
  }
  function kurHesapla() {
    const k = kurDegerleri(); $('#fyKurFiyatUsd').textContent = k4(k.fiyatUsdTl); $('#fyKurParite').textContent = k4(k.parite); $('#fyKurFiyatParite').textContent = k4(k.fiyatParite);
    const n = kurKirli().length; $('#fyKurKaydet').disabled = !YONETICI || n === 0; $('#fyKurVazgec').disabled = n === 0;
    $('#fyKurNot').textContent = `${V.kur.kaynak} · ${V.kur.tarih} · ${V.kur.guncelleyen || ''}${n ? ' · kaydedilmemiş kur değişikliği: fiyatlar geçici hesaplanıyor' : ''}`;
  }
  function kurVazgec() { const k = V.kur; $('#fyKurUsd').value = k.usdTl; $('#fyKurEur').value = k.eurTl; $('#fyKurMarj').value = k.marj; $$('.fy-kur-giris').forEach(i => i.classList.remove('degisti')); kurHesapla(); cizUrunler(); if (SECILI) cizMUrunler(); }
  async function kurKaydet() {
    const g = { usdTl: Number($('#fyKurUsd').value) || null, eurTl: Number($('#fyKurEur').value) || null, marj: sayiMi($('#fyKurMarj').value) ? Number($('#fyKurMarj').value) : null };
    const j = await post('/FiyatYonetimi/KurKaydet', g); mesaj(j.success ? 'success' : 'danger', esc(j.message)); if (j.success) await yenile(false);   // kaydedildi: sunucu değerleri alınır, taslak korunmaz
  }
  const cariHtml = c => c ? [['Cari Kodu', c.kod], ['Kısa Ad', c.kisaAd], ['Resmi Ünvan', c.resmiUnvan], ['Vergi No', c.vergiNo], ['Cari Sınıfı', c.sinif], ['İlişki Durumu', c.iliskiDurumu], ['Bölge · Ülke · Şehir', [c.bolge, c.ulke, c.sehir].filter(Boolean).join(' · ')], ['Vade / Ödeme Şartı', c.vadeSarti], ['Satış Temsilcisi', c.temsilciler], ['Ana Faaliyet', c.anaFaaliyet], ['Yetkili', c.yetkili], ['Durum', c.durum + (c.durumKaynagi ? ' · ' + c.durumKaynagi : '')]].map(([l, v]) => `<div><div class="l">${l}</div><div class="v">${esc(v || '—')}</div></div>`).join('') : '<div class="na-bos">Cari kart bulunamadı.</div>';
  const degistiIsaretle = i => i.classList.toggle('degisti', (i.value || '') !== (i.dataset.eski || ''));
  const degisenSayisi = kokSec => $$(kokSec + ' input.fy-oran:not(.fy-kur-giris)').filter(i => (i.value || '') !== (i.dataset.eski || '')).length;   // kur kutuları oran sayımına girmez (kendi Kaydet'i var)

  // ================= ORTAK SÜZGEÇ ÇUBUĞU (8 Ara 2026) =================
  // Kullanıcı (Yurt Dışı Satış CRM çubuğunun görüntüsüyle): "Müşteri Fiyat ve Kâr Oranları — tüm filtrelemeler olsun bu raporda".
  // Sekme şeridinin altında tek çubuk (js/suzgec-cubuk.js), bütün sekmelere uygulanır; her süzgeç çoklu seçim, seçenekler kademeli (öbür seçimlere uyan kayıtlardaki değerler + sayı).
  //   Müşteri boyutu · cari kart : Şirket · Ülke · Müşteri · Temsilci · İlişki Durumu · Cari Sınıfı · Cari Rolü · Kart Durumu · Vade Şartı · Bölge → V.musteriler (Cari Master)
  //   Müşteri boyutu · takip     : Risk · Limit Durumu · Satış Durumu · Mutabakat · İşlem Tipi → /Tahsilat/KonsolideTakip satırı (arka planda okunur; okunana dek "Tahsilat Kaydı Yok")
  //   Ürün boyutu                : Faaliyet Ana Grubu · Faaliyet Grubu · Ürün Sınıfı · Ürün Grubu · Ürün Serisi · Ürün Adı → V.urunler
  //   Fiyat satırı               : Oran Kaynağı (Kalem · Grup · Genel · Tanımsız)
  // CRM çubuğundaki Müşteri Durumu · Kaynak · Kayıt Kaynağı CRM kayıtlarına aittir (Cari Master'da yoktur) → bu raporda yok.
  // Arama tek kutu: metin müşteriyle eşleşirse müşterileri, ürünle eşleşirse ürünleri daraltır; ikisiyle de eşleşirse ürün × müşteri satırında birinin uyması yeter.
  // Müşterisi olmayan tabloda (Yetkili Satıcı Fiyatları) müşteri süzgeçleri, ürünü olmayan listede (müşteri listesi) ürün süzgeçleri uygulanmaz; Genel Gider Payı sekmesinde çubuk gizlenir.
  // Sekmeye özgü seçimler (yetkili satıcı, fiyat tanımı, kâr oranı koşulu, dönem, pazar, satan şirket) kendi sekmesinde kalır.
  const SZ_BOS = 'Belirtilmemiş', SZ_TKY = 'Tahsilat Kaydı Yok', bosD = v => v == null || v === '' ? SZ_BOS : String(v);
  let SZ = null, FIN = null;
  const finD = (c, al) => { const k = FIN && FIN[c.kod], v = k ? al(k) : null; return [v == null || v === '' ? SZ_TKY : String(v)]; };
  const SZ_M = {
    sirket: c => [bosD(c.sirket)], ulke: c => [bosD(c.ulke)], musteri: c => [bosD(c.kisaAd)], temsilci: c => { const l = String(c.temsilciler || '').split(', ').filter(Boolean); return l.length ? l : [SZ_BOS]; },
    iliski: c => [bosD(c.iliskiDurumu)], sinif: c => [bosD(c.sinif)], rol: c => [bosD(c.rol)], durum: c => [bosD(c.durum)], vadeSarti: c => [bosD(c.vadeSarti)], bolge: c => [bosD(c.bolge)],
    risk: c => finD(c, k => k.risk), limit: c => finD(c, k => k.limitDurum), satis: c => finD(c, k => k.vf ? (k.vf.satisDurdu ? 'Durduruldu' : 'Açık') : null), mutabakat: c => finD(c, k => k.vf && k.vf.mutabakat),
    tip: c => { const k = FIN && FIN[c.kod]; if (!k) return [SZ_TKY]; const l = [...new Set((k.kalemler || []).map(x => x.islemTipi).filter(Boolean))]; return l.length ? l : ['Açık Fatura Yok']; } };
  // ================= ORTAK ÜRÜN TANIMI (8 Ara 2026) =================
  // Kullanıcı: "Ürün Adı, Ambalaj ve Stok Kodu birbirinden bağımsız içerik bilgileri olarak ayrı kolonlarda yer almalıdır. Aynı ürün, farklı ambalajlarda satıldığı için farklı
  //   stok kodlarına sahip olabilmektedir … Mevcut SAP stok kodları korunmalıdır. Farklı ambalajlara ait stok kartları ortak ürün tanımı altında ilişkilendirilmelidir. Bu
  //   ilişkilendirme yalnızca stok kodunun veya ürün adının metinsel benzerliğine dayanmamalıdır."
  // V.urunTanim (Data/FiyatUrunTanim.cs; kalıcı): urunler [{ id: 'ORT-0001', ad }] + baglar [{ stokKodu, urunId, ambalaj (ambalaj stok kartı kodu), netKg }]. Bağ AÇIK KAYITTIR
  //   (Ürün Tanımları penceresi, yalnız yönetici); kod / ad benzerliğinden bağ türetilmez. Tanımı olmayan stok kartı kendi adıyla tek başına bir üründür, ambalajı "Tanımsız".
  // Fiyat ve kâr oranı tanımları stok kodu (fiyat listesi kalemi) bazında kalır; ürün adı / ambalaj her sekmede ayrı sütundur, Ürün Ekstresi ürün adına göre toplar.
  const AMB_YOK = 'Tanımsız';
  function tanimlar() {
    const t = (V && V.urunTanim) || tanimlar.bos || (tanimlar.bos = { urunler: [], baglar: [] }); if (tanimlar.t === t && tanimlar.v === V) return tanimlar.d;
    const ad = {}, amb = {}, m = {}; t.urunler.forEach(u => { ad[u.id] = u.ad; }); (((V && V.ambalajMaliyet) || {}).kartlar || []).forEach(k => { amb[k.kod.toLowerCase()] = k; });
    t.baglar.forEach(b => { const k = amb[String(b.ambalaj || '').toLowerCase()]; m[String(b.stokKodu).toLowerCase()] = { urunId: b.urunId || '', urunAd: b.urunId ? ad[b.urunId] || '' : '', ambalajKod: b.ambalaj || '', ambalajAd: k ? k.ad : (b.ambalaj || ''), netKg: b.netKg ?? null }; });
    tanimlar.t = t; tanimlar.v = V; return tanimlar.d = { m, amb };
  }
  /** stok kodunun ürün kimliği: ortak ürün (id · ad) ya da tanım yoksa stok kartının kendisi; ambalaj tanımı yoksa "Tanımsız" */
  function urunB(kod, ad) { const b = tanimlar().m[String(kod || '').toLowerCase()]; return { id: b && b.urunId ? b.urunId : 'STOK:' + kod, ad: b && b.urunAd ? b.urunAd : (ad || ''), ambalaj: b && b.ambalajAd ? b.ambalajAd : AMB_YOK, ambalajKod: b ? b.ambalajKod : '', netKg: b ? b.netKg : null, ortak: !!(b && b.urunId) }; }
  const uAd = u => urunB(u.kod, u.ad).ad, uAmb = u => urunB(u.kod, u.ad).ambalaj;
  // üç ayrı hücre: Stok Kodu (SAP kodu; ipucunda stok kartının adı) · Ürün Adı (ortak ürün) · Ambalaj
  const hKod = u => `<b title="Stok Kartı: ${esc(u.ad)}">${esc(u.kod)}</b>`;
  const hEk = b => `<a class="fy-ek" href="/Rapor20?bpCode=${encodeURIComponent(b.cariKod)}" target="_blank" rel="noopener" title="Cari Ekstre'ye Git: ${esc(b.cari)}"><i class="fas fa-file-invoice"></i></a>`;   // Cari Ekstre bağlantısı: müşteri hücresinde, adın yanında
  const hAd = u => `<b>${esc(uAd(u))}</b>${u.hiyerarsi ? `<small>${esc(u.hiyerarsi)}</small>` : ''}`;
  const hAmb = u => { const a = uAmb(u); return a === AMB_YOK ? '<span class="text-muted">Tanımsız</span>' : esc(a); };
  const SZ_U = { anaGrup: u => u.anaGrup, grup: u => u.grup, urunSinif: u => u.urunSinifi, urunGrup: u => u.urunGrubu, urunSeri: u => u.seri, urun: u => uAd(u), ambalaj: u => uAmb(u) };
  const SZ_KAYNAK = ['Kalem', 'Grup', 'Genel', 'Tanımsız'];
  const SZ_ALAN = [{ k: 'sirket', ad: 'Şirket' }, { k: 'ulke', ad: 'Ülke' }, { k: 'musteri', ad: 'Müşteri' }, { k: 'temsilci', ad: 'Temsilci' }, { k: 'iliski', ad: 'İlişki Durumu' }, { k: 'sinif', ad: 'Cari Sınıfı' },
    { k: 'rol', ad: 'Cari Rolü' }, { k: 'durum', ad: 'Kart Durumu' }, { k: 'vadeSarti', ad: 'Vade Şartı' }, { k: 'bolge', ad: 'Bölge' },
    { k: 'anaGrup', ad: 'Faaliyet Ana Grubu' }, { k: 'grup', ad: 'Faaliyet Grubu' }, { k: 'urunSinif', ad: 'Ürün Sınıfı' }, { k: 'urunGrup', ad: 'Ürün Grubu' }, { k: 'urunSeri', ad: 'Ürün Serisi' }, { k: 'urun', ad: 'Ürün Adı' }, { k: 'ambalaj', ad: 'Ambalaj' },
    { k: 'risk', ad: 'Risk' }, { k: 'limit', ad: 'Limit Durumu' }, { k: 'satis', ad: 'Satış Durumu' }, { k: 'mutabakat', ad: 'Mutabakat' }, { k: 'tip', ad: 'İşlem Tipi' }, { k: 'oranKaynak', ad: 'Oran Kaynağı' }];
  const SZ_HIZLI = ['sirket', 'ulke', 'musteri', 'temsilci', 'iliski', 'sinif'];
  const SZ_PANEL = [{ ad: 'Cari Kart', alanlar: ['rol', 'durum', 'vadeSarti', 'bolge'] }, { ad: 'Ürün', alanlar: ['anaGrup', 'grup', 'urunSinif', 'urunGrup', 'urunSeri', 'urun', 'ambalaj'] }, { ad: 'Takip', alanlar: ['risk', 'limit', 'satis', 'mutabakat', 'tip'] }, { ad: 'Fiyat', alanlar: ['oranKaynak'] }];
  const szUy = (S, r, haric) => Object.keys(S).every(k => { const f = SZ.F[k]; return k === haric || !f.length || [].concat(S[k](r)).some(v => f.includes(bosD(v))); });
  /** müşteri (cari kart) / ürün / oran kaynağı süzgece uyuyor mu; haric: seçenek listesi üretilirken kendi süzgeci sayılmaz */
  const uyM = (c, haric) => szUy(SZ_M, c, haric), uyU = (u, haric) => szUy(SZ_U, u, haric), uyK = kaynak => !SZ.F.oranKaynak.length || SZ.F.oranKaynak.includes(kaynak);
  const szAktifM = haric => Object.keys(SZ_M).some(k => k !== haric && SZ.F[k].length);
  /** arama metninin eşleştiği müşteri ve ürün kümeleri (veri ya da metin değişince yeniden kurulur) */
  function araDurum() {
    const q = String(SZ.F.ara || '').toLocaleLowerCase('tr-TR'); if (!q) return null; const ul = urunTum(); if (araDurum.q === q && araDurum.v === V && araDurum.u === ul && araDurum.t === V.urunTanim) return araDurum.d;
    const ic = l => l.join(' ').toLocaleLowerCase('tr-TR').includes(q);
    araDurum.q = q; araDurum.v = V; araDurum.u = ul; araDurum.t = V.urunTanim;
    return araDurum.d = { M: new Set(V.musteriler.filter(c => ic([c.kod, c.kisaAd, c.resmiUnvan, c.sinif, c.temsilciler, c.ulke, c.sehir])).map(c => c.kod)), U: new Set(ul.filter(u => ic([u.kod, u.ad, uAd(u), uAmb(u), u.seri, u.urunGrubu, u.urunSinifi, u.anaGrup, u.grup])).map(u => u.kod)) };
  }
  /** bütün ürünler: fiyat listesindekiler (V.urunler) + fiyat listesinde olmayıp satış faturalarında geçenler (satisUrunu; satış verisi okununca eklenir) — süzgeç seçenekleri, arama, Ürün Ekstresi, Satış Uyarıları */
  function urunTum() {
    if (urunTum.v === V && urunTum.s === SATIS) return urunTum.l;
    const l = V.urunler.slice(), var_ = new Set(l.map(u => u.kod));
    if (SATIS) SATIS.kalem.forEach(x => { if (var_.has(x.k.kod)) return; var_.add(x.k.kod); l.push({ kod: x.k.kod, ad: x.k.ad, anaGrup: x.k.anaGrup, grup: x.k.grup, urunSinifi: x.k.sinif, urunGrubu: x.k.urunGrubu, seri: x.k.seri, birim: x.k.birim, satisUrunu: true }); });
    urunTum.v = V; urunTum.s = SATIS; return urunTum.l = l;
  }
  const araM = c => { const a = araDurum(); return !a || (a.M.size ? a.M.has(c.kod) : a.U.size > 0); };
  const araU = u => { const a = araDurum(); return !a || (a.U.size ? a.U.has(u.kod) : a.M.size > 0); };
  const araMU = (c, u) => { const a = araDurum(); return !a || (a.M.size && a.U.size ? a.M.has(c.kod) || a.U.has(u.kod) : araM(c) && araU(u)); };
  function szSecenek(k) {
    if (!V) return []; if (k === 'oranKaynak') return SZ_KAYNAK.map(v => ({ v }));
    const m = new Map(), ekle = v => m.set(v, (m.get(v) || 0) + 1);
    if (SZ_M[k]) V.musteriler.filter(c => uyM(c, k)).forEach(c => [...new Set(SZ_M[k](c))].forEach(ekle));
    else urunTum().filter(u => uyU(u, k)).forEach(u => ekle(bosD(SZ_U[k](u))));
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'tr-TR')).map(([v, n]) => ({ v, n }));
  }
  /** süzgeç ya da arama değişti: ilk iki sekmenin tabloları + açık sekme yeniden çizilir */
  function szCiz() { if (!V) return; cizUrunler(); musteriListesi(); if (SECILI) cizMUrunler(); const ap = $('#fySekmeler button.aktif')?.dataset.p; if (ap === 'ozet') cizOzet(); if (YENI[ap]) YENI[ap](); kapBoyut(); }
  SZ = window.SuzgecCubuk && $('#fySuzgec')
    ? window.SuzgecCubuk.kur({ kap: $('#fySuzgec'), alanlar: SZ_ALAN, hizli: SZ_HIZLI, gruplar: SZ_PANEL, secenekler: szSecenek, araYer: 'Müşteri, ürün, kod ara…', degisti: () => szCiz(),
        tumIpucu: 'Öbür süzgeçler: cari rolü, kart durumu, vade şartı, bölge, faaliyet ve ürün kırılımı, risk, limit, satış durumu, mutabakat, işlem tipi, oran kaynağı' })
    : { F: Object.assign({ ara: '' }, ...SZ_ALAN.map(a => ({ [a.k]: [] }))), kapat() { }, ayarla() { }, yaz() { } };
  /** tahsilat takip verisi (risk, limit, satış durumu, mutabakat, işlem tipi): ekranın açılışını bekletmez */
  function finYukle() { fetch('/Tahsilat/KonsolideTakip').then(r => r.json()).then(k => { FIN = {}; ((k && k.satirlar) || []).forEach(s => { FIN[s.kod] = s; }); if (['risk', 'limit', 'satis', 'mutabakat', 'tip'].some(a => SZ.F[a].length)) szCiz(); }).catch(() => { }); }

  // ================= HIZLI DÖNEM (8 Ara 2026) =================
  // Kullanıcı: "bu rapora hızlı dönem seçeneği de ekleyelim: Tümü · 90 Gün · 30 Gün veya manuel seçilebilsin". Sekme şeridinin sağında (#fyDonem); tarihli veriye uygulanır:
  // Ürün Ekstresi (fatura tarihi), Satış Uyarıları (fatura tarihi; sekme rozeti dahil), Kâr Oranı Sorgusu'ndaki satış sütunları (Tümü seçiliyken eskisi gibi son 12 ay),
  // Özet ve Günlük › Değişiklik Günlüğü. Fiyat listeleri (oranlar, satıcı alış / müşteri satış fiyatları) tarihsiz olduğundan dönemden etkilenmez.
  /* 8 Ara 2026 (kullanıcı: "belge no ya tıkladığımda fatura incelemesi açılsın"): Tahsilat raporundaki Fatura İncelemesi (/Tahsilat/FaturaDetay) pencerede açılır */
  const fatLink = b => b && b.no ? `<a href="#" class="fy-fat" data-kod="${esc(b.cariKod || '')}" data-no="${esc(b.no)}" title="Fatura İncelemesini Aç">${esc(b.no)}</a>` : '—';
  function fatAc(kod, no) { const u = `/Tahsilat/FaturaDetay?kod=${encodeURIComponent(kod || '')}&no=${encodeURIComponent(no)}`, pn = $('#fyFatPen'); if (!pn) { window.open(u, '_blank', 'noopener'); return; } $('#fyFatAd').textContent = `${no} · ${kod || ''} · Fatura İncelemesi`; $('#fyFatAc').href = u; $('#fyFatIframe').src = u; pn.hidden = false; }
  function fatKapat() { const pn = $('#fyFatPen'); if (!pn || pn.hidden) return; pn.hidden = true; $('#fyFatIframe').src = 'about:blank'; }
  const DONEM = { tip: 'tumu', bas: '', bit: '' };
  const gunIso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const donemde = t => (!DONEM.bas || t >= DONEM.bas) && (!DONEM.bit || t <= DONEM.bit);
  const donemAd = () => DONEM.tip === 'tumu' ? 'Tümü' : DONEM.tip === 'manuel' ? (DONEM.bas ? trh(DONEM.bas) : '…') + ' – ' + (DONEM.bit ? trh(DONEM.bit) : '…') : 'Son ' + DONEM.tip + ' Gün';
  function donemYaz() { if (!$('#fyDonem')) return; $$('#fyDonem [data-d]').forEach(a => a.classList.toggle('sec', a.dataset.d === DONEM.tip)); $('#fyDonBas').value = DONEM.bas; $('#fyDonBit').value = DONEM.bit; }
  /** tip: 'tumu' · '90' · '30' (bugünden geriye gün) · 'manuel' (tarih kutularındaki aralık; ikisi de boşsa Tümü) */
  function donemSec(tip) {
    if (tip === 'tumu') { DONEM.tip = 'tumu'; DONEM.bas = ''; DONEM.bit = ''; }
    else if (tip === 'manuel') { DONEM.bas = $('#fyDonBas').value; DONEM.bit = $('#fyDonBit').value; DONEM.tip = DONEM.bas || DONEM.bit ? 'manuel' : 'tumu'; }
    else { const b = SATIS ? new Date(+SATIS.bugun.slice(0, 4), +SATIS.bugun.slice(5, 7) - 1, +SATIS.bugun.slice(8, 10)) : new Date(), d = new Date(b); d.setDate(d.getDate() - Number(tip)); DONEM.tip = tip; DONEM.bas = gunIso(d); DONEM.bit = gunIso(b); }
    donemYaz(); if (SATIS) SATIS.ozet = null; uyariRozet(); szCiz();
  }

  // ---- sekmeler
  function sekme(p) {
    { const sc = $('#fySuzgec'); if (sc) sc.hidden = p === 'gider' || p === 'ambalaj'; SZ.kapat(); }
    $$('#fySekmeler button').forEach(b => b.classList.toggle('aktif', b.dataset.p === p));
    $$('#fy > .na-panel').forEach(x => x.classList.toggle('aktif', x.dataset.p === p));
    if (V && p === 'ozet') cizOzet();
    if (V && YENI[p]) YENI[p]();
    kapBoyut();
    try { const u = new URL(location.href); if (p === 'satici') u.searchParams.delete('sekme'); else u.searchParams.set('sekme', p); history.replaceState(null, '', u); } catch (e) { /* çerçeve içinde yoksay */ }
  }

  // ================= SEKME 1: YETKİLİ SATICI =================
  function saticiYukle() {
    const s = V.saticilar.find(x => x.ad === $('#fySatici').value); if (!s) return;
    malGenelYukle();
    const sk = $('#fySaticiKutu'); sk.textContent = [s.sirket !== s.ad ? s.sirket : '', s.cariKodu, s.bolge].filter(Boolean).join(' · ') || 'Cari kartı tanımlı değil';
    if (s.cariKodu) { sk.dataset.url = '/CariKart/Musteri?kod=' + encodeURIComponent(s.cariKodu); sk.dataset.baslik = 'Müşteri Cari Kartları'; sk.title = `${s.ad} cari kartını aç (${s.cariKodu})`; } else { delete sk.dataset.url; sk.title = ''; }
    $('#fyGrpAlis').textContent = `Satıcı Alış Fiyatı · ${URETICI} → ${s.ad}`;
    $('#fySaticiNot').textContent = `${s.not || ''} · ${sOr(s).length} oran tanımı · ${s.musteriSayisi} müşteri tanımı`;
    $('#fySaticiCari').innerHTML = cariHtml(s.cari);
    const genel = sOr(s).find(o => o.kapsam === 'Genel');
    $('#fyGenel').value = genel ? genel.oran : ''; $('#fyGenel').dataset.eski = genel ? genel.oran : ''; $('#fyGenel').disabled = !YONETICI; $('#fyGenel').classList.remove('degisti');
    $('#fyGruplar').innerHTML = V.gruplar.map(g => { const o = sOr(s).find(x => x.kapsam === 'Grup' && x.anahtar === g.anahtar); return `<div><b>${esc(g.ad)}<small>${V.urunler.filter(u => u.grupAnahtari === g.anahtar).length} ürün · grup oranı</small></b><span>%</span>${oranGiris('', o ? o.oran : '', g.anahtar, 'Grup')}</div>`; }).join('');
    $$('#fyGruplar input, #fyGenel').forEach(i => i.addEventListener('input', () => { degistiIsaretle(i); cizUrunler(); }));
    cizUrunler();
  }
  function cizUrunler() {
    const s = V.saticilar.find(x => x.ad === $('#fySatici').value); if (!s) return;
    maliyetUygula(malEkran());   // toplam maliyet: ekrandaki (kaydedilmemiş) ambalaj / risk payı değerleriyle
    // kaydedilmemiş ekran değerleriyle hesapla (kalem girişleri tabloda; ilk çizimde sunucu değerleri)
    const kalemler = {}; $$('#fyUrunTablo input.fy-oran').forEach(i => kalemler[i.dataset.k] = i.value);
    const oranlar = [];
    const g = $('#fyGenel').value; if (sayiMi(g)) oranlar.push({ kapsam: 'Genel', anahtar: '', oran: Number(g) });
    $$('#fyGruplar input').forEach(i => { if (sayiMi(i.value)) oranlar.push({ kapsam: 'Grup', anahtar: i.dataset.k, oran: Number(i.value) }); });
    V.urunler.forEach(u => { const v = u.kod in kalemler ? kalemler[u.kod] : (sOr(s).find(x => x.kapsam === 'Urun' && x.anahtar === u.kod) || {}).oran; if (sayiMi(v)) oranlar.push({ kapsam: 'Urun', anahtar: u.kod, oran: Number(v) }); });
    const l = V.urunler.map(u => ({ u, c: oranCoz(oranlar, u) })).map(x => ({ ...x, fiyat: Math.round(x.u.maliyet * (1 + x.c.oran / 100) * 100) / 100 })).filter(x => uyU(x.u) && araU(x.u) && uyK(x.c.kaynak));
    $('#fyUrunTablo tbody').innerHTML = l.map(x => { const u = x.u, eski = (sOr(s).find(o => o.kapsam === 'Urun' && o.anahtar === u.kod) || {}).oran ?? '', kalem = u.kod in kalemler ? kalemler[u.kod] : eski, ae = u.ambalajMaliyeti ?? '', re = u.riskPayi ?? ''; const mal = (alan, deger, eskiD, yer, adim) => `<input type="number" step="${adim}" min="0" class="form-control fy-mal ${String(deger) !== String(eskiD) ? 'degisti' : ''}" data-k="${esc(u.kod)}" data-alan="${alan}" data-eski="${eskiD}" value="${deger}" placeholder="${yer}" title="Boş = toplu değer" ${YONETICI ? '' : 'disabled'}>`; return `<tr data-kod="${esc(u.kod)}"><td>${hKod(u)}</td><td>${hAd(u)}</td><td>${hAmb(u)}</td><td>${esc(u.anaGrup)}<small>${esc(u.grup)}</small></td><td>${esc(u.birim)}</td><td class="s">${tl(u.uretim)}</td><td class="s">${mal('ambalaj', u.ambalajGiris, ae, sayi(u.ambalaj), '0.01')}</td><td class="s">${mal('risk', u.riskGiris, re, sayi(u.risk), '0.5')}</td><td class="s"><b>${tl(u.maliyet)}</b></td><td class="s"><input type="number" step="0.01" class="form-control fy-oran ${String(kalem) !== String(eski) ? 'degisti' : ''}" data-k="${esc(u.kod)}" data-alan="oran" data-kapsam="Urun" data-eski="${eski}" value="${kalem}" placeholder="—" ${YONETICI ? '' : 'disabled'}></td><td class="s"><b>${pct(x.c.oran)}</b></td><td>${kaynakRozet(x.c.kaynak)}</td><td class="s"><b>${tl(x.fiyat)}</b></td><td class="s">${tl(tlKarsiligi(x.fiyat))}</td></tr>`; }).join('') || '<tr><td colspan="14" class="na-bos">Filtreye uyan ürün yok.</td></tr>';
    $$('#fyUrunTablo input.fy-oran, #fyUrunTablo input.fy-mal').forEach(i => i.addEventListener('input', () => { degistiIsaretle(i); cizUrunler.ertele(); }));
    const tm = l.reduce((a, x) => a + x.u.maliyet, 0), tf = l.reduce((a, x) => a + x.fiyat, 0);
    $('#fyTopUretim').textContent = tl(l.reduce((a, x) => a + x.u.uretim, 0)) + ' $'; $('#fyTopAmbalaj').textContent = tl(l.reduce((a, x) => a + x.u.ambalaj, 0)) + ' $';
    $('#fyTopMaliyet').textContent = tl(tm) + ' $'; $('#fyTopFiyat').textContent = tl(tf) + ' $'; $('#fyTopFiyatTl').textContent = tl(tlKarsiligi(tf)) + ' ₺'; $('#fyOrtOran').textContent = tm ? pct((tf / tm - 1) * 100) + ' ort.' : '—';
    $('#fyKurBilgi').textContent = k4(kurDegerleri().fiyatUsdTl) + (kurKirli().length ? ' (kaydedilmemiş)' : '');
    const tanimsiz = l.filter(x => x.c.kaynak === 'Tanımsız').length; const n = degisenSayisi('[data-p=satici]') + malDegisen().length;
    $('#fyDegisiklik').innerHTML = `${l.length} ürün · ${tanimsiz ? `<span class="text-danger">${tanimsiz} ürün tanımsız (kârsız fiyatlanır)</span> · ` : ''}${n ? `<b class="text-warning">${n} kaydedilmemiş değişiklik</b>` : 'Kaydedilmemiş değişiklik yok'}${YONETICI ? '' : ' · salt okunur'}`;
    $('#fyKaydet').disabled = !YONETICI || n === 0;
  }
  cizUrunler.ertele = () => { clearTimeout(cizUrunler.z); cizUrunler.z = setTimeout(() => { const a = document.activeElement; const kod = a && a.dataset ? a.dataset.k : null, alan = a && a.dataset ? a.dataset.alan : null; cizUrunler(); if (kod && alan) { const i = $(`#fyUrunTablo input[data-k="${kod}"][data-alan="${alan}"]`); if (i) { i.focus(); } } }, 600); };
  async function saticiKaydet() {
    const sayiYa = v => sayiMi(v) ? Number(v) : null, mesajlar = []; let hata = false;
    // 1) maliyet bileşenleri (toplu ambalaj, toplu risk payı, değişen kalemler)
    const md = malDegisen();
    if (md.length) {
      const kodlar = [...new Set(md.filter(i => i.dataset.k).map(i => i.dataset.k))], al = (k, alan) => { const i = $(`#fyUrunTablo input.fy-mal[data-k="${k}"][data-alan="${alan}"]`); return i ? sayiYa(i.value) : null; };
      const j = await post('/FiyatYonetimi/MaliyetKaydet', { ambalajTipi: $('#fyAmbalajTipi').value, genelAmbalaj: sayiYa($('#fyGenelAmbalaj').value), genelRisk: sayiYa($('#fyGenelRisk').value), urunler: kodlar.map(k => ({ kod: k, ambalaj: al(k, 'ambalaj'), risk: al(k, 'risk') })) });
      mesajlar.push(esc(j.message)); if (!j.success) hata = true;
    }
    // 2) kâr oranları (seçili üretici → satıcı zinciri)
    if (!hata && degisenSayisi('[data-p=satici]')) {
      const g = { uretici: URETICI, satici: $('#fySatici').value, genel: sayiYa($('#fyGenel').value), gruplar: $$('#fyGruplar input').map(i => ({ anahtar: i.dataset.k, oran: sayiYa(i.value) })), urunler: $$('#fyUrunTablo input.fy-oran').filter(i => (i.value || '') !== (i.dataset.eski || '')).map(i => ({ anahtar: i.dataset.k, oran: sayiYa(i.value) })) };
      const j = await post('/FiyatYonetimi/SaticiKaydet', g); mesajlar.push(esc(j.message)); if (!j.success) hata = true;
    }
    mesaj(hata ? 'danger' : 'success', mesajlar.join(' · ') || 'Değişiklik yok.'); if (!hata) await yenile();
  }
  async function saticiExcel() {
    if (!window.TabloExcel) { mesaj('danger', 'Excel bileşeni yüklenemedi.'); return; }
    const k = kurDegerleri();
    try { await TabloExcel.indir('yetkili_satici_fiyat_listesi_' + $('#fySatici').value.replace(/\s+/g, '_'), [{ tablo: '#fyUrunTablo', ad: 'Satıcı Fiyat Listesi', baslik: `Yetkili Satıcı Fiyat Listesi · ${URETICI} → ${$('#fySatici').value}`, altBaslik: `Toplam maliyet = (üretim + ambalaj) × (1 + risk payı) · fiyatlandırma kuru USD/TL ${k4(k.fiyatUsdTl)}${kurKirli().length ? ' (kaydedilmemiş ekran değeri)' : ''}` }]); } catch (x) { mesaj('danger', 'Excel üretilemedi: ' + esc(x.message)); }
  }

  // ================= SEKME 2: MÜŞTERİ =================
  let SECILI = null;
  function musteriListesi() {
    const satici = $('#fyMSatici').value, tf = $('#fyMTanim').value;
    const l = V.musteriler.map(c => ({ c, t: musteriTanimi(satici, c.kod) })).filter(x => uyM(x.c) && araM(x.c) && (!tf || (tf === 'var') === !!x.t));
    $('#fyMusteriListe tbody').innerHTML = l.map(x => { const genel = x.t ? x.t.oranlar.find(o => o.kapsam === 'Genel') : null; return `<tr class="tik ${SECILI === x.c.kod ? 'secili' : ''}" data-kod="${esc(x.c.kod)}"><td><b>${esc(x.c.kod)}</b></td><td>${esc(x.c.kisaAd)}<br><small class="text-muted">${esc(x.c.bolge)} · ${esc(x.c.ulke)}</small></td><td>${sinifRozet(x.c.sinif)}</td><td class="s">${genel ? pct(genel.oran) : '<span class="text-muted">—</span>'}</td><td class="s">${x.t ? `${x.t.oranlar.filter(o => o.kapsam === 'Grup').length} / ${x.t.oranlar.filter(o => o.kapsam === 'Urun').length}` : '<span class="text-muted">Tanımsız</span>'}</td></tr>`; }).join('') || '<tr><td colspan="5" class="na-bos">Müşteri yok.</td></tr>';
    $$('#fyMusteriListe tr.tik').forEach(r => r.addEventListener('click', () => { SECILI = r.dataset.kod; musteriListesi(); musteriYukle(); }));
    $('#fyMListeNot').textContent = `${l.length} müşteri · ${V.musteriTanimlari.filter(m => m.satici === satici).length} tanımlı`;
    $('#fyNMusteri').textContent = V.musteriTanimlari.length;
    // (satıcı kutusu üst zincir şeridine taşındı)
    $('#fyMGrpAlis').textContent = `Satıcı Alış Fiyatı · ${URETICI} → ${satici}`; if (!SECILI) $('#fyMGrpSatis').textContent = `Müşteriye Satış Fiyatı · ${satici} → Müşteri`;
  }
  function musteriYukle() {
    const satici = $('#fyMSatici').value, c = V.musteriler.find(x => x.kod === SECILI);
    const mk = $('#fyMMusteriKutu');
    if (!c) { $('#fyMCari').innerHTML = '<div class="na-bos" style="grid-column:1/-1">Soldaki listeden müşteri seçin.</div>'; mk.innerHTML = '<i class="fas fa-user me-1"></i>Müşteri<small>Seçilmedi · soldaki listeden seçin</small>'; delete mk.dataset.url; mk.dataset.git = 'musteri|#fyMusteriListe'; mk.title = 'Müşteri seçmek için listeye git'; $('#fyMGruplar').innerHTML = ''; $('#fyMUrunTablo tbody').innerHTML = '<tr><td colspan="14" class="na-bos">Müşteri seçilmedi.</td></tr>'; $('#fyMGenel').value = ''; $('#fyMGenel').disabled = true; $('#fyMGenelRisk').value = ''; $('#fyMGenelRisk').disabled = true; $('#fyMKaydet').disabled = true; $('#fyMDegisiklik').textContent = ''; return; }
    const t = musteriTanimi(satici, c.kod) || { oranlar: [] };
    mk.innerHTML = `<i class="fas fa-user me-1"></i>${esc(c.kod)} · ${esc(c.kisaAd)}<small>${esc(c.sinif)} · ${esc(c.iliskiDurumu)}${t.zaman ? ' · son kayıt ' + esc(t.zaman) + ' ' + esc(t.kullanici) : ' · tanım yok'}</small>`;
    delete mk.dataset.git; mk.dataset.url = '/CariKart/Musteri?kod=' + encodeURIComponent(c.kod); mk.dataset.baslik = 'Müşteri Cari Kartları'; mk.title = `${c.kisaAd} cari kartını aç (${c.kod})`;
    $('#fyMGrpAlis').textContent = `Satıcı Alış Fiyatı · ${URETICI} → ${satici}`; $('#fyMGrpSatis').textContent = `Müşteriye Satış Fiyatı · ${satici} → ${c.kisaAd}`;
    $('#fyMCari').innerHTML = cariHtml(c);
    const genel = t.oranlar.find(o => o.kapsam === 'Genel');
    $('#fyMGenel').value = genel ? genel.oran : ''; $('#fyMGenel').dataset.eski = genel ? genel.oran : ''; $('#fyMGenel').disabled = !YONETICI; $('#fyMGenel').classList.remove('degisti');
    { const gr = $('#fyMGenelRisk'); gr.value = t.risk ?? ''; gr.dataset.eski = gr.value; gr.disabled = !YONETICI; gr.classList.remove('degisti'); }
    $('#fyMGruplar').innerHTML = V.gruplar.map(g => { const o = t.oranlar.find(x => x.kapsam === 'Grup' && x.anahtar === g.anahtar); const faal = (c.faaliyetGruplari || []).includes(g.anahtar); return `<div style="${faal ? 'border-color:#fdba74' : ''}"><b>${esc(g.ad)}<small>${faal ? 'Müşterinin faaliyet grubu' : 'Grup oranı'}</small></b><span>%</span>${oranGiris('', o ? o.oran : '', g.anahtar, 'Grup')}</div>`; }).join('');
    $$('#fyMGruplar input, #fyMGenel').forEach(i => i.addEventListener('input', () => { degistiIsaretle(i); cizMUrunler(); }));
    cizMUrunler();
  }
  function cizMUrunler() {
    const satici = $('#fyMSatici').value, c = V.musteriler.find(x => x.kod === SECILI); if (!c) return;
    const t = musteriTanimi(satici, c.kod) || { oranlar: [] }, sOran = saticiOranlari(satici);
    const kalemler = {}; $$('#fyMUrunTablo input.fy-oran').forEach(i => kalemler[i.dataset.k] = i.value);
    const oranlar = []; const g = $('#fyMGenel').value; if (sayiMi(g)) oranlar.push({ kapsam: 'Genel', anahtar: '', oran: Number(g) });
    $$('#fyMGruplar input').forEach(i => { if (sayiMi(i.value)) oranlar.push({ kapsam: 'Grup', anahtar: i.dataset.k, oran: Number(i.value) }); });
    V.urunler.forEach(u => { const v = u.kod in kalemler ? kalemler[u.kod] : (t.oranlar.find(x => x.kapsam === 'Urun' && x.anahtar === u.kod) || {}).oran; if (sayiMi(v)) oranlar.push({ kapsam: 'Urun', anahtar: u.kod, oran: Number(v) }); });
    const riskler = {}; $$('#fyMUrunTablo input.fy-mrisk').forEach(i => riskler[i.dataset.k] = i.value); const gRisk = sayiMi($('#fyMGenelRisk').value) ? Number($('#fyMGenelRisk').value) : 0;
    const riskCoz = u => { const eski = ((t.urunRisk || []).find(x => x.kod === u.kod) || {}).oran ?? '', giris = u.kod in riskler ? riskler[u.kod] : eski; return { eski, giris, deger: sayiMi(giris) ? Number(giris) : gRisk }; };
    const l = V.urunler.map(u => { const alis = saticiFiyati(sOran, u), mc = oranCoz(oranlar, u), rk = riskCoz(u), satis = Math.round(alis * (1 + rk.deger / 100) * (1 + mc.oran / 100) * 100) / 100; return { u, alis, mc, rk, satis }; }).filter(x => uyU(x.u) && araU(x.u) && uyK(x.mc.kaynak));
    // EUR / TL karşılığı: fiyatlandırma kuru (piyasa + döviz kâr marjı) — sunucudaki FyKur.TlKarsiligi / EurKarsiligi ile aynı formül
    $('#fyMUrunTablo tbody').innerHTML = l.map(x => { const u = x.u, eski = (t.oranlar.find(o => o.kapsam === 'Urun' && o.anahtar === u.kod) || {}).oran ?? '', kalem = u.kod in kalemler ? kalemler[u.kod] : eski; return `<tr data-kod="${esc(u.kod)}"><td>${hKod(u)}</td><td>${hAd(u)}</td><td>${hAmb(u)}</td><td>${esc(u.anaGrup)}<small>${esc(u.grup)}</small></td><td class="s">${tl(x.alis)}<small>${pct(oranCoz(sOran, u).oran)} ${esc(oranCoz(sOran, u).kaynak)}</small></td><td class="s">${tl(tlKarsiligi(x.alis))}</td><td class="s"><input type="number" step="0.5" min="0" class="form-control fy-mrisk ${String(x.rk.giris) !== String(x.rk.eski) ? 'degisti' : ''}" data-k="${esc(u.kod)}" data-alan="risk" data-eski="${x.rk.eski}" value="${x.rk.giris}" placeholder="${sayi(gRisk)}" title="Boş = müşterinin toplu risk payı" ${YONETICI ? '' : 'disabled'}></td><td class="s"><input type="number" step="0.01" class="form-control fy-oran ${String(kalem) !== String(eski) ? 'degisti' : ''}" data-k="${esc(u.kod)}" data-alan="oran" data-kapsam="Urun" data-eski="${eski}" value="${kalem}" placeholder="—" ${YONETICI ? '' : 'disabled'}></td><td class="s"><b>${pct(x.mc.oran)}</b></td><td>${kaynakRozet(x.mc.kaynak)}</td><td class="s"><b>${tl(x.satis)}</b></td><td class="s">${tl(eurKarsiligi(x.satis))}</td><td class="s">${tl(tlKarsiligi(x.satis))}</td><td class="s">${pct((x.satis / u.maliyet - 1) * 100)}</td></tr>`; }).join('') || '<tr><td colspan="14" class="na-bos">Filtreye uyan ürün yok.</td></tr>';
    $$('#fyMUrunTablo input.fy-oran, #fyMUrunTablo input.fy-mrisk').forEach(i => i.addEventListener('input', () => { degistiIsaretle(i); cizMUrunler.ertele(); }));
    const ta = l.reduce((a, x) => a + x.alis, 0), ts = l.reduce((a, x) => a + x.satis, 0), tm = l.reduce((a, x) => a + x.u.maliyet, 0);
    $('#fyMTopAlis').textContent = tl(ta) + ' $'; $('#fyMTopAlisTl').textContent = tl(tlKarsiligi(ta)) + ' ₺'; $('#fyMTopSatis').textContent = tl(ts) + ' $'; $('#fyMTopEur').textContent = tl(eurKarsiligi(ts)) + ' €'; $('#fyMTopTl').textContent = tl(tlKarsiligi(ts)) + ' ₺'; $('#fyMOrtOran').textContent = ta ? pct((ts / ta - 1) * 100) + ' ort.' : '—'; $('#fyMOrtMarj').textContent = tm ? pct((ts / tm - 1) * 100) : '—';
    const tanimsiz = l.filter(x => x.mc.kaynak === 'Tanımsız').length, n = degisenSayisi('[data-p=musteri]') + mRiskDegisen().length;
    $('#fyMDegisiklik').innerHTML = `${l.length} ürün · ${tanimsiz ? `<span class="text-danger">${tanimsiz} ürün tanımsız (satıcı alış fiyatına, kârsız)</span> · ` : ''}${n ? `<b class="text-warning">${n} kaydedilmemiş değişiklik</b>` : 'Kaydedilmemiş değişiklik yok'}${YONETICI ? '' : ' · salt okunur'}`;
    $('#fyMKaydet').disabled = !YONETICI || n === 0;
  }
  cizMUrunler.ertele = () => { clearTimeout(cizMUrunler.z); cizMUrunler.z = setTimeout(() => { const a = document.activeElement; const kod = a && a.dataset ? a.dataset.k : null, alan = a && a.dataset ? a.dataset.alan : null; cizMUrunler(); if (kod && alan) { const i = $(`#fyMUrunTablo input[data-k="${kod}"][data-alan="${alan}"]`); if (i) i.focus(); } }, 600); };
  const mRiskDegisen = () => $$('[data-p=musteri] .fy-mrisk').filter(i => (i.value || '') !== (i.dataset.eski || ''));
  async function musteriKaydet() {
    if (!SECILI) return;
    const g = { satici: $('#fyMSatici').value, cariKodu: SECILI, genel: sayiMi($('#fyMGenel').value) ? Number($('#fyMGenel').value) : null, gruplar: $$('#fyMGruplar input').map(i => ({ anahtar: i.dataset.k, oran: sayiMi(i.value) ? Number(i.value) : null })), urunler: $$('#fyMUrunTablo input.fy-oran').filter(i => (i.value || '') !== (i.dataset.eski || '')).map(i => ({ anahtar: i.dataset.k, oran: sayiMi(i.value) ? Number(i.value) : null })),
      riskGonderildi: true, risk: sayiMi($('#fyMGenelRisk').value) ? Number($('#fyMGenelRisk').value) : null, urunRiskler: $$('#fyMUrunTablo input.fy-mrisk').filter(i => (i.value || '') !== (i.dataset.eski || '')).map(i => ({ anahtar: i.dataset.k, oran: sayiMi(i.value) ? Number(i.value) : null })) };
    const j = await post('/FiyatYonetimi/MusteriKaydet', g); mesaj(j.success ? 'success' : 'danger', esc(j.message)); if (j.success) await yenile();
  }
  async function musteriExcel() {
    const c = V.musteriler.find(x => x.kod === SECILI); if (!c) { mesaj('warning', 'Önce müşteri seçin.'); return; }
    if (!window.TabloExcel) { mesaj('danger', 'Excel bileşeni yüklenemedi.'); return; }
    const k = kurDegerleri();
    try { await TabloExcel.indir('musteri_fiyat_listesi_' + c.kod, [{ tablo: '#fyMUrunTablo', ad: 'Müşteri Fiyat Listesi', baslik: `Müşteri Fiyat Listesi · ${c.kod} ${c.kisaAd} · ${URETICI} → ${$('#fyMSatici').value}`, altBaslik: `Satış fiyatı = satıcı alış fiyatı × (1 + risk payı) × (1 + kâr oranı) · fiyatlandırma kuru USD/TL ${k4(k.fiyatUsdTl)} · EUR paritesi ${k4(k.fiyatParite)}${kurKirli().length ? ' (kaydedilmemiş ekran değeri)' : ''}` }]); } catch (x) { mesaj('danger', 'Excel üretilemedi: ' + esc(x.message)); }
  }
  function ac(url, baslik) { if (window.top && window.top !== window && typeof window.top.portalSekmeAc === 'function') window.top.portalSekmeAc(baslik, url); else window.open(url + (sekmeli ? (url.includes('?') ? '&' : '?') + '_sekme=1' : ''), '_blank'); }

  // ================= SEKME 3: ÖZET VE GÜNLÜK =================
  function cizOzet() {
    const bas = `<tr><th>Yetkili Satıcı</th><th class="s">Genel</th>${V.gruplar.map(g => `<th class="s">${esc(g.ad)}</th>`).join('')}<th class="s">Kalem Tanımı</th><th class="s">Ort. Oran</th><th class="s">Müşteri</th></tr>`;
    $('#fySaticiMatris thead').innerHTML = bas;
    $('#fySaticiMatris tbody').innerHTML = zincirSaticilar().map(s => { const genel = sOr(s).find(o => o.kapsam === 'Genel'); const tm = V.urunler.reduce((a, u) => a + u.maliyet, 0), tf = V.urunler.reduce((a, u) => a + saticiFiyati(sOr(s), u), 0); return `<tr><td><b>${esc(s.ad)}</b><br><small class="text-muted">${esc(s.cariKodu)} · ${esc(s.bolge)}</small></td><td class="s">${genel ? pct(genel.oran) : '—'}</td>${V.gruplar.map(g => { const o = sOr(s).find(x => x.kapsam === 'Grup' && x.anahtar === g.anahtar); return `<td class="s">${o ? `<b>${pct(o.oran)}</b>` : genel ? `<span class="text-muted">${pct(genel.oran)}</span>` : '<span class="text-danger">—</span>'}</td>`; }).join('')}<td class="s">${sOr(s).filter(o => o.kapsam === 'Urun').length}</td><td class="s">${pct((tf / tm - 1) * 100)}</td><td class="s">${s.musteriSayisi}</td></tr>`; }).join('');
    const satici = $('#fyOSatici').value, sOran = saticiOranlari(satici);
    $('#fyMusteriMatris thead').innerHTML = `<tr><th>Müşteri</th><th>Cari Sınıfı</th><th class="s">Genel</th>${V.gruplar.map(g => `<th class="s">${esc(g.ad)}</th>`).join('')}<th class="s">Kalem</th><th class="s">Ort. Uçtan Uca Marj</th><th>Son Kayıt</th></tr>`;
    const suzVar = szAktifM() || !!SZ.F.ara, ml = V.musteriTanimlari.filter(m => { if (m.satici !== satici) return false; const c = V.musteriler.find(x => x.kod === m.cariKodu); return c ? uyM(c) && araM(c) : !suzVar; });   // ortak süzgeç çubuğu: müşteri süzgeçleri
    // (boş satır colspan: 6 sabit sütun + grup sütunları)
    $('#fyMusteriMatris tbody').innerHTML = ml.map(m => { const c = V.musteriler.find(x => x.kod === m.cariKodu) || {}; const genel = m.oranlar.find(o => o.kapsam === 'Genel'); const tm = V.urunler.reduce((a, u) => a + u.maliyet, 0), ts = V.urunler.reduce((a, u) => a + saticiFiyati(sOran, u) * (1 + mRisk(m, u) / 100) * (1 + oranCoz(m.oranlar, u).oran / 100), 0); return `<tr><td><b>${esc(m.cariKodu)}</b> · ${esc(c.kisaAd || '')}</td><td>${sinifRozet(c.sinif)} ${iliskiRozet(c.iliskiDurumu)}</td><td class="s">${genel ? pct(genel.oran) : '—'}</td>${V.gruplar.map(g => { const o = m.oranlar.find(x => x.kapsam === 'Grup' && x.anahtar === g.anahtar); return `<td class="s">${o ? `<b>${pct(o.oran)}</b>` : genel ? `<span class="text-muted">${pct(genel.oran)}</span>` : '<span class="text-danger">—</span>'}</td>`; }).join('')}<td class="s">${m.oranlar.filter(o => o.kapsam === 'Urun').length}</td><td class="s">${pct((ts / tm - 1) * 100)}</td><td><small>${esc(m.zaman)} · ${esc(m.kullanici)}</small></td></tr>`; }).join('') || `<tr><td colspan="${6 + V.gruplar.length}" class="na-bos">${suzVar ? 'Süzgece uyan müşteri tanımı yok.' : esc(satici) + ' için müşteri tanımı yok.'}</td></tr>`;
    $('#fyAudit tbody').innerHTML = V.audit.filter(a => donemde(a.zaman.slice(6, 10) + '-' + a.zaman.slice(3, 5) + '-' + a.zaman.slice(0, 2))).map(a => `<tr><td>${esc(a.zaman)}</td><td>${esc(a.kullanici)}</td><td>${esc(a.katman)}</td><td>${esc(a.hedef)}</td><td>${esc(a.alan)}</td><td class="s">${esc(a.eski || '—')}</td><td class="s"><b>${esc(a.yeni || '(silindi)')}</b></td></tr>`).join('') || '<tr><td colspan="7" class="na-bos">Kayıt yok.</td></tr>';
  }

  // ================= YENİ SEKMELER (13 Kas 2026) =================
  // Müşteri Fiyat Ortalamaları : seçili yetkili satıcının TÜM müşterilerine fiyat listesi ortalamaları tek tabloda (grup grup ortalama fiyat + marj, genel ortalama, en düşük / en yüksek marj)
  // Kâr Oranı Sorgusu          : % eşiği girilir → kâr oranı eşiğin altında (ya da üstünde) kalan ÜRÜN × MÜŞTERİ fiyatları; ürün / grup / müşteri araması; istenirse yalnız satışı olanlar
  // Ürün Fiyat Karşılaştırması : aynı ürün müşteriler arasında kaça fiyatlanmış — en düşük / en yüksek fiyat ve müşterisi, fark %
  // Satış Uyarıları            : şirket + minimum kâr oranı → kesilen satış faturalarında (Konsolide Satış Raporu verisi) kâr oranı minimumun altında kalan kalemler; sekmede uyarı sayısı
  // Kâr oranı bu ekranın tanımıyla MALİYET ÜZERİNDENDİR: (fiyat ÷ maliyet − 1). Yeni sekmeler yalnız okur; oranlar ilk iki sekmeden kaydedilir.
  const TRL = 'tr-TR', kck = s => String(s ?? '').toLocaleLowerCase(TRL), topl = a => a.reduce((x, y) => x + (Number(y) || 0), 0);
  const tam = v => (Number(v) || 0).toLocaleString(TRL, { maximumFractionDigits: 0 });
  const trh = s => s ? s.slice(8, 10) + '.' + s.slice(5, 7) + '.' + s.slice(0, 4) : '';
  const fiyatSatiri = (satici, c, u, sOran, t) => { const alis = saticiFiyati(sOran, u), mc = oranCoz(t ? t.oranlar : [], u), risk = mRisk(t, u), satis = Math.round(alis * (1 + risk / 100) * (1 + mc.oran / 100) * 100) / 100; return { satici, c, u, t, alis, mc, risk, satis, marj: u.maliyet ? (satis / u.maliyet - 1) * 100 : 0 }; };
  const marjRenk = v => v < 0 ? 'fy-fark negatif' : '';

  // ---- ortak liste çizici: başlığa tıklayınca sıralama, dip satırı, satır sınırı (Excel'de sınır kalkar)
  const LD = {};
  function listeCiz(id, kol, rows, o = {}) {
    const d = LD[id] || (LD[id] = { k: o.sira || null, y: o.yon || 1 }), tablo = $(id);
    if (d.k) { const c = kol.find(x => x.k === d.k); if (c) rows = rows.slice().sort((a, b) => { const x = c.v(a), y = c.v(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), TRL, { numeric: true })) * d.y; }); }
    const limit = d.tum ? Infinity : (o.limit || 500), goster = rows.slice(0, limit);
    $('thead', tablo).innerHTML = (o.grup || '') + `<tr>${kol.map(c => `<th data-k="${c.k}" class="${c.s ? 's ' : ''}${d.k === c.k ? (d.y > 0 ? 'art' : 'azal') : ''}" title="${esc(c.ac || c.ad)}${c.ik ? '' : ' · sıralamak için tıklayın'}">${c.ik ? c.adHtml : esc(c.ad)}</th>`).join('')}</tr>`;
    const govde = goster.map((r, i) => `<tr class="${o.tik ? 'tik' : ''}" data-i="${i}">${kol.map(c => `<td class="${c.s ? 's' : ''}">${c.h ? c.h(r) : esc(c.v(r))}</td>`).join('')}</tr>`).join('');
    $('tbody', tablo).innerHTML = (govde + (rows.length > goster.length ? `<tr><td colspan="${kol.length}" class="na-bos">İlk ${tam(limit)} satır gösteriliyor (toplam ${tam(rows.length)}). Süzgeçle daraltın; Excel tümünü içerir.</td></tr>` : '')) || `<tr><td colspan="${kol.length}" class="na-bos">${esc(o.bos || 'Kayıt yok.')}</td></tr>`;
    $('tfoot', tablo).innerHTML = o.dip && rows.length ? `<tr>${o.dip(rows)}</tr>` : '';
    tablo._rows = goster; tablo._ciz = o.yeniden; tablo._tik = o.tik;
  }
  kok.addEventListener('click', e => {
    const th = e.target.closest('table.fy-liste thead tr:not(.fy-grp) th[data-k]');
    if (th) { const t = th.closest('table'), d = LD['#' + t.id]; if (!d || !th.dataset.k) return; d.y = d.k === th.dataset.k ? -d.y : (th.classList.contains('s') ? -1 : 1); d.k = th.dataset.k; if (t._ciz) t._ciz(); return; }
    const tr = e.target.closest('table.fy-liste tbody tr.tik'); if (!tr || e.target.closest('a,button,input')) return; const t = tr.closest('table'), r = t._rows && t._rows[+tr.dataset.i]; if (r && t._tik) t._tik(r);
  });
  async function listeExcel(id, dosya, ad, alt) {
    if (!window.TabloExcel) { mesaj('danger', 'Excel bileşeni yüklenemedi.'); return; }
    const d = LD[id], t = $(id); if (!d) return; d.tum = true; t._ciz();
    try { await TabloExcel.indir(dosya, [{ tablo: id, ad, baslik: 'Müşteri Fiyat ve Kâr Oranları · ' + ad, altBaslik: alt }]); } catch (x) { mesaj('danger', 'Excel üretilemedi: ' + esc(x.message)); }
    d.tum = false; t._ciz();
  }
  /** müşteri fiyat listesine git (Müşteri Fiyatları sekmesi): satıcı + müşteri seçilir, isteğe bağlı ürün araması doldurulur */
  function musteriyeGit(satici, kod, urun) { if ($('#fySatici').value !== satici) { $('#fySatici').value = satici; saticiYay(); $('#fyUrunTablo tbody').innerHTML = ''; saticiYukle(); } SECILI = kod; musteriListesi(); $('#fyMUrunTablo tbody').innerHTML = ''; musteriYukle(); sekme('musteri');
    if (urun) { const tr = $$('#fyMUrunTablo tbody tr').find(x => x.dataset.kod === urun); if (tr) { tr.classList.add('fy-odak'); tr.scrollIntoView({ block: 'center' }); } } }   // geldiği ürün satırı vurgulanır (süzgeç değişmez)

  // ================= MÜŞTERİ FİYAT ORTALAMALARI =================
  function cizOrtalama() {
    const satici = $('#fyOrtSatici').value, tf = $('#fyOrtTanim').value, pb = $('#fyOrtPb').value, saticilar = satici ? [satici] : zincirSaticilar().map(s => s.ad), urn = V.urunler.filter(u => uyU(u) && araU(u));   // ortalamalar süzgece uyan ürünler üzerinden
    const cevir = usd => pb === 'TL' ? tlKarsiligi(usd) : pb === 'EUR' ? eurKarsiligi(usd) : usd, sem = pb === 'TL' ? '₺' : pb === 'EUR' ? '€' : '$';
    const rows = saticilar.flatMap(sat => { const sOran = saticiOranlari(sat); return V.musteriler.filter(c => urn.length && uyM(c) && araM(c)).map(c => {
      const t = musteriTanimi(sat, c.kod), l = urn.map(u => fiyatSatiri(sat, c, u, sOran, t));
      const ts = topl(l.map(x => x.satis)), ta = topl(l.map(x => x.alis)), tm = topl(l.map(x => x.u.maliyet)), g = {};
      V.gruplar.forEach(gr => { const gl = l.filter(x => x.u.grupAnahtari === gr.anahtar), s = topl(gl.map(x => x.satis)), m = topl(gl.map(x => x.u.maliyet)); g[gr.anahtar] = { n: gl.length, ort: gl.length ? s / gl.length : 0, marj: m ? (s / m - 1) * 100 : 0 }; });
      const sirali = l.slice().sort((a, b) => a.marj - b.marj), genel = t ? t.oranlar.find(o => o.kapsam === 'Genel') : null;
      return { satici: sat, c, t, g, ort: l.length ? ts / l.length : 0, mOran: ta ? (ts / ta - 1) * 100 : 0, marj: tm ? (ts / tm - 1) * 100 : 0, enDusuk: sirali[0], enYuksek: sirali[sirali.length - 1], genel: genel ? genel.oran : null, nGrup: t ? t.oranlar.filter(o => o.kapsam === 'Grup').length : 0, nKalem: t ? t.oranlar.filter(o => o.kapsam === 'Urun').length : 0 };
    }); }).filter(r => !tf || (tf === 'var') === !!r.t);
    const uc = x => x ? `<b class="${marjRenk(x.marj)}">${pct(x.marj)}</b><small>${esc(x.u.ad)}</small>` : '—';
    const kol = [
      { k: 'ad', ad: 'Müşteri', v: r => r.c.kisaAd, h: r => `<b style="white-space:nowrap">${esc(r.c.kisaAd)}</b><small>${esc(r.c.kod)}</small>` },
      { k: 'satici', ad: 'Yetkili Satıcı', v: r => r.satici },
      { k: 'sinif', ad: 'Cari Sınıfı', v: r => r.c.sinif, h: r => sinifRozet(r.c.sinif) },
      { k: 'ulke', ad: 'Bölge · Ülke', v: r => (r.c.bolge || '') + ' ' + (r.c.ulke || ''), h: r => esc([r.c.bolge, r.c.ulke].filter(Boolean).join(' · ')) },
      { k: 'temsilci', ad: 'Satış Temsilcisi', v: r => r.c.temsilciler || '' },
      { k: 'genel', ad: 'Genel Oran', s: 1, v: r => r.t ? (r.genel ?? -1) : -2, h: r => r.t ? (r.genel != null ? pct(r.genel) : '—') : '<span class="text-danger">Tanımsız</span>' },
      ...V.gruplar.map(gr => ({ k: 'g_' + gr.anahtar, ad: gr.ad, ac: `${gr.ad}: ortalama müşteri satış fiyatı (${sem}) ve grubun uçtan uca marjı`, s: 1, v: r => r.g[gr.anahtar].ort, h: r => { const x = r.g[gr.anahtar], faal = (r.c.faaliyetGruplari || []).includes(gr.anahtar); return x.n ? `<b>${tl(cevir(x.ort))} ${sem}</b><small class="${faal ? 'faal' : ''}">${pct(x.marj)}${faal ? ' · Faaliyet Grubu' : ''}</small>` : '—'; } })),
      { k: 'ort', ad: `Ort. Satış Fiyatı (${sem})`, ac: 'Fiyat listesindeki bütün ürünlerin ortalama müşteri satış fiyatı', s: 1, v: r => r.ort, h: r => `<b>${tl(cevir(r.ort))} ${sem}</b>` },
      { k: 'mOran', ad: 'Ort. Müşteri Oranı', ac: 'Satıcı → müşteri ortalama kâr oranı (toplam satış fiyatı ÷ toplam satıcı alış fiyatı − 1)', s: 1, v: r => r.mOran, h: r => pct(r.mOran) },
      { k: 'marj', ad: 'Ort. Uçtan Uca Marj', ac: 'Toplam müşteri satış fiyatı ÷ toplam üretim maliyeti − 1', s: 1, v: r => r.marj, h: r => `<b class="${marjRenk(r.marj)}">${pct(r.marj)}</b>` },
      { k: 'enDusuk', ad: 'En Düşük Marj', s: 1, v: r => r.enDusuk ? r.enDusuk.marj : 0, h: r => uc(r.enDusuk) },
      { k: 'enYuksek', ad: 'En Yüksek Marj', s: 1, v: r => r.enYuksek ? r.enYuksek.marj : 0, h: r => uc(r.enYuksek) },
      { k: 'tanim', ad: 'Grup / Kalem Tanımı', s: 1, v: r => r.nGrup + r.nKalem, h: r => r.t ? `${r.nGrup} / ${r.nKalem}` : '—' }
    ];
    const ort = f => rows.length ? topl(rows.map(f)) / rows.length : 0;
    listeCiz('#fyOrtTablo', kol, rows, { sira: 'marj', yon: 1, yeniden: cizOrtalama, bos: 'Süzgece uyan müşteri yok.', tik: r => musteriyeGit(r.satici, r.c.kod),
      grup: `<tr class="fy-grp"><th colspan="6">Müşteri · ${esc(satici || 'Tüm Satıcılar')} Fiyat Listesi</th><th colspan="${V.gruplar.length}">Ürün Grubu · Ortalama Müşteri Satış Fiyatı (${sem}) · Uçtan Uca Marj</th><th colspan="6">Fiyat Listesi Geneli · ${urn.length} Ürün</th></tr>`,
      dip: () => `<td colspan="6">Ortalama · ${rows.length} Fiyat Listesi</td>${V.gruplar.map(gr => `<td class="s">${tl(cevir(ort(r => r.g[gr.anahtar].ort)))} ${sem}<small>${pct(ort(r => r.g[gr.anahtar].marj))}</small></td>`).join('')}<td class="s">${tl(cevir(ort(r => r.ort)))} ${sem}</td><td class="s">${pct(ort(r => r.mOran))}</td><td class="s">${pct(ort(r => r.marj))}</td><td colspan="3"></td>` });
    $('#fyOrtNot').textContent = `${rows.length} fiyat listesi · ${new Set(rows.map(r => r.c.kod)).size} müşteri · ${rows.filter(r => r.t).length} tanımlı · ${urn.length} ürün · fiyatlandırma kuru USD/TL ${k4(kurDegerleri().fiyatUsdTl)} · satıra tıklayın: müşterinin fiyat listesi`;
  }

  // ================= KÂR ORANI SORGUSU =================
  /** son 12 ayın fatura satışları: cariKod|ürünKod → { kg, tl, son } (Konsolide Satış Raporu verisi) */
  function satisOzeti() {
    if (!SATIS) return null; if (SATIS.ozet) return SATIS.ozet;
    const d = new Date(+SATIS.bugun.slice(0, 4) - 1, +SATIS.bugun.slice(5, 7) - 1, +SATIS.bugun.slice(8, 10)), bas = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'), m = {};
    SATIS.kalem.forEach(x => { if (DONEM.tip === 'tumu' ? x.b.tarih < bas : !donemde(x.b.tarih)) return; const a = x.b.cariKod + '|' + x.k.kod, o = m[a] || (m[a] = { kg: 0, tl: 0, son: '' }); o.kg += x.k.birim === 'kg' ? x.k.miktar : 0; o.tl += x.netTl; if (x.b.tarih > o.son) o.son = x.b.tarih; });
    return SATIS.ozet = m;
  }
  function cizSorgu() {
    const esik = $('#fySorEsik').value, yon = $('#fySorYon').value, olcu = $('#fySorOlcu').value, sat = $('#fySorSatici').value, tanimli = $('#fySorTanimli').checked, satisli = $('#fySorSatisli').checked;
    if (satisli && !SATIS) { $('#fySorNot').textContent = 'Satış verisi yükleniyor…'; satisYukle().then(cizSorgu).catch(x => { $('#fySorSatisli').checked = false; mesaj('danger', 'Satış verisi alınamadı: ' + esc(x.message)); cizSorgu(); }); return; }
    const so = satisOzeti(), rows = [], uc = {}, urunler = V.urunler.filter(u => uyU(u));
    const musteriler = V.musteriler.filter(c => uyM(c));
    (sat ? [sat] : zincirSaticilar().map(s => s.ad)).forEach(satici => {
      const sOran = saticiOranlari(satici);
      musteriler.forEach(c => {
        const t = musteriTanimi(satici, c.kod); if (tanimli && !t) return;
        urunler.forEach(u => {
          if (!araMU(c, u)) return;
          const x = fiyatSatiri(satici, c, u, sOran, t); x.deger = olcu === 'musteri' ? x.mc.oran : x.marj; x.sa = so ? so[c.kod + '|' + u.kod] : null;
          if (!uyK(x.mc.kaynak) || (satisli && !x.sa)) return;
          if (!uc.min || x.deger < uc.min.deger) uc.min = x; if (!uc.max || x.deger > uc.max.deger) uc.max = x;
          if (sayiMi(esik) && !(yon === 'alt' ? x.deger < Number(esik) : x.deger > Number(esik))) return;
          x.fark = sayiMi(esik) ? x.deger - Number(esik) : 0; rows.push(x);
        });
      });
    });
    const olcuAd = olcu === 'musteri' ? 'Müşteri Oranı' : 'Uçtan Uca Marj', ucx = yon === 'alt' ? uc.min : uc.max, sd = DONEM.tip === 'tumu' ? 'Son 12 Ay' : donemAd();   // satış sütunlarının dönemi: Hızlı Dönem (Tümü → son 12 ay)
    const bos = sayiMi(esik) && ucx ? `${olcuAd} % ${esik} ${yon === 'alt' ? 'altında' : 'üstünde'} fiyat yok. Süzgeçlere uyan en ${yon === 'alt' ? 'düşük' : 'yüksek'} oran: ${pct(ucx.deger)} (${ucx.u.ad} · ${ucx.c.kisaAd} · ${ucx.satici}).` : 'Koşula uyan ürün × müşteri fiyatı yok.';
    const kol = [
      { k: 'kod', ad: 'Stok Kodu', ac: 'SAP stok kodu', v: x => x.u.kod, h: x => hKod(x.u) },
      { k: 'urun', ad: 'Ürün Adı', ac: 'Ortak ürün adı', v: x => uAd(x.u), h: x => hAd(x.u) },
      { k: 'ambalaj', ad: 'Ambalaj', v: x => uAmb(x.u), h: x => hAmb(x.u) },
      { k: 'grup', ad: 'Ürün Grubu', v: x => x.u.anaGrup + ' ' + x.u.grup, h: x => `${esc(x.u.grup)}<small>${esc(x.u.anaGrup)}</small>` },
      { k: 'satici', ad: 'Yetkili Satıcı', v: x => x.satici },
      { k: 'musteri', ad: 'Müşteri', v: x => x.c.kisaAd, h: x => `<b>${esc(x.c.kisaAd)}</b><small>${esc(x.c.kod)}</small>` },
      { k: 'sinif', ad: 'Cari Sınıfı', v: x => x.c.sinif, h: x => sinifRozet(x.c.sinif) },
      { k: 'maliyet', ad: 'Toplam Maliyet ($)', ac: 'Üretim + ambalaj maliyeti, risk payı dahil', s: 1, v: x => x.u.maliyet, h: x => tl(x.u.maliyet) },
      { k: 'alis', ad: 'Satıcı Alış Fiyatı ($)', s: 1, v: x => x.alis, h: x => tl(x.alis) },
      { k: 'oran', ad: 'Müşteri Oranı', ac: 'Satıcı → müşteri kâr oranı ve tanımın kaynağı (Kalem > Grup > Genel)', s: 1, v: x => x.mc.oran, h: x => `<b>${pct(x.mc.oran)}</b> ${kaynakRozet(x.mc.kaynak)}` },
      { k: 'satis', ad: 'Müşteriye Satış Fiyatı ($)', s: 1, v: x => x.satis, h: x => `<b>${tl(x.satis)}</b>` },
      { k: 'satisTl', ad: 'Müşteriye Satış Fiyatı (₺)', s: 1, v: x => x.satis, h: x => tl(tlKarsiligi(x.satis)) },
      { k: 'marj', ad: 'Uçtan Uca Marj', ac: 'Müşteri satış fiyatı ÷ üretim maliyeti − 1', s: 1, v: x => x.marj, h: x => `<b class="${marjRenk(x.marj)}">${pct(x.marj)}</b>` },
      { k: 'fark', ad: 'Eşik Farkı (Puan)', ac: `${olcuAd} − eşik`, s: 1, v: x => x.fark, h: x => sayiMi(esik) ? `<span class="fy-fark ${x.fark < 0 ? 'negatif' : 'pozitif'}">${x.fark > 0 ? '+' : ''}${tl(x.fark)}</span>` : '—' },
      { k: 'kg', ad: `Satış · ${sd} (kg)`, ac: 'Bu müşteriye bu üründen dönemde kesilen fatura miktarı (Konsolide Satış Raporu)', s: 1, v: x => x.sa ? x.sa.kg : -1, h: x => !so ? '<span class="text-muted">—</span>' : x.sa ? `<b>${tam(x.sa.kg)}</b><small>${trh(x.sa.son)}</small>` : '<span class="text-muted">Satış Yok</span>' },
      { k: 'stl', ad: `Net Satış · ${sd} (₺)`, s: 1, v: x => x.sa ? x.sa.tl : -1, h: x => x.sa ? tam(x.sa.tl) + ' ₺' : '<span class="text-muted">—</span>' }
    ];
    listeCiz('#fySorTablo', kol, rows, { sira: olcu === 'musteri' ? 'oran' : 'marj', yon: 1, yeniden: cizSorgu, bos, tik: x => musteriyeGit(x.satici, x.c.kod, x.u.kod) });
    $('#fySorNot').innerHTML = `${sayiMi(esik) ? `<b>${olcuAd} ${yon === 'alt' ? '&lt;' : '&gt;'} % ${esc(esik)}</b> · ` : ''}${tam(rows.length)} ürün × müşteri fiyatı · ${new Set(rows.map(x => x.u.kod)).size} ürün · ${new Set(rows.map(x => x.c.kod)).size} müşteri${so ? ` · satışı olan ${tam(rows.filter(x => x.sa).length)}` : ''} · satıra tıklayın: müşterinin fiyat listesi`;
  }

  // ================= ÜRÜN FİYAT KARŞILAŞTIRMASI =================
  function cizUrunK() {
    const satici = $('#fyUkSatici').value, sOran = saticiOranlari(satici), enAz = Number($('#fyUkFark').value) || 0;
    const tanimlar = V.musteriTanimlari.filter(m => m.satici === satici).map(m => ({ t: m, c: V.musteriler.find(c => c.kod === m.cariKodu) })).filter(x => x.c && uyM(x.c) && araM(x.c));
    const rows = V.urunler.filter(u => uyU(u) && araU(u)).map(u => {
      const l = tanimlar.map(x => fiyatSatiri(satici, x.c, u, sOran, x.t)).sort((a, b) => a.satis - b.satis), n = l.length, min = l[0], max = l[n - 1];
      return { u, n, alis: saticiFiyati(sOran, u), min, max, ort: n ? topl(l.map(x => x.satis)) / n : 0, fark: n && min.satis ? (max.satis / min.satis - 1) * 100 : 0, ortMarj: n && u.maliyet ? (topl(l.map(x => x.satis)) / n / u.maliyet - 1) * 100 : 0 };
    }).filter(r => r.fark >= enAz);
    const uc = x => x ? `<b>${tl(x.satis)} $</b><small>${esc(x.c.kisaAd)} · ${pct(x.marj)}</small>` : '—';
    const kol = [
      { k: 'kod', ad: 'Stok Kodu', ac: 'SAP stok kodu', v: r => r.u.kod, h: r => hKod(r.u) },
      { k: 'urun', ad: 'Ürün Adı', ac: 'Ortak ürün adı', v: r => uAd(r.u), h: r => hAd(r.u) },
      { k: 'ambalaj', ad: 'Ambalaj', v: r => uAmb(r.u), h: r => hAmb(r.u) },
      { k: 'grup', ad: 'Ürün Grubu', v: r => r.u.anaGrup + ' ' + r.u.grup, h: r => `${esc(r.u.grup)}<small>${esc(r.u.anaGrup)}</small>` },
      { k: 'maliyet', ad: 'Toplam Maliyet ($)', ac: 'Üretim + ambalaj maliyeti, risk payı dahil', s: 1, v: r => r.u.maliyet, h: r => tl(r.u.maliyet) },
      { k: 'alis', ad: 'Satıcı Alış Fiyatı ($)', s: 1, v: r => r.alis, h: r => tl(r.alis) },
      { k: 'n', ad: 'Müşteri', ac: 'Bu satıcıda fiyat tanımı olan müşteri sayısı', s: 1, v: r => r.n },
      { k: 'min', ad: 'En Düşük Fiyat', ac: 'En düşük müşteri satış fiyatı, müşterisi ve uçtan uca marjı', s: 1, v: r => r.min ? r.min.satis : 0, h: r => uc(r.min) },
      { k: 'max', ad: 'En Yüksek Fiyat', s: 1, v: r => r.max ? r.max.satis : 0, h: r => uc(r.max) },
      { k: 'ort', ad: 'Ortalama Fiyat ($)', s: 1, v: r => r.ort, h: r => `<b>${tl(r.ort)}</b>` },
      { k: 'fark', ad: 'Fiyat Farkı', ac: 'En yüksek fiyat ÷ en düşük fiyat − 1', s: 1, v: r => r.fark, h: r => `<b>${pct(r.fark)}</b>` },
      { k: 'minMarj', ad: 'En Düşük Marj', s: 1, v: r => r.min ? r.min.marj : 0, h: r => r.min ? `<b class="${marjRenk(r.min.marj)}">${pct(r.min.marj)}</b>` : '—' },
      { k: 'ortMarj', ad: 'Ort. Uçtan Uca Marj', s: 1, v: r => r.ortMarj, h: r => pct(r.ortMarj) }
    ];
    listeCiz('#fyUkTablo', kol, rows, { sira: 'fark', yon: -1, yeniden: cizUrunK, bos: tanimlar.length ? 'Süzgece uyan ürün yok.' : `${satici} için müşteri fiyat tanımı yok.`, tik: r => { $('#fySorSatici').value = satici; $('#fySorEsik').value = ''; $('#fySorTanimli').checked = true; SZ.ayarla('urun', [bosD(uAd(r.u))]); sekme('sorgu'); } });   // ürün, çubukta "Ürün Adı" süzgeci olarak görünür (✕ ile kalkar)
    $('#fyUkNot').textContent = `${rows.length} ürün · ${tanimlar.length} tanımlı müşteri · satıra tıklayın: ürünün müşteri müşteri fiyatları`;
  }

  // ================= SATIŞ UYARILARI =================
  let SATIS = null, satisSoz = null;
  /** kesilen satış faturalarının kalemleri (Konsolide Satış Raporu verisi): bir kez okunur */
  function satisYukle() {
    return satisSoz || (satisSoz = fetch('/SatisRaporu/Veri').then(r => { if (!r.ok) throw new Error('Sunucu yanıtı ' + r.status); return r.json(); }).then(j => {
      const kalem = []; (j.belgeler || []).forEach(b => { if (b.tur !== 'Fatura') return; b.kalemler.forEach(k => { const netTl = k.tutar * b.kur; kalem.push({ b, k, netTl, maliyetTl: k.maliyetTl, kar: netTl - k.maliyetTl, oran: k.maliyetTl > 0 ? (netTl / k.maliyetTl - 1) * 100 : null }); }); });
      return SATIS = { bugun: j.bugun, kalem };
    }).catch(x => { satisSoz = null; throw x; }));
  }
  // minimum kâr oranı: şirket bazında, bu tarayıcıda saklanır ('' = şirketine özel değer girilmemiş olanlar için genel değer)
  const MIN_VARSAYILAN = 20;
  let MIN = {}; try { MIN = JSON.parse(localStorage.getItem('fy-min-oran') || '{}') || {}; } catch (e) { MIN = {}; }
  const minOran = sirket => sayiMi(MIN[sirket]) ? Number(MIN[sirket]) : sayiMi(MIN['']) ? Number(MIN['']) : MIN_VARSAYILAN;
  /** fatura kaleminin müşterisi (cari kart; grup içi alıcılar için yetkili satıcının kartı) ve ürünü (fiyat listesinde yoksa kalemin kendi adı / grubu) */
  function uyariKayit(x) {
    const ul = urunTum();
    if (uyariKayit.v !== V || uyariKayit.l !== ul) { uyariKayit.v = V; uyariKayit.l = ul; uyariKayit.m = {}; uyariKayit.u = {}; V.musteriler.forEach(c => { uyariKayit.m[c.kod] = c; }); V.saticilar.forEach(s => { if (s.cari && !uyariKayit.m[s.cari.kod]) uyariKayit.m[s.cari.kod] = s.cari; }); ul.forEach(u => { uyariKayit.u[u.kod] = u; }); }
    return { c: uyariKayit.m[x.b.cariKod] || null, u: uyariKayit.u[x.k.kod] || { kod: x.k.kod, ad: x.k.ad, grup: x.k.grup } };
  }
  /** ortak süzgeç çubuğu: müşteri süzgeçleri faturanın carisine, ürün süzgeçleri kalemin ürününe, arama satırın kendi metnine bakar (cari kartı bulunamayan satır, müşteri süzgeci seçiliyken gizlenir) */
  function uyariUy(x) {
    const r = uyariKayit(x); if (SZ.F.tip.length && !SZ.F.tip.includes(x.b.islem)) return false;   // İşlem Tipi: faturanın kendi işlem tipi (R / X)
    if (r.c ? !uyM(r.c, 'tip') : szAktifM('tip')) return false; if (!uyU(r.u)) return false;
    const q = kck(SZ.F.ara); return !q || kck([x.b.no, x.b.cari, x.b.cariKod, x.b.temsilci, x.k.kod, x.k.ad, uAd(x.k), uAmb(x.k), x.k.grup].join(' ')).includes(q);
  }
  // dönem: sekme şeridindeki Hızlı Dönem (8 Ara 2026; sekmenin kendi Dönem kutusu kaldırıldı). suz: süzgeç çubuğu uygulansın mı (sekme rozetinde uygulanmaz)
  const uyariSatirlari = (sirket, pazar, suz) => SATIS.kalem.filter(x => x.oran !== null && (!sirket || x.b.sirket === sirket) && donemde(x.b.tarih) && (!pazar || x.b.pazar === pazar) && x.oran < minOran(x.b.sirket) && (!suz || uyariUy(x)));
  function uyariRozet() { if (!SATIS) return; const n = uyariSatirlari('', '', false).length, r = $('#fyNUyari'); r.textContent = n; r.style.display = n ? '' : 'none'; r.title = `Dönem · ${donemAd()}: kâr oranı minimumun altında kalan ${n} satış kalemi`; }
  function cizUyari() {
    if (!SATIS) { $('#fyUyNot').textContent = 'Satış verisi yükleniyor…'; satisYukle().then(() => { uyariSecim(); uyariRozet(); cizUyari(); }).catch(x => { $('#fyUyNot').textContent = ''; $('#fyUyTablo tbody').innerHTML = `<tr><td class="na-bos">Satış verisi alınamadı: ${esc(x.message)}</td></tr>`; }); return; }
    const sirket = $('#fyUySirket').value, pazar = $('#fyUyPazar').value, rows = uyariSatirlari(sirket, pazar, true);
    const mi = $('#fyUyMin'); if (document.activeElement !== mi) mi.value = sayiMi(MIN[sirket]) ? MIN[sirket] : ''; mi.placeholder = String(minOran(sirket)).replace('.', ',');
    const sirketler = [...new Set(SATIS.kalem.map(x => x.b.sirket))].sort((a, b) => a.localeCompare(b, TRL));
    $('#fyUyMinler').innerHTML = sirketler.map(s => `<span class="fy-pill ${s === sirket ? 'sec' : ''}" data-sirket="${esc(s)}" title="${esc(s)}: minimum kâr oranı % ${minOran(s)}${sayiMi(MIN[s]) ? '' : ' (genel değer)'} · tıklayın: bu şirketi seçin">${esc(s)} <b>% ${String(minOran(s)).replace('.', ',')}</b></span>`).join('');
    rows.forEach(x => { x.min = minOran(x.b.sirket); x.eksik = x.maliyetTl * (1 + x.min / 100) - x.netTl; x.seviye = x.oran < 0 ? 'Zararına' : x.oran < x.min / 2 ? 'Kritik' : 'Düşük'; });
    const sv = { 'Zararına': 0, 'Kritik': 1, 'Düşük': 2 }, pbS = { TL: '₺', USD: '$', EUR: '€' };
    const kol = [
      { k: 'seviye', ad: 'Uyarı', ac: 'Zararına: maliyetin altında · Kritik: minimumun yarısının altında · Düşük: minimumun altında', v: x => sv[x.seviye], h: x => `<span class="fy-uyari ${x.seviye === 'Zararına' ? 'zarar' : x.seviye === 'Kritik' ? 'kritik' : ''}">${x.seviye}</span>` },
      { k: 'tarih', ad: 'Tarih', s: 1, v: x => x.b.tarih, h: x => trh(x.b.tarih) },
      { k: 'no', ad: 'Belge No', v: x => x.b.no, h: x => fatLink(x.b) },
      { k: 'sirket', ad: 'Şirket', v: x => x.b.sirket },
      { k: 'musteri', ad: 'Müşteri', v: x => x.b.cari, h: x => `<b>${esc(x.b.cari)}</b> ${hEk(x.b)}<small>${esc(x.b.cariKod)}</small>` },

      { k: 'temsilci', ad: 'Temsilci', ac: 'Satış Temsilcisi', v: x => x.b.temsilci },
      { k: 'kod', ad: 'Stok Kodu', ac: 'SAP stok kodu', v: x => x.k.kod, h: x => hKod(x.k) },
      { k: 'urun', ad: 'Ürün Adı', ac: 'Ortak ürün adı', v: x => uAd(x.k), h: x => `<b>${esc(uAd(x.k))}</b>` },
      { k: 'ambalaj', ad: 'Ambalaj', v: x => uAmb(x.k), h: x => hAmb(x.k) },
      { k: 'grup', ad: 'Faaliyet Grubu', v: x => x.k.grup },
      { k: 'miktar', ad: 'Miktar', s: 1, v: x => x.k.miktar, h: x => `${tam(x.k.miktar)} ${esc(x.k.birim)}` },
      { k: 'fiyat', ad: 'Birim Fiyat', s: 1, v: x => x.k.fiyat * x.b.kur, h: x => `${tl(x.k.fiyat)} ${pbS[x.b.pb] || x.b.pb}` },
      { k: 'net', ad: 'Tutar (₺)', s: 1, v: x => x.netTl, h: x => tl(x.netTl) + ' ₺' },
      { k: 'maliyet', ad: 'Maliyet (₺)', s: 1, v: x => x.maliyetTl, h: x => tl(x.maliyetTl) + ' ₺' },
      { k: 'kar', ad: 'Kâr (₺)', s: 1, v: x => x.kar, h: x => `<span class="${x.kar < 0 ? 'fy-fark negatif' : ''}">${tl(x.kar)} ₺</span>` },
      { k: 'oran', ad: 'Kâr Oranı', ac: 'Maliyet üzerinden: tutar ÷ maliyet − 1', s: 1, v: x => x.oran, h: x => `<b class="fy-fark negatif">${pct(x.oran)}</b>` },
      { k: 'min', ad: 'Minimum', s: 1, v: x => x.min, h: x => pct(x.min) },
      { k: 'eksik', ad: 'Eksik Kâr (₺)', ac: 'Minimum kâr oranını tutturmak için gereken tutar − gerçekleşen tutar', s: 1, v: x => x.eksik, h: x => `<b>${tl(x.eksik)} ₺</b>` }
    ];
    const tn = topl(rows.map(x => x.netTl)), tmal = topl(rows.map(x => x.maliyetTl)), te = topl(rows.map(x => x.eksik));
    listeCiz('#fyUyTablo', kol, rows, { sira: 'oran', yon: 1, yeniden: cizUyari, bos: 'Minimum kâr oranının altında satış yok.',
      dip: () => `<td colspan="12">Toplam · ${tam(rows.length)} Kalem</td><td class="s">${tl(tn)} ₺</td><td class="s">${tl(tmal)} ₺</td><td class="s">${tl(tn - tmal)} ₺</td><td class="s">${tmal ? pct((tn / tmal - 1) * 100) : '—'}</td><td></td><td class="s">${tl(te)} ₺</td>` });
    $('#fyUyNot').innerHTML = rows.length ? `<b class="text-danger">${tam(rows.length)} uyarı</b> · ${rows.filter(x => x.seviye === 'Zararına').length} zararına · ${rows.filter(x => x.seviye === 'Kritik').length} kritik · ${new Set(rows.map(x => x.b.cariKod)).size} müşteri · ${new Set(rows.map(x => x.k.kod)).size} ürün · eksik kâr ${tam(te)} ₺` : 'Uyarı yok';
  }
  function uyariSecim() { const s = $('#fyUySirket'), sec = s.value; s.innerHTML = '<option value="">Tüm Şirketler</option>' + [...new Set(SATIS.kalem.map(x => x.b.sirket))].sort((a, b) => a.localeCompare(b, TRL)).map(x => `<option>${esc(x)}</option>`).join(''); s.value = sec; }

  // ================= GENEL GİDER PAYI (13 Kas 2026) =================
  // Sabit ve genel gider kalemleri (Bütçe Raporu; işaretli olanlar) ÷ üretim rakamı (kg; ay ay girilir, girilmeyen ayda satış miktarı yedek) ÷ USD/TL = ürün başına eklenmesi
  // gereken $ / kg. Şirket = üst şeritte seçili üretici. Hesap yalnız gösterir; Toplam Maliyete kendiliğinden eklenmez. Üretim rakamlarını yalnız Yönetici kaydeder.
  let GG = null, ggIstek = 0;
  let GG_HARIC = []; try { GG_HARIC = JSON.parse(localStorage.getItem('fy-gider-haric') || '[]') || []; } catch (e) { GG_HARIC = []; }
  const ggHaricYaz = () => { try { localStorage.setItem('fy-gider-haric', JSON.stringify(GG_HARIC)); } catch (e) { /* yoksay */ } };
  async function giderYukle() {
    const no = ++ggIstek, yil = $('#fyGgYil').value || '';
    const j = await (await fetch(`/FiyatYonetimi/GenelGider?uretici=${encodeURIComponent(URETICI)}&yil=${encodeURIComponent(yil)}`)).json(); if (no !== ggIstek) return false;
    GG = j; GG.giris = j.uretim.map(x => x ?? '');
    $('#fyGgYil').innerHTML = j.yillar.map(y => `<option>${y}</option>`).join(''); $('#fyGgYil').value = j.yil;
    const aopt = j.aylar.map((a, i) => `<option value="${i + 1}">${esc(a)}</option>`).join(''), bas = $('#fyGgBas'), bit = $('#fyGgBit'), ilk = !bas.options.length;
    if (ilk) { bas.innerHTML = aopt; bit.innerHTML = aopt; bas.value = 1; }
    if (ilk || GG.sonYil !== j.yil) bit.value = j.kapanmisAy || 12; GG.sonYil = j.yil;
    return true;
  }
  function cizGider() {
    if (!GG || GG.uretici !== URETICI || String(GG.yil) !== String($('#fyGgYil').value || GG.yil)) { $('#fyGgNot').textContent = 'Yükleniyor…'; giderYukle().then(ok => { if (ok) cizGider(); }).catch(x => { $('#fyGgNot').textContent = 'Veri alınamadı: ' + x.message; }); return; }
    if (!SATIS && !cizGider.satisIstendi) { cizGider.satisIstendi = true; satisYukle().then(() => { if ($('#fySekmeler button.aktif')?.dataset.p === 'gider') cizGider(); }).catch(() => { }); }
    const bas = +$('#fyGgBas').value || 1, bit = Math.max(bas, +$('#fyGgBit').value || 12), olcu = $('#fyGgOlcu').value, aylar = []; for (let m = bas; m <= bit; m++) aylar.push(m - 1);
    const tutar = (k, i) => olcu === 'butce' || !k.gercek || k.gercek[i] == null ? (k.butce[i] || 0) : k.gercek[i];
    const secili = GG.kalemler.filter(k => !GG_HARIC.includes(k.kod));
    // satış miktarı (kg): üretim rakamı girilmeyen ayda yedek olarak kullanılır
    const satisKg = new Array(12).fill(0); if (SATIS) SATIS.kalem.forEach(x => { if (x.b.sirket === GG.sirket && x.b.tarih.slice(0, 4) === String(GG.yil) && x.k.birim === 'kg') satisKg[+x.b.tarih.slice(5, 7) - 1] += x.k.miktar; });
    const ay = aylar.map(i => { const g = GG.giris[i], gider = topl(secili.map(k => tutar(k, i))), elle = sayiMi(g); return { i, giris: g, eski: GG.uretim[i] ?? '', gider, satis: satisKg[i], kg: elle ? Number(g) : satisKg[i], elle }; });
    const tGider = topl(ay.map(a => a.gider)), tKg = topl(ay.map(a => a.kg)), tlKg = tKg ? tGider / tKg : 0, usdKg = GG.kur ? tlKg / GG.kur : 0, yedek = ay.filter(a => !a.elle).length;
    $('#fyGgOzet').innerHTML = `<i class="fas fa-calculator"></i><b>Ürün Başına Eklenmesi Gereken Genel Gider Payı</b><span class="fy-gg-sonuc">${tKg ? tl(usdKg) + ' $ / kg' : '—'}</span>`
      + `<span class="not">${tam(tGider)} ₺ gider ÷ ${tam(tKg)} kg üretim = ${tl(tlKg)} ₺ / kg ÷ USD/TL ${k4(GG.kur)}${tKg && GG.ortMaliyet ? ` · ortalama toplam maliyetin (${tl(GG.ortMaliyet)} $ / kg) ${pct(usdKg / GG.ortMaliyet * 100)}'i` : ''}${yedek ? ` · <b>${yedek} ayda üretim girilmedi: ${SATIS ? 'satış miktarı kullanıldı' : 'miktar yok'}</b>` : ''}</span>`;
    // gider kalemleri
    const rows = GG.kalemler.map(k => ({ k, dahil: !GG_HARIC.includes(k.kod), donem: topl(aylar.map(i => tutar(k, i))) }));
    const kol = [
      { k: '', ik: 1, ad: 'Hesaba Dahil', adHtml: '<i class="fas fa-check"></i>', v: r => r.dahil ? 1 : 0, h: r => `<input type="checkbox" class="form-check-input fy-gg-sec" data-kod="${esc(r.k.kod)}" ${r.dahil ? 'checked' : ''} title="Hesaba dahil et / çıkar">` },
      { k: 'kod', ad: 'Kod', v: r => r.k.kod, h: r => `<b>${esc(r.k.kod)}</b>` },
      { k: 'grup', ad: 'Grup', v: r => r.k.grup },
      { k: 'ad', ad: 'Gider Kalemi', v: r => r.k.ad, h: r => `<b class="${r.dahil ? '' : 'fy-gg-haric'}">${esc(r.k.ad)}</b><small>${esc(r.k.altGrup)}</small>` },
      { k: 'donem', ad: 'Dönem Tutarı (₺)', s: 1, v: r => r.donem, h: r => `<span class="${r.dahil ? '' : 'fy-gg-haric'}">${tam(r.donem)} ₺</span>` },
      { k: 'aylik', ad: 'Aylık Ortalama (₺)', s: 1, v: r => r.donem / aylar.length, h: r => tam(r.donem / aylar.length) + ' ₺' },
      { k: 'pay', ad: 'Pay', ac: 'Hesaba dahil giderler içindeki payı', s: 1, v: r => r.dahil && tGider ? r.donem / tGider * 100 : 0, h: r => r.dahil && tGider ? pct(r.donem / tGider * 100) : '—' },
      { k: 'usd', ad: '$ / kg', ac: 'Bu kalemin ürün başına düşen payı', s: 1, v: r => r.dahil && tKg && GG.kur ? r.donem / tKg / GG.kur : 0, h: r => r.dahil && tKg && GG.kur ? `<b>${k4(r.donem / tKg / GG.kur)}</b>` : '—' }
    ];
    listeCiz('#fyGgKalemTablo', kol, rows, { sira: 'donem', yon: -1, yeniden: cizGider, bos: 'Bu şirket ve yıl için gider kalemi yok.', limit: 200,
      dip: () => `<td colspan="4">Hesaba Dahil · ${secili.length} / ${GG.kalemler.length} Kalem</td><td class="s">${tam(tGider)} ₺</td><td class="s">${tam(tGider / aylar.length)} ₺</td><td class="s">${pct(100)}</td><td class="s">${tKg ? k4(usdKg) : '—'}</td>` });
    // aylık üretim rakamları
    $('#fyGgAyTablo tbody').innerHTML = ay.map(a => `<tr><td><b>${esc(GG.aylar[a.i])}</b></td><td class="s">${tam(a.gider)} ₺</td><td class="s"><input type="number" step="1" min="0" class="form-control fy-mal fy-gg-uretim ${String(a.giris) !== String(a.eski) ? 'degisti' : ''}" data-ay="${a.i}" value="${a.giris}" placeholder="${a.satis ? tam(a.satis).replace(/\./g, '') : '—'}" title="Aylık üretim (kg). Boş bırakılırsa satış miktarı kullanılır." ${YONETICI ? '' : 'disabled'}></td><td class="s">${SATIS ? tam(a.satis) : '…'}</td><td class="s"><b>${tam(a.kg)}</b><small>${a.elle ? 'Üretim' : 'Satış (Yedek)'}</small></td><td class="s">${a.kg ? tl(a.gider / a.kg) : '—'}</td><td class="s"><b>${a.kg && GG.kur ? tl(a.gider / a.kg / GG.kur) : '—'}</b></td></tr>`).join('');
    $('#fyGgAyTablo tfoot').innerHTML = `<tr><td>Dönem</td><td class="s">${tam(tGider)} ₺</td><td class="s">${tam(topl(ay.filter(a => a.elle).map(a => a.kg)))}</td><td class="s">${SATIS ? tam(topl(ay.map(a => a.satis))) : '…'}</td><td class="s">${tam(tKg)}</td><td class="s">${tKg ? tl(tlKg) : '—'}</td><td class="s">${tKg ? tl(usdKg) : '—'}</td></tr>`;
    const kirli = GG.giris.some((v, i) => String(v) !== String(GG.uretim[i] ?? ''));
    $('#fyGgKaydet').disabled = !YONETICI || !kirli;
    $('#fyGgNot').textContent = `${GG.uretici}${GG.sirket !== GG.uretici ? ' (' + GG.sirket + ')' : ''} · ${GG.yil} · ${GG.aylar[bas - 1]} – ${GG.aylar[bit - 1]} · ${olcu === 'butce' ? 'bütçe' : 'gerçekleşen (yoksa bütçe)'}${kirli ? ' · kaydedilmemiş üretim rakamı' : ''}${YONETICI ? '' : ' · salt okunur'}`;
    kapBoyut();
  }
  function giderBagla() {
    ['#fyGgBas', '#fyGgBit', '#fyGgOlcu'].forEach(q => $(q).addEventListener('change', cizGider));
    $('#fyGgYil').addEventListener('change', () => { GG = null; cizGider(); });
    $('#fyGgKalemTablo').addEventListener('change', e => { const c = e.target.closest('.fy-gg-sec'); if (!c) return; const kod = c.dataset.kod; GG_HARIC = GG_HARIC.filter(x => x !== kod); if (!c.checked) GG_HARIC.push(kod); ggHaricYaz(); cizGider(); });
    $('#fyGgAyTablo').addEventListener('change', e => { const i = e.target.closest('.fy-gg-uretim'); if (!i || !GG) return; GG.giris[+i.dataset.ay] = i.value; cizGider(); });
    $('#fyGgSecim').addEventListener('click', e => { const b = e.target.closest('[data-gg]'); if (!b || !GG) return; const g = b.dataset.gg; GG_HARIC = g === 'tumu' ? [] : GG.kalemler.filter(k => k.grup !== g).map(k => k.kod); ggHaricYaz(); cizGider(); });
    $('#fyGgSatisYaz').addEventListener('click', () => { if (!GG) return; if (!SATIS) { mesaj('warning', 'Satış verisi henüz yüklenmedi; birazdan yeniden deneyin.'); return; } const kg = new Array(12).fill(0); SATIS.kalem.forEach(x => { if (x.b.sirket === GG.sirket && x.b.tarih.slice(0, 4) === String(GG.yil) && x.k.birim === 'kg') kg[+x.b.tarih.slice(5, 7) - 1] += x.k.miktar; }); GG.giris = GG.giris.map((v, i) => sayiMi(v) || !kg[i] ? v : String(Math.round(kg[i]))); cizGider(); });
    $('#fyGgKaydet').addEventListener('click', async () => { if (!GG) return; const j = await post('/FiyatYonetimi/UretimKaydet', { uretici: URETICI, yil: GG.yil, aylar: GG.giris.map(v => sayiMi(v) ? Number(v) : null) }); mesaj(j.success ? 'success' : 'danger', esc(j.message)); if (j.success) { GG = null; cizGider(); } });
    $('#fyGgExcel').addEventListener('click', async () => { if (!window.TabloExcel || !GG) return; try { await TabloExcel.indir('genel_gider_payi_' + GG.sirket.replace(/\s+/g, '_') + '_' + GG.yil, [{ tablo: '#fyGgKalemTablo', ad: 'Gider Kalemleri', baslik: 'Genel Gider Payı · Gider Kalemleri', altBaslik: $('#fyGgNot').textContent + ' · ' + $('#fyGgOzet').textContent.replace(/\s+/g, ' ') }, { tablo: '#fyGgAyTablo', ad: 'Aylık Üretim', baslik: 'Genel Gider Payı · Aylık Gider ve Üretim', altBaslik: $('#fyGgNot').textContent }]); } catch (x) { mesaj('danger', 'Excel üretilemedi: ' + esc(x.message)); } });
  }

  // ================= ÜRÜN EKSTRESİ (8 Ara 2026) =================
  // Kullanıcı: "bir sekme de ürün bazlı ekleyelim, ürünün tüm satış fiyatlarını görebilelim, ürün ekstresi gibi". Seçili ürünün kesilen satış faturası kalemleri (Konsolide Satış Raporu
  // verisi /SatisRaporu/Veri; fatura dışı belgeler yok) tarih sırasıyla: hangi şirket kime, kaça sattı — belge dövizi, ₺ ve $ (fatura günü kuru) birim fiyat, maliyet, kâr oranı,
  // işlem tipi (R / X), kümülatif miktar ve tutar. Ürün listesi: fiyat listesindeki ürünler + fiyat listesinde olmayıp satışı olanlar (urunTum).
  // Ortak süzgeç çubuğu: ürün süzgeçleri ürün listesini; müşteri süzgeçleri (faturanın carisi) ve İşlem Tipi (faturanın kendi işlem tipi) satırları daraltır. Dönem: Hızlı Dönem.
  // 8 Ara 2026 — ÜRÜN ADINA GÖRE (kullanıcı: "kullanıcı stok kodu seçmek zorunda kalmadan doğrudan ürün adını seçerek tüm ambalajlara ait hareketleri tek ekranda inceleyebilmelidir"):
  // seçim kutusu ortak ürünleri listeler (urunB); seçilen ürünün bütün stok kodlarının (ambalajlarının) satış kalemleri birlikte gelir. Ürünün birden çok stok kodu varsa başlıkta
  // ambalaj çipleri çıkar (Tüm Ambalajlar · tek tek seçim). Stok Kodu · Ürün Adı · Ambalaj tabloda ayrı sütundur.
  let EK_URUN = '';            // seçili ürünün kimliği: ortak ürün (ORT-…) ya da ortak tanımı olmayan stok kartı (STOK:kod)
  const EK_KOD = new Set();    // seçili stok kodları (boş = ürünün bütün ambalajları)
  function ekstreUy(x) {
    if (SZ.F.tip.length && !SZ.F.tip.includes(x.b.islem)) return false;
    const c = uyariKayit(x).c, a = araDurum(), araGec = !a || !a.M.size || a.U.size > 0;   // arama müşteriyle eşleşiyorsa (ürünle değil) satırlar o müşterilere iner
    return c ? uyM(c, 'tip') && (araGec || a.M.has(c.kod)) : !szAktifM('tip') && araGec;
  }
  function cizEkstre() {
    if (!SATIS) { $('#fyEkNot').textContent = 'Satış verisi yükleniyor…'; satisYukle().then(() => { if ($('#fySekmeler button.aktif')?.dataset.p === 'ekstre') cizEkstre(); }).catch(x => { $('#fyEkNot').textContent = ''; $('#fyEkTablo tbody').innerHTML = `<tr><td class="na-bos">Satış verisi alınamadı: ${esc(x.message)}</td></tr>`; }); return; }
    if (EK_URUN && !/^(ORT-|STOK:)/.test(EK_URUN)) EK_URUN = urunB(EK_URUN, '').id;   // ?urun=STOK KODU ile gelindi: o stok kodunun ürünü
    const grup = {}; SATIS.kalem.forEach(x => { if (donemde(x.b.tarih) && ekstreUy(x)) (grup[x.k.kod] = grup[x.k.kod] || []).push(x); });
    // ürün listesi: süzgece uyan stok kartları ortak ürün kimliğine göre toplanır
    const um = new Map(); urunTum().filter(u => uyU(u) && araU(u)).forEach(u => { const b = urunB(u.kod, u.ad), n = (grup[u.kod] || []).length; let o = um.get(b.id); if (!o) um.set(b.id, o = { id: b.id, ad: b.ad, kartlar: [], n: 0 }); o.kartlar.push({ u, b, n }); o.n += n; });
    const urunler = [...um.values()].sort((a, b) => a.ad.localeCompare(b.ad, TRL, { numeric: true }) || a.id.localeCompare(b.id));
    if (!urunler.some(u => u.id === EK_URUN)) { EK_URUN = ((urunler.find(u => u.n) || urunler[0]) || {}).id || ''; EK_KOD.clear(); }
    const sel = $('#fyEkUrun'); sel.innerHTML = urunler.map(u => `<option value="${esc(u.id)}">${esc(u.ad)} · ${u.kartlar.length > 1 ? u.kartlar.length + ' Ambalaj' : esc(u.kartlar[0].u.kod)} · ${u.n ? tam(u.n) + ' Satış' : 'Satış Yok'}</option>`).join('') || '<option value="">Süzgece Uyan Ürün Yok</option>'; sel.value = EK_URUN;
    const sira = urunler.findIndex(u => u.id === EK_URUN), ur = urunler[sira] || null, kartlar = ur ? ur.kartlar.slice().sort((a, b) => a.u.kod.localeCompare(b.u.kod, TRL)) : []; $('#fyEkOnce').disabled = sira <= 0; $('#fyEkSonra').disabled = sira < 0 || sira >= urunler.length - 1;
    [...EK_KOD].forEach(k => { if (!kartlar.some(c => c.u.kod === k)) EK_KOD.delete(k); });
    $('#fyEkAmb').innerHTML = kartlar.length > 1 ? `<span data-kod="" class="${EK_KOD.size ? '' : 'sec'}" title="Ürünün bütün ambalajları">Tüm Ambalajlar</span>` + kartlar.map(c => `<span data-kod="${esc(c.u.kod)}" class="${EK_KOD.has(c.u.kod) ? 'sec' : ''}" title="${esc(c.u.kod)} · ${esc(c.u.ad)} · ${tam(c.n)} Satış">${esc(c.b.ambalaj === AMB_YOK ? c.u.kod : kartlar.filter(d => d.b.ambalaj === c.b.ambalaj).length > 1 ? c.b.ambalaj + ' · ' + c.u.kod : c.b.ambalaj)}</span>`).join('') : '';
    const secili = kartlar.filter(c => !EK_KOD.size || EK_KOD.has(c.u.kod)), tek = secili.length === 1 ? secili[0].u : null;
    let kM = 0, kT = 0;
    const rows = secili.flatMap(c => (grup[c.u.kod] || []).map(x => ({ x, c }))).sort((a, b) => a.x.b.tarih.localeCompare(b.x.b.tarih) || String(a.x.b.no).localeCompare(String(b.x.b.no))).map(({ x, c }) => { kM += x.k.miktar; kT += x.netTl; return { x, c, bTl: x.k.miktar ? x.netTl / x.k.miktar : 0, bUsd: x.k.miktar && x.b.kurUsd ? x.netTl / x.b.kurUsd / x.k.miktar : null, kM, kT }; });
    const pbS = { TL: '₺', USD: '$', EUR: '€' }, birim = rows.length ? rows[0].x.k.birim : (kartlar[0] && kartlar[0].u.birim) || '';
    const tq = topl(rows.map(r => r.x.k.miktar)), tn = topl(rows.map(r => r.x.netTl)), tmal = topl(rows.map(r => r.x.maliyetTl)), tusd = topl(rows.map(r => r.x.b.kurUsd ? r.x.netTl / r.x.b.kurUsd : 0));
    const fiyatli = rows.filter(r => r.bTl > 0), enD = fiyatli.slice().sort((a, b) => a.bTl - b.bTl)[0], enY = fiyatli.slice().sort((a, b) => b.bTl - a.bTl)[0], son = rows[rows.length - 1];
    const kimde = r => r ? `${esc(r.x.b.cari)} · ${trh(r.x.b.tarih)}` : '', kpi = (l, v, s) => `<div><div class="l">${l}</div><div class="v">${v}</div><div class="s" title="${s}">${s || '&nbsp;'}</div></div>`;
    $('#fyEkOzet').innerHTML = kpi('Satış Kalemi', rows.length ? tam(rows.length) : '—', rows.length ? `${new Set(rows.map(r => r.x.b.cariKod)).size} Müşteri · ${new Set(rows.map(r => r.x.b.no)).size} Fatura` : 'Dönemde Satış Yok')
      + kpi('Toplam Miktar', rows.length ? `${tam(tq)} ${esc(birim)}` : '—', esc(donemAd()))
      + kpi('Toplam Tutar', rows.length ? tam(tn) + '&nbsp;₺' : '—', rows.length ? `Kâr ${tam(tn - tmal)}&nbsp;₺` : '')
      + kpi('Ortalama Fiyat', tq ? tl(tn / tq) + '&nbsp;₺' : '—', tq && tusd ? `${tl(tusd / tq)}&nbsp;$ / ${esc(birim)}` : '')
      + kpi('En Düşük Fiyat', enD ? tl(enD.bTl) + '&nbsp;₺' : '—', kimde(enD)) + kpi('En Yüksek Fiyat', enY ? tl(enY.bTl) + '&nbsp;₺' : '—', kimde(enY)) + kpi('Son Satış Fiyatı', son ? tl(son.bTl) + '&nbsp;₺' : '—', kimde(son))
      + kpi('Ort. Kâr Oranı', tmal > 0 ? pct((tn / tmal - 1) * 100) : '—', tek ? (tek.satisUrunu ? 'Fiyat Listesinde Yok' : `Güncel Maliyet ${tl(tek.maliyet)}&nbsp;$`) : ur ? `${secili.length} Stok Kodu · ${new Set(secili.map(c => c.b.ambalaj)).size} Ambalaj` : '');
    const kol = [
      { k: 'tarih', ad: 'Tarih', v: r => r.x.b.tarih, h: r => trh(r.x.b.tarih) },
      { k: 'no', ad: 'Belge No', v: r => r.x.b.no, h: r => fatLink(r.x.b) },
      { k: 'kod', ad: 'Stok Kodu', ac: 'SAP stok kodu', v: r => r.c.u.kod, h: r => hKod(r.c.u) },
      { k: 'urun', ad: 'Ürün Adı', ac: 'Ortak ürün adı', v: r => r.c.b.ad, h: r => `<b>${esc(r.c.b.ad)}</b>` },
      { k: 'ambalaj', ad: 'Ambalaj', v: r => r.c.b.ambalaj, h: r => hAmb(r.c.u) },
      { k: 'sirket', ad: 'Satan Şirket', v: r => r.x.b.sirket },
      { k: 'musteri', ad: 'Müşteri', v: r => r.x.b.cari, h: r => `<b>${esc(r.x.b.cari)}</b> ${hEk(r.x.b)}<small>${esc([r.x.b.cariKod, r.x.b.pazar, r.x.b.ulke].filter(Boolean).join(' · '))}</small>` },

      { k: 'temsilci', ad: 'Temsilci', ac: 'Satış Temsilcisi', v: r => r.x.b.temsilci || '' },
      { k: 'islem', ad: 'İşlem Tipi', ac: 'Faturanın işlem tipi (R / X)', v: r => r.x.b.islem || '', h: r => `<b>${esc(r.x.b.islem || '—')}</b>` },
      { k: 'miktar', ad: 'Miktar', s: 1, v: r => r.x.k.miktar, h: r => `${tam(r.x.k.miktar)}&nbsp;${esc(r.x.k.birim)}` },
      { k: 'fiyat', ad: 'Birim Fiyat', ac: 'Faturadaki birim fiyat, belge para birimiyle', s: 1, v: r => r.bTl, h: r => `<b>${tl(r.x.k.fiyat)}&nbsp;${pbS[r.x.b.pb] || esc(r.x.b.pb)}</b>` },
      { k: 'bTl', ad: 'Birim Fiyat (₺)', ac: 'Tutar (₺) ÷ miktar', s: 1, v: r => r.bTl, h: r => tl(r.bTl) + '&nbsp;₺' },
      { k: 'bUsd', ad: 'Birim Fiyat ($)', ac: 'Tutar (₺) ÷ fatura günü USD/TL kuru ÷ miktar', s: 1, v: r => r.bUsd ?? -1, h: r => r.bUsd == null ? '—' : tl(r.bUsd) + '&nbsp;$' },
      { k: 'net', ad: 'Tutar (₺)', s: 1, v: r => r.x.netTl, h: r => tl(r.x.netTl) + '&nbsp;₺' },
      { k: 'maliyet', ad: 'Maliyet (₺)', s: 1, v: r => r.x.maliyetTl, h: r => tl(r.x.maliyetTl) + '&nbsp;₺' },
      { k: 'kar', ad: 'Kâr (₺)', s: 1, v: r => r.x.kar, h: r => `<span class="${r.x.kar < 0 ? 'fy-fark negatif' : ''}">${tl(r.x.kar)}&nbsp;₺</span>` },
      { k: 'oran', ad: 'Kâr Oranı', ac: 'Maliyet üzerinden: tutar ÷ maliyet − 1', s: 1, v: r => r.x.oran ?? -9999, h: r => r.x.oran == null ? '—' : `<b class="${marjRenk(r.x.oran)}">${pct(r.x.oran)}</b>` },
      { k: 'kT', ad: 'Kümülatif', ac: 'Dönem başından bu satıra kadar (tarih sırasıyla) toplam tutar ve satılan miktar', s: 1, v: r => r.kT, h: r => `<b>${tam(r.kT)}&nbsp;₺</b><small>${tam(r.kM)}&nbsp;${esc(r.x.k.birim)}</small>` }
    ];
    listeCiz('#fyEkTablo', kol, rows, { sira: 'tarih', yon: 1, yeniden: cizEkstre, limit: 1000, bos: ur ? 'Bu ürün için dönemde ve süzgeçlere uyan satış faturası yok.' : 'Süzgece uyan ürün yok.',
      dip: () => `<td colspan="9">Toplam · ${tam(rows.length)} Kalem · ${new Set(rows.map(r => r.c.u.kod)).size} Stok Kodu</td><td class="s">${tam(tq)}&nbsp;${esc(birim)}</td><td></td><td class="s" title="Ağırlıklı ortalama: tutar ÷ miktar">${tq ? tl(tn / tq) + '&nbsp;₺' : '—'}</td><td class="s" title="Ağırlıklı ortalama">${tq && tusd ? tl(tusd / tq) + '&nbsp;$' : '—'}</td><td class="s">${tl(tn)}&nbsp;₺</td><td class="s">${tl(tmal)}&nbsp;₺</td><td class="s">${tl(tn - tmal)}&nbsp;₺</td><td class="s">${tmal > 0 ? pct((tn / tmal - 1) * 100) : '—'}</td><td class="s">${tam(tn)}&nbsp;₺<small>${tam(tq)}&nbsp;${esc(birim)}</small></td>` });
    const u0 = kartlar[0] && kartlar[0].u;
    $('#fyEkNot').textContent = ur ? `${ur.ad} · ${kartlar.length > 1 ? kartlar.length + ' Stok Kodu' : kartlar[0].u.kod}${u0 ? ' · ' + [u0.anaGrup, u0.grup].filter(Boolean).join(' › ') : ''} · Dönem ${donemAd()}` : '';
    kapBoyut();
  }
  function ekstreBagla() {
    if (!$('#fyEkUrun')) return;
    $('#fyEkUrun').addEventListener('change', e => { EK_URUN = e.target.value; EK_KOD.clear(); cizEkstre(); });
    const kaydir = n => { const s = $('#fyEkUrun'), i = s.selectedIndex + n; if (i < 0 || i >= s.options.length) return; EK_URUN = s.options[i].value; EK_KOD.clear(); cizEkstre(); };
    $('#fyEkOnce').addEventListener('click', () => kaydir(-1)); $('#fyEkSonra').addEventListener('click', () => kaydir(1));
    if ($('#fyEkAmb')) $('#fyEkAmb').addEventListener('click', e => { const c = e.target.closest('[data-kod]'); if (!c) return; const k = c.dataset.kod; if (!k) EK_KOD.clear(); else if (EK_KOD.has(k)) EK_KOD.delete(k); else EK_KOD.add(k); cizEkstre(); });
    $('#fyEkExcel').addEventListener('click', () => listeExcel('#fyEkTablo', 'urun_ekstresi_' + ((($('#fyEkUrun').selectedOptions[0] || {}).textContent || 'urun').split(' · ')[0]).replace(/[^\w-]+/g, '_'), 'Ürün Ekstresi', $('#fyEkNot').textContent));
  }

  // ================= ORTAK PENCERE (8 Ara 2026): Ürün Tanımları · Ambalaj Maliyet Detayı =================
  // o: { baslik, ust, govde, not, dgm, dar, tikla(e), degisti(e), kirli() }
  function ozAc(o) { const p = $('#fyOzPen'); if (!p) return; ozAc.o = o; $('.fy-pen', p).classList.toggle('dar', !!o.dar); $('#fyOzAd').innerHTML = o.baslik; $('#fyOzUst').innerHTML = o.ust || ''; $('#fyOzGovde').innerHTML = o.govde; $('#fyOzNot').innerHTML = o.not || ''; $('#fyOzDgm').innerHTML = o.dgm || ''; p.hidden = false; $('#fyOzGovde').scrollTop = 0; }
  function ozKapat() { const p = $('#fyOzPen'); if (!p || p.hidden) return; p.hidden = true; ozAc.o = null; }

  // ================= ÜRÜN TANIMLARI: stok kodu → ortak ürün + ambalaj (8 Ara 2026) =================
  // Her stok kartı bir satır: Ürün Adı (Ortak) kutusuna aynı ad yazılan stok kodları aynı ortak ürüne bağlanır (kutu boşsa stok kartı kendi adıyla tek üründür);
  // Ambalaj = ambalaj stok kartı (Ambalaj Maliyetleri sekmesindeki kartlar); Net Kg = kabın içindeki net ürün. Stok kodları değişmez. Yalnız yönetici kaydeder.
  function utAc() {
    if (!V) return; if (!SATIS && !utAc.istendi) { utAc.istendi = true; satisYukle().then(() => { if (ozAc.o && ozAc.o.ut) utAc(); }).catch(() => { }); }
    const tn = V.urunTanim || { urunler: [], baglar: [] }, bm = {}; tn.baglar.forEach(b => { bm[String(b.stokKodu).toLowerCase()] = b; });
    const adlar = {}; tn.urunler.forEach(u => { adlar[u.id] = u.ad; });
    const say = {}; if (SATIS) SATIS.kalem.forEach(x => { say[x.k.kod] = (say[x.k.kod] || 0) + 1; });
    const kartlar = amKartlar(), l = urunTum().filter(u => !/^HZM-/.test(u.kod)).slice().sort((a, b) => a.kod.localeCompare(b.kod, TRL));
    const satir = u => { const b = bm[u.kod.toLowerCase()] || {}, urun = b.urunId ? adlar[b.urunId] || '' : '', amb = b.ambalaj || '', kg = b.netKg ?? '';
      return `<tr data-kod="${esc(u.kod)}" data-ara="${esc(kck([u.kod, u.ad, urun, u.anaGrup, u.grup].join(' ')))}"><td><b>${esc(u.kod)}</b></td><td>${esc(u.ad)}</td><td>${esc([u.anaGrup, u.grup].filter(Boolean).join(' › ') || '—')}</td>
        <td><input type="text" data-ut="urun" data-eski="${esc(urun)}" value="${esc(urun)}" list="fyUtL" maxlength="120" placeholder="${esc(u.ad)}" ${YONETICI ? '' : 'disabled'}></td>
        <td><select data-ut="ambalaj" data-eski="${esc(amb)}" ${YONETICI ? '' : 'disabled'}><option value="">Tanımsız</option>${kartlar.map(k => `<option value="${esc(k.kod)}"${k.kod.toLowerCase() === amb.toLowerCase() ? ' selected' : ''}>${esc(k.ad)} · ${esc(k.kod)}</option>`).join('')}</select></td>
        <td><input type="number" data-ut="netKg" data-eski="${kg}" value="${kg}" min="0" step="0.001" placeholder="—" ${YONETICI ? '' : 'disabled'}></td><td>${SATIS ? (say[u.kod] ? tam(say[u.kod]) : '—') : '…'}</td><td>${u.satisUrunu ? 'Satış Faturası' : 'Fiyat Listesi'}</td></tr>`; };
    const degisen = () => $$('#fyOzGovde tr[data-kod]').filter(tr => $$('[data-ut]', tr).some(i => (i.value || '').trim() !== (i.dataset.eski || '')));
    const notYaz = () => { const n = degisen().length, gor = $$('#fyOzGovde tr[data-kod]').filter(tr => !tr.hidden).length; $('#fyOzNot').innerHTML = `${tam(gor)} / ${tam(l.length)} Stok Kodu · ${tn.urunler.length} Ortak Ürün · ${tn.baglar.filter(b => b.ambalaj).length} Ambalaj Tanımlı${n ? ` · <b class="text-warning">${n} Kaydedilmemiş Değişiklik</b>` : ''}${YONETICI ? '' : ' · Salt Okunur'}`; const kb = $('#fyUtKaydet'); if (kb) kb.disabled = !n; };
    ozAc({ ut: true, baslik: '<i class="fas fa-diagram-project me-1"></i>Ürün Tanımları · Stok Kodu → Ortak Ürün + Ambalaj', ust: '<input type="search" id="fyUtAra" placeholder="Stok Kodu, Ürün Ara…" autocomplete="off">',
      govde: `<datalist id="fyUtL">${tn.urunler.map(u => `<option value="${esc(u.ad)}"></option>`).join('')}</datalist>
        <table class="na-tablo fy-matris fy-ut" data-dinamik="kapali"><colgroup><col style="width:112px"><col><col style="width:190px"><col style="width:230px"><col style="width:230px"><col style="width:84px"><col style="width:64px"><col style="width:104px"></colgroup>
        <thead><tr><th>Stok Kodu</th><th>Stok Kartı Adı</th><th>Ürün Grubu</th><th title="Aynı adı taşıyan stok kodları aynı ortak ürüne bağlanır; boş = stok kartı kendi adıyla tek ürün">Ürün Adı (Ortak)</th><th title="Ambalaj stok kartı">Ambalaj</th><th title="Kabın içindeki net ürün miktarı (kg)">Net Kg</th><th>Satış</th><th>Kaynak</th></tr></thead>
        <tbody>${l.map(satir).join('')}</tbody><tfoot><tr><td colspan="3">Toplam · ${tam(l.length)} Stok Kodu</td><td>${tn.urunler.length} Ortak Ürün</td><td>${tn.baglar.filter(b => b.ambalaj).length} Ambalaj Tanımlı</td><td></td><td>${SATIS ? tam(topl(l.map(u => say[u.kod] || 0))) : '…'}</td><td></td></tr></tfoot></table>`,
      dgm: YONETICI ? '<button type="button" class="btn btn-primary btn-sm" id="fyUtKaydet" disabled><i class="fas fa-floppy-disk me-1"></i>Kaydet</button>' : '',
      kirli: () => degisen().length > 0,
      degisti: e => { const t = e.target; if (t.id === 'fyUtAra') { const q = kck(t.value.trim()); $$('#fyOzGovde tr[data-kod]').forEach(tr => { tr.hidden = !!q && !tr.dataset.ara.includes(q) && !kck($('[data-ut=urun]', tr).value).includes(q); }); notYaz(); return; } if (t.dataset.ut) { t.classList.toggle('degisti', (t.value || '').trim() !== (t.dataset.eski || '')); notYaz(); } },
      tikla: async e => {
        if (!e.target.closest('#fyUtKaydet')) return; const b = $('#fyUtKaydet'); b.disabled = true;
        const satirlar = degisen().map(tr => { const al = k => $(`[data-ut=${k}]`, tr).value.trim(), kg = al('netKg'); return { stokKodu: tr.dataset.kod, urun: al('urun'), ambalaj: al('ambalaj'), netKg: sayiMi(kg) ? Number(kg) : null }; });
        let j; try { j = await post('/FiyatYonetimi/UrunTanimKaydet', { satirlar }); } catch (x) { j = { success: false, message: 'Kaydedilemedi: ' + x.message }; }
        if (!j.success) { b.disabled = false; $('#fyOzNot').innerHTML = `<b class="text-danger">${esc(j.message)}</b>`; return; }
        V.urunTanim = j.urunTanim; ozKapat(); mesaj('success', esc(j.message)); if (SZ.yaz) SZ.yaz(); $('#fyUrunTablo tbody').innerHTML = ''; $('#fyMUrunTablo tbody').innerHTML = ''; saticiYukle(); if (SECILI) musteriYukle(); szCiz();
      } });
    notYaz();
  }

  // ================= AMBALAJ MALİYETLERİ (8 Ara 2026) =================
  // Kullanıcı: "ambalaj maliyetleri için bir sekme ekleyelim, hatta bu maliyetler net maliyetler olsun ambalaj faturalarından çekelim ambalaj stoğunun ortalama maliyetini alırız
  //   tıkladığımızda detay görürüz". V.ambalajMaliyet.kartlar (Data/FiyatUrunTanim.cs AmbalajPaketi): Konsolide Stok Raporu'ndaki ambalaj stok kartları, fiili stok ve FATURALI
  // giriş kayıtları. Ortalama Net Maliyet = Σ (faturalı miktar × KDV hariç birim fiyat) ÷ Σ faturalı miktar. Net ₺ / kg = ortalama ÷ kap kapasitesi; $ = ÷ USD/TL (piyasa kuru).
  // "Fiyatlamada · KDV Dahil" sütunu Toplam Maliyet'in bugün kullandığı değerdir (son alış faturası KDV dahil; Yetkili Satıcı Fiyatları › Ambalaj) — bu sekme onu DEĞİŞTİRMEZ.
  const amKartlar = () => ((V && V.ambalajMaliyet) || {}).kartlar || [];
  const amKur = () => ((V && V.ambalajMaliyet) || {}).kur || (V && V.kur.usdTl) || 0;
  function amSatir(k) {
    const f = (V.maliyet.ambalajTipleri || []).find(a => a.kod === k.kod) || null, bagli = ((V.urunTanim || {}).baglar || []).filter(b => String(b.ambalaj || '').toLowerCase() === k.kod.toLowerCase());
    const tlKg = k.ortNet != null && k.kapasiteKg ? k.ortNet / k.kapasiteKg : null, kur = amKur();
    return { k, f, bagli, tlKg, usdKg: tlKg != null && kur ? tlKg / kur : null, deger: k.ortNet != null ? k.stok * k.ortNet : null };
  }
  function cizAmbalaj() {
    const rows = amKartlar().map(amSatir), kur = amKur(), yok = '<span class="text-muted">—</span>', para = v => v == null ? yok : tl(v) + '&nbsp;₺';
    const kpi = (l, v, s) => `<div><div class="l">${l}</div><div class="v">${v}</div><div class="s" title="${s}">${s || '&nbsp;'}</div></div>`;
    const tDeger = topl(rows.map(r => r.deger || 0)), tFat = topl(rows.map(r => r.k.faturaSayisi)), tTutar = topl(rows.map(r => r.k.faturaTutar)), sec = rows.find(r => r.k.kod === V.maliyet.ambalajTipi) || null;
    $('#fyAmOzet').innerHTML = kpi('Ambalaj Stok Kartı', rows.length ? tam(rows.length) : '—', `${rows.filter(r => r.k.faturaSayisi).length} Kartta Fatura Var`)
      + kpi('Ambalaj Faturası', tam(tFat), `Net ${tam(tTutar)}&nbsp;₺`) + kpi('Stok Değeri · Net Ortalama', tam(tDeger) + '&nbsp;₺', 'Fiili Stok × Ortalama Net Maliyet')
      + kpi('Fiyatlamada Seçili Ambalaj', sec ? esc(sec.k.ad) : '—', sec ? esc(sec.k.kod) : 'Yetkili Satıcı Fiyatları › Ambalaj')
      + kpi('Net Ortalama', sec && sec.usdKg != null ? k4(sec.usdKg) + '&nbsp;$ / kg' : '—', sec && sec.k.ortNet != null ? `${tl(sec.k.ortNet)}&nbsp;₺ ÷ ${Number(sec.k.kapasiteKg)} kg` : '')
      + kpi('Fiyatlamada · KDV Dahil', sec && sec.f ? k4(sec.f.usdKg) + '&nbsp;$ / kg' : '—', sec && sec.f ? `Son Fatura ${tl(sec.f.kdvDahil)}&nbsp;₺` : '')
      + kpi('USD / TL', kur ? k4(kur) : '—', 'Piyasa Kuru');
    const kol = [
      { k: 'kod', ad: 'Stok Kodu', v: r => r.k.kod, h: r => `<b>${esc(r.k.kod)}</b>` },
      { k: 'ad', ad: 'Ambalaj', v: r => r.k.ad, h: r => `<b>${esc(r.k.ad)}</b>` },
      { k: 'birim', ad: 'Birim', v: r => r.k.birim },
      { k: 'ted', ad: 'Tedarikçi', v: r => r.k.tedarikci || '', h: r => esc(r.k.tedarikci || '—') },
      { k: 'stok', ad: 'Stok Miktarı', ac: 'Fiili stok (bütün şirket ve depolar); altında muhasebe stoku', s: 1, v: r => r.k.stok, h: r => `<b>${tam(r.k.stok)}</b>&nbsp;${esc(r.k.birim)}<small>Muhasebe ${tam(r.k.stokR)}</small>` },
      { k: 'fat', ad: 'Fatura', ac: 'Faturalı giriş sayısı ve faturalı miktar', s: 1, v: r => r.k.faturaSayisi, h: r => r.k.faturaSayisi ? `${tam(r.k.faturaSayisi)}<small>${tam(r.k.faturaMiktar)}&nbsp;${esc(r.k.birim)}</small>` : '<span class="text-muted">Fatura Yok</span>' },
      { k: 'son', ad: 'Son Fatura', s: 1, v: r => r.k.sonTarih || '', h: r => r.k.sonTarih ? `${trh(r.k.sonTarih)}<small>${esc(r.k.sonFatura)}</small>` : yok },
      { k: 'sonF', ad: 'Son Net Fiyat (₺)', ac: 'Son faturadaki KDV hariç birim fiyat', s: 1, v: r => r.k.sonFiyat ?? -1, h: r => para(r.k.sonFiyat) },
      { k: 'ort', ad: 'Ortalama Net Maliyet (₺)', ac: 'Σ (faturalı miktar × KDV hariç birim fiyat) ÷ Σ faturalı miktar · tıklayın: fatura detayı', s: 1, v: r => r.k.ortNet ?? -1, h: r => r.k.ortNet == null ? yok : `<a href="#" class="fy-am-ac" title="Fatura Detayını Aç">${tl(r.k.ortNet)}&nbsp;₺</a>` },
      { k: 'deger', ad: 'Stok Değeri (₺)', ac: 'Fiili stok × ortalama net maliyet', s: 1, v: r => r.deger ?? -1, h: r => r.deger == null ? yok : tam(r.deger) + '&nbsp;₺' },
      { k: 'kap', ad: 'Kapasite (kg)', ac: 'Kap kapasitesi: adındaki litre değeri (koli 25 kg); kap olmayan ambalajda yok', s: 1, v: r => r.k.kapasiteKg ?? -1, h: r => r.k.kapasiteKg == null ? yok : tam(r.k.kapasiteKg) },
      { k: 'tlKg', ad: 'Net ₺ / kg', ac: 'Ortalama net maliyet ÷ kapasite', s: 1, v: r => r.tlKg ?? -1, h: r => r.tlKg == null ? yok : k4(r.tlKg) + '&nbsp;₺' },
      { k: 'usdKg', ad: 'Net $ / kg', ac: 'Net ₺ / kg ÷ USD/TL', s: 1, v: r => r.usdKg ?? -1, h: r => r.usdKg == null ? yok : `<b>${k4(r.usdKg)}&nbsp;$</b>` },
      { k: 'fy', ad: 'Fiyatlamada · KDV Dahil ($ / kg)', ac: 'Toplam Maliyet\'te bugün kullanılan: son alış faturası KDV dahil ÷ kapasite ÷ USD/TL (Yetkili Satıcı Fiyatları › Ambalaj)', s: 1, v: r => r.f ? r.f.usdKg : -1, h: r => r.f ? `${k4(r.f.usdKg)}&nbsp;$${r.k.kod === V.maliyet.ambalajTipi ? '<small>Seçili Ambalaj</small>' : ''}` : yok },
      { k: 'bagli', ad: 'Bağlı Stok Kartı', ac: 'Ürün Tanımları\'nda bu ambalaja bağlanan ürün stok kodu sayısı', s: 1, v: r => r.bagli.length, h: r => r.bagli.length ? tam(r.bagli.length) : yok }
    ];
    listeCiz('#fyAmTablo', kol, rows, { sira: 'kod', yon: 1, yeniden: cizAmbalaj, limit: 500, bos: V.ambalajMaliyet ? 'Ambalaj stok kartı yok.' : 'Ambalaj maliyet verisi alınamadı.', tik: r => amDetay(r.k.kod),
      dip: () => `<td colspan="4">Toplam · ${tam(rows.length)} Ambalaj Stok Kartı</td><td></td><td class="s">${tam(tFat)}</td><td></td><td></td><td class="s" title="Faturalı net tutar">${tam(tTutar)}&nbsp;₺</td><td class="s">${tam(tDeger)}&nbsp;₺</td><td colspan="4"></td><td class="s">${tam(topl(rows.map(r => r.bagli.length)))}</td>` });
    $('#fyAmNot').textContent = `${rows.length} Ambalaj Stok Kartı · ${tam(tFat)} Fatura · Tutarlar KDV Hariç · USD/TL ${k4(kur)} · Satıra Tıklayın: Fatura Detayı`;
    kapBoyut();
  }
  function amDetay(kod) {
    const r = amKartlar().filter(k => k.kod === kod).map(amSatir)[0]; if (!r) return; const k = r.k, yok = '—', kutu = (l, v) => `<div><div class="l">${l}</div><div class="v">${v}</div></div>`;
    let km = 0, kt = 0; const fat = k.faturalar.map(f => { km += f.miktar; kt += f.tutar; return { f, ort: km ? kt / km : 0 }; });
    const um = {}; urunTum().forEach(u => { um[u.kod.toLowerCase()] = u; });
    const bagli = r.bagli.map(b => { const u = um[String(b.stokKodu).toLowerCase()] || { kod: b.stokKodu, ad: '' }, kg = b.netKg || k.kapasiteKg, net = k.ortNet != null && kg && amKur() ? k.ortNet / kg / amKur() : null; return { b, u, kg, net }; });
    ozAc({ baslik: `<i class="fas fa-box-open me-1"></i>${esc(k.kod)} · ${esc(k.ad)} · Ambalaj Maliyet Detayı`,
      govde: `<div class="fy-oz-kpi">${kutu('Ortalama Net Maliyet', k.ortNet == null ? yok : tl(k.ortNet) + '&nbsp;₺')}${kutu('Son Net Fiyat', k.sonFiyat == null ? yok : tl(k.sonFiyat) + '&nbsp;₺')}${kutu('Fiili Stok', `${tam(k.stok)}&nbsp;${esc(k.birim)}`)}${kutu('Stok Değeri', r.deger == null ? yok : tam(r.deger) + '&nbsp;₺')}${kutu('Kapasite', k.kapasiteKg == null ? yok : tam(k.kapasiteKg) + '&nbsp;kg')}${kutu('Net ₺ / kg', r.tlKg == null ? yok : k4(r.tlKg) + '&nbsp;₺')}${kutu('Net $ / kg', r.usdKg == null ? yok : k4(r.usdKg) + '&nbsp;$')}</div>
        <h6>Ambalaj Faturaları · KDV Hariç</h6>
        <table class="na-tablo fy-matris" data-dinamik="kapali"><thead><tr><th>Tarih</th><th>Fatura No</th><th>İrsaliye No</th><th>Tedarikçi</th><th>Şirket</th><th>Depo</th><th>Miktar</th><th>Net Birim Fiyat (₺)</th><th>Net Tutar (₺)</th><th title="Bu faturaya kadar (tarih sırasıyla) ağırlıklı ortalama">Kümülatif Ortalama (₺)</th></tr></thead>
        <tbody>${fat.map(({ f, ort }) => `<tr><td>${trh(f.tarih)}</td><td><b>${esc(f.fatura)}</b></td><td>${esc(f.belge || yok)}</td><td>${esc(f.tedarikci || yok)}</td><td>${esc(f.sirket)}</td><td>${esc(f.depo)}</td><td>${tam(f.miktar)}&nbsp;${esc(k.birim)}</td><td>${tl(f.fiyat)}&nbsp;₺</td><td>${tl(f.tutar)}&nbsp;₺</td><td><b>${tl(ort)}&nbsp;₺</b></td></tr>`).join('') || '<tr><td colspan="10" class="na-bos">Bu Ambalaj İçin Faturalı Giriş Yok</td></tr>'}</tbody>
        <tfoot><tr><td colspan="6">Toplam · ${tam(fat.length)} Fatura</td><td>${tam(k.faturaMiktar)}&nbsp;${esc(k.birim)}</td><td title="Ağırlıklı ortalama">${k.ortNet == null ? yok : tl(k.ortNet) + '&nbsp;₺'}</td><td>${tl(k.faturaTutar)}&nbsp;₺</td><td>${k.ortNet == null ? yok : tl(k.ortNet) + '&nbsp;₺'}</td></tr></tfoot></table>
        <h6>Stok · Şirket Ve Depo</h6>
        <table class="na-tablo fy-matris" data-dinamik="kapali"><thead><tr><th>Şirket</th><th>Depo</th><th>Fiili Stok</th><th>Muhasebe Stoku</th><th>Stok Değeri · Net Ortalama (₺)</th></tr></thead>
        <tbody>${k.stoklar.map(s => `<tr><td>${esc(s.sirket)}</td><td>${esc(s.depo)}</td><td><b>${tam(s.fiili)}</b>&nbsp;${esc(k.birim)}</td><td>${tam(s.muhasebe)}&nbsp;${esc(k.birim)}</td><td>${k.ortNet == null ? yok : tam(s.fiili * k.ortNet) + '&nbsp;₺'}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="2">Toplam · ${k.stoklar.length} Depo</td><td>${tam(k.stok)}&nbsp;${esc(k.birim)}</td><td>${tam(k.stokR)}&nbsp;${esc(k.birim)}</td><td>${r.deger == null ? yok : tam(r.deger) + '&nbsp;₺'}</td></tr></tfoot></table>
        <h6>Bu Ambalaja Bağlı Stok Kartları · Ürün Tanımları</h6>
        <table class="na-tablo fy-matris" data-dinamik="kapali"><thead><tr><th>Stok Kodu</th><th>Ürün Adı</th><th>Net Kg</th><th title="Ortalama net maliyet ÷ net kg ÷ USD/TL">Net Ambalaj Maliyeti ($ / kg)</th><th title="Toplam Maliyet'te bugün kullanılan ambalaj maliyeti">Fiyatlamadaki Ambalaj Maliyeti ($ / kg)</th></tr></thead>
        <tbody>${bagli.map(x => `<tr><td><b>${esc(x.u.kod)}</b></td><td>${esc(uAd(x.u) || yok)}</td><td>${x.kg ? tam(x.kg) : yok}</td><td>${x.net == null ? yok : `<b>${k4(x.net)}&nbsp;$</b>`}</td><td>${x.u.ambalaj != null ? k4(x.u.ambalaj) + '&nbsp;$' : yok}</td></tr>`).join('') || '<tr><td colspan="5" class="na-bos">Bağlı Stok Kartı Yok · Ürün Tanımları İle Bağlanır</td></tr>'}</tbody>
        <tfoot><tr><td colspan="2">Toplam · ${bagli.length} Stok Kartı</td><td></td><td></td><td></td></tr></tfoot></table>`,
      not: `Kaynak: Konsolide Stok Raporu · Ambalaj Malzemesi Faturalı Girişleri · USD/TL ${k4(amKur())}`,
      dgm: '<a class="btn btn-light btn-sm" href="/StokRaporu" target="_blank" rel="noopener"><i class="fas fa-boxes-stacked me-1"></i>Konsolide Stok Raporu</a>' });
  }
  function ortakBagla() {
    document.addEventListener('click', e => {
      if (e.target.closest('.fy-ut-ac')) { utAc(); return; }
      if (e.target.closest('#fyOzKapat') || e.target.id === 'fyOzPen') { ozKapat(); return; }
      const a = e.target.closest('a.fy-am-ac'); if (a) e.preventDefault();   // satır tıklaması (listeCiz tik) detayı açar
      const o = ozAc.o; if (o && o.tikla && e.target.closest('#fyOzPen')) o.tikla(e);
    });
    ['input', 'change'].forEach(t => document.addEventListener(t, e => { const o = ozAc.o; if (o && o.degisti && e.target.closest && e.target.closest('#fyOzPen')) o.degisti(e); }));
    document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; const o = ozAc.o; if (o && !(o.kirli && o.kirli())) ozKapat(); });   // kaydedilmemiş tanım varken Esc pencereyi kapatmaz
    if ($('#fyAmExcel')) $('#fyAmExcel').addEventListener('click', () => listeExcel('#fyAmTablo', 'ambalaj_maliyetleri', 'Ambalaj Maliyetleri', $('#fyAmNot').textContent));
  }

  const YENI = { ortalama: cizOrtalama, sorgu: cizSorgu, urunk: cizUrunK, ekstre: cizEkstre, uyari: cizUyari, gider: cizGider, ambalaj: cizAmbalaj };
  /** veri her yenilendiğinde: yeni sekmelerin seçim kutuları doldurulur (seçimler korunur) */
  function yeniSecimler() {
    if (SZ.yaz) SZ.yaz();   // ürün grubu / cari sınıfı kutuları ortak süzgeç çubuğuna taşındı (8 Ara 2026); seçenekler çubukta anlık üretilir
  }
  function yeniBagla() {
    const bagla = (idler, fn) => idler.forEach(s => { $(s).addEventListener('input', fn); $(s).addEventListener('change', fn); });
    bagla(['#fyOrtSatici', '#fyOrtTanim', '#fyOrtPb'], cizOrtalama);
    bagla(['#fySorEsik', '#fySorYon', '#fySorOlcu', '#fySorSatici', '#fySorTanimli', '#fySorSatisli'], cizSorgu);
    bagla(['#fyUkSatici', '#fyUkFark'], cizUrunK);
    bagla(['#fyUySirket', '#fyUyPazar'], cizUyari);
    $('#fyUyMin').addEventListener('input', e => { const s = $('#fyUySirket').value, v = e.target.value; if (sayiMi(v)) MIN[s] = Number(v); else delete MIN[s]; try { localStorage.setItem('fy-min-oran', JSON.stringify(MIN)); } catch (x) { } cizUyari(); uyariRozet(); });
    $('#fyUyMinler').addEventListener('click', e => { const p = e.target.closest('[data-sirket]'); if (!p) return; $('#fyUySirket').value = p.dataset.sirket; cizUyari(); });
    $('#fyOrtExcel').addEventListener('click', () => listeExcel('#fyOrtTablo', 'musteri_fiyat_ortalamalari', 'Müşteri Fiyat Ortalamaları', ($('#fyOrtSatici').value || 'Tüm Satıcılar') + ' · ' + $('#fyOrtNot').textContent));
    $('#fySorExcel').addEventListener('click', () => listeExcel('#fySorTablo', 'kar_orani_sorgusu', 'Kâr Oranı Sorgusu', $('#fySorNot').textContent));
    $('#fyUkExcel').addEventListener('click', () => listeExcel('#fyUkTablo', 'urun_fiyat_karsilastirmasi', 'Ürün Fiyat Karşılaştırması', $('#fyUkSatici').value + ' · ' + $('#fyUkNot').textContent));
    $('#fyUyExcel').addEventListener('click', () => listeExcel('#fyUyTablo', 'satis_uyarilari', 'Satış Uyarıları', $('#fyUyNot').textContent));
    // uyarı sayısı sekme düğmesinde görünsün diye satış verisi arka planda okunur (ekranın açılışını bekletmez)
    satisYukle().then(() => { uyariSecim(); uyariRozet(); }).catch(() => { });
  }

  // ---- zincir seçimi (üst şerit): Üretici → Yetkili Satıcı → Müşteri. Üretici ve satıcı seçimi bütün sekmeleri sürer; satıcı listesinde üreticinin kendisi yoktur.
  function zincirSecenekleri() {
    const u = $('#fyUretici'); u.innerHTML = V.ureticiler.map(x => `<option>${esc(x)}</option>`).join(''); u.value = URETICI;
    const sopt = zincirSaticilar().map(s => `<option value="${esc(s.ad)}">${esc(s.ad)}</option>`).join(''), ilk = (zincirSaticilar()[0] || {}).ad || '';
    ['#fySatici', '#fyMSatici', '#fyOSatici', '#fyUkSatici'].forEach(id => { const e = $(id), v = e.value; e.innerHTML = sopt; e.value = v; if (e.selectedIndex < 0) e.value = ilk; });
    ['#fyOrtSatici', '#fySorSatici'].forEach(id => { const e = $(id), v = e.value; e.innerHTML = '<option value="">Tüm Satıcılar</option>' + sopt; e.value = v; if (e.selectedIndex < 0) e.value = ''; });
    $('#fyGrpUretici').textContent = 'Maliyet · ' + URETICI;
  }
  /** seçili satıcı bütün sekmelere yayılır (Müşteri Fiyatları, Özet, Ürün Fiyat Karşılaştırması aynı satıcıyla çalışır) */
  function saticiYay() { const v = $('#fySatici').value; ['#fyMSatici', '#fyOSatici', '#fyUkSatici'].forEach(id => { $(id).value = v; }); }
  function zincirDegisti(ureticiDegisti) {
    if (ureticiDegisti) { URETICI = $('#fyUretici').value; zincirSecenekleri(); try { const u = new URL(location.href); if (URETICI === V.uretici) u.searchParams.delete('uretici'); else u.searchParams.set('uretici', URETICI); history.replaceState(null, '', u); } catch (e) { /* yoksay */ } }
    saticiYay(); $('#fyUrunTablo tbody').innerHTML = ''; $('#fyMUrunTablo tbody').innerHTML = ''; saticiYukle(); musteriListesi(); musteriYukle();
    const ap = $('#fySekmeler button.aktif')?.dataset.p; if (ap === 'ozet') cizOzet(); if (YENI[ap]) YENI[ap](); kapBoyut();
  }
  function malGenelYukle() { const tp = $('#fyAmbalajTipi'); tp.innerHTML = (V.maliyet.ambalajTipleri || []).map(a => `<option value="${esc(a.kod)}">${esc(a.ad)}</option>`).join(''); tp.value = V.maliyet.ambalajTipi; tp.dataset.eski = tp.value; tp.disabled = !YONETICI; tp.classList.remove('degisti'); [['#fyGenelAmbalaj', V.maliyet.genelAmbalajElle], ['#fyGenelRisk', V.maliyet.genelRisk]].forEach(([id, v]) => { const i = $(id); i.value = v != null && v !== 0 || (id === '#fyGenelAmbalaj' && v === 0) ? v : ''; i.dataset.eski = i.value; i.disabled = !YONETICI; i.classList.remove('degisti'); }); ambalajBilgi(); }

  // ---- veri
  /// koru: oran kaydından sonra veri yenilenirken kaydedilmemiş kur taslağı ekranda tutulur (kur kaydında false → sunucu değerleri)
  async function yenile(koru = true) {
    const sSec = $('#fySatici').value, mSec = $('#fyMSatici').value, oSec = $('#fyOSatici').value;
    const kurTaslak = koru && V ? kurKirli().map(i => [i.id, i.value]) : [];
    V = await (await fetch('/FiyatYonetimi/Veri')).json(); YONETICI = !!(V.ben && V.ben.yonetici);
    if (!URETICI || !V.ureticiler.includes(URETICI)) URETICI = V.uretici;
    V.urunler.forEach(u => { u.uretim = u.maliyet; }); malGenelYukle(); maliyetUygula();   // u.maliyet artık geçerli toplam maliyet
    zincirSecenekleri(); if (sSec) $('#fySatici').value = sSec; if ($('#fySatici').selectedIndex < 0) $('#fySatici').selectedIndex = 0; saticiYay();
    $('#fyUrunTablo tbody').innerHTML = ''; $('#fyMUrunTablo tbody').innerHTML = '';
    kurYukle();
    if (kurTaslak.length) { kurTaslak.forEach(([id, v]) => { const i = document.getElementById(id); i.value = v; kurIsaretle(i); }); kurHesapla(); }   // taslak geri yüklenir, tablo bu kurla çizilir
    saticiYukle(); musteriListesi(); musteriYukle(); if ($('#fySekmeler button.aktif')?.dataset.p === 'ozet') cizOzet();
    yeniSecimler(); { const ap = $('#fySekmeler button.aktif')?.dataset.p; if (YENI[ap]) YENI[ap](); }
    kapBoyut();
  }
  (async () => {
    try { await yenile(); } catch (e) { mesaj('danger', 'Veri yüklenemedi: ' + esc(e.message)); return; }
    $('#fySatici').addEventListener('change', () => zincirDegisti(false));
    $('#fyUretici').addEventListener('change', () => zincirDegisti(true));
    ['#fyGenelAmbalaj', '#fyGenelRisk'].forEach(q => $(q).addEventListener('input', e => { degistiIsaretle(e.target); ambalajBilgi(); cizUrunler(); }));
    $('#fyAmbalajTipi').addEventListener('change', e => { degistiIsaretle(e.target); ambalajBilgi(); cizUrunler(); });
    $('#fyMGenelRisk').addEventListener('input', e => { degistiIsaretle(e.target); cizMUrunler(); });
    giderBagla();
    window.addEventListener('resize', kapBoyut);
    // üstteki kartların yüksekliği sonradan değişirse (yazı tipi, uyarı satırı, Cari Bilgileri) tablo kabı yeniden ekranın altına oturtulur
    if (window.ResizeObserver) { let rz; new ResizeObserver(() => { cancelAnimationFrame(rz); rz = requestAnimationFrame(kapBoyut); }).observe(kok); }
    setTimeout(kapBoyut, 400);
    $('#fyCariAc').addEventListener('click', () => { const c = $('#fySaticiCari'); c.hidden = !c.hidden; kapBoyut(); });
    $('#fyMCariAc').addEventListener('click', () => { const c = $('#fyMCari'); c.hidden = !c.hidden; kapBoyut(); });
    finYukle();
    $('#fyKaydet').addEventListener('click', saticiKaydet); $('#fyVazgec').addEventListener('click', () => { $('#fyUrunTablo tbody').innerHTML = ''; saticiYukle(); }); $('#fyExcel').addEventListener('click', saticiExcel);
    $('#fyMSatici').addEventListener('change', () => { musteriListesi(); $('#fyMUrunTablo tbody').innerHTML = ''; musteriYukle(); });
    $('#fyMTanim').addEventListener('change', musteriListesi);
    $('#fyMKaydet').addEventListener('click', musteriKaydet); $('#fyMVazgec').addEventListener('click', () => { $('#fyMUrunTablo tbody').innerHTML = ''; musteriYukle(); }); $('#fyMExcel').addEventListener('click', musteriExcel);
    $('#fyMKartAc').addEventListener('click', () => { if (SECILI) ac('/CariKart/Musteri?kod=' + encodeURIComponent(SECILI), 'Müşteri Cari Kartları'); });
    // Kur kutusu değişince ₺ sütunları iki sekmede de yeniden hesaplanır
    $$('.fy-kur-giris').forEach(i => i.addEventListener('input', () => { kurIsaretle(i); kurHesapla(); cizUrunler(); if (SECILI) cizMUrunler(); }));
    $('#fyKurKaydet').addEventListener('click', kurKaydet); $('#fyKurVazgec').addEventListener('click', kurVazgec);
    $('#fyOSatici').addEventListener('change', cizOzet);
    $$('#fySekmeler button').forEach(b => b.addEventListener('click', () => sekme(b.dataset.p)));
    yeniBagla(); ekstreBagla(); ortakBagla();
    document.addEventListener('click', e => { const a = e.target.closest('a.fy-fat'); if (a) { e.preventDefault(); e.stopPropagation(); fatAc(a.dataset.kod, a.dataset.no); return; } if (e.target.closest('#fyFatKapat') || e.target.id === 'fyFatPen') fatKapat(); }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') fatKapat(); });
    if ($('#fyDonem')) { $('#fyDonem').addEventListener('click', e => { const a = e.target.closest('[data-d]'); if (a) donemSec(a.dataset.d); }); ['#fyDonBas', '#fyDonBit'].forEach(q => $(q).addEventListener('change', () => donemSec('manuel'))); donemYaz(); }
    try { const p = new URLSearchParams(location.search); const sat = p.get('satici'), kod = p.get('kod'); if (p.get('urun')) EK_URUN = p.get('urun'); /* ?sekme=ekstre&urun=KOD */ const ur = p.get('uretici'); if (ur && V.ureticiler.includes(ur) && ur !== URETICI) { $('#fyUretici').value = ur; zincirDegisti(true); } if (sat && zincirSaticilar().some(s => s.ad === sat)) { $('#fySatici').value = sat; zincirDegisti(false); } if (kod) { SECILI = kod; musteriListesi(); musteriYukle(); sekme('musteri'); return; } } catch (e) { /* yoksay */ }
    sekme(kok.dataset.baslangic || 'satici'); window.NA_HAZIR = true;
  })();
})();
