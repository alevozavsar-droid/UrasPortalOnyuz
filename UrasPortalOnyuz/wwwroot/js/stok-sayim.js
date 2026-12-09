// ============================================================
// STOK SAYIM RAPORU — 8 Ara 2026 (Views/StokSayim/Index.cshtml · Controllers/StokSayimController.cs · Data/StokSayimBelge.cs)
// Kullanıcının geliştirme talebi (PDF, 4 sayfa): Konsolide Stok Raporu ile aynı stok kartı / depo / lot altyapısı, kör sayım, ambalaj bazlı toplam net KG,
// alan doğrulama, listede olmayan ürün, yönetici sekmeleri, onayla Konsolide Stok Raporu'na geri bildirim.
// V = /StokSayim/Veri: { yetkili, kullanici, sayimlar (KÖR görünüm: sistem miktarı yok), belgeler (yalnız yetkili), ambalajlar, ambalajTipleri, kapsam, depolar, kullanicilar }
// 9 Ara 2026 (IT Geliştirme Talebi Rev. 02): üç aşamalı onay, belge bazlı Sayım Geçmişi, belge / fatura / sayım girişi pencereleri, Sonradan Eklenen = son sayımdan sonraki alış faturaları.
// Personel yalnız "Sayım" sekmesini görür. Toplam net KG ekranda yalnız gösterim içindir; kayıtta sunucu tanımlı net KG ile yeniden hesaplar.
// ============================================================
(() => {
  'use strict';
  const kok = document.getElementById('sr'); if (!kok || kok.dataset.rapor !== 'sayim') return;
  const $ = s => kok.querySelector(s), $$ = s => [...kok.querySelectorAll(s)], TR = 'tr-TR', YET = kok.dataset.yetkili === '1', ONAYCI = kok.dataset.onayci === '1';
  // sekme izni: personel yalnız Sayım · onay yetkilisi (Sevkiyat / Muhasebe / Üretim Direktörü) ayrıca Onay Bekleyenler + Sayım Geçmişi · portal yöneticisi hepsi
  const IZIN = p => p === 'sayim' || YET || (ONAYCI && (p === 'onay' || p === 'gecmis')), ASAMA = ['Sevkiyat', 'Muhasebe', 'Üretim Direktörü'], gorevAd = a => a === 'Üretim Direktörü' ? a : a + ' Yetkilisi';
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const kucuk = s => String(s ?? '').toLocaleLowerCase(TR);
  const say = (v, d) => (+v || 0).toLocaleString(TR, { minimumFractionDigits: d || 0, maximumFractionDigits: d == null ? 3 : d });
  const tl = v => say(v, 2) + ' ₺', mik = (v, b) => say(v) + ' ' + esc(b || '');
  const tarih = s => s ? String(s).slice(8, 10) + '.' + String(s).slice(5, 7) + '.' + String(s).slice(0, 4) : '—';
  const zaman = z => z ? tarih(String(z).slice(0, 10)) + ' ' + String(z).slice(11, 16) : '—';
  /** "12,5" · "12.5" · "1.250,5" → sayı; boş → null; geçersiz → NaN */
  const oku = s => { s = String(s ?? '').trim().replace(/\s/g, ''); if (s === '') return null; const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s); return isFinite(n) ? n : NaN; };
  const RENK = { 'Sayım Bekliyor': '#94a3b8', 'Sayıldı': '#15803d', 'Ürün Bulunamadı': '#b91c1c', 'Tekrar Sayım Bekliyor': '#d97706', 'Onay Bekliyor': '#2563eb', 'Onaylandı': '#0f766e', 'Açık': '#2563eb', 'İptal': '#64748b', 'Sonradan Eklendi': '#7c3aed', 'Geçici Kart': '#b45309', 'Farklı Alanda': '#d97706', 'Kayıtlı Alanda': '#15803d', 'Fiili Giriş Yapıldı': '#15803d', 'Fiziksel Giriş Bekliyor': '#d97706', 'Sayım Listesinde Değil': '#94a3b8' };
  const rz = (d, ac) => d ? `<span class="rz" style="--n:${RENK[d] || '#94a3b8'}"${ac ? ` title="${esc(ac)}"` : ''}>${esc(d)}</span>` : '';
  const cift = (u, a) => `<b>${u}</b>${a ? `<small>${a}</small>` : ''}`;
  const SEKME_AD = { sayim: 'Sayım', ozet: 'Yönetim Özeti', plan: 'Sayım Planlama', aktif: 'Aktif Sayımlar', depo: 'Depo Bazlı Sayım Takibi', sayilmamis: 'Sayılmamış Ürünler', eklenen: 'Sonradan Eklenen Ürünler', fark: 'Fark Analizi', tekrar: 'Tekrar Sayım', onay: 'Onay Bekleyenler', sap: 'SAP İşlemleri', gecmis: 'Sayım Geçmişi' };
  let V = null, sekme = SEKME_AD[kok.dataset.sekme] && IZIN(kok.dataset.sekme) ? kok.dataset.sekme : (new URLSearchParams(location.search).get('sekme') || 'sayim');
  if (!SEKME_AD[sekme] || !IZIN(sekme)) sekme = 'sayim';
  let sz = null, SEC = new Set(), SIRA = {}, KARTLAR = null, secBelge = 0, secSatir = 0, FRM = null, PLN = null;
  // PEN = açık pencere: { tur: 'belge', ids, depo: [şirket, depo] | null } · { tur: 'fatura', no } · { tur: 'kart', sira } (Sayılmamış Ürünler'de satıra tıklayınca sayım kartı pencerede açılır)
  // ALT = Sonradan Eklenen Ürünler görünümü: 'alis' (son sayımdan sonraki alış faturaları) | 'tespit' (sayımda tespit edilen, personelin eklediği ürünler) · GORT = tablodaki son satırlar · A = alış satırları
  let PEN = null, ALT = 'alis', GORT = [], A = [], araZ = 0, sonAraT = '';
  const tabAn = () => sekme === 'eklenen' && ALT === 'tespit' ? 'tespit' : sekme;

  function mesaj(tur, m) { const el = $('#ssMesaj'); el.className = 'ss-mesaj ' + (tur || ''); el.textContent = m || ''; if (m) { clearTimeout(mesaj.z); mesaj.z = setTimeout(() => { el.textContent = ''; }, 7000); } }
  async function yukle() { try { const r = await fetch('/StokSayim/Veri', { headers: { 'X-Requested-With': 'XMLHttpRequest' } }); V = await r.json(); hazirla(); ciz(); } catch (x) { mesaj('hata', 'Veri Alınamadı: ' + x.message); } }
  async function gonder(adres, govde) {
    try {
      const r = await fetch(adres, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, body: JSON.stringify(govde) }); if (!r.ok) throw new Error('Sunucu Yanıtı ' + r.status);
      const j = await r.json(); V = j; hazirla(); mesaj(j.ok ? 'ok' : 'hata', j.mesaj); return j.ok;
    } catch (x) { mesaj('hata', 'İşlem Tamamlanamadı: ' + x.message); return false; }
  }

  // ---------- veri ----------
  let R = [];   // yetkili: bütün belgelerin satırları (düz liste)
  let L = [];   // Sayım sekmesi: görülebilen açık sayımların satırları (KÖR görünüm; r.b = belge)
  function hazirla() {
    $('#ssKim').textContent = V.kullanici + (V.yetkili ? ' · Yetkili' : V.onayci ? ' · ' + (V.roller || []).map(gorevAd).join(', ') : ' · Sayım Personeli');
    // barkod eşlemeleri aramaya katılır: okutulan barkod, eşlendiği stok kodunun satırlarını bulur (Sayım ve Sayılmamış Ürünler)
    const bk = new Map(); (V.barkodlar || []).forEach(x => { const k = kucuk(x.kod); bk.set(k, (bk.get(k) || '') + ' ' + x.barkod); }); const bkOf = kod => bk.get(kucuk(kod)) || '';
    A = (V.alislar || []).map(a => Object.assign({}, a, { depoTam: a.depoKod + ' · ' + a.depo, _ara: kucuk([a.fatura, a.belge, a.tedarikci, a.kod, a.ad, a.lot, a.sirket, a.depo, a.sonSayimBelge, a.sayimBelge].join(' ')) }));
    R = (V.belgeler || []).flatMap(b => b.satirlar.map(s => Object.assign({}, s, { b, belge: b.no, bDurum: b.durum, depoTam: s.depoKod + ' · ' + s.depo, yon: !s.sayildi || s.fark == null ? '' : Math.abs(s.fark) < 0.0005 ? 'Eşit' : s.fark > 0 ? 'Fiziksel Fazla' : 'Fiziksel Eksik',
      alan: !s.sayildi ? '' : (s.sayimlar || []).filter(a => a.tur === s.tur).every(a => a.alanDurum === 'Ürün Bulunamadı') ? 'Ürün Bulunamadı' : s.alanFarkli ? 'Farklı Alanda' : 'Kayıtlı Alanda', _ara: kucuk([b.no, s.kod, s.ad, s.lot, s.sirket, s.depo, s.tip, s.sayan, bkOf(s.kod)].join(' ')) })));
    L = V.sayimlar.flatMap(b => b.satirlar.map(s => { const sy = s.sayimlar || [], son = sy[sy.length - 1]; return Object.assign({}, s, { b, depoTam: s.depoKod + ' · ' + s.depo, nedenAd: s.neden || (s.eklendi ? 'Sonradan Eklendi' : 'Planlı Sayım'), sayilan: s.durum !== 'Sayım Bekliyor' && s.durum !== 'Tekrar Sayım Bekliyor' ? sy.reduce((t, a) => t + a.toplam, 0) : null, sayan: son ? son.sayan : '', zaman: son ? son.zaman : '', _ara: kucuk([s.kod, s.ad, s.lot, s.sirket, s.depo, s.tip, b.no, s.neden, s.nedenBilgi, bkOf(s.kod)].join(' ')) }); }));
    if (!L.some(r => r.b.id === secBelge && r.id === secSatir)) { secBelge = 0; secSatir = 0; if (!(FRM && FRM.ekle)) FRM = null; }
  }
  const amb = kod => (V.ambalajlar || []).filter(a => kucuk(a.kod) === kucuk(kod));

  // ---------- tablo motoru ----------
  const K = (k, ad, v, o) => Object.assign({ k, ad, v }, o || {});
  const uyar = r => { if (!sz) return true; const F = sz.F; if (F.ara && !r._ara.includes(kucuk(F.ara))) return false; return SUZ.every(a => !F[a.k] || !F[a.k].length || F[a.k].includes(a.v(r))); };
  const SUZ = [{ k: 'belge', ad: 'Sayım Belgesi', v: r => r.belge }, { k: 'sirket', ad: 'Şirket', v: r => r.sirket }, { k: 'depo', ad: 'Depo', v: r => r.depoTam }, { k: 'tip', ad: 'Stok Tipi', v: r => r.tip }, { k: 'durum', ad: 'Sayım Durumu', v: r => r.durum },
    { k: 'neden', ad: 'Düşme Nedeni', v: r => r.neden || (r.eklendi ? 'Sonradan Eklendi' : 'Planlı Sayım') }, { k: 'alan', ad: 'Alan Durumu', v: r => r.alan || 'Sayılmadı' }, { k: 'yon', ad: 'Fark Yönü (X)', v: r => r.yon || 'Sayılmadı' }, { k: 'sayan', ad: 'Sayım Sorumlusu', v: r => r.sayan || 'Sayılmadı' },
    { k: 'anaGrup', ad: 'Faaliyet Ana Grubu', v: r => r.anaGrup || '—' }, { k: 'grup', ad: 'Faaliyet Grubu', v: r => r.grup || '—' }, { k: 'sinif', ad: 'Ürün Sınıfı', v: r => r.sinif || '—' }, { k: 'urunGrubu', ad: 'Ürün Grubu', v: r => r.urunGrubu || '—' }, { k: 'seri', ad: 'Ürün Serisi', v: r => r.seri || '—' },
    { k: 'konum', ad: 'Stok Konumu', v: r => r.konum || '—' }, { k: 'mulkiyet', ad: 'Mülkiyet', v: r => r.mulkiyet || '—' }, { k: 'bDurum', ad: 'Belge Durumu', v: r => r.bDurum }];
  // Sütun düzeni (1440'ta sığması için): kimlik bilgileri çok satırlı hücrelerde birleşir (Belge No · Şirket · Depo, Stok Kodu · Ürün + Stok Tipi · Lot · SKT, Fark + Fark Yönü); w = piksel genişlik, w'siz sütun kalan yeri alır, sar = satır kırılır.
  const durumHucre = r => rz(r.durum) + (r.eklendi ? rz(r.geciciKart ? 'Geçici Kart' : 'Sonradan Eklendi', r.ekAciklama) : '') + (r.tur > 1 ? `<small>Tur ${r.tur}</small>` : '');
  // 9 Ara 2026 (IT Geliştirme Talebi Rev. 02 § 03-04): belge numarası her tabloda tıklanır → belge detayı penceresi; üç aşamalı onay (Sevkiyat → Muhasebe → Üretim Direktörü)
  const bLink = (b, ek) => `<a href="#" class="ss-bl" data-belgeac="${b.id}"${ek || ''} title="Sayım Detayını Aç">${esc(b.no)}</a>`;
  const onayOf = (b, a) => (b.onaylar || []).find(o => o.asama === a) || (a === 'Üretim Direktörü' && !(b.onaylar || []).length && b.durum === 'Onaylandı' && b.onaylayan ? { kisi: b.onaylayan, zaman: b.kapanis } : null);
  const asamaOf = b => b.durum === 'Onay Bekliyor' ? ASAMA.find(a => !(b.onaylar || []).some(o => o.asama === a)) || '' : '';
  const yetkiliOf = a => ((V.onayRolleri || []).find(x => x.asama === a) || {}).kisiler || [];
  const onayYapabilir = b => { const a = asamaOf(b); if (!a) return false; const l = yetkiliOf(a); return (l.length ? l.includes(V.kullanici) : V.yetkili) && !(b.onaylar || []).some(o => o.kisi === V.kullanici); };
  const zamanIki = z => z ? cift(tarih(String(z).slice(0, 10)), String(z).slice(11, 16)) : '—';
  const ONAY_K = a => K('o_' + a, a + ' Onaylayan', r => (onayOf(r.b, a) || {}).kisi || '', { sar: 1, h: r => { const o = onayOf(r.b, a); return o ? cift(esc(o.kisi), zaman(o.zaman)) : asamaOf(r.b) === a ? '<small>Onay Bekliyor</small>' : '—'; } });
  const KIMLIK = [K('belge', 'Belge No · Şirket · Depo', r => r.belge + ' ' + r.sirket + ' ' + r.depoTam, { w: 116, h: r => `<b>${bLink(r.b)}</b><span class="ss-ik">${esc(r.sirket)}</span><small>${esc(r.depoTam)}</small>` }),
    K('kod', 'Stok Kodu · Ürün', r => r.kod, { sar: 1, h: r => `<b>${esc(r.kod)}</b> ${esc(r.ad)}<small>${esc([r.tip, r.lot ? 'Lot ' + r.lot : '', r.skt ? 'SKT ' + tarih(r.skt) : ''].filter(Boolean).join(' · '))}</small>` }),
    K('durum', 'Sayım Durumu', r => r.durum, { w: 118, h: durumHucre })];
  const SAYAN = K('sayan', 'Sayım Sorumlusu', r => r.sayan || '', { w: 92, h: r => r.sayan ? cift(esc(r.sayan), zaman(r.zaman)) : '—' });
  const SISTEM = K('sistem', 'Sistem Miktarı', r => r.sistem, { w: 76, n: 1, h: r => mik(r.sistem, r.birim) }), ONCEKI = K('onceki', 'Önceki Sayım', r => r.onceki, { w: 78, n: 1, h: r => cift(mik(r.onceki, r.birim), r.oncekiTarih ? tarih(r.oncekiTarih) : '') });
  const FIZ = K('fiziksel', 'Fiziksel Toplam', r => r.fiziksel ?? -1, { w: 78, n: 1, h: r => r.sayildi ? `<b>${mik(r.fiziksel, r.birim)}</b>` : '—' });
  const FARK = K('farkM', 'Fark · Fark Yönü (X)', r => r.fark ?? 0, { w: 84, n: 1, h: r => r.sayildi ? `<b class="${r.fark < 0 ? 'eksi' : ''}">${r.fark > 0 ? '+' : ''}${mik(r.fark, r.birim)}</b><small>${esc(r.yon)}</small>` : '—' });
  const FARKTL = K('farkDeger', 'Fark (₺)', r => r.farkDeger ?? 0, { w: 104, n: 1, top: 1, h: r => r.sayildi ? `<span class="${r.farkDeger < 0 ? 'eksi' : ''}">${tl(r.farkDeger)}</span>` : '—' });
  const ALAN = K('alan', 'Alan Durumu', r => r.alan, { w: 112, h: r => r.alan ? rz(r.alan, (r.sayimlar || []).filter(a => a.tur === r.tur).map(a => a.depoKod + ' · ' + a.depo + (a.yer ? ' · ' + a.yer : '') + ' · ' + say(a.toplam)).join(' | ')) + (r.alanSayisi > 1 ? `<small>${r.alanSayisi} Alan</small>` : '') : '—' });
  const secKol = (kim, kapali) => ({ k: '_sec', ad: '<input type="checkbox" id="ssTum" title="Görünenlerin Hepsini Seç">', v: () => 0, sirasiz: 1, w: 28, h: r => kapali(r) ? '' : `<input type="checkbox" class="ss-sec" data-id="${kim(r)}"${SEC.has(kim(r)) ? ' checked' : ''}>` });
  const SEC_K = secKol(r => r.b.id + ':' + r.id, r => r.bDurum === 'Onaylandı' || r.bDurum === 'İptal');
  const acik = r => r.bDurum === 'Açık' || r.bDurum === 'Onay Bekliyor';
  const belgeOzet = l => { const m = new Map(); l.forEach(r => { let o = m.get(r.b.id); if (!o) m.set(r.b.id, o = { b: r.b, n: 0, sayilan: 0, bekleyen: 0, yok: 0, ek: 0, gecici: 0, tekrar: 0, alanF: 0, fark: 0, farkli: 0, fazla: 0, eksik: 0, sir: new Set(), dep: new Set() }); o.n++; o.sir.add(r.sirket); o.dep.add(r.depoTam); if (r.sayildi) o.sayilan++; else o.bekleyen++;
    if (r.sayildi && Math.abs(r.fark || 0) > 0.0005) { o.farkli++; if (kucuk(r.birim) === 'kg') { if (r.fark > 0) o.fazla += r.fark; else o.eksik -= r.fark; } } if (r.alan === 'Ürün Bulunamadı') o.yok++; if (r.eklendi) o.ek++; if (r.geciciKart) o.gecici++; if (r.tur > 1) o.tekrar++; if (r.alanFarkli) o.alanF++; o.fark += r.farkDeger || 0; }); return [...m.values()].sort((a, b) => b.b.id - a.b.id); };
  const N = (k, ad, f, w) => K(k, ad, f, { w: w || 72, n: 1, top: 1, h: r => say(f(r), 0) });
  const BELGE_K = [K('no', 'Belge No · Dönem', r => r.b.no, { w: 104, h: r => cift(bLink(r.b), esc(r.b.donem.slice(5) + '.' + r.b.donem.slice(0, 4))) }), K('kapsam', 'Kapsam', r => [r.b.sirketler.join(', ') || 'Tüm Şirketler', r.b.depolar.join(', ') || 'Tüm Depolar', r.b.tipler.join(', ') || 'Tüm Stok Tipleri'].join(' · '), { sar: 1 }),
    K('sorumlu', 'Sayım Sorumlusu', r => r.b.sorumlular.join(', ') || 'Herkes', { w: 120, sar: 1 }), K('durum', 'Belge Durumu', r => r.b.durum, { w: 116, h: r => rz(r.b.durum) }), N('n', 'Satır', r => r.n, 56), N('sayilan', 'Sayılan', r => r.sayilan, 62), N('bekleyen', 'Sayılmamış', r => r.bekleyen, 78), N('yok', 'Bulunamayan', r => r.yok, 84), N('ek', 'Sonradan Eklenen', r => r.ek, 76),
    K('oran', 'Tamamlanma', r => r.n ? r.sayilan / r.n : 0, { w: 86, h: r => '%' + say(r.n ? r.sayilan / r.n * 100 : 0, 0) }), K('fark', 'Fark (₺)', r => r.fark, { w: 110, n: 1, top: 1, giz: 1, h: r => `<span class="${r.fark < 0 ? 'eksi' : ''}">${tl(r.fark)}</span>` }), K('olusturma', 'Oluşturan', r => r.b.olusturma, { w: 100, h: r => cift(esc(r.b.olusturan || ''), zaman(r.b.olusturma)) })];
  const TAB = {
    aktif: { satir: () => R.filter(acik), kol: [...KIMLIK, SAYAN, SISTEM, ONCEKI, FIZ, FARK, FARKTL, ALAN] },
    // Sayılmamış Ürünler: satıra tıklayınca sayım kartı pencerede açılır (tik = belge:satır); barkod / stok kodu araması tek satıra inerse kart kendiliğinden açılır
    sayilmamis: { tik: r => r.b.id + ':' + r.id, satir: () => R.filter(r => r.bDurum === 'Açık' && !r.sayildi), kol: [...KIMLIK, K('neden', 'Düşme Nedeni', r => r.neden || (r.eklendi ? 'Sonradan Eklendi' : 'Planlı Sayım'), { w: 170, sar: 1, h: r => `<b>${esc(r.neden || (r.eklendi ? 'Sonradan Eklendi' : 'Planlı Sayım'))}</b>${r.nedenBilgi ? `<small>${esc(r.nedenBilgi)}</small>` : ''}` }), K('birim', 'Ölçü Birimi', r => r.birim, { w: 80 }), K('konum', 'Stok Konumu · Mülkiyet', r => r.konum || '', { w: 130, h: r => cift(esc(r.konum || '—'), esc(r.mulkiyet || '')) }), SISTEM, ONCEKI, K('sorumlu', 'Sayım Sorumlusu', r => r.b.sorumlular.join(', ') || 'Herkes', { w: 150, sar: 1 })] },
    // Sonradan Eklenen Ürünler (Rev. 02 § 05): son sayımdan sonra işlenen alış faturaları (sunucu: StokSayimBelge.SonrakiAlislar). Personelin sayımda eklediği ürünler ayrı görünümdür ("tespit").
    eklenen: { hazir: 1, dipAd: 'Fatura Satırı', sira: { k: 'fatura', y: -1 }, satir: () => A.filter(r => { if (!sz) return true; const F = sz.F; return (!F.ara || r._ara.includes(kucuk(F.ara))) && ['sirket', 'depo', 'tip', 'konum'].every(k => !F[k] || !F[k].length || F[k].includes(k === 'depo' ? r.depoTam : r[k] || '—')); }),
      kol: [K('sirket', 'Şirket · Depo · Stok Konumu', r => r.sirket + ' ' + r.depoTam, { w: 124, h: r => `<b>${esc(r.sirket)}</b><span class="ss-ik">${esc(r.depoTam)}</span><small>${esc(r.konum || '')}</small>` }),
        K('fatura', 'Fatura No · Fatura Tarihi', r => r.tarih + ' ' + r.fatura, { w: 108, h: r => cift(`<a href="#" class="ss-bl" data-fatura="${esc(r.fatura)}" title="Faturayı Aç">${esc(r.fatura)}</a>`, tarih(r.tarih)) }),
        K('tedarikci', 'Tedarikçi', r => r.tedarikci || '', { sar: 1 }), K('girisDurum', 'Fiili Mal Giriş Durumu', r => r.girisDurum, { w: 116, h: r => rz(r.girisDurum) }),
        K('kod', 'Stok Kodu', r => r.kod, { w: 96, h: r => `<b>${esc(r.kod)}</b>` }), K('ad', 'Ürün Adı', r => r.ad, { sar: 1 }),
        K('ambalaj', 'Ambalaj · Ambalaj Adedi', r => r.ambalaj || '', { w: 104, sar: 1, h: r => r.ambalaj ? esc(r.ambalaj) + (r.ambalajAdet == null ? '' : `<small>${say(r.ambalajAdet)} Adet</small>`) : '—' }),
        K('miktar', 'Toplam KG', r => r.miktar, { w: 88, n: 1, h: r => `<b>${mik(r.miktar, r.birim)}</b>` }), K('lot', 'Lot / Parti', r => r.lot || '', { w: 86, h: r => esc(r.lot || '—') }),
        K('sonSayim', 'Son Sayım Tarihi · Belge No', r => r.sonSayim || '', { w: 104, h: r => r.sonSayim ? cift(tarih(r.sonSayim), r.sonSayimBelgeId ? `<a href="#" class="ss-bl" data-belgeac="${r.sonSayimBelgeId}" title="Geçmiş Sayımı Aç">${esc(r.sonSayimBelge)}</a>` : esc(r.sonSayimBelge || '')) : 'Hiç Sayılmadı' }),
        K('sayimDurum', 'Sayım Durumu', r => r.sayimDurum, { w: 128, h: r => rz(r.sayimDurum) + (r.sayimBelgeId ? `<small><a href="#" class="ss-bl" data-belgeac="${r.sayimBelgeId}" data-bdepo="${esc(r.sirket + '|' + r.depoTam)}">${esc(r.sayimBelge)}</a></small>` : '') })] },
    tespit: { satir: () => R.filter(r => r.eklendi && r.bDurum !== 'İptal'), kol: [...KIMLIK, SAYAN, K('ekAciklama', 'Açıklama', r => r.ekAciklama || '—', { sar: 1 }), SISTEM, FIZ, FARK, FARKTL, ALAN] },
    fark: { satir: () => R.filter(r => r.sayildi && r.bDurum !== 'İptal'), kol: [SEC_K, ...KIMLIK, SAYAN, SISTEM, ONCEKI, K('fiiliKayit', 'Kayıtlı Fiili', r => r.fiiliKayit, { w: 76, n: 1, h: r => mik(r.fiiliKayit, r.birim) }), FIZ, FARK, FARKTL, ALAN] },
    tekrar: { satir: () => R.filter(r => r.tur > 1 && r.bDurum !== 'İptal'), kol: [...KIMLIK, SAYAN, K('tur', 'Tur', r => r.tur, { w: 44 }), K('ilk', 'Önceki Tur', r => 0, { w: 96, sirasiz: 1, h: r => { const o = (r.sayimlar || []).filter(a => a.tur === r.tur - 1); return o.length ? cift(mik(o.reduce((t, a) => t + a.toplam, 0), r.birim), esc([...new Set(o.map(a => a.sayan))].join(', '))) : '—'; } }), SISTEM, FIZ, FARK, FARKTL, ALAN] },
    ozet: { satir: () => belgeOzet(R.filter(r => r.bDurum !== 'İptal' && uyar(r))), kol: BELGE_K, hazir: 1, dipAd: 'Sayım Belgesi' },
    // Onay Bekleyenler: sıradaki onay aşaması ve bekleyen yetkili, verilen onaylar (ad · tarih · saat). Belge Durumu burada hep "Onay Bekliyor", Sayılmamış hep 0 olduğundan yerlerini bu iki sütun aldı; Sayım Sorumlusu kapsamın altında.
    onay: { satir: () => belgeOzet(R.filter(r => r.bDurum === 'Onay Bekliyor' && uyar(r))), hazir: 1, dipAd: 'Sayım Belgesi', kol: [secKol(r => String(r.b.id), () => false), BELGE_K[0],
      K('kapsam', 'Kapsam · Sayım Sorumlusu', r => BELGE_K[1].v(r), { sar: 1, h: r => esc(BELGE_K[1].v(r)) + `<small>${esc(r.b.sorumlular.join(', ') || 'Herkes')}</small>` }),
      K('asama', 'Onay Aşaması', r => asamaOf(r.b), { w: 150, sar: 1, h: r => { const a = asamaOf(r.b), l = yetkiliOf(a); return `<b>${esc(a)} Onayı</b><small>${esc(l.length ? l.join(', ') : 'Yetkili Tanımlı Değil')}</small>`; } }),
      K('onaylar', 'Verilen Onaylar', r => (r.b.onaylar || []).length, { w: 170, sar: 1, h: r => (r.b.onaylar || []).map(o => `<small><b>${esc(o.asama)}</b> · ${esc(o.kisi)} · ${zaman(o.zaman)}</small>`).join('') || '—' }),
      BELGE_K[4], BELGE_K[5], BELGE_K[7], BELGE_K[8], N('gecici', 'Geçici Kart', r => r.gecici, 64), N('alanF', 'Farklı Alan', r => r.alanF, 64), BELGE_K[10], BELGE_K[11]] },
    depo: { hazir: 1, dipAd: 'Depo', satir: () => { const m = new Map(); R.filter(r => acik(r) && uyar(r)).forEach(r => { const a = r.sirket + '|' + r.depoTam; let o = m.get(a); if (!o) m.set(a, o = { sirket: r.sirket, depo: r.depoTam, belge: new Map(), n: 0, sayilan: 0, bekleyen: 0, yok: 0, ek: 0, tekrar: 0, alanF: 0, fark: 0 }); o.belge.set(r.belge, r.b.id); o.n++; if (r.sayildi) o.sayilan++; else o.bekleyen++; if (r.alan === 'Ürün Bulunamadı') o.yok++; if (r.eklendi) o.ek++; if (r.tur > 1) o.tekrar++; if (r.alanFarkli) o.alanF++; o.fark += r.farkDeger || 0; }); return [...m.values()]; },
      kol: [K('sirket', 'Şirket', r => r.sirket, { sar: 1, h: r => `<b>${esc(r.sirket)}</b>` }), K('depo', 'Depo', r => r.depo, { sar: 1, h: r => `<a href="#" class="ss-bl" data-depoac="${esc(r.sirket + '|' + r.depo)}" title="Bu Deponun Sayım Detayını Aç">${esc(r.depo)}</a>` }),
        K('belge', 'Sayım Belgesi', r => [...r.belge.keys()].join(', '), { sar: 1, h: r => [...r.belge].map(([no, id]) => `<a href="#" class="ss-bl" data-belgeac="${id}" data-bdepo="${esc(r.sirket + '|' + r.depo)}" title="Bu Belgenin Bu Depodaki Sayım Detayını Aç">${esc(no)}</a>`).join(', ') }), N('n', 'Satır', r => r.n), N('sayilan', 'Sayılan', r => r.sayilan), N('bekleyen', 'Sayılmamış', r => r.bekleyen, 80), N('yok', 'Bulunamayan', r => r.yok, 86), N('ek', 'Sonradan Eklenen', r => r.ek, 80), N('tekrar', 'Tekrar Sayım', r => r.tekrar),
        K('oran', 'Tamamlanma', r => r.n ? r.sayilan / r.n : 0, { w: 90, h: r => '%' + say(r.n ? r.sayilan / r.n * 100 : 0, 0) }), N('alanF', 'Alan Uyuşmazlığı', r => r.alanF, 90), K('fark', 'Fark (₺)', r => r.fark, { w: 120, n: 1, top: 1, h: r => `<span class="${r.fark < 0 ? 'eksi' : ''}">${tl(r.fark)}</span>` })] },
    sap: { hazir: 1, dipAd: 'İşlem', satir: () => (V.belgeler || []).flatMap(b => (b.sap || []).map(x => Object.assign({ belge: b.no, bid: b.id, onay: b.kapanis, onaylayan: b.onaylayan }, x))).filter(x => !sz || ((!sz.F.belge || !sz.F.belge.length || sz.F.belge.includes(x.belge)) && (!sz.F.ara || kucuk([x.belge, x.kod, x.ad, x.tur, x.hedef].join(' ')).includes(kucuk(sz.F.ara))))),
      kol: [K('belge', 'Belge No', r => r.belge, { w: 96, h: r => `<b><a href="#" class="ss-bl" data-belgeac="${r.bid}" title="Sayım Detayını Aç">${esc(r.belge)}</a></b>` }), K('tur', 'İşlem Türü', r => r.tur, { w: 150, sar: 1 }), K('kod', 'Stok Kodu · Ürün', r => r.kod, { sar: 1, h: r => `<b>${esc(r.kod)}</b> ${esc(r.ad)}` }), K('miktar', 'Miktar', r => r.miktar, { w: 96, n: 1, h: r => mik(r.miktar, r.birim) }), K('tutar', 'Tutar (₺)', r => r.tutar, { w: 116, n: 1, top: 1, h: r => tl(r.tutar) }),
        K('kaynak', 'Kaynak', r => r.kaynak || '—', { w: 140, sar: 1 }), K('hedef', 'Hedef', r => r.hedef || '—', { w: 140, sar: 1 }), K('onay', 'Onay', r => r.onay || '', { w: 100, h: r => cift(esc(r.onaylayan || ''), zaman(r.onay)) }), K('durum', 'SAP Durumu', r => r.durum, { w: 190, sar: 1 })] },
    // Sayım Geçmişi (Rev. 02 § 04): ürün değil BELGE bazında; Stok Kodu sütunu yok (stok kodu belge detayındadır), üç onaylayan ayrı sütun. Belge No → o tarihteki ürün satırları, miktarlar, onay ve işlem geçmişi.
    gecmis: { hazir: 1, dipAd: 'Sayım Belgesi', bos: 'Onaylanmış Sayım Yok', sira: { k: 'kapanis', y: -1 }, satir: () => belgeOzet(R.filter(r => (r.bDurum === 'Onaylandı' || r.bDurum === 'İptal') && uyar(r))),
      kol: [K('no', 'Sayım Belge No · Şirket · Depo', r => r.b.no, { w: 124, h: r => `<b>${bLink(r.b)}</b><span class="ss-ik">${esc(r.sir.size === 1 ? [...r.sir][0] : r.sir.size + ' Şirket')}</span><small>${esc(r.dep.size === 1 ? [...r.dep][0] : r.dep.size + ' Depo')}</small>` }),
        K('tur', 'Sayım Türü', r => r.b.otomatik ? 'Otomatik Sayım' : 'Planlı Sayım', { w: 72, sar: 1 }),
        K('bas', 'Sayım Başlangıç · Bitiş Tarihi', r => r.b.olusturma || '', { w: 88, h: r => cift(tarih(String(r.b.olusturma).slice(0, 10)), r.b.tamamlanma ? tarih(String(r.b.tamamlanma).slice(0, 10)) : '—') }),
        N('n', 'Toplam Ürün', r => r.n, 54), N('sayilan', 'Sayılan Ürün', r => r.sayilan, 58), Object.assign(N('farkli', 'Fark Bulunan Ürün', r => r.farkli, 64), { giz: 1 }),
        K('fazla', 'Toplam Stok Fazlası (KG)', r => r.fazla, { w: 84, n: 1, top: 1, giz: 1, h: r => say(r.fazla, 1) }), K('eksik', 'Toplam Stok Eksiği (KG)', r => r.eksik, { w: 84, n: 1, top: 1, giz: 1, h: r => `<span class="${r.eksik ? 'eksi' : ''}">${say(r.eksik, 1)}</span>` }),
        ...ASAMA.map(ONAY_K),
        K('kapanis', 'Nihai Onay Tarihi', r => r.b.kapanis || '', { w: 84, h: r => r.b.durum === 'Onaylandı' ? zamanIki(r.b.kapanis) : '—' }),
        K('sap', 'SAP İşlem Durumu', r => (r.b.sap || []).length, { w: 96, sar: 1, h: r => (r.b.sap || []).length ? `<a href="#" class="ss-bl" data-sapac="${esc(r.b.no)}" title="SAP İşlemlerini Aç">${r.b.sap.length} Kayıt Bekliyor</a>` : r.b.durum === 'Onaylandı' && !V.kisitli ? 'İşlem Gerekmiyor' : '—' }),
        K('durum', 'Sayım Durumu', r => r.b.durum, { w: 100, h: r => rz(r.b.durum) })] }
  };
  function tabloCiz() {
    const an = tabAn(), t = TAB[an], kol = t.kol.filter(c => !(V.kisitli && c.giz)), rows0 = t.satir(), rows = t.hazir ? rows0 : rows0.filter(uyar), sr = SIRA[an] || t.sira;
    if (sr) { const c = kol.find(x => x.k === sr.k); if (c) rows.sort((a, b) => { const x = c.v(a), y = c.v(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), TR)) * sr.y; }); }
    GORT = rows;
    const tb = $('#ssTablo'); let cg = tb.querySelector('colgroup'); if (!cg) { cg = document.createElement('colgroup'); tb.insertBefore(cg, tb.tHead); }
    cg.innerHTML = kol.map(c => `<col${c.w ? ` style="width:${c.w}px"` : ''}>`).join('');
    tb.tHead.innerHTML = '<tr>' + kol.map(c => `<th${c.sirasiz ? '' : ` data-k="${c.k}" class="sr"`}>${c.sirasiz ? c.ad : esc(c.ad)}${sr && sr.k === c.k ? (sr.y > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('') + '</tr>';
    tb.tBodies[0].innerHTML = rows.slice(0, 600).map(r => `<tr${t.tik ? ` class="tik" data-say="${t.tik(r)}" title="Sayım Girişi İçin Tıklayın"` : ''}>` + kol.map(c => `<td${c.sar ? ' class="sar"' : ''}>${c.h ? c.h(r) : esc(c.v(r))}</td>`).join('') + '</tr>').join('') || `<tr><td colspan="${kol.length}" class="bos">${t.bos || 'Kayıt Yok'}</td></tr>`;
    const ilkTop = kol.findIndex(c => c.top);
    tb.tFoot.innerHTML = '<tr>' + (ilkTop < 0 ? `<td colspan="${kol.length}">Toplam · ${say(rows.length, 0)} ${t.dipAd || 'Satır'}</td>` : `<td colspan="${ilkTop}">Toplam · ${say(rows.length, 0)} ${t.dipAd || 'Satır'}</td>` + kol.slice(ilkTop).map(c => `<td>${c.top ? (c.k === 'fark' || c.k === 'farkDeger' || c.k === 'tutar' ? tl(rows.reduce((s, r) => s + (+c.v(r) || 0), 0)) : say(rows.reduce((s, r) => s + (+c.v(r) || 0), 0), 0)) : ''}</td>`).join('')) + '</tr>';
  }

  // ---------- pencere: sayım belgesi detayı · alış faturası · sayım girişi ----------
  // Belge detayı (Rev. 02 § 03-04): belge numarasına tıklayınca o belgenin (Depo Bazlı Sayım Takibi'nden açılınca yalnız o deponun) ürün · ambalaj · lot · depo · alan · fiziksel miktar · fark ·
  //   açıklama satırları, üç onay aşaması ve işlem geçmişi. Onaylanmış belgede miktarlar onay anındaki kayıttır (belge satırında saklanır; güncel stok hareketi geçmişi değiştirmez).
  //   Üretim Direktörü rolü olmayan onay yetkilisine (Sevkiyat · Muhasebe) sistem miktarı ve fark sunucudan gelmez (V.kisitli) — o sütunlar çizilmez.
  const penEl = $('#ssPen'), penG = $('#ssPenG');
  const kartGeri = () => { const k = penG.querySelector('#ssKart'); if (k) kok.querySelector('.ss-govde').appendChild(k); };
  function penKapat() { if (!PEN) return; const kart = PEN.tur === 'kart'; PEN = null; penEl.hidden = true; if (kart) { kartGeri(); FRM = null; secBelge = 0; secSatir = 0; } penG.innerHTML = ''; $('#ssPenHata').textContent = ''; $('#ssPenIslem').innerHTML = ''; }
  function penAc(p) { if (PEN && PEN.tur === 'kart') kartGeri(); PEN = p; penEl.hidden = false; penEl.classList.toggle('dar', p.tur === 'kart'); $('#ssPenHata').textContent = ''; penCiz(); penG.scrollTop = 0; }
  const belgePen = (ids, depo) => { if (ids.length) penAc({ tur: 'belge', ids, depo: depo || null }); };
  const faturaPen = no => penAc({ tur: 'fatura', no });
  /** Sayılmamış Ürünler: satıra tıklayınca (ya da barkod tek satıra inince) Sayım sekmesindeki kart pencerede açılır; kaydedince tablodaki sıradaki sayılmamış ürün gelir */
  function kartPen(b, s) {
    if (!L.some(r => r.b.id === b && r.id === s)) { mesaj('hata', 'Bu Satır Sayım Girişine Açık Değil'); return; }
    if (PEN) penKapat(); secBelge = b; secSatir = s; FRM = null; PEN = { tur: 'kart', sira: GORT.map(r => r.b.id + ':' + r.id) }; penEl.hidden = false; penEl.classList.add('dar'); penG.innerHTML = ''; penG.appendChild($('#ssKart')); penCiz();
  }
  function kartPenCiz() {
    const r = L.find(x => x.b.id === secBelge && x.id === secSatir); if (!r) { penKapat(); return; }
    const i = PEN.sira.indexOf(secBelge + ':' + secSatir), kalan = PEN.sira.filter(a => { const x = L.find(z => z.b.id + ':' + z.id === a); return x && !sayildi(x); }).length;
    $('#ssPenAd').textContent = 'Sayım Girişi · ' + r.kod; $('#ssPenAlt').textContent = [r.sirket, r.depoTam, r.b.no, (i + 1) + ' / ' + PEN.sira.length, kalan + ' Sayılmamış'].join(' · ');
    $('#ssPenIslem').innerHTML = '<a class="sr-dgm" href="/StokSayim/Terminal" target="_blank" rel="noopener" title="El Terminali İle Sayım Sayfası"><i class="fas fa-mobile-screen-button"></i>El Terminali</a>';
    kartCiz(); const ilk = penG.querySelector('input.sg'); if (ilk) ilk.focus();
  }
  const ambMetin = r => (r.sayimlar || []).filter(a => a.tur === r.tur).flatMap(a => (a.ambalajlar || []).map(x => x.adet + ' × ' + esc(x.tip) + (x.netKg ? ' (' + say(x.netKg) + ' kg)' : '')).concat((a.kismiler || []).map(x => 'Açık ' + say(x.net) + ' kg')).concat(a.miktar != null ? ['Doğrudan ' + mik(a.miktar, r.birim)] : [])).join('<br>');
  function belgeCiz() {
    const bl = (V.belgeler || []).filter(b => PEN.ids.includes(b.id)); if (!bl.length) { penKapat(); return; }
    const d = PEN.depo, kis = !!V.kisitli, tek = bl.length === 1 ? bl[0] : null;
    const rows = R.filter(r => PEN.ids.includes(r.b.id) && (!d || (r.sirket === d[0] && r.depoTam === d[1]))).sort((a, b) => a.b.id - b.b.id || a.depoTam.localeCompare(b.depoTam, TR) || a.kod.localeCompare(b.kod, TR) || String(a.lot).localeCompare(String(b.lot), TR));
    const o = belgeOzet(rows).reduce((t, x) => { ['n', 'sayilan', 'bekleyen', 'yok', 'ek', 'farkli', 'fazla', 'eksik', 'fark'].forEach(k => { t[k] += x[k]; }); return t; }, { n: 0, sayilan: 0, bekleyen: 0, yok: 0, ek: 0, farkli: 0, fazla: 0, eksik: 0, fark: 0 });
    const sir = [...new Set(rows.map(r => r.sirket))], dep = [...new Set(rows.map(r => r.depoTam))];
    $('#ssPenAd').textContent = (tek ? 'Sayım Belgesi · ' + tek.no : 'Depo Sayım Detayı') + (d ? ' · ' + d[0] + ' · ' + d[1] : '');
    $('#ssPenAlt').textContent = tek ? [tek.donem.slice(5) + '.' + tek.donem.slice(0, 4), tek.otomatik ? 'Otomatik Sayım' : 'Planlı Sayım', tek.durum, tek.aciklama].filter(Boolean).join(' · ') : bl.map(b => b.no).join(' · ');
    const yap = tek && onayYapabilir(tek), red = tek && tek.durum === 'Onay Bekliyor' && (V.yetkili || V.onayci);
    $('#ssPenIslem').innerHTML = (yap ? `<button type="button" class="sr-dgm ana" data-pkarar="onayla" title="${esc(gorevAd(asamaOf(tek)))} Onayını Ver"><i class="fas fa-check"></i>Onayla · ${esc(asamaOf(tek))}</button>` : '') + (red ? '<button type="button" class="sr-dgm" data-pkarar="geriAc" title="Gerekçeyle Reddet · Sayım Yeniden Açılır"><i class="fas fa-rotate-left"></i>Reddet</button>' : '')
      + '<button type="button" class="sr-dgm" data-pexcel="1" title="Penceredeki Tabloları Excel\'e Aktar (.xlsx)"><i class="fas fa-file-excel"></i>Excel</button>';
    const bilgi = (ad, v) => `<div><span>${ad}</span><b>${v || '—'}</b></div>`;
    const ust = `<div class="ss-bilgi">${tek ? bilgi('Sayım Belge No', esc(tek.no)) + bilgi('Dönem', esc(tek.donem.slice(5) + '.' + tek.donem.slice(0, 4))) + bilgi('Sayım Türü', tek.otomatik ? 'Otomatik Sayım' : 'Planlı Sayım') + bilgi('Sayım Durumu', rz(tek.durum)) : bilgi('Sayım Belgesi', say(bl.length, 0))}
      ${bilgi('Şirket', esc(sir.length === 1 ? sir[0] : sir.length + ' Şirket'))}${bilgi('Depo', esc(dep.length === 1 ? dep[0] : dep.length + ' Depo'))}${tek ? bilgi('Sayım Sorumlusu', esc(tek.sorumlular.join(', ') || 'Herkes')) + bilgi('Sayım Başlangıç', zaman(tek.olusturma)) + bilgi('Sayım Bitiş', zaman(tek.tamamlanma)) + bilgi('Nihai Onay', tek.durum === 'Onaylandı' ? zaman(tek.kapanis) : '') : ''}
      ${bilgi('Toplam Ürün', say(o.n, 0))}${bilgi('Sayılan Ürün', say(o.sayilan, 0))}${bilgi('Sayılmamış', say(o.bekleyen, 0))}${bilgi('Ürün Bulunamadı', say(o.yok, 0))}${kis ? '' : bilgi('Fark Bulunan Ürün', say(o.farkli, 0)) + bilgi('Stok Fazlası (KG)', say(o.fazla, 1)) + bilgi('Stok Eksiği (KG)', say(o.eksik, 1)) + bilgi('Fark (₺)', tl(o.fark))}</div>`
      + (tek ? `<div class="ss-onay">${ASAMA.map((a, i) => { const on = onayOf(tek, a), bek = asamaOf(tek) === a, l = yetkiliOf(a); return `<div class="${on ? 'tamam' : bek ? 'sira' : ''}"><span>${i + 1}. ${esc(gorevAd(a))}</span><b>${on ? esc(on.kisi) : bek ? 'Onay Bekliyor' : '—'}</b><small>${on ? zaman(on.zaman) : esc(l.join(', ') || 'Yetkili Tanımlı Değil')}</small></div>`; }).join('')}</div>` : '');
    const kgT = k => rows.filter(r => r.sayildi && kucuk(r.birim) === 'kg').reduce((t, r) => t + (r[k] || 0), 0);
    const kolB = [tek ? null : ['Belge No', r => `<b>${esc(r.belge)}</b>`], ['Stok Kodu', r => `<b>${esc(r.kod)}</b>`], ['Ürün Adı', r => esc(r.ad) + `<small>${esc(r.tip || '')}</small>`], ['Ambalaj', r => ambMetin(r) || '—'], ['Lot / Parti', r => esc(r.lot || '—')], ['Depo', r => esc(r.depoTam) + (tek && sir.length > 1 ? `<small>${esc(r.sirket)}</small>` : '')],
      ['Alan', r => r.alan ? rz(r.alan) + (r.sayimlar || []).filter(a => a.tur === r.tur && (a.yer || a.depoKod !== r.depoKod)).map(a => `<small>${esc([a.depoKod !== r.depoKod ? a.depoKod + ' · ' + a.depo : '', a.yer].filter(Boolean).join(' · '))}</small>`).join('') : '—'],
      kis ? null : ['Sistem Miktarı', r => mik(r.sistem, r.birim)], ['Fiziksel Miktar', r => r.sayildi ? `<b>${mik(r.fiziksel, r.birim)}</b>` : '—'],
      kis ? null : ['Fark · Fark Yönü (X)', r => r.sayildi ? `<b class="${r.fark < 0 ? 'eksi' : ''}">${r.fark > 0 ? '+' : ''}${mik(r.fark, r.birim)}</b><small>${esc(r.yon)}</small>` : '—'], kis ? null : ['Fark (₺)', r => r.sayildi ? `<span class="${r.farkDeger < 0 ? 'eksi' : ''}">${tl(r.farkDeger)}</span>` : '—'],
      ['Açıklama', r => esc([...(r.sayimlar || []).filter(a => a.tur === r.tur).map(a => a.not), r.ekAciklama, r.nedenBilgi || r.neden].filter(Boolean).join(' · ')) || '—'], ['Sayan', r => r.sayan ? cift(esc(r.sayan), zaman(r.zaman)) : '—'], ['Sayım Durumu', durumHucre]].filter(Boolean);
    const dipB = kolB.map(([ad]) => ad === 'Sistem Miktarı' ? mik(rows.filter(r => kucuk(r.birim) === 'kg').reduce((t, r) => t + (r.sistem || 0), 0), 'kg') : ad === 'Fiziksel Miktar' ? mik(kgT('fiziksel'), 'kg') : ad === 'Fark · Fark Yönü (X)' ? mik(kgT('fark'), 'kg') : ad === 'Fark (₺)' ? tl(o.fark) : null), ilk = dipB.findIndex(x => x != null);
    const olay = bl.flatMap(b => b.gecmis.map(g => ({ belge: b.no, zaman: g.zaman, kisi: g.kisi, islem: g.islem, kod: '', ad: '' }))).concat(rows.flatMap(r => (r.gecmis || []).filter(g => g.islem !== 'Onaya gönderildi' && g.islem !== 'Onaylandı').map(g => ({ belge: r.belge, zaman: g.zaman, kisi: g.kisi, islem: g.islem, kod: r.kod, ad: r.ad })))).sort((a, b) => String(b.zaman).localeCompare(String(a.zaman)));
    penG.innerHTML = ust + `<div class="ss-pb"><b>Ürün Satırları</b></div>
      <table class="sr-tablo ss-pt" id="ssPenT" data-dinamik="kapali"><thead><tr>${kolB.map(([ad]) => `<th>${ad}</th>`).join('')}</tr></thead><tbody>${rows.map(r => '<tr>' + kolB.map(([, h]) => `<td>${h(r)}</td>`).join('') + '</tr>').join('') || `<tr><td colspan="${kolB.length}" class="bos">Kayıt Yok</td></tr>`}</tbody>
      <tfoot><tr><td colspan="${ilk < 0 ? kolB.length : ilk}">Toplam · ${say(rows.length, 0)} Satır · ${say(o.sayilan, 0)} Sayıldı</td>${ilk < 0 ? '' : dipB.slice(ilk).map(x => `<td>${x == null ? '' : x}</td>`).join('')}</tr></tfoot></table>
      <div class="ss-pb"><b>Onay Ve İşlem Geçmişi</b></div>
      <table class="sr-tablo ss-pt" id="ssPenT2" data-dinamik="kapali"><thead><tr><th>Tarih · Saat</th>${tek ? '' : '<th>Belge No</th>'}<th>Kullanıcı</th><th>Stok Kodu</th><th>Ürün Adı</th><th>İşlem</th></tr></thead><tbody>${olay.map(x => `<tr><td>${zaman(x.zaman)}</td>${tek ? '' : `<td>${esc(x.belge)}</td>`}<td>${esc(x.kisi)}</td><td>${x.kod ? `<b>${esc(x.kod)}</b>` : '—'}</td><td>${esc(x.ad) || '—'}</td><td>${esc(x.islem)}</td></tr>`).join('') || `<tr><td colspan="${tek ? 5 : 6}" class="bos">Kayıt Yok</td></tr>`}</tbody>
      <tfoot><tr><td colspan="${tek ? 5 : 6}">Toplam · ${say(olay.length, 0)} Kayıt</td></tr></tfoot></table>`;
  }
  /** Alış faturası (Sonradan Eklenen Ürünler › Fatura No): faturanın giriş satırları. Kaynak Konsolide Stok Raporu'nun giriş belgeleri (StokSayimBelge.SonrakiAlislar). */
  function faturaCiz() {
    const rows = A.filter(a => a.fatura === PEN.no); if (!rows.length) { penKapat(); return; } const f = rows[0], tutar = rows.reduce((t, r) => t + r.miktar * (r.fiyat || 0), 0);
    $('#ssPenAd').textContent = 'Alış Faturası · ' + f.fatura; $('#ssPenAlt').textContent = [f.tedarikci, tarih(f.tarih), f.tur].filter(Boolean).join(' · ');
    $('#ssPenIslem').innerHTML = '<button type="button" class="sr-dgm" data-pexcel="1" title="Penceredeki Tabloyu Excel\'e Aktar (.xlsx)"><i class="fas fa-file-excel"></i>Excel</button>';
    const bilgi = (ad, v) => `<div><span>${ad}</span><b>${v || '—'}</b></div>`;
    penG.innerHTML = `<div class="ss-bilgi">${bilgi('Fatura No', esc(f.fatura))}${bilgi('Fatura Tarihi', tarih(f.tarih))}${bilgi('Tedarikçi', esc(f.tedarikci))}${bilgi('Giriş Türü', esc(f.tur))}${bilgi('Giriş Belgesi', esc(f.belge))}${bilgi('Şirket', esc(f.sirket))}${bilgi('Depo', esc(f.depoTam))}${bilgi('Fiili Mal Giriş Durumu', rz(f.girisDurum))}${bilgi('Son Sayım Tarihi', f.sonSayim ? tarih(f.sonSayim) : 'Hiç Sayılmadı')}${bilgi('Sayım Durumu', rz(f.sayimDurum))}</div>
      <div class="ss-pb"><b>Fatura Satırları</b></div>
      <table class="sr-tablo ss-pt" id="ssPenT" data-dinamik="kapali"><thead><tr><th>Stok Kodu</th><th>Ürün Adı</th><th>Lot / Parti</th><th>Ambalaj</th><th>Ambalaj Adedi</th><th>Fatura Miktarı</th><th>Fiili Giriş</th><th>Birim Fiyat (₺)</th><th>Tutar (₺)</th></tr></thead>
      <tbody>${rows.map(r => `<tr><td><b>${esc(r.kod)}</b></td><td>${esc(r.ad)}</td><td>${esc(r.lot || '—')}</td><td>${esc(r.ambalaj || '—')}</td><td>${r.ambalajAdet == null ? '—' : say(r.ambalajAdet)}</td><td><b>${mik(r.miktar, r.birim)}</b></td><td>${mik(r.fiili, r.birim)}</td><td>${tl(r.fiyat)}</td><td>${tl(r.miktar * (r.fiyat || 0))}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="8">Toplam · ${say(rows.length, 0)} Satır</td><td>${tl(tutar)}</td></tr></tfoot></table>`;
  }
  function penCiz() { if (!PEN) return; if (PEN.tur === 'kart') kartPenCiz(); else if (PEN.tur === 'belge') belgeCiz(); else faturaCiz(); }
  /** tablo ve pencere içindeki bağlantılar: belge no · depo · fatura no · SAP işlemleri */
  function baglantiTik(e) {
    const a = e.target.closest('a[data-belgeac], a[data-depoac], a[data-fatura], a[data-sapac]'); if (!a) return false; e.preventDefault();
    if (a.dataset.belgeac) belgePen([+a.dataset.belgeac], a.dataset.bdepo ? a.dataset.bdepo.split('|') : null);
    else if (a.dataset.depoac) { const d = a.dataset.depoac.split('|'); belgePen([...new Set(R.filter(r => acik(r) && r.sirket === d[0] && r.depoTam === d[1]).map(r => r.b.id))], d); }
    else if (a.dataset.fatura) faturaPen(a.dataset.fatura);
    else { penKapat(); if (sz) sz.F.belge = [a.dataset.sapac]; sekmeAc('sap'); }
    return true;
  }
  penEl.addEventListener('click', async e => {
    if (e.target === penEl || e.target.closest('#ssPenKapat')) { penKapat(); if (TAB[sekme]) tabloCiz(); return; }
    if (baglantiTik(e)) return;
    if (e.target.closest('[data-pexcel]')) { try { await window.TabloExcel.indir('stok_sayim_' + (PEN.tur === 'fatura' ? 'fatura_' + PEN.no : 'belge'), [{ tablo: '#ssPenT', ad: PEN.tur === 'fatura' ? 'Fatura Satırları' : 'Ürün Satırları', baslik: $('#ssPenAd').textContent }].concat(PEN.tur === 'belge' ? [{ tablo: '#ssPenT2', ad: 'Onay Ve İşlem Geçmişi', baslik: $('#ssPenAd').textContent + ' · Onay Ve İşlem Geçmişi' }] : [])); } catch (x) { $('#ssPenHata').textContent = 'Excel Üretilemedi: ' + x.message; } return; }
    const k = e.target.closest('[data-pkarar]'); if (!k || !PEN || PEN.tur !== 'belge') return; const id = PEN.ids[0], tur = k.dataset.pkarar; let gerekce = '';
    if (tur === 'geriAc') { gerekce = (prompt('Red Gerekçesi') || '').trim(); if (!gerekce) return; } else if (!confirm('Sayım Onaylansın Mı?')) return;
    const ok = await gonder('/StokSayim/Karar', { belgeId: id, islem: tur, gerekce }); ciz(); if (PEN) $('#ssPenHata').textContent = ok ? '' : $('#ssMesaj').textContent;
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && PEN) { penKapat(); if (V && TAB[sekme]) tabloCiz(); } });
  function kpiCiz() {
    const el = $('#ssKpi'); if (!YET) { el.hidden = true; return; } const l = R.filter(acik), b = new Set(l.map(r => r.b.id)), f = l.reduce((s, r) => s + (r.farkDeger || 0), 0);
    const k = (ad, v, alt) => `<div><span>${ad}</span><b>${v}</b><small>${alt || '&nbsp;'}</small></div>`;
    el.innerHTML = k('Aktif Sayım', say(b.size, 0), say((V.belgeler || []).filter(x => x.durum === 'Onay Bekliyor').length, 0) + ' Onay Bekliyor') + k('Sayım Satırı', say(l.length, 0), say(new Set(l.map(r => r.sirket + '|' + r.depoTam)).size, 0) + ' Depo') + k('Sayılan', say(l.filter(r => r.sayildi).length, 0), l.length ? '%' + say(l.filter(r => r.sayildi).length / l.length * 100, 0) : '')
      + k('Sayılmamış', say(l.filter(r => !r.sayildi).length, 0)) + k('Ürün Bulunamadı', say(l.filter(r => r.durum === 'Ürün Bulunamadı').length, 0)) + k('Sonradan Eklenen', say(l.filter(r => r.eklendi).length, 0), say(l.filter(r => r.geciciKart).length, 0) + ' Geçici Kart')
      + k('Tekrar Sayım', say(l.filter(r => r.tur > 1).length, 0)) + k('Alan Uyuşmazlığı', say(l.filter(r => r.alanFarkli).length, 0)) + k('Fark (₺)', tl(f), say(l.filter(r => r.sayildi && Math.abs(r.fark) > 0.0005).length, 0) + ' Farklı Satır');
    el.hidden = false;
  }

  // ---------- Sayım (personel ekranı) ----------
  // 9 Ara 2026 (kullanıcı, geniş ekran görüntüsüyle: "ekran kullanımı çok yetersiz, çok verimsiz"): belge seçip dar listeden ürün arama kalktı. Solda, görülebilen BÜTÜN açık sayımların
  //   satırları tek tabloda (ekranı doldurur; ortak süzgeç çubuğu: Şirket · Depo · Stok Tipi · Düşme Nedeni · Sayım Durumu · Sayım Belgesi), sağda sabit genişlikte sayım kartı.
  //   Satır kendi belgesini taşır (r.b); kaydedince listedeki sıradaki sayılmamış satır açılır. Dar yerde (tablo kabı < 900 px) ikincil sütunlar (gn) gizlenir, bilgileri ürün adının altına iner.
  //   Düşme Nedeni sunucudan gelir (StokSayimBelge.OtomatikEsitle): Son Sayımda Sayılmadı · Hiç Sayılmadı · Alış Faturası; elle başlatılan sayımda "Planlı Sayım".
  let GOR = [], sz2 = null, SIRA_S = null, sonSec = '';
  const belge = () => V.sayimlar.find(b => b.id === secBelge) || null;
  const sayildi = s => s.durum !== 'Sayım Bekliyor' && s.durum !== 'Tekrar Sayım Bekliyor';
  const NEDEN_RENK = { 'Alış Faturası': '#b45309', 'Son Sayımda Sayılmadı': '#475569', 'Hiç Sayılmadı': '#7c3aed', 'Planlı Sayım': '#2563eb', 'Sonradan Eklendi': '#7c3aed' };
  const rzN = r => `<span class="rz" style="--n:${NEDEN_RENK[r.nedenAd] || '#94a3b8'}" title="${esc(r.nedenBilgi || '')}">${esc(r.nedenAd)}</span>${r.nedenBilgi ? `<small class="nb">${esc(r.nedenBilgi)}</small>` : ''}`;
  const SUZ_S = [{ k: 'sirket', ad: 'Şirket', v: r => r.sirket }, { k: 'depo', ad: 'Depo', v: r => r.depoTam }, { k: 'tip', ad: 'Stok Tipi', v: r => r.tip }, { k: 'neden', ad: 'Düşme Nedeni', v: r => r.nedenAd }, { k: 'durum', ad: 'Sayım Durumu', v: r => r.durum }, { k: 'belge', ad: 'Sayım Belgesi', v: r => r.b.no }];
  const LK = [
    { k: 'kod', ad: 'Stok Kodu', v: r => r.kod, h: r => `<b>${esc(r.kod)}</b>` },
    { k: 'ad', ad: 'Ürün Adı', v: r => r.ad, h: r => `${esc(r.ad)}<small class="dr">${esc([r.sirket, r.depoTam, r.lot ? 'Lot ' + r.lot : '', r.birim].filter(Boolean).join(' · '))}</small>` },
    { k: 'sirket', ad: 'Şirket', v: r => r.sirket, gn: 1 },
    { k: 'depo', ad: 'Depo', v: r => r.depoTam, gn: 1 },
    { k: 'lot', ad: 'Lot / Parti', v: r => r.lot || '', gn: 1, h: r => esc(r.lot || '—') },
    { k: 'tip', ad: 'Stok Tipi', v: r => r.tip, gn: 1 },
    { k: 'birim', ad: 'Ölçü Birimi', v: r => r.birim, gn: 1 },
    { k: 'neden', ad: 'Düşme Nedeni', v: r => r.nedenAd, h: rzN },
    { k: 'durum', ad: 'Sayım Durumu', v: r => r.durum, h: r => rz(r.durum) + (r.eklendi ? rz(r.geciciKart ? 'Geçici Kart' : 'Sonradan Eklendi') : '') + (r.tur > 1 ? `<small>Tur ${r.tur}</small>` : '') + (r.sayilan == null ? '' : `<small class="d2">${mik(r.sayilan, r.birim)}</small>`) },
    { k: 'sayilan', ad: 'Sayılan', g2: 1, v: r => r.sayilan == null ? -1 : r.sayilan, h: r => r.sayilan == null ? '—' : `<b>${mik(r.sayilan, r.birim)}</b>` },
    { k: 'sayan', ad: 'Sayan', v: r => r.zaman || '', gn: 1, h: r => r.sayan ? cift(esc(r.sayan), zaman(r.zaman)) : '—' }
  ];
  function sayimCiz() {
    const F = sz2 ? sz2.F : { ara: '' }, q = kucuk(F.ara || ''), yalniz = $('#ssYalniz').checked;
    const uy = L.filter(r => (!q || r._ara.includes(q)) && SUZ_S.every(a => !F[a.k] || !F[a.k].length || F[a.k].includes(a.v(r))));
    GOR = uy.filter(r => !yalniz || !sayildi(r));
    if (SIRA_S) { const c = LK.find(x => x.k === SIRA_S.k); if (c) GOR.sort((a, b) => { const x = c.v(a), y = c.v(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), TR)) * SIRA_S.y; }); }
    const n = uy.length, ns = uy.filter(sayildi).length, bl = [...new Set(uy.map(r => r.b))], hazir = bl.filter(b => b.satirlar.every(sayildi));
    $('#ssEkle').disabled = !V.sayimlar.length; $('#ssTamamla').disabled = !n;
    $('#ssTamamla').innerHTML = `<i class="fas fa-flag-checkered"></i>Sayımı Tamamla${hazir.length ? ' (' + hazir.length + ')' : ''}`;
    $('#ssIlerleme').innerHTML = `<span><b>${ns}</b> / ${n} Sayıldı</span><i style="--o:${n ? ns / n * 100 : 0}%"></i><span>${n - ns} Sayılmamış</span>`;
    // seçim: barkod / stok kodu tek satıra inerse kart kendiliğinden açılır; seçili satır görünmüyorsa ilk sayılmamış satır açılır
    if (!(FRM && FRM.ekle)) {
      const secili = r => r.b.id === secBelge && r.id === secSatir, yeni = q && GOR.length === 1 ? GOR[0] : GOR.some(secili) ? null : (GOR.find(r => !sayildi(r)) || GOR[0] || { b: { id: 0 }, id: 0 });
      if (yeni && !secili(yeni)) { secBelge = yeni.b.id; secSatir = yeni.id; FRM = null; }
    }
    const t = $('#ssListeT'), ekle = FRM && FRM.ekle;
    t.tHead.innerHTML = '<tr>' + LK.map(c => `<th data-k="${c.k}" class="sr${c.gn ? ' gn' : c.g2 ? ' g2' : ''}">${c.ad}${SIRA_S && SIRA_S.k === c.k ? (SIRA_S.y > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('') + '</tr>';
    t.tBodies[0].innerHTML = GOR.map(r => `<tr class="tik${!ekle && r.b.id === secBelge && r.id === secSatir ? ' sec' : ''}" data-b="${r.b.id}" data-s="${r.id}">` + LK.map(c => `<td${c.gn ? ' class="gn"' : c.g2 ? ' class="g2"' : ''}>${c.h ? c.h(r) : esc(c.v(r))}</td>`).join('') + '</tr>').join('')
      || `<tr><td colspan="${LK.length}" class="bos">${L.length ? 'Kayıt Yok' : 'Size Açık Sayım Yok'}</td></tr>`;
    t.tFoot.innerHTML = `<tr><td colspan="2">Toplam · ${say(GOR.length, 0)} Satır</td><td class="gn" colspan="5">${say(new Set(GOR.map(r => r.b.id)).size, 0)} Sayım Belgesi · ${say(new Set(GOR.map(r => r.sirket + '|' + r.depoTam)).size, 0)} Depo</td><td>${say(GOR.filter(r => r.nedenAd === 'Alış Faturası').length, 0)} Alış Faturası</td><td>${say(GOR.filter(sayildi).length, 0)} Sayıldı · ${say(GOR.filter(r => !sayildi(r)).length, 0)} Sayılmamış</td><td class="g2"></td><td class="gn"></td></tr>`;
    const sec = secBelge + ':' + secSatir; if (sec !== sonSec) { sonSec = sec; const tr = t.querySelector('tr.sec'); if (tr) tr.scrollIntoView({ block: 'nearest' }); }
    kartCiz();
  }
  // 9 Ara 2026 (kullanıcı: "Konsolide Stok Raporu'ndaki açık olan kalemler buraya otomatik düşmeli; burada sadece bu üründen kaç tane var, hangi ambalaj … sayıp giriş yapılabilmeli"):
  //   sayım listesi artık kendiliğinden gelir (sunucu: StokSayimBelge.OtomatikEsitle — şirket + depo başına aylık otomatik sayım). Kart sadeleşti: alan doğrulaması "Kayıtlı Alanda" seçili gelir;
  //   kg ile izlenen üründe sayan AMBALAJ TİPİ · NET KG / AMBALAJ · ADET yazar (FRM.ekAmb). Ürün Tanımları'nda (Müşteri Fiyat ve Kâr Oranları) ya da Sayım Planlama'da ambalajı tanımlı
  //   üründe satır hazır gelir, yalnız adet yazılır; tanım yoksa net KG'yi sayan etiketten okuyup girer (tahmin yok: net KG boşsa kayıt reddedilir).
  const ekAmbIlk = (kod, tan) => { const o = (V.urunAmbalaj || []).filter(a => kucuk(a.kod) === kucuk(kod) && !tan.some(x => x.tip === a.tip)).map(a => ({ tip: a.tip, netKg: String(a.netKg).replace('.', ','), adet: '', hazir: true })); return o.length || tan.length ? o : [{ tip: '', netKg: '', adet: '' }]; };
  const frmYeni = (ekle) => ({ ekle: !!ekle, ekAmb: null, alanDurum: ekle ? '' : 'Kayıtlı Alanda', depoKod: '', yer: '', amb: {}, kismi: [{ net: '', brut: '', tip: '' }], miktar: '', not: '', sirket: '', kod: '', ad: '', birim: 'kg', lot: '', ekAciklama: '' });
  function frmToplam(s, tan) {
    let t = 0, hata = false; tan.forEach(a => { const n = oku(FRM.amb[a.tip]); if (Number.isNaN(n)) hata = true; else if (n) t += n * a.netKg; });
    (FRM.ekAmb || []).forEach(a => { const n = oku(a.adet), kg = oku(a.netKg); if (Number.isNaN(n) || Number.isNaN(kg)) hata = true; else if (n) { if (kg > 0) t += n * kg; else hata = true; } });
    FRM.kismi.forEach(k => { const n = oku(k.net), br = oku(k.brut); if (Number.isNaN(n) || Number.isNaN(br)) hata = true; else if (n != null) t += n; else if (br != null) { const a = tan.find(x => x.tip === k.tip); if (a && a.daraKg != null) t += Math.max(0, br - a.daraKg); else hata = true; } });
    const m = oku(FRM.miktar); if (Number.isNaN(m)) hata = true; else if (m) t += m; return hata ? null : t;
  }
  function kartCiz() {
    const b = belge(), el = $('#ssKart');
    if (!FRM) FRM = frmYeni(false);
    const s = FRM.ekle || !b ? null : b.satirlar.find(x => x.id === secSatir);
    if (!FRM.ekle && !s) { el.innerHTML = '<div class="ss-bos"><i class="fas fa-barcode"></i>Listeden Ürün Seçin Ya Da Barkod Okutun</div>'; return; }
    const kart = FRM.ekle ? (KARTLAR || []).find(k => kucuk(k.kod) === kucuk(FRM.kod.trim()) && (!FRM.sirket || k.sirket === FRM.sirket)) || (KARTLAR || []).find(k => kucuk(k.kod) === kucuk(FRM.kod.trim())) : null;
    const birim = s ? s.birim : kart ? kart.birim : FRM.birim, kod = s ? s.kod : kart ? kart.kod : FRM.kod.trim(), kg = kucuk(birim) === 'kg', tan = kg ? amb(kod) : [];
    if (FRM.ekAmb == null) FRM.ekAmb = kg ? ekAmbIlk(kod, tan) : [];
    const bilgi = (ad, v) => `<div><span>${ad}</span><b>${v || '—'}</b></div>`, sir = FRM.ekle ? FRM.sirket : s.sirket, depolar = (V.depolar || []).filter(d => d.sirket === sir);
    const ust = FRM.ekle ? `<div class="ss-kb"><b>Listede Olmayan Ürün</b>${kart ? rz('Sonradan Eklendi') : FRM.kod.trim() || FRM.ad ? rz('Geçici Kart', 'Stok Kartı Bulunamadı · Yönetici Onayına Gider') : ''}</div>
        <div class="ss-form"><label>Şirket<select data-f="sirket">${[...new Set((V.depolar || []).map(d => d.sirket))].map(x => `<option${x === FRM.sirket ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
        <label>Depo<select data-f="depoKod">${depolar.map(d => `<option value="${esc(d.depoKod)}"${d.depoKod === FRM.depoKod ? ' selected' : ''}>${esc(d.depoKod + ' · ' + d.depo)}</option>`).join('')}</select></label>
        <label>Barkod / Stok Kodu<input data-f="kod" value="${esc(FRM.kod)}" list="ssKartlar" maxlength="40" autocomplete="off"></label><label>Lot / Parti<input data-f="lot" value="${esc(FRM.lot)}" maxlength="40" autocomplete="off"></label>
        ${kart ? '' : `<label class="iki">Ürün Adı<input data-f="ad" value="${esc(FRM.ad)}" maxlength="120" autocomplete="off"></label><label>Ölçü Birimi<select data-f="birim">${['kg', 'lt', 'adet', 'koli', 'kutu', 'rulo', 'metre'].map(x => `<option${x === FRM.birim ? ' selected' : ''}>${x}</option>`).join('')}</select></label><label>Açıklama<input data-f="ekAciklama" value="${esc(FRM.ekAciklama)}" maxlength="300" autocomplete="off"></label>`}</div>
        ${kart ? `<div class="ss-bilgi">${bilgi('Stok Kodu / Ürün Adı', esc(kart.kod) + ' / ' + esc(kart.ad))}${bilgi('Stok Tipi', esc(kart.tip))}${bilgi('Ölçü Birimi', esc(kart.birim))}${bilgi('Ambalaj Bilgisi', tan.length ? tan.map(a => esc(a.tip)).join(', ') : kg ? 'Tanım Yok' : 'Stok Birimiyle Sayılır')}</div>` : ''}`
      : `<div class="ss-kb"><b>${esc(s.kod)}</b><span>${esc(s.ad)}</span>${rz(s.durum)}${s.neden ? `<span class="rz" style="--n:${NEDEN_RENK[s.neden] || '#94a3b8'}" title="${esc(s.nedenBilgi || '')}">${esc(s.neden)}</span>` : ''}${s.tur > 1 ? rz('Tekrar Sayım Bekliyor', 'Tur ' + s.tur) : ''}</div>
        <div class="ss-bilgi">${bilgi('Şirket / Depo', esc(s.sirket) + ' / ' + esc(s.depo))}${bilgi('Lot / Ölçü Birimi', esc(s.lot || '—') + ' / ' + esc(s.birim))}${bilgi('Son Kullanma Tarihi', s.skt ? tarih(s.skt) : '')}${bilgi('Kayıtlı Alan', esc(s.depoKod + ' · ' + s.depo))}${bilgi('Sayım Belgesi', esc(b.no))}
        ${bilgi('Stok Tipi', esc(s.tip))}${bilgi('Ürün Hiyerarşisi', esc([s.anaGrup, s.grup, s.sinif, s.urunGrubu, s.seri].filter(Boolean).join(' › ')))}${bilgi('Stok Konumu / Mülkiyet', esc([s.konum, s.mulkiyet].filter(Boolean).join(' / ')))}${bilgi('Ambalaj Bilgisi', tan.length ? tan.map(a => esc(a.tip) + ' ' + say(a.netKg) + ' kg').join(' · ') : kg ? 'Tanım Yok' : 'Stok Birimiyle Sayılır')}${bilgi('Düşme Nedeni', esc(s.nedenBilgi || s.neden || (s.eklendi ? 'Sonradan Eklendi' : 'Planlı Sayım')))}</div>`;
    const top = frmToplam(s, tan), yok = FRM.alanDurum === 'Ürün Bulunamadı';
    const giris = yok ? '' : kg ? `<table class="sr-tablo ss-amb" data-dinamik="kapali"><thead><tr><th>Ambalaj <button type="button" class="sr-dgm ss-ae" data-ambekle="1" title="Ambalaj Satırı Ekle"><i class="fas fa-plus"></i>Ambalaj Ekle</button></th><th>Net KG / Ambalaj</th><th>Dolu Ambalaj Adedi</th><th>Toplam Net KG</th></tr></thead><tbody>
        ${tan.map(a => { const n = oku(FRM.amb[a.tip]); return `<tr><td><b>${esc(a.tip)}</b></td><td>${say(a.netKg)}</td><td><input class="sg" data-amb="${esc(a.tip)}" value="${esc(FRM.amb[a.tip] || '')}" inputmode="numeric" autocomplete="off"></td><td data-at="${esc(a.tip)}">${n && !Number.isNaN(n) ? say(n * a.netKg) : '—'}</td></tr>`; }).join('')}
        ${FRM.ekAmb.map((a, i) => { const n = oku(a.adet), kg2 = oku(a.netKg); return `<tr><td><input class="sg sol" data-et="${i}" value="${esc(a.tip)}" list="ssAmbTip" maxlength="40" autocomplete="off" placeholder="Ambalaj Tipi"></td><td><input class="sg" data-en="${i}" value="${esc(a.netKg)}" placeholder="Net KG" inputmode="decimal" autocomplete="off"></td><td><input class="sg" data-ea="${i}" value="${esc(a.adet)}" placeholder="Adet" inputmode="numeric" autocomplete="off"></td><td data-eo="${i}">${n && kg2 > 0 ? say(n * kg2) : '—'}</td></tr>`; }).join('')}
        ${FRM.kismi.map((k, i) => `<tr><td><b>Açık / Kısmi Ambalaj</b></td><td>${tan.some(a => a.daraKg != null) ? `<select class="sg" data-kt="${i}" title="Brüt Tartımda Darası Düşülecek Ambalaj"><option value="">Net Tartım</option>${tan.filter(a => a.daraKg != null).map(a => `<option${a.tip === k.tip ? ' selected' : ''} value="${esc(a.tip)}">${esc(a.tip)} · Dara ${say(a.daraKg)}</option>`).join('')}</select>` : 'Tartım'}</td><td><input class="sg" data-k${k.tip ? 'b' : 'n'}="${i}" value="${esc(k.tip ? k.brut : k.net)}" placeholder="${k.tip ? 'Brüt KG' : 'Net KG'}" inputmode="decimal" autocomplete="off"></td><td>${i === FRM.kismi.length - 1 ? '<button type="button" class="sr-dgm" data-kekle="1" title="Kısmi Ambalaj Ekle"><i class="fas fa-plus"></i></button>' : ''}</td></tr>`).join('')}
        ${tan.length ? '' : `<tr><td><b>Doğrudan Net KG</b></td><td>Tartım</td><td><input class="sg" data-f="miktar" value="${esc(FRM.miktar)}" placeholder="Net KG" inputmode="decimal" autocomplete="off"></td><td></td></tr>`}</tbody>
        <tfoot><tr><td colspan="3">Toplam Net KG</td><td id="ssTop">${top == null ? '—' : say(top)}</td></tr></tfoot></table><datalist id="ssAmbTip">${[...new Set((V.ambalajTipleri || []).concat((V.urunAmbalaj || []).map(a => a.tip), (V.ambalajlar || []).map(a => a.tip)))].map(a => `<option value="${esc(a)}">`).join('')}</datalist>`
      : `<table class="sr-tablo ss-amb" data-dinamik="kapali"><thead><tr><th>Sayım</th><th>Ölçü Birimi</th><th>Sayılan Miktar</th></tr></thead><tbody><tr><td><b>Fiziksel Sayım</b></td><td>${esc(birim)}</td><td><input class="sg" data-f="miktar" value="${esc(FRM.miktar)}" inputmode="decimal" autocomplete="off"></td></tr></tbody><tfoot><tr><td colspan="2">Toplam</td><td id="ssTop">${top == null ? '—' : say(top) + ' ' + esc(birim)}</td></tr></tfoot></table>`;
    const onceki = s ? s.sayimlar.map(a => `<tr><td>${rz(a.alanDurum)}</td><td>${esc(a.depoKod + ' · ' + a.depo)}${a.yer ? ' · ' + esc(a.yer) : ''}</td><td>${(a.ambalajlar || []).map(x => x.adet + ' × ' + esc(x.tip)).concat((a.kismiler || []).map(x => 'Kısmi ' + say(x.net))).concat(a.miktar != null ? [say(a.miktar)] : []).join(' · ') || '—'}</td><td><b>${mik(a.toplam, s.birim)}</b></td><td>${cift(esc(a.sayan), zaman(a.zaman))}</td><td>${a.sayan === V.kullanici || V.yetkili ? `<button type="button" class="sr-dgm" data-ssil="${a.id}" title="Sayım Kaydını Sil"><i class="fas fa-trash-can"></i></button>` : ''}</td></tr>`).join('') : '';
    el.innerHTML = ust + `<div class="ss-alan">${['Kayıtlı Alanda', 'Farklı Alanda', 'Ürün Bulunamadı'].filter(a => !FRM.ekle || a !== 'Ürün Bulunamadı').map(a => `<button type="button" class="${FRM.alanDurum === a ? 'sec' : ''}" data-alan="${a}">${a === 'Kayıtlı Alanda' && FRM.ekle ? 'Seçilen Depoda' : a}</button>`).join('')}
        ${FRM.alanDurum === 'Farklı Alanda' ? `<select data-f="depoKod2" title="Gerçek Depo"><option value="">Aynı Depo</option>${depolar.filter(d => !s || d.depoKod !== s.depoKod).map(d => `<option value="${esc(d.depoKod)}"${d.depoKod === FRM.depoKod2 ? ' selected' : ''}>${esc(d.depoKod + ' · ' + d.depo)}</option>`).join('')}</select><input data-f="yer" value="${esc(FRM.yer)}" placeholder="Bölüm · Koridor · Raf" maxlength="80" autocomplete="off">` : ''}</div>
      ${giris}<div class="ss-kalt"><input data-f="not" value="${esc(FRM.not)}" placeholder="Not" maxlength="300" autocomplete="off"><span class="ss-hata" id="ssHata"></span>${FRM.ekle ? '<button type="button" class="sr-dgm" data-vazgec="1">Vazgeç</button>' : ''}<button type="button" class="sr-dgm ana" data-kaydet="1"><i class="fas fa-floppy-disk"></i>Kaydet</button></div>
      ${onceki ? `<table class="sr-tablo ss-amb ss-onc" data-dinamik="kapali"><thead><tr><th>Alan Durumu</th><th>Alan</th><th>Giriş</th><th>Toplam</th><th>Sayan</th><th></th></tr></thead><tbody>${onceki}</tbody><tfoot><tr><td colspan="3">Toplam · ${s.sayimlar.length} Alan</td><td>${mik(s.sayimlar.reduce((t, a) => t + a.toplam, 0), s.birim)}</td><td colspan="2"></td></tr></tfoot></table>` : ''}`;
  }
  async function sayKaydet() {
    const hata = m => { const h = $('#ssHata'); if (h) h.textContent = m; };
    // listede olmayan ürün: seçilen şirket + deponun açık sayımına eklenir (yoksa aynı şirketin, o da yoksa seçili / ilk açık sayım)
    const b = FRM.ekle ? (V.sayimlar.find(x => x.satirlar.some(z => z.sirket === FRM.sirket && z.depoKod === FRM.depoKod)) || V.sayimlar.find(x => x.satirlar.some(z => z.sirket === FRM.sirket)) || belge() || V.sayimlar[0]) : belge();
    if (!b) { hata('Açık Sayım Yok'); return; } const s = FRM.ekle ? null : b.satirlar.find(x => x.id === secSatir);
    if (!FRM.alanDurum) { hata('Alan Doğrulaması Seçin'); return; }
    const g = { belgeId: b.id, satirId: s ? s.id : 0, alanDurum: FRM.alanDurum, depoKod: FRM.ekle ? FRM.depoKod : (FRM.depoKod2 || ''), yer: FRM.yer, lot: FRM.lot, not: FRM.not, ambalajlar: [], kismiler: [], miktar: null };
    if (FRM.ekle) { if (!FRM.sirket || !FRM.depoKod) { hata('Şirket Ve Depo Seçin'); return; } Object.assign(g, { sirket: FRM.sirket, kod: FRM.kod.trim(), ad: FRM.ad, birim: FRM.birim, ekAciklama: FRM.ekAciklama }); if (FRM.alanDurum === 'Farklı Alanda' && !FRM.yer.trim()) { hata('Bölüm · Koridor · Raf Girin'); return; } }
    if (FRM.alanDurum !== 'Ürün Bulunamadı') {
      for (const tip of Object.keys(FRM.amb)) { const n = oku(FRM.amb[tip]); if (Number.isNaN(n) || (n != null && (n < 0 || n % 1))) { hata(tip + ': Adet Tam Sayı Olmalı'); return; } if (n) g.ambalajlar.push({ tip, adet: n }); }
      for (const a of FRM.ekAmb || []) { const n = oku(a.adet), kg2 = oku(a.netKg), tip = a.tip.trim(); if (n == null || n === 0) continue; if (Number.isNaN(n) || n < 0 || n % 1) { hata((tip || 'Ambalaj') + ': Adet Tam Sayı Olmalı'); return; } if (!tip) { hata('Ambalaj Tipi Seçin'); return; } if (!(kg2 > 0)) { hata(tip + ': Ambalajın Net KG Değerini Girin'); return; } g.ambalajlar.push({ tip, adet: n, netKg: kg2 }); }
      for (const k of FRM.kismi) { const n = oku(k.tip ? k.brut : k.net); if (Number.isNaN(n) || (n != null && n < 0)) { hata('Kısmi Ambalaj KG Geçersiz'); return; } if (n != null) g.kismiler.push(k.tip ? { tip: k.tip, brutKg: n } : { netKg: n }); }
      const m = oku(FRM.miktar); if (Number.isNaN(m) || (m != null && m < 0)) { hata('Miktar Geçersiz'); return; } g.miktar = m;
      if (!g.ambalajlar.length && !g.kismiler.length && g.miktar == null) { hata('Miktar Girin · Ürün Yoksa Ürün Bulunamadı Seçin'); return; }
    }
    const penKart = !!(PEN && PEN.tur === 'kart'), once = b.satirlar.map(x => x.id), sira = penKart ? PEN.sira : GOR.map(r => r.b.id + ':' + r.id), ben = s ? b.id + ':' + s.id : '', ekle = FRM.ekle;
    if (!await gonder('/StokSayim/Say', g)) { ciz(); const h = $('#ssHata'); if (h) h.textContent = $('#ssMesaj').textContent; return; }
    // listedeki sıradaki sayılmamış ürün açılır (liste sırası kayıttan önceki görünümdür; başka depoya da geçer)
    const i = sira.indexOf(ben), tur = sira.slice(i + 1).concat(sira.slice(0, i + 1)), sonraki = tur.map(a => L.find(r => r.b.id + ':' + r.id === a)).find(r => r && !sayildi(r));
    const b2 = V.sayimlar.find(x => x.id === b.id), yeni = ekle && b2 ? b2.satirlar.find(x => !once.includes(x.id)) : null;
    // pencere kipi (Sayılmamış Ürünler): tablodaki sıradaki sayılmamış ürün pencerede açılır; kalmadıysa pencere kapanır
    if (penKart) { FRM = null; if (sonraki) { secBelge = sonraki.b.id; secSatir = sonraki.id; ciz(); penCiz(); } else { penKapat(); ciz(); } return; }
    if (sonraki) { secBelge = sonraki.b.id; secSatir = sonraki.id; } else if (yeni) { secBelge = b2.id; secSatir = yeni.id; } else { secBelge = b.id; secSatir = s ? s.id : 0; }
    FRM = null; ciz();
  }
  $('#ssKart').addEventListener('input', e => {
    const t = e.target; if (!FRM) return;
    if (t.dataset.amb) FRM.amb[t.dataset.amb] = t.value; else if (t.dataset.et != null) FRM.ekAmb[+t.dataset.et].tip = t.value; else if (t.dataset.en != null) FRM.ekAmb[+t.dataset.en].netKg = t.value; else if (t.dataset.ea != null) FRM.ekAmb[+t.dataset.ea].adet = t.value; else if (t.dataset.kn != null) FRM.kismi[+t.dataset.kn].net = t.value; else if (t.dataset.kb != null) FRM.kismi[+t.dataset.kb].brut = t.value; else if (t.dataset.f && t.tagName === 'INPUT') FRM[t.dataset.f] = t.value; else return;
    const b = belge(), s = FRM.ekle ? null : b.satirlar.find(x => x.id === secSatir), kart = FRM.ekle ? (KARTLAR || []).find(k => kucuk(k.kod) === kucuk(FRM.kod.trim())) : null, birim = s ? s.birim : kart ? kart.birim : FRM.birim, kg = kucuk(birim) === 'kg', tan = kg ? amb(s ? s.kod : kart ? kart.kod : FRM.kod.trim()) : [], top = frmToplam(s, tan);
    if (t.dataset.amb) { const a = tan.find(x => x.tip === t.dataset.amb), n = oku(t.value), h = [...kok.querySelectorAll('[data-at]')].find(x => x.dataset.at === t.dataset.amb); if (h && a) h.textContent = n && !Number.isNaN(n) ? say(n * a.netKg) : '—'; }
    const ei = t.dataset.en != null ? +t.dataset.en : t.dataset.ea != null ? +t.dataset.ea : -1; if (ei >= 0) { const a = FRM.ekAmb[ei], n = oku(a.adet), k2 = oku(a.netKg), h = kok.querySelector('[data-eo="' + ei + '"]'); if (h) h.textContent = n && k2 > 0 ? say(n * k2) : '—'; }
    const el = $('#ssTop'); if (el) el.textContent = top == null ? '—' : say(top) + (kg ? '' : ' ' + birim);
  });
  $('#ssKart').addEventListener('change', e => {
    const t = e.target; if (!FRM) return;
    if (t.dataset.kt != null) { const k = FRM.kismi[+t.dataset.kt]; k.tip = t.value; if (k.tip) { k.brut = k.net; k.net = ''; } else { k.net = k.brut; k.brut = ''; } kartCiz(); }
    else if (t.dataset.f === 'sirket') { FRM.sirket = t.value; const d = (V.depolar || []).find(x => x.sirket === t.value); FRM.depoKod = d ? d.depoKod : ''; kartCiz(); }
    else if (t.dataset.f === 'kod' || t.dataset.f === 'birim') { FRM[t.dataset.f] = t.value; FRM.amb = {}; FRM.ekAmb = null; kartCiz(); }
    else if (t.dataset.f && t.tagName === 'SELECT') FRM[t.dataset.f] = t.value;
  });
  $('#ssKart').addEventListener('click', async e => {
    const a = e.target.closest('[data-alan]'); if (a) { FRM.alanDurum = a.dataset.alan; kartCiz(); return; }
    if (e.target.closest('[data-kekle]')) { FRM.kismi.push({ net: '', brut: '', tip: '' }); kartCiz(); return; }
    if (e.target.closest('[data-ambekle]')) { FRM.ekAmb.push({ tip: '', netKg: '', adet: '' }); kartCiz(); const l = $$('#ssKart input[data-et]'); if (l.length) l[l.length - 1].focus(); return; }
    if (e.target.closest('[data-vazgec]')) { FRM = null; ciz(); return; }
    if (e.target.closest('[data-kaydet]')) { sayKaydet(); return; }
    const sil = e.target.closest('[data-ssil]'); if (sil && confirm('Sayım Kaydı Silinsin Mi?')) { await gonder('/StokSayim/Karar', { belgeId: secBelge, islem: 'sayimSil', satirlar: [secSatir], sayimId: +sil.dataset.ssil }); FRM = null; ciz(); if (PEN && PEN.tur === 'kart') penCiz(); }
  });
  $('#ssKart').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); const l = [...$('#ssKart').querySelectorAll('input.sg')], n = l[l.indexOf(e.target) + 1]; if (n) n.focus(); else sayKaydet(); } });
  $('#ssListeT').addEventListener('click', e => {
    const th = e.target.closest('th[data-k]'); if (th) { SIRA_S = { k: th.dataset.k, y: SIRA_S && SIRA_S.k === th.dataset.k ? -SIRA_S.y : 1 }; sayimCiz(); return; }
    const d = e.target.closest('tr[data-s]'); if (!d) return; secBelge = +d.dataset.b; secSatir = +d.dataset.s; FRM = null; sayimCiz();
  });
  $('#ssYalniz').addEventListener('change', sayimCiz);
  $('#ssEkle').addEventListener('click', async () => {
    if (!KARTLAR) { try { KARTLAR = await (await fetch('/StokSayim/Kartlar')).json(); } catch (x) { KARTLAR = []; } let dl = document.getElementById('ssKartlar'); if (!dl) { dl = document.createElement('datalist'); dl.id = 'ssKartlar'; kok.appendChild(dl); } dl.innerHTML = [...new Map(KARTLAR.map(k => [k.kod, k])).values()].map(k => `<option value="${esc(k.kod)}">${esc(k.ad)}</option>`).join(''); }
    const r0 = L.find(r => r.b.id === secBelge && r.id === secSatir) || GOR[0] || L[0] || {}; FRM = frmYeni(true); FRM.sirket = r0.sirket || ((V.depolar || [])[0] || {}).sirket || ''; FRM.depoKod = r0.depoKod || ((V.depolar || []).find(d => d.sirket === FRM.sirket) || {}).depoKod || ''; FRM.alanDurum = 'Kayıtlı Alanda'; secSatir = 0; sayimCiz();
  });
  // Sayımı Tamamla: süzgeçteki satırların sayımlarından, bütün satırları sayılmış olanlar onaya gönderilir (sayılmamış satırı olan sayım açık kalır)
  $('#ssTamamla').addEventListener('click', async () => {
    const F = sz2 ? sz2.F : { ara: '' }, q = kucuk(F.ara || ''), uy = L.filter(r => (!q || r._ara.includes(q)) && SUZ_S.every(a => !F[a.k] || !F[a.k].length || F[a.k].includes(a.v(r))));
    const bl = [...new Set(uy.map(r => r.b))], hazir = bl.filter(b => b.satirlar.every(sayildi)), eksik = uy.filter(r => !sayildi(r)).length;
    if (!hazir.length) { mesaj('hata', eksik + ' Satır Sayılmadı · Sayılmamış Satır Varken Sayım Kapatılamaz'); $('#ssYalniz').checked = true; sayimCiz(); return; }
    if (!confirm(hazir.length + ' Sayım Tamamlanıp Onaya Gönderilsin Mi? (' + hazir.map(b => b.no).join(', ') + ')' + (bl.length > hazir.length ? '\n' + (bl.length - hazir.length) + ' Sayımda Sayılmamış Satır Var; Onlar Açık Kalır.' : ''))) return;
    for (const b of hazir.map(x => x.id)) await gonder('/StokSayim/Karar', { belgeId: b, islem: 'tamamla' }); ciz();
  });

  // ---------- Sayım Planlama (yetkili) ----------
  function planCiz() {
    const el = $('#ssPlan'), k = V.kapsam; if (!k) { el.innerHTML = ''; return; }
    if (!PLN) PLN = { donem: new Date().toISOString().slice(0, 7), aciklama: '', sirket: new Set(), depo: new Set(), tip: new Set(), sorumlu: new Set(), ambKod: '', rol: Object.fromEntries(ASAMA.map(a => [a, yetkiliOf(a)[0] || ''])) };
    const n = k.satirlar.filter(s => (!PLN.sirket.size || PLN.sirket.has(s.sirket)) && (!PLN.depo.size || PLN.depo.has(s.depo)) && (!PLN.tip.size || PLN.tip.has(s.tip))).length;
    const hap = (g, l) => l.map(x => `<label class="ss-hap${PLN[g].has(x) ? ' sec' : ''}"><input type="checkbox" data-g="${g}" value="${esc(x)}"${PLN[g].has(x) ? ' checked' : ''}>${esc(x)}</label>`).join('');
    const kgKart = [...new Map(k.kartlar.filter(x => kucuk(x.birim) === 'kg').map(x => [x.kod, x])).values()], ak = kgKart.find(x => x.kod === PLN.ambKod), tan = ak ? amb(ak.kod) : [];
    const tanim = (V.ambalajlar || []).map(a => ({ a, ad: (k.kartlar.find(x => x.kod === a.kod) || {}).ad || '' })).sort((x, y) => x.a.kod.localeCompare(y.a.kod) || x.a.tip.localeCompare(y.a.tip, TR));
    el.innerHTML = `<div class="ss-pb"><b>Sayımı Başlat</b><span>Kapsam · <b id="ssPlanN">${say(n, 0)}</b> Stok Satırı</span></div>
      <div class="ss-form"><label>Sayım Dönemi<input type="month" data-p="donem" value="${esc(PLN.donem)}"></label><label class="uc">Açıklama<input data-p="aciklama" value="${esc(PLN.aciklama)}" maxlength="200" autocomplete="off"></label></div>
      <div class="ss-grup"><span>Şirket</span><div>${hap('sirket', k.sirketler)}</div></div><div class="ss-grup"><span>Depo</span><div>${hap('depo', k.depolar)}</div></div><div class="ss-grup"><span>Stok Tipi</span><div>${hap('tip', k.tipler)}</div></div>
      <div class="ss-grup"><span>Sayım Sorumlusu</span><div>${hap('sorumlu', V.kullanicilar || [])}</div></div>
      <div class="ss-kalt"><span class="ss-hata" id="ssPlanHata"></span><button type="button" class="sr-dgm ana" data-baslat="1"><i class="fas fa-play"></i>Sayımı Başlat</button></div>
      <div class="ss-pb"><b>Onay Yetkilileri</b></div>
      <div class="ss-form">${ASAMA.map((a, i) => `<label>${i + 1}. ${esc(gorevAd(a))}<select data-rol="${esc(a)}"><option value="">Tanımlı Değil</option>${(V.kullanicilar || []).map(x => `<option${PLN.rol[a] === x ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>`).join('')}<label>&nbsp;<button type="button" class="sr-dgm ana" data-rolkaydet="1"><i class="fas fa-floppy-disk"></i>Kaydet</button></label></div>
      <span class="ss-hata" id="ssRolHata"></span>
      <div class="ss-pb"><b>Ambalaj Tanımları</b><span><input data-p="ambKod" value="${esc(PLN.ambKod)}" list="ssKgKartlar" placeholder="Stok Kodu" autocomplete="off"><datalist id="ssKgKartlar">${kgKart.map(x => `<option value="${esc(x.kod)}">${esc(x.ad)}</option>`).join('')}</datalist></span></div>
      ${ak ? `<table class="sr-tablo ss-amb" data-dinamik="kapali"><thead><tr><th>${esc(ak.kod)} · ${esc(ak.ad)}</th><th>Net KG / Ambalaj</th><th>Dara KG</th></tr></thead><tbody>${V.ambalajTipleri.map(t => { const a = tan.find(x => x.tip === t); return `<tr><td><b>${esc(t)}</b></td><td><input class="sg" data-an="${esc(t)}" value="${a ? String(a.netKg).replace('.', ',') : ''}" inputmode="decimal" autocomplete="off"></td><td><input class="sg" data-ad="${esc(t)}" value="${a && a.daraKg != null ? String(a.daraKg).replace('.', ',') : ''}" inputmode="decimal" autocomplete="off"></td></tr>`; }).join('')}</tbody>
        <tfoot><tr><td>Toplam · ${tan.length} Tanımlı Ambalaj</td><td colspan="2"><span class="ss-hata" id="ssAmbHata"></span><button type="button" class="sr-dgm ana" data-ambkaydet="1"><i class="fas fa-floppy-disk"></i>Kaydet</button></td></tr></tfoot></table>` : ''}
      <table class="sr-tablo ss-amb ss-onc" data-dinamik="kapali"><thead><tr><th>Stok Kodu</th><th>Ürün Adı</th><th>Ambalaj Tipi</th><th>Net KG / Ambalaj</th><th>Dara KG</th></tr></thead><tbody>${tanim.map(x => `<tr><td><b><a href="#" data-ambac="${esc(x.a.kod)}">${esc(x.a.kod)}</a></b></td><td>${esc(x.ad)}</td><td>${esc(x.a.tip)}</td><td>${say(x.a.netKg)}</td><td>${x.a.daraKg == null ? '—' : say(x.a.daraKg)}</td></tr>`).join('') || '<tr><td colspan="5" class="bos">Tanım Yok · Net KG Tanımlanmayan Üründe Gerçek Net KG Girilir</td></tr>'}</tbody>
        <tfoot><tr><td colspan="5">Toplam · ${tanim.length} Tanım · ${new Set(tanim.map(x => x.a.kod)).size} Ürün</td></tr></tfoot></table>
      <div class="ss-pb"><b>Barkod Eşlemeleri</b><span><a href="/StokSayim/Terminal" target="_blank" rel="noopener">El Terminali</a></span></div>
      <table class="sr-tablo ss-amb ss-onc" data-dinamik="kapali"><thead><tr><th>Barkod</th><th>Stok Kodu</th><th>Ürün Adı</th><th>Eşleyen</th><th>Tarih · Saat</th><th></th></tr></thead><tbody>${(V.barkodlar || []).map(x => `<tr><td><b>${esc(x.barkod)}</b></td><td>${esc(x.kod)}</td><td>${esc((k.kartlar.find(c => c.kod === x.kod) || {}).ad || '')}</td><td>${esc(x.giren || '')}</td><td>${zaman(x.zaman)}</td><td><button type="button" class="sr-dgm" data-barkodsil="${esc(x.barkod)}" title="Eşlemeyi Sil"><i class="fas fa-trash-can"></i></button></td></tr>`).join('') || '<tr><td colspan="6" class="bos">Eşleme Yok · El Terminalinde Tanınmayan Barkod İlk Okutmada Ürüne Eşlenir</td></tr>'}</tbody>
        <tfoot><tr><td colspan="6">Toplam · ${(V.barkodlar || []).length} Barkod</td></tr></tfoot></table>`;
  }
  $('#ssPlan').addEventListener('input', e => { const t = e.target; if (t.dataset.p && PLN) PLN[t.dataset.p] = t.value; });
  $('#ssPlan').addEventListener('change', e => { const t = e.target; if (!PLN) return; if (t.dataset.rol) PLN.rol[t.dataset.rol] = t.value; else if (t.dataset.g) { t.checked ? PLN[t.dataset.g].add(t.value) : PLN[t.dataset.g].delete(t.value); planCiz(); } else if (t.dataset.p === 'ambKod') { PLN.ambKod = t.value.trim(); planCiz(); } });
  $('#ssPlan').addEventListener('click', async e => {
    const ac = e.target.closest('[data-ambac]'); if (ac) { e.preventDefault(); PLN.ambKod = ac.dataset.ambac; planCiz(); return; }
    const bs = e.target.closest('[data-barkodsil]'); if (bs) { if (confirm(bs.dataset.barkodsil + ' Barkod Eşlemesi Silinsin Mi?')) { await gonder('/StokSayim/BarkodKaydet', { barkod: bs.dataset.barkodsil, kod: '' }); ciz(); } return; }
    if (e.target.closest('[data-rolkaydet]')) {
      const ok = await gonder('/StokSayim/RolKaydet', { roller: Object.fromEntries(ASAMA.map(a => [a, PLN.rol[a] ? [PLN.rol[a]] : []])) });
      if (ok) PLN.rol = Object.fromEntries(ASAMA.map(a => [a, yetkiliOf(a)[0] || ''])); ciz(); if (!ok) $('#ssRolHata').textContent = $('#ssMesaj').textContent; return;
    }
    if (e.target.closest('[data-baslat]')) {
      if (!confirm('Sayım Başlatılsın Mı?')) return;
      const ok = await gonder('/StokSayim/Baslat', { donem: PLN.donem, aciklama: PLN.aciklama, sirketler: [...PLN.sirket], depolar: [...PLN.depo], tipler: [...PLN.tip], sorumlular: [...PLN.sorumlu] });
      if (ok) { PLN = null; sekmeAc('aktif'); } else { ciz(); $('#ssPlanHata').textContent = $('#ssMesaj').textContent; } return;
    }
    if (e.target.closest('[data-ambkaydet]')) {
      const l = []; for (const t of V.ambalajTipleri) { const n = oku(($('#ssPlan [data-an="' + t.replace(/"/g, '\\"') + '"]') || {}).value), d = oku(($('#ssPlan [data-ad="' + t.replace(/"/g, '\\"') + '"]') || {}).value); if (Number.isNaN(n) || Number.isNaN(d)) { $('#ssAmbHata').textContent = t + ': Değer Geçersiz'; return; } if (n == null) { if (d != null) { $('#ssAmbHata').textContent = t + ': Net KG Girin'; return; } continue; } l.push({ tip: t, netKg: n, daraKg: d }); }
      await gonder('/StokSayim/AmbalajKaydet', { kod: PLN.ambKod, tanimlar: l }); ciz();
    }
  });

  // ---------- sekmeler · çizim ----------
  function islemYaz() {
    const el = $('#ssIslem'); let h = '';
    const n = SEC.size ? ' (' + SEC.size + ')' : '', k = SEC.size ? '' : ' disabled';
    if (sekme === 'fark') h = `<button type="button" class="st-dgm" id="ssTekrar"${k} title="Seçili Satırlar İçin Kör Tekrar Sayım İste"><i class="fas fa-rotate-left"></i>Tekrar Sayım İste${n}</button>`;
    else if (sekme === 'onay') h = `<button type="button" class="st-dgm" data-karar="onayla"${k} title="Seçili Sayımlarda Sıradaki Onayı Ver · Üç Onay Tamamlanınca Konsolide Stok Raporu Güncellenir"><i class="fas fa-check"></i>Onayla${n}</button><button type="button" class="st-dgm" data-karar="geriAc"${k} title="Seçili Sayımları Gerekçeyle Reddet · Sayım Yeniden Açılır"><i class="fas fa-rotate-left"></i>Reddet</button>${YET ? `<button type="button" class="st-dgm" data-karar="iptal"${k} title="Seçili Sayımları İptal Et"><i class="fas fa-ban"></i>İptal Et</button>` : ''}`;
    el.innerHTML = h;
  }
  function ciz() {
    if (!V) return; const tablo = !!TAB[sekme];
    $$('#ssSekmeler button[data-p]').forEach(b => b.classList.toggle('aktif', b.dataset.p === sekme));
    $('#ssSayim').hidden = sekme !== 'sayim'; $('#ssPlan').hidden = sekme !== 'plan'; $('#ssTabloKart').hidden = !tablo; $('#ssExcel').hidden = !tablo; kpiCiz(); islemYaz();
    $('#ssGecis').hidden = sekme !== 'eklenen'; $$('#ssGecis button').forEach(b => b.classList.toggle('sec', b.dataset.alt === ALT));
    if (sekme === 'sayim') { if (sz2) sz2.yaz(); sayimCiz(); } else if (sekme === 'plan') planCiz(); else { if (sz) sz.yaz(); tabloCiz(); }
    if (PEN && PEN.tur !== 'kart') penCiz();
  }
  function sekmeAc(p) { if (!SEKME_AD[p] || !IZIN(p)) p = 'sayim'; sekme = p; SEC.clear(); const u = new URL(location.href); u.searchParams.set('sekme', p); history.replaceState(null, '', u); ciz(); const ak = $('#ssSekmeler button.aktif'); if (ak) ak.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  $('#ssSekmeler').addEventListener('click', e => { const b = e.target.closest('button[data-p]'); if (b) sekmeAc(b.dataset.p); });
  $('#ssIslem').addEventListener('click', async e => {
    if (!SEC.size) return;
    const k = e.target.closest('[data-karar]');
    if (k) {
      const tur = k.dataset.karar; let gerekce = '';
      if (tur === 'geriAc') { gerekce = (prompt('Red Gerekçesi') || '').trim(); if (!gerekce) return; }
      else if (tur === 'iptal') { const g = prompt('İptal Gerekçesi'); if (g == null) return; gerekce = g.trim(); }
      else if (!confirm(SEC.size + ' Sayım Onaylansın Mı?')) return;
      const hatalar = []; for (const b of [...SEC]) if (!await gonder('/StokSayim/Karar', { belgeId: +b, islem: tur, gerekce })) hatalar.push($('#ssMesaj').textContent);
      SEC.clear(); ciz(); if (hatalar.length) mesaj('hata', hatalar[0]); return;
    }
    if (!e.target.closest('#ssTekrar')) return; const m = new Map(); SEC.forEach(x => { const [b, s] = x.split(':').map(Number); (m.get(b) || m.set(b, []).get(b)).push(s); });
    const gerekce = (prompt(SEC.size + ' Satır İçin Tekrar Sayım Gerekçesi') || '').trim(); if (!gerekce) return; for (const [b, l] of m) await gonder('/StokSayim/Karar', { belgeId: b, islem: 'tekrar', satirlar: l, gerekce }); SEC.clear(); ciz();
  });
  $('#ssTablo').addEventListener('click', e => {
    const th = e.target.closest('th[data-k]'); if (th && !e.target.closest('input')) { const an = tabAn(), s = SIRA[an]; SIRA[an] = { k: th.dataset.k, y: s && s.k === th.dataset.k ? -s.y : 1 }; tabloCiz(); return; }
    if (baglantiTik(e)) return;
    // Sayılmamış Ürünler: satıra tıklayınca sayım girişi penceresi
    const tr = e.target.closest('tr[data-say]'); if (tr && !e.target.closest('a, input, button')) { const [b, s] = tr.dataset.say.split(':').map(Number); kartPen(b, s); }
  });
  $('#ssTablo').addEventListener('change', e => {
    const t = e.target; if (t.id === 'ssTum') { $$('#ssTablo .ss-sec').forEach(c => { c.checked = t.checked; t.checked ? SEC.add(c.dataset.id) : SEC.delete(c.dataset.id); }); islemYaz(); }
    else if (t.classList.contains('ss-sec')) { t.checked ? SEC.add(t.dataset.id) : SEC.delete(t.dataset.id); islemYaz(); }
  });
  $('#ssGecis').addEventListener('click', e => { const b = e.target.closest('button[data-alt]'); if (b) { ALT = b.dataset.alt; SEC.clear(); ciz(); } });
  $('#ssGetir').addEventListener('click', yukle);
  $('#ssExcel').addEventListener('click', async () => { try { await window.TabloExcel.indir('stok_sayim_' + sekme, [{ tablo: '#ssTablo', ad: SEKME_AD[sekme], baslik: 'Stok Sayım Raporu · ' + SEKME_AD[sekme] + (sekme === 'eklenen' ? ' · ' + (ALT === 'tespit' ? 'Sayımda Tespit Edilen Ürünler' : 'Son Sayımdan Sonraki Alış Faturaları') : '') }]); } catch (x) { mesaj('hata', 'Excel Üretilemedi: ' + x.message); } });
  if ((YET || ONAYCI) && window.SuzgecCubuk) sz = window.SuzgecCubuk.kur({ kap: $('#ssSuzgec'), alanlar: SUZ.map(a => ({ k: a.k, ad: a.ad })), hizli: ['belge', 'sirket', 'depo', 'durum'], gruplar: [{ ad: 'Sayım', alanlar: ['neden', 'alan', 'yon', 'sayan', 'bDurum'] }, { ad: 'Ürün Hiyerarşisi', alanlar: ['anaGrup', 'grup', 'sinif', 'urunGrubu', 'seri'] }, { ad: 'Stok', alanlar: ['tip', 'konum', 'mulkiyet'] }],
    secenekler: k => { const a = SUZ.find(x => x.k === k), m = new Map(); R.forEach(r => { const v = a.v(r); m.set(v, (m.get(v) || 0) + 1); }); return [...m.entries()].sort((x, y) => String(x[0]).localeCompare(String(y[0]), TR)).map(x => ({ v: x[0], n: x[1] })); },
    araYer: 'Belge No, Barkod, Stok Kodu, Ürün, Lot, Fatura Ara…', degisti: () => {
      if (!V || !TAB[sekme]) return; tabloCiz();
      // Sayılmamış Ürünler: barkod / stok kodu tek satıra inerse sayım girişi kendiliğinden açılır (okuyucu yazmayı bitirsin diye kısa bekleme)
      clearTimeout(araZ); const q = (sz.F.ara || '').trim(); if (!q) { sonAraT = ''; return; }
      if (sekme === 'sayilmamis' && q !== sonAraT) araZ = setTimeout(() => { if (sekme === 'sayilmamis' && !PEN && GORT.length === 1 && (sz.F.ara || '').trim() === q) { sonAraT = q; kartPen(GORT[0].b.id, GORT[0].id); } }, 450);
    } });
  if (window.SuzgecCubuk) sz2 = window.SuzgecCubuk.kur({ kap: $('#ssSaySuz'), alanlar: SUZ_S.map(a => ({ k: a.k, ad: a.ad })), hizli: ['sirket', 'depo', 'neden', 'durum'], gruplar: [{ ad: 'Sayım', alanlar: ['tip', 'belge'] }],
    secenekler: k => { const a = SUZ_S.find(x => x.k === k), m = new Map(); L.forEach(r => { const v = a.v(r); m.set(v, (m.get(v) || 0) + 1); }); return [...m.entries()].sort((x, y) => String(x[0]).localeCompare(String(y[0]), TR)).map(x => ({ v: x[0], n: x[1] })); },
    araYer: 'Barkod, Stok Kodu, Ürün, Lot Ara…', degisti: () => { if (V && sekme === 'sayim') sayimCiz(); } });
  yukle();
})();
