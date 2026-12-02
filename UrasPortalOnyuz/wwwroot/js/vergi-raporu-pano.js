// ============================================================
// VERGİ VE SGK RAPORU — YÖNETİM PANOSU (1 Ara 2026; değerlendirme sonrası kullanıcı: "hepsini sıra ile yap")
//   vergi-raporu.js'in dış arayüzüne (window.VergiRaporu) bağlanır; vergi-raporu-ek.js'ten SONRA yüklenir.
//   TEK TANIM (aynı rakam her yerde aynı fonksiyondan gelir → kart, liste, yaşlandırma, risk tablosu birbirini tutar):
//     · Toplam Kamu Borcu = bugün itibarıyla açık borç: aylık tahakkuklar (bütün yıllar) + yapılandırma taksitleri + geçmiş dönem borçları. Yıl düğmesinden bağımsızdır.
//     · Vadesi Geçmiş = bu borcun vadesi bugünden önce olan kısmı (geciken taksitler ve geçmiş dönem borçları DAHİL).
//     · 30 Gün İçinde Ödenecek = vadesi bugün ile 30 gün arasında olan açık borç (kesin) + henüz tahakkuku girilmemiş yükümlülüklerin tahmini (ayrı yazılır).
//   Stok kartları şirket · kurum · yükümlülük · muhasebe hesabı süzgecini izler; yıl ve ay süzgeci yalnız akış kartlarını (Tahakkuk · Ödenen · Mahsup) etkiler.
//   TAHMİN: tahakkuku henüz girilmemiş takvim satırı için — aylık yükümlülükte son üç tahakkukun ortalaması, dönemlik / yıllıkta geçen yılın aynı dönemi (yoksa son tahakkuk).
//           Tahmin her yerde "Tahmini" diye ayrı gösterilir; kayda yazılmaz.
//   Yönetim Özeti: Nakit Çıkış Projeksiyonu (13 hafta / 12 ay) · Dikkat Gerektirenler · Şirket × Yükümlülük Durumu · Gecikmiş Borç Yaşlandırması · Şirket Risk Görünümü
//                  + eski pano (aylık ödemeler grafiği, ödemelerin dağılımı, şirket özeti, aylık tablolar). Grafikler ekran pikseliyle birebir çizilir (bkz. Bütçe grafikleri).
//   Veri Kalitesi: başlıktaki düğme → denetim listesi (eksi 190 bakiyesi, ödemesi girilmemiş gerçek kayıt, tanımsız oran / sorumlu / yetki, benzer adlı şirket …).
// ============================================================
(() => {
  'use strict';
  const VR = window.VergiRaporu; if (!VR) return;
  const { $, $$, esc, n2, tl, tlM, trh, yuvarla, yuzde, topla, kisa, kart, tabloHtml, ac, penAc, penDetay, penListe, penOdeme, uy, uyH, sayilan, odemeler, AYLAR, AY12, YUK, KOL_DETAY, dipDetay, iso, BUGUN, BU_YIL, BU_AY, gunFark, seriAd, seriRenk, SERI_AD } = VR;
  const TR = 'tr-TR', NB = ' ' /* bölünmez boşluk: tutar ile ₺ ayrılmaz */, tire = '<span class="text-muted">—</span>', kok = document.getElementById('vr');
  const alt = t => `<small class="vr-alt">${t}</small>`;
  const Y = () => (VR.SON && VR.SON.yonetim) || {};
  const gunEkle = (t, n) => { const d = new Date(t + 'T00:00:00'); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
  const tlTam = v => Math.abs(v) < 0.5 ? tire : Math.round(v).toLocaleString(TR) + NB + '₺';
  VR.kpiGizle = VR.kpiGizle.filter(x => x !== 'ozet');   // gösterge şeridi artık sekme şeridinin ALTINDA ve Özet'te de aynı şerit (Özet'in kendi kart satırı kaldırıldı)

  // ---------- TEK TANIM: borç modeli ----------
  const stokUy = r => uy('sirket', r.sirket) && uy('kurum', r.kurum) && uyH(r.hesap) && (r.tip !== 'cari' || uy('yuk', r.yuk));
  const gecikmisMi = r => r.kalan > 0.004 && (r.tip === 'gecmis' ? (!r.vade || r.vade < BUGUN) : !!r.vade && r.vade < BUGUN);
  const gecGun = r => r.vade ? Math.max(0, -gunFark(r.vade)) : null;   // gecikme günü; vadesi girilmemiş geçmiş dönem borcunda bilinmez
  let M = null;
  function mdl() {
    const f = JSON.stringify(VR.F); if (M && M.kr === VR.KR && M.f === f) return M.v;
    const hepsi = [...VR.KR.values()].filter(r => r.sayilir && r.veri && stokUy(r)), acik = hepsi.filter(r => r.kalan > 0.004);
    const gecikmis = acik.filter(gecikmisMi), vadeli = acik.filter(r => !gecikmisMi(r) && r.vade), t = l => yuvarla(topla(l, r => r.kalan));
    M = { kr: VR.KR, f, v: { hepsi, acik, gecikmis, vadeli, vadesiz: acik.filter(r => !gecikmisMi(r) && !r.vade), cari: acik.filter(r => r.tip === 'cari'), yap: acik.filter(r => r.tip === 'yap'), gecmis: acik.filter(r => r.tip === 'gecmis'), yakin: vadeli.filter(r => gunFark(r.vade) <= 30), t } };
    return M.v;
  }
  VR.borcModel = mdl; VR.gecikmisMi = gecikmisMi;

  // ---------- tahmin: tahakkuku girilmemiş takvim satırları ----------
  function tahminler(bitis) {
    const kayit = new Map(), gecmisT = new Map();
    VR.V.kayitlar.forEach(k => { if (k.tip !== 'cari' || k.elle) return; kayit.set([k.sirket, k.yil, k.ay, k.yukumluluk].join('|'), k); if (k.tahakkuk > 0) { const a = k.sirket + '|' + k.yukumluluk; if (!gecmisT.has(a)) gecmisT.set(a, []); gecmisT.get(a).push(k); } });
    gecmisT.forEach(l => l.sort((a, b) => (b.yil * 12 + b.ay) - (a.yil * 12 + a.ay)));
    const l = [];
    VR.SIRKET.forEach(s => { if (!uy('sirket', s)) return; YUK.forEach(y => {
      if (y.gun == null || !uy('yuk', y.ad) || !uy('kurum', y.kurum) || !uyH(VR.yukHesap(y.ad))) return; const uyg = VR.durumAyar(s, y.ad); if (uyg === 'Uygulanmaz') return;
      const h = gecmisT.get(s + '|' + y.ad) || []; if (uyg !== 'Uygulanır' && !h.length) return;   // "Kontrol Edilecek" yükümlülük yalnız geçmişi varsa tahmine girer
      [BU_YIL, BU_YIL + 1].forEach(yr => y.aylar(yr).forEach(a => {
        const vade = VR.vadeHesap(yr, a.ay, y.gun); if (!vade || vade < BUGUN || vade > bitis) return; const k = kayit.get([s, yr, a.ay, y.ad].join('|')); if (k && k.tahakkuk != null) return;
        const once = h.filter(x => x.yil * 12 + x.ay < yr * 12 + a.ay); let tutar = null, dayanak = 'Geçmiş Tahakkuk Yok';
        if (y.periyot.startsWith('Aylık')) { const son = once.slice(0, 3); if (son.length) { tutar = yuvarla(topla(son, x => x.tahakkuk) / son.length); dayanak = `Son ${son.length} Tahakkukun Ortalaması`; } }
        else { const gy = once.find(x => x.yil === yr - 1 && x.ay === a.ay); if (gy) { tutar = gy.tahakkuk; dayanak = 'Geçen Yılın Aynı Dönemi'; } else if (once.length) { tutar = once[0].tahakkuk; dayanak = 'Son Tahakkuk'; } }
        if (VR.tahminOzel) { const oz = VR.tahminOzel(s, y.ad, yr, a.ay); if (oz && oz.tutar != null) { tutar = oz.tutar; dayanak = oz.dayanak; } }   // simülasyon motoru (bordro, KDV hesabı, mali veriler, senaryo): vergi-raporu-analiz.js
        l.push({ sirket: s, yuk: y.ad, kurum: y.kurum, donem: a.donem, yil: yr, ay: a.ay, vade, tutar, dayanak });
      }));
    }); });
    return l.sort((a, b) => a.vade.localeCompare(b.vade));
  }
  function kovalar(gorunum) {
    const k = [], b = new Date(BUGUN + 'T00:00:00');
    if (gorunum === 'hafta') for (let i = 0; i < 13; i++) { const bas = gunEkle(BUGUN, i * 7), bit = gunEkle(BUGUN, i * 7 + 6); k.push({ bas, bit, ad: bas.slice(8, 10) + '.' + bas.slice(5, 7), uzun: `${trh(bas)} – ${trh(bit)}` }); }
    else for (let i = 0; i < 12; i++) { const d = new Date(b.getFullYear(), b.getMonth() + i, 1), bas = i === 0 ? BUGUN : iso(d), bit = iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)); k.push({ bas, bit, ad: AYLAR[d.getMonth()].slice(0, 3) + (d.getFullYear() !== BU_YIL ? NB + String(d.getFullYear()).slice(2) : ''), uzun: `${AYLAR[d.getMonth()]} ${d.getFullYear()}` }); }
    return k;
  }
  let prG = 'hafta', prSatir = 'sirket';
  function projeksiyon(gorunum) {
    const m = mdl(), kv = kovalar(gorunum), bitis = kv[kv.length - 1].bit, th = tahminler(bitis), ara = (l, k) => l.filter(r => r.vade >= k.bas && r.vade <= k.bit);
    kv.forEach(k => { k.tah = ara(m.vadeli.filter(r => r.tip !== 'yap'), k); k.taksit = ara(m.vadeli.filter(r => r.tip === 'yap'), k); k.tahmin = ara(th.filter(x => x.tutar != null), k); k.tahminsiz = ara(th.filter(x => x.tutar == null), k);
      k.vTah = yuvarla(topla(k.tah, r => r.kalan)); k.vTaksit = yuvarla(topla(k.taksit, r => r.kalan)); k.vTahmin = yuvarla(topla(k.tahmin, x => x.tutar)); k.v = yuvarla(k.vTah + k.vTaksit + k.vTahmin); });
    return { kv, th, bitis };
  }
  const KOL_KESIN = ['sirket', 'donem', 'yuk', 'vade', 'tah', 'nakit', 'mahsup', 'kalan', 'durum'].map(k => KOL_DETAY.find(c => c.k === k));
  const KOL_TAHMIN = [{ k: 's', ad: 'Şirket', v: x => x.sirket, s: 'ad' }, { k: 'y', ad: 'Yükümlülük', v: x => x.yuk }, { k: 'd', ad: 'Vergi Dönemi', v: x => x.donem }, { k: 'v', ad: 'Vade', v: x => x.vade, h: x => trh(x.vade) },
    { k: 't', ad: 'Tahmini Tutar', v: x => x.tutar ?? -1, h: x => x.tutar == null ? '<span class="vr-rz acik">Tahmin Edilemedi</span>' : `<b>${tl(x.tutar)}</b>` }, { k: 'n', ad: 'Tahminin Dayanağı', v: x => x.dayanak, s: 'kir' }];
  /** bir dilimin (hafta / ay / 30 gün) ayrıntı penceresi: kesinleşmiş borçlar + tahminler */
  function penDilim(baslik, altMetin, kesin, tahmin) {
    VR.acik = null;
    penAc(esc(baslik), `${altMetin} · Kesin ${tlM(topla(kesin, r => r.kalan))} · Tahmini ${tlM(topla(tahmin, x => x.tutar))}`,
      kart('Tahakkuk Etmiş Borç Ve Yapılandırma Taksitleri', `${kesin.length} Kalem`, tabloHtml(null, KOL_KESIN, kesin.slice().sort((a, b) => a.vade.localeCompare(b.vade)), Object.assign(dipDetay(kesin), { sirket: 'Toplam' }), { rid: r => r.rid }))
      + kart('Tahakkuku Henüz Girilmemiş Yükümlülükler', `${tahmin.length} Kalem · Tahmindir, Kayda Yazılmaz`, tabloHtml(null, KOL_TAHMIN, tahmin, { s: 'Toplam', t: tl(yuvarla(topla(tahmin, x => x.tutar))) })));
  }

  // ---------- grafik: ekran pikseliyle birebir, yığılmış / yan yana sütun ----------
  const GR = { y: 216, sol: 46, sag: 8, ust: 18, dip: 24 };
  const f1 = v => String(Math.round(v * 10) / 10), kisaSayi = v => kisa(v).replace(NB + '₺', '').replace('-', '−');
  const icGenislik = el => { const cs = getComputedStyle(el); return Math.floor(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)); };
  function tikler(mn, mx, adet) {
    const ham = ((mx - mn) || 1) / (adet || 4), us = Math.pow(10, Math.floor(Math.log10(ham))), adim = [1, 2, 2.5, 5, 10].map(k => k * us).find(k => k >= ham) || ham, bas = Math.floor(mn / adim + 1e-9) * adim, son = Math.ceil(mx / adim - 1e-9) * adim, t = [];
    for (let k = 0, v = bas; v <= son + adim * 0.001; k++, v = bas + k * adim) t.push(Math.abs(v) < adim * 1e-6 ? 0 : v);
    return t;
  }
  const ipS = (renk, ad, deger, cizgi) => `<span><i class="k${cizgi ? ' cz' : ''}" style="background:${renk}"></i>${ad}<em>${deger}</em></span>`;
  /** dilimler: [{ ad, koyu, deger: [seri başına], ip, oz: ek öznitelik }]; seriler: [{ ad, renk }]; o: { grup: yan yana, etiket: [dilim sıraları], bos } */
  function sutunGrafik(el, dilimler, seriler, o) {
    o = o || {}; const n = dilimler.length, top = dilimler.map(d => o.grup ? Math.max(0, ...d.deger) : d.deger.reduce((a, b) => a + b, 0)), enCok = Math.max(0, ...top);
    if (!n || enCok <= 0) { el.innerHTML = `<div class="vr-bos">${o.bos || 'Veri Yok'}</div>`; return; }
    // o.dolu: grafik kartın kalan yüksekliğini doldurur (yan karttan kısa kalıp altında boşluk bırakmasın); en çok 340 px
    const cs = getComputedStyle(el), W = Math.max(300, icGenislik(el)), H = o.dolu ? Math.max(150, Math.min(640, Math.floor(el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)))) : GR.y, ph = H - GR.ust - GR.dip, bant = (W - GR.sol - GR.sag) / n, m = seriler.length;
    const bw = o.grup ? Math.max(5, Math.min(16, Math.floor((bant * 0.62 - 2 * (m - 1)) / m))) : Math.max(8, Math.min(22, Math.round(bant * 0.5))), grupW = o.grup ? bw * m + 2 * (m - 1) : bw;
    const tk = tikler(0, enCok, 4).filter(v => v > 0 && v <= enCok * 1.0001), y = v => GR.ust + ph * (1 - v / enCok), y0 = Math.round(y(0));
    const kol = (x, w, yUst, yAlt, yuvarlak, renk) => { const h = Math.max(1, yAlt - yUst), r = yuvarlak ? Math.min(4, h, w / 2) : 0; return `<path d="M${x},${f1(yAlt)}V${f1(yAlt - h + r)}${r ? `q0,${f1(-r)} ${f1(r)},${f1(-r)}` : ''}H${f1(x + w - r)}${r ? `q${f1(r)},0 ${f1(r)},${f1(r)}` : ''}V${f1(yAlt)}Z" style="fill:${renk}"/>`; };
    let s = tk.map(v => { const yy = Math.round(y(v)) + 0.5; return `<line x1="${GR.sol}" x2="${W - GR.sag}" y1="${yy}" y2="${yy}" class="iz"/><text x="${GR.sol - 8}" y="${yy + 3.5}" text-anchor="end" class="ek">${kisaSayi(v)}</text>`; }).join(''), isaret = '', yazi = '', alan = '';
    const etiket = o.etiket || [top.indexOf(enCok)];
    dilimler.forEach((d, i) => {
      const x0 = Math.round(GR.sol + bant * i + bant / 2 - grupW / 2);
      if (o.grup) d.deger.forEach((v, j) => { if (v > 0) isaret += kol(x0 + j * (bw + 2), bw, y(v), y0, true, seriler[j].renk); });
      else { let taban = 0; const dolu = d.deger.map((v, j) => [v, j]).filter(a => a[0] > 0); dolu.forEach((a, q) => { const son = q === dolu.length - 1, yAlt = y(taban), yUst = y(taban + a[0]) + (son ? 0 : 2); taban += a[0]; isaret += kol(x0, bw, Math.min(yUst, yAlt - 1), q === 0 ? y0 : yAlt, son, seriler[a[1]].renk); }); }
      if (top[i] > 0 && etiket.includes(i)) yazi += `<text x="${f1(GR.sol + bant * i + bant / 2)}" y="${f1(y(top[i]) - 6)}" text-anchor="middle" class="deger">${kisaSayi(o.grup ? d.deger[0] : top[i])}</text>`;
      yazi += `<text x="${f1(GR.sol + bant * i + bant / 2)}" y="${H - 7}" text-anchor="middle" class="ek${d.koyu ? ' koyu' : ''}">${esc(d.ad)}</text>`;
      alan += `<rect x="${f1(GR.sol + bant * i)}" y="${GR.ust}" width="${f1(bant)}" height="${ph}" class="alan${d.oz ? ' tikla' : ''}" data-ip="${esc(d.ip || '')}"${d.oz ? ' ' + d.oz : ''}/>`;
    });
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="vr-cz-svg" role="img" aria-label="${esc(o.ad || 'Grafik')}">${s}${isaret}<line x1="${GR.sol}" x2="${W - GR.sag}" y1="${y0 + 0.5}" y2="${y0 + 0.5}" class="eksen"/><text x="${GR.sol - 8}" y="${y0 + 4}" text-anchor="end" class="ek">0</text>${yazi}${alan}</svg>`;
  }
  // çizim kaydı: kap genişliği değişince (pencere, yan menü, sekme) grafikler yeniden çizilir
  let cizimler = [], sonW = 0, rsZ;
  const cizimEkle = (id, fn) => { cizimler = cizimler.filter(c => c.id !== id && document.getElementById(c.id)); cizimler.push({ id, fn }); const el = document.getElementById(id); if (el && el.clientWidth) fn(el); };
  if (window.ResizeObserver && kok) new ResizeObserver(() => {
    const w = kok.clientWidth; if (!w || w === sonW) return; const ilk = !sonW; sonW = w; clearTimeout(rsZ);
    rsZ = setTimeout(() => { if (!ilk && VR.V) { VR.kurussuz = 0; VR.ciz(); return; }   // genişlik değişti: tablo sığdırma yeniden değerlendirilir (çizim grafikleri de yeniler)
      cizimler.forEach(c => { const el = document.getElementById(c.id); if (el && el.clientWidth) c.fn(el); }); }, 110);
  }).observe(kok);
  const lejH = l => `<span class="vr-cz-lej">${l.map(x => `<span><i style="background:${x.renk}"></i>${esc(x.ad)}</span>`).join('')}</span>`;
  VR.pano = { sutunGrafik, cizimEkle, lejH, ipS, tlTam, kisaSayi };

  // ---------- gösterge şeridi (bütün sekmelerde aynı yedi kart) ----------
  const kutu = (ad, v, altMetin, o) => { o = o || {}; return `<div class="vr-oz-k${o.kotu ? ' kotu' : ''}"${o.ac ? ` data-ac="${ac(o.ac)}"` : o.kpi ? ` data-kpi="${o.kpi}"` : ' style="cursor:default"'} title="${esc(o.ipucu || '')}"><div class="l">${ad}</div><div class="v">${kisa(v)}</div><div class="t">${tlM(v)}</div><div class="s">${altMetin}</div></div>`; };
  VR.kpiCiz = () => {
    const m = mdl(), l = sayilan(), odTum = odemeler(), tah = topla(l, r => (r.tah || 0) + (r.ceza || 0)), bkL = odTum.filter(x => x.o.tur !== 'Mahsup'), mhL = odTum.filter(x => x.o.tur === 'Mahsup'), bkT = topla(bkL, x => x.o.tutar), mhT = topla(mhL, x => x.o.tutar), bsT = topla(odTum.filter(x => x.o.tur === 'Başka Şirket'), x => x.o.tutar);
    const th30 = tahminler(gunEkle(BUGUN, 30)), thT = topla(th30.filter(x => x.tutar != null), x => x.tutar), thYok = th30.filter(x => x.tutar == null).length, yapPlan = new Set(VR.YAP.filter(stokUy).map(r => r.k.yapId)).size, yapGec = m.gecikmis.filter(r => r.tip === 'yap').length;
    // alt satır karta sığsın diye kısa yazılır (tam döküm ipucunda ve tıklayınca): "Cari 38,5 · Yapıl. 14,2 · Geçmiş 2,8 Mn ₺"
    const mn = v => (v / 1e6).toLocaleString(TR, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), parca = (ad, rs) => rs.length ? `${ad}${NB}${mn(m.t(rs))}` : '', enEski = Math.max(0, ...m.gecikmis.map(r => gecGun(r) || 0));
    const dokum = [parca('Cari', m.cari), parca('Taksit', m.yap), parca('Geçmiş', m.gecmis)].filter(Boolean).join(' · ');
    return kutu('Toplam Kamu Borcu', m.t(m.acik), dokum || 'Açık Borç Yok', { ac: () => penListe('Toplam Kamu Borcu', 'Bugün İtibarıyla Açık Borç', m.acik), ipucu: `Bugün itibarıyla açık vergi ve SGK borcu (yıl düğmesinden bağımsız):\nCari dönem tahakkukları ${tlM(m.t(m.cari))}\nYapılandırma taksitleri ${tlM(m.t(m.yap))}\nGeçmiş dönem borçları ${tlM(m.t(m.gecmis))}` })
      + kutu('Vadesi Geçmiş', m.t(m.gecikmis), m.gecikmis.length ? `${m.gecikmis.length.toLocaleString(TR)} Kalem${enEski ? ` · En Eski ${enEski.toLocaleString(TR)} Gün` : ''}` : 'Gecikmiş Borç Yok', { ac: () => penListe('Vadesi Geçmiş Borç', 'Bugün İtibarıyla', m.gecikmis), kotu: m.gecikmis.length > 0, ipucu: 'Toplam kamu borcunun vadesi geçmiş kısmı: gecikmiş tahakkuklar + geciken yapılandırma taksitleri + geçmiş dönem borçları' })
      + kutu('30 Gün İçinde Ödenecek', m.t(m.yakin), `${m.yakin.length} Kalem Kesin${thT ? ` · Tahmini +${kisa(thT)}` : ''}${thYok ? ` · ${thYok} Tahmin Edilemedi` : ''}`, { ac: () => penDilim('30 Gün İçinde Ödenecek', `${trh(BUGUN)} – ${trh(gunEkle(BUGUN, 30))}`, m.yakin, th30), ipucu: 'Vadesi bugün ile 30 gün arasında olan açık borç. Tahakkuku henüz girilmemiş yükümlülüklerin tahmini ayrıca yazılır.' })
      + kutu('Yapılandırma Kalan', m.t(m.yap), `${yapPlan} Yapılandırma · ${yapGec} Geciken Taksit`, { kpi: 'yap', kotu: yapGec > 0 })
      + kutu(`Tahakkuk · ${VR.yil}`, tah, `${l.filter(r => r.veri).length.toLocaleString(TR)} Kayıt · Ceza / Faiz ${kisa(topla(l, r => r.ceza))}`, { kpi: 'detay' })
      + kutu(`Ödenen (Banka / Kasa) · ${VR.yil}`, bkT, `${bkL.length.toLocaleString(TR)} Ödeme${bsT ? ' · Başka Şirket ' + mn(bsT) + NB + 'Mn' : ''}`, { ac: () => penOdeme('Ödenen (Banka / Kasa)', String(VR.yil), bkL), ipucu: bsT ? `Bunun ${tlM(bsT)} tutarını başka şirket / cari ödedi` : '' })
      + kutu(`Mahsup Edilen · ${VR.yil}`, mhT, `${mhL.length.toLocaleString(TR)} Mahsup · Ödemelerin ${yuzde(mhT, bkT + mhT)}`, { ac: () => penOdeme('Mahsup Edilen', String(VR.yil), mhL) });
  };

  // ---------- Yönetim Özeti kartları ----------
  const PR_SERI = [{ ad: 'Tahakkuk Etmiş', renk: '#2a78d6' }, { ad: 'Yapılandırma Taksiti', renk: '#eb6834' }, { ad: 'Tahmini', renk: '#86b6ef' }];
  function projCiz(p) {
    cizimEkle('vrCzProj', el => sutunGrafik(el, p.kv.map((k, i) => ({ ad: k.ad, koyu: i === 0, deger: [k.vTah, k.vTaksit, k.vTahmin], oz: `data-ac="${ac(() => penDilim('Nakit Çıkışı · ' + k.uzun, 'Vadeye Göre', k.tah.concat(k.taksit), k.tahmin.concat(k.tahminsiz)))}"`,
      ip: `<b>${k.uzun}</b>` + ipS(PR_SERI[0].renk, 'Tahakkuk Etmiş', tlM(k.vTah)) + ipS(PR_SERI[1].renk, 'Yapılandırma Taksiti', tlM(k.vTaksit)) + ipS(PR_SERI[2].renk, 'Tahmini', tlM(k.vTahmin)) + ipS('var(--vr-yazi)', 'Toplam', tlM(k.v), true) })), PR_SERI, { ad: 'Nakit çıkış projeksiyonu', bos: 'Bu Dönemde Vadesi Gelen Borç Yok', dolu: true }));
  }
  function projKart(p) {
    const top = topla(p.kv, k => k.v), kesin = topla(p.kv, k => k.vTah + k.vTaksit), dgm = `<span class="vr-yil">${[['hafta', '13 Hafta'], ['ay', '12 Ay']].map(g => `<button type="button" data-prg="${g[0]}" class="${g[0] === prG ? 'aktif' : ''}">${g[1]}</button>`).join('')}</span>`;
    return `<div class="vr-kart"><div class="vr-kart-b"><span class="b">Nakit Çıkış Projeksiyonu</span><span class="say" title="Kesin: tahakkuk etmiş borç ve yapılandırma taksitleri · Tahmini: tahakkuku henüz girilmemiş yükümlülükler">${kisa(top)} · Kesin ${kisa(kesin)}</span><span class="sag">${dgm}</span></div>${lejH(PR_SERI)}<div class="vr-cz" id="vrCzProj"></div></div>`;
  }
  function dikkatKart() {
    const m = mdl(), ust = m.gecikmis.slice().sort((a, b) => b.kalan - a.kalan).slice(0, 7).map(r => ({ r, d: 'Gecikmiş' })).concat(m.vadeli.filter(r => gunFark(r.vade) <= 7).sort((a, b) => a.vade.localeCompare(b.vade)).slice(0, 3).map(r => ({ r, d: 'Yaklaşıyor' })));
    const kol = [{ k: 'd', ad: 'Durum', v: x => x.d, h: x => `<span class="vr-rz ${x.d === 'Gecikmiş' ? 'gecikmis' : 'acik'}">${x.d}</span>` }, { k: 's', ad: 'Şirket', v: x => x.r.sirket, s: 'ad' }, { k: 'y', ad: 'Yükümlülük', v: x => x.r.yuk, h: x => esc(x.r.yuk) + alt(esc(x.r.donem)), s: 'kir' },
      { k: 'v', ad: 'Vade', v: x => x.r.vade, h: x => x.r.vade ? trh(x.r.vade) + alt(gunFark(x.r.vade) < 0 ? -gunFark(x.r.vade) + ' Gün Gecikti' : gunFark(x.r.vade) + ' Gün Kaldı') : 'Geçmiş Dönem' }, { k: 'k', ad: 'Kalan', v: x => x.r.kalan, h: x => `<b>${tl(x.r.kalan)}</b>` }];
    return kart('Dikkat Gerektirenler', `${m.gecikmis.length.toLocaleString(TR)} Gecikmiş · ${tlM(m.t(m.gecikmis))}`, tabloHtml(null, kol, ust, null, { rid: x => x.r.rid }), { sag: m.gecikmis.length ? `<a class="vr-dgm" data-ac="${ac(() => penListe('Vadesi Geçmiş Borç', 'Bugün İtibarıyla', m.gecikmis))}">Tümünü Gör</a>` : '' });
  }
  // ŞİRKET × YÜKÜMLÜLÜK DURUMU: seçili rapor ayında her şirketin her yükümlülüğü tek bakışta (hücreye tıklayınca inceleme)
  let dmAy = BU_AY;
  function durumKart() {
    const ayR = VR.ROWS.filter(r => r.ay === dmAy && !r.elle && r.sayilir && uy('sirket', r.sirket) && uy('yuk', r.yuk) && uy('kurum', r.kurum));
    const yukler = YUK.filter(y => ayR.some(r => r.yuk === y.ad && (r.uyg === 'Uygulanır' || r.veri))), sirketler = VR.SIRKET.filter(s => ayR.some(r => r.sirket === s && (r.uyg === 'Uygulanır' || r.veri)));
    const bul = (s, y) => ayR.find(r => r.sirket === s && r.yuk === y);
    const hucre = r => {
      if (!r || r.durum === 'Uygulanmaz') return '<span class="vr-dm bos">—</span>';
      const ac_ = ` data-ac="${ac(() => penDetay(r.rid))}"`, ip = `${r.sirket} · ${r.yuk} · ${r.donem}\n${r.durum}${r.kalan != null ? ' · Kalan ' + tlM(r.kalan) : ''}${r.vade ? ' · Vade ' + trh(r.vade) : ''}`;
      if (r.durum === 'Kapandı' || r.durum === 'Fazla Ödeme') return `<span class="vr-dm ok"${ac_} title="${esc(ip)}"><i class="fas fa-circle-check"></i></span>`;
      if (r.durum === 'Gecikmiş') return `<span class="vr-dm gec"${ac_} title="${esc(ip)}">${kisaSayi(r.kalan)}${alt(-r.gun + ' Gün')}</span>`;
      if (r.durum === 'Kısmi Ödeme') return `<span class="vr-dm kis"${ac_} title="${esc(ip)}">${kisaSayi(r.kalan)}${alt('Kısmi')}</span>`;
      if (r.durum === 'Açık' || r.durum === 'Vade Bekleniyor') return `<span class="vr-dm acik"${ac_} title="${esc(ip)}">${kisaSayi(r.kalan)}${alt(r.gun != null ? r.gun + ' Gün Kaldı' : 'Vade Yok')}</span>`;
      if (r.durum === 'Veri Bekleniyor') return `<span class="vr-dm eksik"${ac_} title="${esc(ip + '\nVadesi geçti, tahakkuk girilmedi')}">Tahakkuk Yok</span>`;
      if (r.durum === 'Vadesi Gelmedi') return `<span class="vr-dm bek"${ac_} title="${esc(ip)}">${r.vade ? r.vade.slice(8, 10) + '.' + r.vade.slice(5, 7) : '—'}</span>`;
      return `<span class="vr-dm bek"${ac_} title="${esc(ip)}">?</span>`;
    };
    const aylar = `<span class="vr-yil">${AY12.map(a => `<button type="button" data-dmay="${a}" class="${a === dmAy ? 'aktif' : ''}" title="${AYLAR[a - 1]}">${AYLAR[a - 1].slice(0, 3)}</button>`).join('')}</span>`;
    const kalanS = s => yuvarla(topla(ayR.filter(r => r.sirket === s), r => Math.max(0, r.kalan || 0))), kalanY = y => yuvarla(topla(ayR.filter(r => r.yuk === y), r => Math.max(0, r.kalan || 0)));
    const t = !yukler.length ? '<div class="vr-bos">Bu Rapor Ayında Yükümlülük Yok</div>' : `<table class="vr-tablo vr-dmt" data-dinamik="kapali" data-ex="Şirket × Yükümlülük Durumu"><thead><tr><th>Şirket</th>${yukler.map(y => `<th>${esc(y.ad.replace(' (İşsizlik Dahil)', '').replace(' (Stopaj)', '').replace(' Vergisi', ''))}</th>`).join('')}<th>Kalan Borç</th></tr></thead><tbody>${sirketler.map(s => `<tr><td class="ad">${esc(s)}</td>${yukler.map(y => `<td>${hucre(bul(s, y.ad))}</td>`).join('')}<td><b>${kalanS(s) ? tl(kalanS(s)) : tire}</b></td></tr>`).join('')}</tbody><tfoot><tr><td>Toplam</td>${yukler.map(y => `<td>${kalanY(y.ad) ? kisaSayi(kalanY(y.ad)) : '—'}</td>`).join('')}<td>${tl(yuvarla(topla(sirketler, kalanS)))}</td></tr></tfoot></table>`;
    return `<div class="vr-kart"><div class="vr-kart-b"><span class="b">Şirket × Yükümlülük Durumu</span><span class="say">Rapor Ayı ${AYLAR[dmAy - 1]} ${VR.yil}</span><span class="sag">${aylar}</span></div><section class="vr-kaydir">${t}</section></div>`;
  }
  // GECİKMİŞ BORÇ YAŞLANDIRMASI
  const YAS = [{ ad: '1 – 30 Gün', renk: '#86b6ef', koyu: true, f: g => g != null && g <= 30 }, { ad: '31 – 60 Gün', renk: '#5598e7', koyu: true, f: g => g > 30 && g <= 60 }, { ad: '61 – 90 Gün', renk: '#2a78d6', f: g => g > 60 && g <= 90 }, { ad: '90 Günden Eski', renk: '#184f95', f: g => g == null || g > 90 }];
  function yasKart() {
    const m = mdl(), dilim = YAS.map(d => Object.assign({ rs: m.gecikmis.filter(r => d.f(gecGun(r))) }, d)), top = m.t(m.gecikmis); dilim.forEach(d => { d.v = m.t(d.rs); });
    const cubuk = top > 0 ? `<div class="vr-yas-cubuk" role="img" aria-label="Gecikmiş borcun yaşlandırması">${dilim.filter(d => d.v > 0).map(d => `<span style="flex:${d.v};background:${d.renk};color:${d.koyu ? '#0b0b0b' : '#fff'}" data-ac="${ac(() => penListe('Gecikmiş · ' + d.ad, 'Bugün İtibarıyla', d.rs))}" title="${d.ad}: ${tlM(d.v)} (${yuzde(d.v, top)})">${d.v / top >= 0.09 ? yuzde(d.v, top) : ''}</span>`).join('')}</div>` : '';
    const sirketler = VR.SIRKET.filter(s => m.gecikmis.some(r => r.sirket === s)), hc = (rs, baslik) => { const v = m.t(rs); return v ? `<a class="vr-git" data-ac="${ac(() => penListe(baslik, 'Bugün İtibarıyla', rs))}">${tlTam(v)}</a>` : tire; };
    const kol = [{ k: 's', ad: 'Şirket', v: s => s, s: 'ad' }].concat(dilim.map((d, i) => ({ k: 'd' + i, ad: d.ad, adHtml: `<i class="vr-yas-i" style="background:${d.renk}"></i>${d.ad}`, v: s => m.t(d.rs.filter(r => r.sirket === s)), h: s => hc(d.rs.filter(r => r.sirket === s), `${s} · ${d.ad}`) })), [{ k: 't', ad: 'Toplam', v: s => m.t(m.gecikmis.filter(r => r.sirket === s)), h: s => `<b>${hc(m.gecikmis.filter(r => r.sirket === s), `${s} · Vadesi Geçmiş`)}</b>` }]);
    const dip = { s: 'Toplam', t: tlTam(top) }; dilim.forEach((d, i) => { dip['d' + i] = tlTam(d.v); });
    return `<div class="vr-kart"><div class="vr-kart-b"><span class="b">Gecikmiş Borç Yaşlandırması</span><span class="say">${m.gecikmis.length.toLocaleString(TR)} Kalem · ${tlM(top)}</span></div>${cubuk}<section class="vr-kaydir">${tabloHtml('yas', kol, sirketler, dip, { ex: 'Gecikmiş Borç Yaşlandırması' })}</section></div>`;
  }
  // ŞİRKET RİSK GÖRÜNÜMÜ
  let TESVIK = null, tesvikIstendi = false;
  const ikEsle = ad => { const k = String(ad || '').toLocaleLowerCase(TR); return VR.SIRKET.find(s => s.toLocaleLowerCase(TR) === k) || VR.SIRKET.find(s => (s + ' Kimya').toLocaleLowerCase(TR) === k) || null; };
  function riskSatir() {
    const m = mdl(), tesvik = {}; ((TESVIK && TESVIK.satirlar) || []).forEach(x => { if (x.hesap === 'Evet' && x.secili && x.tutar > 0) { const s = ikEsle(x.sirket); if (s) tesvik[s] = (tesvik[s] || 0) + x.tutar; } });
    const rows = VR.SIRKET.filter(s => uy('sirket', s)).map(s => {
      const a = m.acik.filter(r => r.sirket === s), g = m.gecikmis.filter(r => r.sirket === s), planlar = VR.V.yapilandirmalar.filter(p => p.sirket === s && VR.YAP.some(r => r.k.yapId === p.id && r.kalan > 0)), ihl = planlar.map(p => VR.ihlal(p)).sort((x, y) => y.sira - x.sira)[0] || null;
      const gib = m.t(g.filter(r => r.kurum !== 'SGK')), sgk = m.t(g.filter(r => r.kurum === 'SGK')), enEski = g.length ? Math.max(0, ...g.map(r => gecGun(r) == null ? 9999 : gecGun(r))) : 0, tv = yuvarla(tesvik[s] || 0);
      const duzey = (ihl && ihl.durum === 'İhlal') || enEski > 60 || (sgk > 0 && tv > 0) ? 2 : g.length ? 1 : 0;
      return { s, a, g, borc: m.t(a), gec: m.t(g), enEski, ihl, gib, sgk, tv, duzey, yapKalan: m.t(a.filter(r => r.tip === 'yap')) };
    }).filter(x => x.a.length || x.tv > 0);
    return rows.sort((a, b) => b.duzey - a.duzey || b.gec - a.gec);
  }
  function riskKart() {
    const m = mdl(), rows = riskSatir();
    const engel = (v, kurum, x) => v > 0 ? `<a class="vr-git" data-ac="${ac(() => penListe(`${x.s} · ${kurum} · Vadesi Geçmiş`, 'Borcu Yoktur Yazısına Engel', x.g.filter(r => (r.kurum === 'SGK') === (kurum === 'SGK'))))}"><span class="vr-rz gecikmis">Engel Var</span></a>` + alt(kisa(v)) : '<span class="vr-rz kapandi">Engel Yok</span>';
    const kol = [{ k: 's', ad: 'Şirket', v: x => x.s, s: 'ad' }, { k: 'duzey', ad: 'Risk', v: x => -x.duzey, h: x => `<span class="vr-rz ${['kapandi', 'acik', 'gecikmis'][x.duzey]}" title="Yüksek: tecil ihlali, 60 günden eski gecikme ya da SGK borcu varken teşvik · Orta: vadesi geçmiş borç · Düşük: gecikme yok">${['Düşük', 'Orta', 'Yüksek'][x.duzey]}</span>` },
      { k: 'borc', ad: 'Toplam Kamu Borcu', v: x => x.borc, h: x => x.borc ? `<a class="vr-git" data-ac="${ac(() => penListe(`${x.s} · Toplam Kamu Borcu`, 'Bugün İtibarıyla', x.a))}">${tl(x.borc)}</a>` : tire },
      { k: 'gec', ad: 'Vadesi Geçmiş', v: x => x.gec, h: x => x.gec ? `<a class="vr-git" data-ac="${ac(() => penListe(`${x.s} · Vadesi Geçmiş`, 'Bugün İtibarıyla', x.g))}"><span class="eksi">${n2(x.gec)}${NB}₺</span></a>` : tire },
      { k: 'eski', ad: 'En Eski Gecikme', v: x => x.enEski, h: x => !x.g.length ? tire : x.enEski >= 9999 ? 'Geçmiş Dönem' : `${x.enEski.toLocaleString(TR)}${NB}Gün` },
      { k: 'tecil', ad: 'Yapılandırma', v: x => x.ihl ? -x.ihl.sira : 1, h: x => x.ihl ? x.ihl.html.replace(/<small[\s\S]*$/, '') + alt('Bozulursa ' + kisa(x.yapKalan)) : tire },
      { k: 'gib', ad: 'Vergi Borcu Yoktur Yazısı', v: x => x.gib, h: x => engel(x.gib, 'GİB', x) }, { k: 'sgk', ad: 'SGK Borcu Yoktur Yazısı', v: x => x.sgk, h: x => engel(x.sgk, 'SGK', x) },
      { k: 'tv', ad: 'Yararlanılan SGK Teşviki', v: x => x.tv, h: x => !x.tv ? tire : `${tl(x.tv)}${alt(x.sgk > 0 ? '<span class="eksi">SGK Borcu Var · Risk Altında</span>' : 'Aylık')}` }];
    const dip = { s: 'Toplam', borc: tl(yuvarla(topla(rows, x => x.borc))), gec: tl(yuvarla(topla(rows, x => x.gec))), tv: tl(yuvarla(topla(rows, x => x.tv))) };
    return kart('Şirket Risk Görünümü', `${rows.filter(x => x.duzey === 2).length} Yüksek · ${rows.filter(x => x.duzey === 1).length} Orta · Vadesi Geçmiş Borca Ve Girilen Ödemelere Göre`, tabloHtml('risk', kol, rows.sort((a, b) => b.duzey - a.duzey || b.gec - a.gec), dip, { ex: 'Şirket Risk Görünümü' }));
  }

  // ---------- Yönetim Özeti ----------
  //   GENEL BAKIŞ = TEK EKRAN (1 Ara 2026, kullanıcı: "yatay veya dikey kaydırma gerektirmeden tüm temel göstergeler tek ekranda; ayrıntıya göstergeye tıklayarak erişilsin"):
  //     gösterge şeridi + beş kart — nakit çıkış projeksiyonu · şirket × yükümlülük durumu · dikkat gerektirenler · yılın tahakkuk ve ödemeleri · gecikmiş borç ve risk.
  //     Kart ızgarasının yüksekliği pencereye göre ayarlanır (tekBoyut); listeler ilk beş satırı gösterir, "Tümü" ve her rakam ayrıntı penceresini açar.
  //   AYRINTILI TABLOLAR (başlıktaki düğme) = tam tablolar: şirket risk görünümü, yaşlandırma, dikkat listesi, aylık ödemeler grafiği, ödemelerin dağılımı, şirket özeti, aylık tablolar (kaydırılabilir).
  /** ızgara pencerenin altına kadar uzar (kullanıcı: "altta çok boş alan var; ekran alanı maksimum verimlilikle kullanılsın"): yükseklik = pencere − ızgaranın belgedeki konumu − üst kapların alt boşlukları */
  function tekBoyut() {
    const el = $('#vrTek'); if (!el || window.innerWidth <= 1300) return 0; let ust = 0, altB = 0; for (let e = el; e; e = e.offsetParent) ust += e.offsetTop;
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const cs = getComputedStyle(e); altB += (parseFloat(cs.marginBottom) || 0) + (e === el ? 0 : (parseFloat(cs.paddingBottom) || 0) + (parseFloat(cs.borderBottomWidth) || 0)); }
    const h = Math.max(420, Math.floor(window.innerHeight - ust - altB - 2)); el.style.height = h + 'px'; return h;
  }
  window.addEventListener('resize', () => { if (VR.aktif === 'ozet' && $('#vrTek')) { clearTimeout(tekBoyut.z); tekBoyut.z = setTimeout(() => VR.ciz(), 120); } });
  const kisaYuk = r => r.tip === 'yap' ? `Yapılandırma Taksiti ${r.k.taksitNo || ''}` : r.tip === 'gecmis' ? `${r.yuk} · Geçmiş Dönem` : r.yuk;
  function dikkatKisa(n) {
    const m = mdl(), ust = m.gecikmis.slice().sort((a, b) => b.kalan - a.kalan).slice(0, n).map(r => ({ r, d: 'Gecikmiş' })); m.vadeli.filter(r => gunFark(r.vade) <= 7).sort((a, b) => a.vade.localeCompare(b.vade)).slice(0, Math.max(0, n - ust.length)).forEach(r => ust.push({ r, d: 'Yaklaşıyor' }));
    const kol = [{ k: 's', ad: 'Şirket', v: x => x.r.sirket, h: x => `<i class="vr-nokta${x.d === 'Gecikmiş' ? '' : ' yak'}" title="${x.d}"></i>${esc(x.r.sirket)}`, s: 'ad' }, { k: 'y', ad: 'Yükümlülük', v: x => x.r.yuk, h: x => `<span title="${esc(x.r.yuk + ' · ' + x.r.donem)}">${esc(kisaYuk(x.r))}</span>`, s: 'elips' },
      { k: 'v', ad: 'Gecikme', v: x => x.r.vade || '', h: x => !x.r.vade ? 'Geçmiş' : gunFark(x.r.vade) < 0 ? `${(-gunFark(x.r.vade)).toLocaleString(TR)}${NB}Gün` : `${gunFark(x.r.vade)}${NB}Gün Kaldı` }, { k: 'k', ad: 'Kalan', v: x => x.r.kalan, h: x => `<b>${tl(x.r.kalan)}</b>` }];
    return kart('Dikkat Gerektirenler', `${m.gecikmis.length.toLocaleString(TR)} Gecikmiş · ${kisa(m.t(m.gecikmis))}`, tabloHtml(null, kol, ust, null, { rid: x => x.r.rid }), { sag: m.gecikmis.length ? `<a class="vr-dgm" data-ac="${ac(() => penListe('Vadesi Geçmiş Borç', 'Bugün İtibarıyla', m.gecikmis))}">Tümü</a>` : '' });
  }
  function durumKisa() {
    const ayR = VR.ROWS.filter(r => r.ay === dmAy && !r.elle && r.sayilir && uy('sirket', r.sirket) && uy('yuk', r.yuk) && uy('kurum', r.kurum));
    const yukler = YUK.filter(y => ayR.some(r => r.yuk === y.ad && (r.uyg === 'Uygulanır' || r.veri))), sirketler = VR.SIRKET.filter(s => ayR.some(r => r.sirket === s && (r.uyg === 'Uygulanır' || r.veri))), bul = (s, y) => ayR.find(r => r.sirket === s && r.yuk === y);
    const kisaAd = a => a.replace(' (İşsizlik Dahil)', '').replace(' (Stopaj)', '').replace('Geçici Kurumlar Vergisi', 'Geçici').replace('Kurumlar Vergisi', 'Kurumlar').replace('Motorlu Taşıtlar Vergisi', 'MTV').replace('Geri Kazanım Katılım Payı (GEKAP)', 'GEKAP').replace(' Vergisi', '');
    const hucre = r => {
      if (!r || r.durum === 'Uygulanmaz') return '<span class="vr-dm bos">—</span>';
      const ac_ = ` data-ac="${ac(() => penDetay(r.rid))}"`, ip = esc(`${r.sirket} · ${r.yuk} · ${r.donem}\n${r.durum}${r.kalan != null ? ' · Kalan ' + tlM(r.kalan) : ''}${r.vade ? ' · Vade ' + trh(r.vade) : ''}${r.gun != null ? ' · ' + (r.gun < 0 ? -r.gun + ' gün gecikti' : r.gun + ' gün kaldı') : ''}`);
      if (r.durum === 'Kapandı' || r.durum === 'Fazla Ödeme') return `<span class="vr-dm ok"${ac_} title="${ip}"><i class="fas fa-circle-check"></i></span>`;
      if (r.durum === 'Gecikmiş') return `<span class="vr-dm gec"${ac_} title="${ip}">${kisaSayi(r.kalan)}</span>`;
      if (r.durum === 'Kısmi Ödeme') return `<span class="vr-dm kis"${ac_} title="${ip}">${kisaSayi(r.kalan)}</span>`;
      if (r.durum === 'Açık' || r.durum === 'Vade Bekleniyor') return `<span class="vr-dm acik"${ac_} title="${ip}">${kisaSayi(r.kalan)}</span>`;
      if (r.durum === 'Veri Bekleniyor') return `<span class="vr-dm eksik"${ac_} title="${ip}\nVadesi geçti, tahakkuk girilmedi"><i class="fas fa-triangle-exclamation"></i></span>`;
      return `<span class="vr-dm bek"${ac_} title="${ip}">${r.durum === 'Vadesi Gelmedi' && r.vade ? r.vade.slice(8, 10) + '.' + r.vade.slice(5, 7) : '?'}</span>`;
    };
    const kalanS = s => yuvarla(topla(ayR.filter(r => r.sirket === s), r => Math.max(0, r.kalan || 0))), kalanY = y => yuvarla(topla(ayR.filter(r => r.yuk === y), r => Math.max(0, r.kalan || 0))), topK = yuvarla(topla(sirketler, kalanS));
    const sec = `<span class="vr-ay-sec"><button type="button" data-dmadim="-1" title="Önceki rapor ayı"${dmAy <= 1 ? ' disabled' : ''}>‹</button><b>${AYLAR[dmAy - 1]} ${VR.yil}</b><button type="button" data-dmadim="1" title="Sonraki rapor ayı"${dmAy >= 12 ? ' disabled' : ''}>›</button></span>`;
    const t = !yukler.length ? '<div class="vr-bos">Bu Rapor Ayında Yükümlülük Yok</div>' : `<table class="vr-tablo vr-dmt" data-dinamik="kapali" data-ex="Şirket × Yükümlülük Durumu"><thead><tr><th>Şirket</th>${yukler.map(y => `<th title="${esc(y.ad)}">${esc(kisaAd(y.ad))}</th>`).join('')}<th>Kalan</th></tr></thead><tbody>${sirketler.map(s => `<tr><td class="ad">${esc(s)}</td>${yukler.map(y => `<td>${hucre(bul(s, y.ad))}</td>`).join('')}<td>${kalanS(s) ? `<b title="${tlM(kalanS(s))}">${kisaSayi(kalanS(s))}</b>` : tire}</td></tr>`).join('')}</tbody><tfoot><tr><td>Toplam</td>${yukler.map(y => `<td>${kalanY(y.ad) ? kisaSayi(kalanY(y.ad)) : '—'}</td>`).join('')}<td title="${tlM(topK)}">${topK ? kisaSayi(topK) : '—'}</td></tr></tfoot></table>`;
    return `<div class="vr-kart"><div class="vr-kart-b"><span class="b">Şirket × Yükümlülük Durumu</span><span class="say">Kalan Borç · ₺</span><span class="sag">${sec}</span></div><section class="vr-kaydir">${t}</section></div>`;
  }
  const YIL_SERI = [{ ad: 'Tahakkuk', renk: '#2a78d6' }, { ad: 'Ödenen (Mahsup Dahil)', renk: '#1baf7a' }];
  function yilKart() {
    const l = sayilan(), od = odemeler(), t = topla(l, r => (r.tah || 0) + (r.ceza || 0)), o = topla(od, x => x.o.tutar);
    return `<div class="vr-kart"><div class="vr-kart-b"><span class="b">Tahakkuk Ve Ödenen · ${VR.yil}</span><span class="say">Tahakkuk ${kisa(t)} · Ödenen ${kisa(o)} · ${yuzde(o, t)}</span></div>${lejH(YIL_SERI)}<div class="vr-cz" id="vrCzYil"></div></div>`;
  }
  function yilCiz() {
    const l = sayilan(), od = odemeler(), buAy = VR.yil === BU_YIL ? BU_AY : 0;
    const dl = AY12.map(a => { const t = yuvarla(topla(l.filter(r => r.ay === a), r => (r.tah || 0) + (r.ceza || 0))), o = yuvarla(topla(od.filter(x => x.ay === a), x => x.o.tutar)); return { ad: AYLAR[a - 1].slice(0, 3), koyu: a === buAy, deger: [t, o], oz: o > 0 ? `data-pay="${a}"` : '', ip: `<b>${AYLAR[a - 1]} ${VR.yil}</b>` + ipS(YIL_SERI[0].renk, 'Tahakkuk (Rapor Ayı)', tlM(t)) + ipS(YIL_SERI[1].renk, 'Ödenen (Ödeme Tarihi)', tlM(o)) }; });
    cizimEkle('vrCzYil', el => sutunGrafik(el, dl, YIL_SERI, { grup: true, dolu: true, ad: 'Aylık tahakkuk ve ödenen', bos: 'Bu Yıl Kayıt Yok' }));
  }
  function penRisk() { VR.acik = null; penAc('Gecikmiş Borç Ve Risk', 'Bugün İtibarıyla · Vadesi Geçmiş Borca Ve Girilen Ödemelere Göre', riskKart() + yasKart()); }
  function riskKisa(adet) {
    const m = mdl(), rows = riskSatir(), top = m.t(m.gecikmis), dilim = YAS.map(d => { const rs = m.gecikmis.filter(r => d.f(gecGun(r))); return Object.assign({ rs, v: m.t(rs) }, d); });
    const cubuk = top > 0 ? `<div class="vr-yas-cubuk" role="img" aria-label="Gecikmiş borcun yaşlandırması">${dilim.filter(d => d.v > 0).map(d => `<span style="flex:${d.v};background:${d.renk};color:${d.koyu ? '#0b0b0b' : '#fff'}" data-ac="${ac(() => penListe('Gecikmiş · ' + d.ad, 'Bugün İtibarıyla', d.rs))}" title="${d.ad}: ${tlM(d.v)} (${yuzde(d.v, top)})">${d.v / top >= 0.12 ? yuzde(d.v, top) : ''}</span>`).join('')}</div><div class="vr-yas-lej">${dilim.map(d => `<span><i class="vr-yas-i" style="background:${d.renk}"></i>${d.ad} <b>${kisaSayi(d.v)}</b></span>`).join('')}</div>` : '';
    const kol = [{ k: 's', ad: 'Şirket', v: x => x.s, s: 'ad' }, { k: 'duzey', ad: 'Risk', v: x => -x.duzey, h: x => `<span class="vr-rz ${['kapandi', 'acik', 'gecikmis'][x.duzey]}">${['Düşük', 'Orta', 'Yüksek'][x.duzey]}</span>` },
      { k: 'gec', ad: 'Vadesi Geçmiş', v: x => x.gec, h: x => x.gec ? `<a class="vr-git" data-ac="${ac(() => penListe(`${x.s} · Vadesi Geçmiş`, 'Bugün İtibarıyla', x.g))}"><span class="eksi">${n2(x.gec)}${NB}₺</span></a>` : tire }, { k: 'eski', ad: 'En Eski', v: x => x.enEski, h: x => !x.g.length ? tire : x.enEski >= 9999 ? 'Geçmiş' : `${x.enEski.toLocaleString(TR)}${NB}Gün` }];
    return `<div class="vr-kart"><div class="vr-kart-b"><span class="b">Gecikmiş Borç Ve Risk</span><span class="say">${rows.filter(x => x.duzey === 2).length} Yüksek · ${rows.filter(x => x.duzey === 1).length} Orta</span><span class="sag"><a class="vr-dgm" data-ac="${ac(penRisk)}">Tümü</a></span></div>${cubuk}<section class="vr-kaydir">${tabloHtml(null, kol, rows.slice().sort((a, b) => b.gec - a.gec).slice(0, adet || 5), null)}</section></div>`;
  }
  VR.sekmeler.ozet = () => {
    const p = $('#vrP-ozet');
    if (!tesvikIstendi) { tesvikIstendi = true; fetch('/VergiRaporu/Tesvik').then(r => r.json()).then(j => { TESVIK = j; if (VR.aktif === 'ozet') VR.ciz(); }).catch(() => { TESVIK = { satirlar: [] }; }); }
    if (VR.altSecili('ozet') === 'ayrinti') {
      VR.cizOzet(); const eskiKpi = p.querySelector(':scope > .vr-oz-kpi'), satir = p.querySelectorAll(':scope > .vr-oz-iki'); if (eskiKpi) eskiKpi.remove();
      if (satir.length >= 2) { const eskiDikkat = satir[0].children[1], dagilim = satir[1].children[1]; if (eskiDikkat) eskiDikkat.remove(); if (dagilim) satir[0].appendChild(dagilim); satir[1].classList.remove('vr-oz-iki'); satir[1].classList.add('vr-oz-tek'); odemeGrafik(satir[0].children[0]); }
      p.insertAdjacentHTML('afterbegin', `${riskKart()}<div class="vr-oz-iki">${yasKart()}${dikkatKart()}</div>`);
      return;
    }
    const pr = projeksiyon(prG);
    // ızgara <section>: kabuğun ".main-content div:has(table) → height:auto !important" kuralı tablo içeren div'in yüksekliğini eziyor
    p.innerHTML = '<section class="vr-tek" id="vrTek"></section>'; const H = tekBoyut() || 560, kartH = (H - 10) / 2, sik = H < 500, sh = sik ? 25 : 30; $('#vrTek').classList.toggle('sik', sik);   // önce ızgara boyutlanır, listelerin satır sayısı kart yüksekliğine göre belirlenir (boş alan kalmasın)
    $('#vrTek').innerHTML = `${projKart(pr)}${durumKisa()}${dikkatKisa(Math.max(3, Math.floor((kartH - 70) / sh)))}${yilKart()}${riskKisa(Math.max(2, Math.floor((kartH - 132) / sh)))}`;
    projCiz(pr); yilCiz();
  };
  /** eski grafik kartı (viewBox ile ölçeklenen çizim) → ekran pikseliyle birebir sütun grafiği; iki görünüm: vergi türüne göre aylık ödemeler · tahakkuk ↔ ödenen */
  function odemeGrafik(kartEl) {
    const g = kartEl && kartEl.querySelector('.vr-grafik'); if (!g) return; const mod = (kartEl.querySelector('[data-ozg].aktif') || { dataset: { ozg: 'odeme' } }).dataset.ozg, odTum = odemeler(), l = sayilan(), buAy = VR.yil === BU_YIL ? BU_AY : 0;
    if (mod === 'odeme') {
      const seriX = x => seriAd(x.r.tip === 'yap' ? 'Diğer' : x.r.yuk), adlar = SERI_AD.filter(a => odTum.some(x => seriX(x) === a)), seriler = adlar.map(a => ({ ad: a, renk: seriRenk(a) }));
      const dl = AY12.map(a => { const ay = odTum.filter(x => x.ay === a), deger = adlar.map(ad => yuvarla(topla(ay.filter(x => seriX(x) === ad), x => x.o.tutar))), top = deger.reduce((x, y) => x + y, 0);
        return { ad: AYLAR[a - 1].slice(0, 3), koyu: a === buAy, deger, oz: top > 0 ? `data-pay="${a}"` : '', ip: `<b>${AYLAR[a - 1]} ${VR.yil}</b>` + adlar.map((ad, j) => deger[j] > 0 ? ipS(seriler[j].renk, esc(ad), tlM(deger[j])) : '').join('') + ipS('var(--vr-yazi)', 'Toplam', tlM(top), true) }; });
      const enB = dl.reduce((m, d, i) => d.deger.reduce((x, y) => x + y, 0) > dl[m].deger.reduce((x, y) => x + y, 0) ? i : m, 0);
      g.innerHTML = `<div class="vr-cz" id="vrCzOdeme"></div><div class="vr-lejant">${seriler.map(s => `<span><i style="background:${s.renk}"></i>${esc(s.ad)}</span>`).join('')}</div>`;
      cizimEkle('vrCzOdeme', el => sutunGrafik(el, dl, seriler, { ad: 'Aylık vergi ödemeleri', etiket: [...new Set([enB, buAy ? buAy - 1 : enB])], bos: 'Bu Yıl Ödeme Yok' }));
    } else {
      const seriler = [{ ad: 'Tahakkuk + Ceza / Faiz', renk: '#2a78d6' }, { ad: 'Ödenen (Mahsup Dahil)', renk: '#1baf7a' }];
      const dl = AY12.map(a => { const t = yuvarla(topla(l.filter(r => r.ay === a), r => (r.tah || 0) + (r.ceza || 0))), o = yuvarla(topla(odTum.filter(x => x.ay === a), x => x.o.tutar)); return { ad: AYLAR[a - 1].slice(0, 3), koyu: a === buAy, deger: [t, o], ip: `<b>${AYLAR[a - 1]} ${VR.yil}</b>` + ipS(seriler[0].renk, 'Tahakkuk', tlM(t)) + ipS(seriler[1].renk, 'Ödenen', tlM(o)) }; });
      g.innerHTML = `<div class="vr-cz" id="vrCzOdeme"></div><div class="vr-lejant">${seriler.map(s => `<span><i style="background:${s.renk}"></i>${esc(s.ad)}</span>`).join('')}</div>`;
      cizimEkle('vrCzOdeme', el => sutunGrafik(el, dl, seriler, { grup: true, ad: 'Aylık tahakkuk ve ödenen', bos: 'Bu Yıl Kayıt Yok' }));
    }
  }

  // ---------- Vade Takvimi: nakit çıkış projeksiyonu tablosu (şirket / yükümlülük × hafta / ay) ----------
  function projTablo() {
    const p = projeksiyon(prG), m = mdl(), anahtar = prSatir === 'sirket' ? (x => x.sirket) : (x => x.tip === 'yap' ? 'Yapılandırma Taksiti' : x.tip === 'gecmis' ? 'Geçmiş Dönem Borcu' : x.yuk);
    const adlar = [...new Set(m.gecikmis.map(anahtar).concat(p.kv.flatMap(k => k.tah.concat(k.taksit).map(anahtar).concat(k.tahmin.map(x => prSatir === 'sirket' ? x.sirket : x.yuk)))))];
    const sira = a => prSatir === 'sirket' ? VR.SIRKET.indexOf(a) : (VR.YUKM[a] ? VR.YUKM[a].sira : 99); adlar.sort((a, b) => sira(a) - sira(b) || a.localeCompare(b, TR));
    const hucre = (kesin, tahmin, baslik, altM) => { const v = topla(kesin, r => r.kalan) + topla(tahmin, x => x.tutar); return Math.abs(v) < 0.5 ? tire : `<a class="vr-git${tahmin.length ? ' tahmin' : ''}" data-ac="${ac(() => penDilim(baslik, altM, kesin, tahmin))}" title="${tahmin.length ? 'Tahmin içerir · ' : ''}Tıklayınca ayrıntı">${tahmin.length ? '≈' + NB : ''}${Math.round(v).toLocaleString(TR)}${NB}₺</a>`; };
    const thA = x => (prSatir === 'sirket' ? x.sirket : x.yuk);
    const govde = adlar.map(a => { const g = m.gecikmis.filter(r => anahtar(r) === a), tumK = [], tumT = [];
      const hs = p.kv.map(k => { const ks = k.tah.concat(k.taksit).filter(r => anahtar(r) === a), ts = k.tahmin.filter(x => thA(x) === a); tumK.push(...ks); tumT.push(...ts); return `<td>${hucre(ks, ts, `${a} · ${k.uzun}`, 'Vadeye Göre')}</td>`; }).join('');
      return `<tr><td class="ad">${esc(a)}</td><td>${g.length ? `<a class="vr-git" data-ac="${ac(() => penListe(`${a} · Vadesi Geçmiş`, 'Bugün İtibarıyla', g))}"><span class="eksi">${Math.round(m.t(g)).toLocaleString(TR)}${NB}₺</span></a>` : tire}</td>${hs}<td><b>${hucre(tumK, tumT, `${a} · ${prG === 'hafta' ? '13 Hafta' : '12 Ay'}`, 'Vadeye Göre')}</b></td></tr>`; }).join('');
    const dip = `<tr><td>Toplam</td><td>${tlTam(m.t(m.gecikmis))}</td>${p.kv.map(k => `<td>${tlTam(k.v)}</td>`).join('')}<td>${tlTam(topla(p.kv, k => k.v))}</td></tr><tr class="vr-ara"><td>Tahmini Kısım</td><td>—</td>${p.kv.map(k => `<td>${tlTam(k.vTahmin)}</td>`).join('')}<td>${tlTam(topla(p.kv, k => k.vTahmin))}</td></tr>`;
    const dgm = `<span class="vr-yil">${[['sirket', 'Şirket'], ['yuk', 'Yükümlülük']].map(g => `<button type="button" data-prs="${g[0]}" class="${g[0] === prSatir ? 'aktif' : ''}">${g[1]}</button>`).join('')}</span><span class="vr-yil">${[['hafta', '13 Hafta'], ['ay', '12 Ay']].map(g => `<button type="button" data-prg="${g[0]}" class="${g[0] === prG ? 'aktif' : ''}">${g[1]}</button>`).join('')}</span>`
      + (VR.yetki('gir') ? '<button type="button" class="vr-dgm" data-is="nakit-oneri" title="Açık gerçek borçları (tahakkuk + taksit) Nakit Akış Planlama › Planlı Ödemeler\'e önerir; orada onaylanınca rapora geçer. Örnek kayıt önerilmez."><i class="fas fa-paper-plane"></i>Açık Borçları Nakit Akışa Öner</button>' + tahminDgm(p) : '');
    const yok = p.th.filter(x => x.tutar == null).length;
    return kart('Nakit Çıkış Projeksiyonu', `Vadeye Göre · ≈ Tahmin İçerir${yok ? ` · ${yok} Yükümlülük Tahmin Edilemedi (Geçmiş Tahakkuk Yok)` : ''}`, `<table class="vr-tablo vr-proj" data-dinamik="kapali" data-ex="Nakit Çıkış Projeksiyonu"><thead><tr><th>${prSatir === 'sirket' ? 'Şirket' : 'Yükümlülük'}</th><th>Gecikmiş</th>${p.kv.map((k, i) => `<th class="${i === 0 ? 'buay' : ''}" title="${esc(k.uzun)}">${esc(k.ad)}</th>`).join('')}<th>Toplam</th></tr></thead><tbody>${govde || `<tr><td colspan="${p.kv.length + 3}" class="vr-bos">Vadesi gelen borç yok.</td></tr>`}</tbody><tfoot>${dip}</tfoot></table>`, { sag: dgm });
  }
  VR.sekmeler.takvim = () => {
    VR.cizTakvim(); const p = $('#vrP-takvim'), ic = p.firstElementChild || p; ic.insertAdjacentHTML('afterbegin', projTablo());
    VR.altSekme(p, 'takvim', [{ k: 'proj', ad: 'Nakit Çıkış Projeksiyonu', bas: ['Nakit Çıkış Projeksiyonu'] }, { k: 'yakin', ad: '30 Gün İçinde Vadesi Gelenler', bas: ['30 Gün'] }, { k: 'takvim', ad: 'Vade Takvimi', bas: ['Vade Takvimi', 'Genel Esaslar'] }]);
  };
  // TAHMİNİ yükümlülükler Nakit Akış'a ayrı satır türüyle gider ("Vergi / SGK Tahmini"); tahakkuk girilince sunucu tahmini kaldırır, kesin satır geçer
  let sonTahmin = [];
  const tahminDgm = p => { const l = p.th.filter(x => x.tutar != null), gon = (Y().nakitTahminler || []).length; sonTahmin = l; return (l.length ? `<button type="button" class="vr-dgm" data-is="nakit-tahmin" data-aktar="1" title="Tahakkuku henüz girilmemiş ${l.length} yükümlülüğün tahmini tutarını Nakit Akış Planlama'ya 'Vergi / SGK Tahmini' türüyle gönderir; tahakkuk girilince kesin satırla değişir"><i class="fas fa-wand-magic-sparkles"></i>Tahminleri Nakit Akışa Gönder</button>` : '') + (gon ? `<button type="button" class="vr-dgm" data-is="nakit-tahmin" data-aktar="0" title="Nakit Akış'ta ${gon} tahmini satır var"><i class="fas fa-rotate-left"></i>Tahminleri Geri Al · ${gon}</button>` : ''); };
  VR.islemler['nakit-tahmin'] = async el => {
    if (el.dataset.aktar !== '1') { if (window.confirm('Nakit Akış\'a gönderilmiş tahmini satırlar geri alınsın mı? Ödenmemiş satırlar kaldırılır.')) await VR.gonder('NakitTahminAktar', { satirlar: [], aktar: false }); return; }
    const l = sonTahmin; if (!l.length) return; if (!window.confirm(` tahmini yükümlülük (toplam ${tlM(topla(l, x => x.tutar))}) Nakit Akış Planlama'ya "Vergi / SGK Tahmini" olarak gönderilsin mi?\nTahakkuk girildiğinde tahmini satır kaldırılır, kesin satır geçer.`)) return;
    await VR.gonder('NakitTahminAktar', { aktar: true, satirlar: l.map(x => ({ sirket: x.sirket, yukumluluk: x.yuk, kurum: x.kurum, donem: x.donem, yil: x.yil, ay: x.ay, vade: x.vade, tutar: x.tutar, dayanak: x.dayanak })) });
  };
  VR.islemler['nakit-oneri'] = async () => { if (window.confirm('Açık gerçek borçlar (aylık tahakkuklar ve yapılandırma taksitleri) Nakit Akış Planlama › Planlı Ödemeler\'e önerilsin mi?\nSatırlar orada onaylanınca rapora geçer; örnek kayıtlar önerilmez.')) await VR.gonder('NakitOneri', {}); };

  // ---------- alt sekmeler: uzun sayfalar kart gruplarına bölünür (seçili olmayan grubun kartları sayfadan çıkarılır; her çizimde yeniden kurulur) ----------
  const altDurum = {};
  VR.altSekme = (panel, anahtar, gruplar) => {
    const secili = gruplar.some(g => g.k === altDurum[anahtar]) ? altDurum[anahtar] : gruplar[0].k;
    [...panel.querySelectorAll('.vr-kart')].forEach(k => { const b = ((k.querySelector('.vr-kart-b .b') || {}).textContent || '').trim(), g = gruplar.find(x => x.bas.some(s => b.startsWith(s))) || gruplar[gruplar.length - 1]; if (g.k !== secili) k.remove(); });
    [...panel.querySelectorAll('.vr-oz-iki, .vr-izgara, .vr-pano')].forEach(w => { if (!w.querySelector('.vr-kart')) w.remove(); });
    const eski = panel.querySelector(':scope > .vr-alt-sekme[data-altk]'); if (eski) eski.remove();
    panel.insertAdjacentHTML('afterbegin', `<div class="vr-sekme vr-alt-sekme" data-altk="${anahtar}">${gruplar.map(g => `<button type="button" data-alt="${anahtar}:${g.k}" class="${g.k === secili ? 'aktif' : ''}">${esc(g.ad)}</button>`).join('')}</div>`);
    return secili;
  };
  VR.altSec = (anahtar, k) => { altDurum[anahtar] = k; };
  VR.altSecili = anahtar => altDurum[anahtar];

  // ---------- yetki (Ayarlar › Yetkiler): sunucu her işlemde denetler; ekran yalnız yapılamayacak düğmeleri gizler ----------
  VR.yetki = eylem => { const rol = Y().rol || 'Yönetici'; return rol === 'Yönetici' || (eylem === 'gir' && (rol === 'Giriş' || rol === 'Giriş ve Onay')) || (eylem === 'onay' && (rol === 'Onay' || rol === 'Giriş ve Onay')); };
  VR.kilitli = (yil, ay) => (Y().kilitler || []).find(k => k.yil === yil && k.ay === ay) || null;

  // ---------- gecikme zammı: oran tarihçesi (Ayarlar); tarihçe yoksa tek oran ----------
  const oranListe = () => { const l = (Y().oranlar || []).slice().sort((a, b) => a.baslangic.localeCompare(b.baslangic)); return l.length ? l : (VR.EK.gecikmeOrani == null ? [] : [{ baslangic: '0000-01-01', oran: VR.EK.gecikmeOrani }]); };
  /** vadeden sonraki "gun" gün için gecikme maliyeti: her gün o günün aylık oranı ÷ 30 (ilk tanımlı orandan önceki günler ilk oranla). Oran tanımlı değilse null. */
  VR.zamHesap = (r, gun) => {
    const l = oranListe(); if (!l.length || !r.vade) return null; if (gun <= 0) return 0; let top = 0, i = 0, gunTarih = gunEkle(r.vade, 1); const son = gunEkle(r.vade, gun);
    while (gunTarih <= son) { while (i + 1 < l.length && l[i + 1].baslangic <= gunTarih) i++; const bit = i + 1 < l.length ? gunEkle(l[i + 1].baslangic, -1) : son, dilimSon = bit < son ? bit : son, n = Math.round((new Date(dilimSon + 'T00:00:00') - new Date(gunTarih + 'T00:00:00')) / 86400000) + 1; top += r.kalan * l[i].oran / 100 * n / 30; gunTarih = gunEkle(dilimSon, 1); }
    return yuvarla(top);
  };
  VR.oranMetin = () => { const l = (Y().oranlar || []); return l.length ? `Oran Tarihçesi · ${l.length} Dönem` : VR.EK.gecikmeOrani != null ? `Aylık % ${String(VR.EK.gecikmeOrani).replace('.', ',')}` : ''; };

  // ---------- VERİ KALİTESİ ----------
  function kalite() {
    const s = [], gercek = VR.VT.kayitlar.filter(k => !k.ornek), kr = id => VR.KR.get(id), ekle = (duzey, baslik, sayi, ayrinti, acFn) => { if (sayi > 0) s.push({ duzey, baslik, sayi, ayrinti, acFn }); };
    // 1) KDV hesaplamasında eksi 190 / olağan dışı 191
    const kdv = VR.V.kayitlar.filter(k => k.tip === 'cari' && /^KDV 1/.test(k.yukumluluk) && k.hesap && k.hesap.kalemler);
    const eksi190 = kdv.filter(k => k.hesap.kalemler.some(x => /^190/.test(x.hesap || x.ad) && x.tutar < 0)), buyuk191 = kdv.filter(k => { const h = k.hesap.kalemler, a = topla(h.filter(x => /^191/.test(x.hesap || x.ad)), x => Math.abs(x.tutar)), b = topla(h.filter(x => /^391/.test(x.hesap || x.ad)), x => Math.abs(x.tutar)); return b > 0 && a > b * 10; });
    ekle('Hata', '190 Devreden KDV Eksi Bakiyeli', eksi190.length, 'Aktif hesabın eksi bakiyesi sonucu "Ödenecek" yönüne çevirir; muhasebe teyit etmeli: ' + eksi190.map(k => `${k.sirket} (${k.donem})`).slice(0, 6).join(', '), () => penListe('190 Devreden KDV Eksi Bakiyeli', 'Muhasebe Teyidi Gerekli', eksi190.map(k => kr(k.id)).filter(Boolean)));
    ekle('Uyarı', '191 İndirilecek KDV Hesaplanan KDV\'nin 10 Katından Fazla', buyuk191.length, 'Kümülatif bakiye girilmiş olabilir: ' + buyuk191.map(k => `${k.sirket} (${k.donem})`).slice(0, 6).join(', '), () => penListe('Olağan Dışı 191 / 391 Oranı', 'Muhasebe Teyidi Gerekli', buyuk191.map(k => kr(k.id)).filter(Boolean)));
    // 2) gerçek kayıtlar
    const gR = gercek.map(k => kr(k.id)).filter(Boolean), odemesiz = gR.filter(r => gecikmisMi(r) && r.odSay === 0), fissiz = gR.filter(r => r.tip === 'cari' && r.tah != null && !(r.k.fisNo || '').trim() && r.k.kaynak !== 'Bordro'), fazla = [...VR.KR.values()].filter(r => r.sayilir && r.kalan < -0.004);
    ekle('Hata', 'Vadesi Geçmiş, Ödemesi Hiç Girilmemiş Gerçek Kayıt', odemesiz.length, `${tlM(topla(odemesiz, r => r.kalan))} · ödendiyse ödeme girilmeli (Vergi Detayı › seç › Seçilenlere Ödeme Gir); aksi halde gecikmiş ve ihlal görünür`, () => penListe('Ödemesi Girilmemiş Gerçek Kayıtlar', 'Vadesi Geçmiş', odemesiz));
    ekle('Uyarı', 'Fiş Numarası Girilmemiş Gerçek Tahakkuk', fissiz.length, 'Tahakkuk fişi / muhasebe fişi numarası boş', () => penListe('Fiş Numarası Olmayan Tahakkuklar', 'Gerçek Kayıt', fissiz));
    ekle('Uyarı', 'Tahakkuktan Fazla Ödeme Girilmiş Kayıt', fazla.length, `${tlM(-topla(fazla, r => r.kalan))} fazla ödeme: mahsup / iade edilecek ya da hatalı giriş`, () => penListe('Fazla Ödeme', 'Tahakkuktan Büyük Ödeme', fazla));
    // 3) tanımlar
    const y = Y(), nakitAd = VR.NAKIT_SIRKET.map(x => (x && (x.ad || x.Ad)) || x), odeyensiz = VR.SIRKET.filter(sr => !nakitAd.includes(sr) && !(y.sirketAyar || []).some(a => a.sirket === sr && a.odeyen));
    ekle('Uyarı', 'Nakit Akış\'ta Tanımlı Olmayan, Ödeyen Şirketi Seçilmemiş Şirket', odeyensiz.length, odeyensiz.join(', ') + ' · Ayarlar › Şirketler', () => { VR.altSec('ayar', 'sirket'); VR.sekme('ayar'); });
    const benzer = VR.SIRKET.filter(a => VR.SIRKET.some(b => b !== a && b.toLocaleLowerCase(TR).startsWith(a.toLocaleLowerCase(TR) + ' ')));
    ekle('Uyarı', 'Benzer Adlı Şirket', benzer.length, benzer.map(a => `${a} ↔ ${VR.SIRKET.filter(b => b !== a && b.toLocaleLowerCase(TR).startsWith(a.toLocaleLowerCase(TR) + ' ')).join(', ')}`).join(' ; ') + ' · aynı şirketse biri Ayarlar › Şirketler\'den gizlenmeli', () => { VR.altSec('ayar', 'sirket'); VR.sekme('ayar'); });
    if (!oranListe().length) ekle('Uyarı', 'Gecikme Zammı Oranı Tanımlı Değil', 1, 'Gecikme maliyeti hesaplanamıyor · Ayarlar › Sorumlular Ve Oranlar', () => { VR.altSec('ayar', 'tanim'); VR.sekme('ayar'); });
    const sorumsuz = YUK.filter(q => q.durum === 'Uygulanır' && !(VR.EK.sorumlular || []).some(x => x.yukumluluk === q.ad));
    ekle('Uyarı', 'Sorumlusu Atanmamış Yükümlülük', sorumsuz.length, sorumsuz.map(q => q.ad).join(', ') + ' · vade görevi ve uyarı gönderilemez', () => { VR.altSec('ayar', 'tanim'); VR.sekme('ayar'); });
    if (!y.yetkiTanimli) ekle('Uyarı', 'Yetki Tanımlanmamış', 1, 'Rapora giren herkes kayıt silebilir, ayar değiştirebilir · Ayarlar › Yetkiler', () => { VR.altSec('ayar', 'yetki'); VR.sekme('ayar'); });
    const kontrol = VR.SIRKET.reduce((n, sr) => n + YUK.filter(q => VR.durumAyar(sr, q.ad) === 'Kontrol Edilecek').length, 0);
    ekle('Bilgi', 'Uygulanıp Uygulanmadığı Belirlenmemiş Şirket × Yükümlülük', kontrol, 'Durumu "Kontrol Edilecek" · Ayarlar › Uygulanma', () => { VR.altSec('ayar', 'uygulama'); VR.sekme('ayar'); });
    const mutFark = (VR.EK.mutabakatlar || []).length ? $$('#vrP-mutabakat .vr-rz.gecikmis').length : 0; void mutFark;
    const ornek = VR.VT.kayitlar.filter(k => k.ornek).length;
    ekle('Bilgi', VR.ornekGoster ? 'Rakamlar Örnek Kayıt İçeriyor' : 'Örnek Kayıtlar Hesap Dışında', ornek, VR.ornekGoster ? `${ornek.toLocaleString(TR)} örnek · ${gercek.length.toLocaleString(TR)} gerçek kayıt; yalnız gerçek veri için başlıktaki düğme` : `${ornek.toLocaleString(TR)} örnek kayıt gizli`, null);
    return s;
  }
  function penKalite() {
    const l = kalite(), rz = { 'Hata': 'gecikmis', 'Uyarı': 'acik', 'Bilgi': 'kontrol' };
    const kol = [{ k: 'd', ad: 'Düzey', v: x => ['Hata', 'Uyarı', 'Bilgi'].indexOf(x.duzey), h: x => `<span class="vr-rz ${rz[x.duzey]}">${x.duzey}</span>` }, { k: 'b', ad: 'Denetim', v: x => x.baslik, h: x => x.acFn ? `<a class="vr-git" data-ac="${ac(x.acFn)}">${esc(x.baslik)}</a>` : esc(x.baslik), s: 'ad' }, { k: 'n', ad: 'Adet', v: x => x.sayi, h: x => x.sayi.toLocaleString(TR) }, { k: 'a', ad: 'Ayrıntı', v: x => x.ayrinti, s: 'kir' }];
    VR.acik = null; penAc('Veri Kalitesi', `${l.filter(x => x.duzey === 'Hata').length} Hata · ${l.filter(x => x.duzey === 'Uyarı').length} Uyarı · ${l.filter(x => x.duzey === 'Bilgi').length} Bilgi`, kart('Denetimler', 'Başlığa Tıklayınca İlgili Kayıtlar / Ayar', tabloHtml(null, kol, l, null)));
  }
  VR.kalite = kalite;

  // ---------- Vergi Detayı: uygulanıp uygulanmadığı belirlenmemiş ("Kontrol Edilecek") boş satırlar varsayılan olarak gizli ----------
  let kontrolGoster = false;
  VR.detaySuz = l => kontrolGoster ? l : l.filter(r => r.veri || r.durum !== 'Kontrol Edilecek');
  VR.detayGizli = () => kontrolGoster ? 0 : VR.suz().filter(r => !r.veri && r.durum === 'Kontrol Edilecek').length;

  // ---------- tablo sığdırma (küçük ekran): bilgi silinmez, yazı küçülmez ----------
  //   1) dar iç boşluk + metin hücreleri satır kırar (tutar ile ₺ bölünmez boşlukla bağlıdır, kırılmaz)  2) ay matrislerinde kuruş gösterilmez (tam değer tıklayınca / ipucunda)
  //   3) yine sığmazsa ilk sütun sabit kalarak yatay kaydırma. Çizimden bir kare sonra çalışır (ay sütunu hizalaması bittikten sonra).
  function sigdir() {
    const p = $('.vr-panel.aktif'); if (!p) return; let tekrar = false;
    $$('.vr-kaydir', p).forEach(k => { k.classList.remove('dar1', 'dar2'); if (k.scrollWidth <= k.clientWidth + 1) return; k.classList.add('dar1'); if (k.scrollWidth <= k.clientWidth + 1) return; if (k.querySelector('table.vr-matris:not(.kdvm)') && (VR.kurussuz || 0) < 2) { tekrar = true; return; } k.classList.add('dar2'); });
    if (tekrar) { VR.kurussuz = (VR.kurussuz || 0) + 1; VR.ciz(); }   // 1 = kuruşsuz, 2 = bin ₺ (kart başlığında yazar)
  }
  // ---------- klavye: tıklanan öğeler odaklanabilir; Enter / Boşluk tıklar ----------
  const TIKLANIR = 'a.vr-git:not([href]), [data-ac], [data-kpi], tr[data-rid], .vr-adim[data-is]';
  let etZ; const etiketle = () => { clearTimeout(etZ); etZ = setTimeout(() => { document.querySelectorAll('#vr, #vrPen').forEach(k => k.querySelectorAll(TIKLANIR).forEach(el => { if (el.hasAttribute('tabindex') || /^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) return; el.setAttribute('tabindex', '0'); if (el.tagName !== 'TR') el.setAttribute('role', 'button'); })); }, 60); };
  if (window.MutationObserver) ['vr', 'vrPen'].forEach(id => { const el = document.getElementById(id); if (el) new MutationObserver(etiketle).observe(el, { childList: true, subtree: true }); });
  document.addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const t = e.target; if (!t || !t.matches || !t.matches(TIKLANIR) || /^(BUTTON|INPUT|SELECT|TEXTAREA|A)$/.test(t.tagName) && t.hasAttribute('href')) return; if (!t.closest('#vr, #vrPen')) return; e.preventDefault(); t.click(); });

  // ---------- çizimden sonra: başlık düğmeleri, rol sınıfları ----------
  const eskiSonra = VR.cizSonra;
  VR.cizSonra = () => {
    if (eskiSonra) eskiSonra();
    const sag = $('.vr-ust .vr-sag', kok); let kd = $('#vrKalite');
    if (sag && !kd) { sag.insertAdjacentHTML('afterbegin', '<button type="button" class="vr-dgm" id="vrKalite" title="Veri kalitesi denetimleri"></button>'); kd = $('#vrKalite'); }
    if (kd) { const l = kalite(), h = l.filter(x => x.duzey === 'Hata').length, u = l.filter(x => x.duzey === 'Uyarı').length; kd.innerHTML = `<i class="fas fa-shield-halved"></i>Veri Kalitesi${h + u ? ` · ${h + u}` : ''}`; kd.classList.toggle('uyari', h > 0); }
    const orn = $('#vrOrnek'); if (orn) orn.classList.toggle('ornekli', VR.ornekGoster && VR.VT.kayitlar.some(k => k.ornek));
    // Yönetim Özeti: Genel Bakış (tek ekran) ↔ Ayrıntılı Tablolar
    let oa = $('#vrOzAlt'); if (!oa && $('#vrSunum')) { $('#vrSunum').insertAdjacentHTML('beforebegin', '<button type="button" class="vr-dgm" id="vrOzAlt"></button>'); oa = $('#vrOzAlt'); }
    if (oa) { const ay = VR.altSecili('ozet') === 'ayrinti'; oa.style.display = VR.aktif === 'ozet' ? '' : 'none'; oa.innerHTML = ay ? '<i class="fas fa-gauge-high"></i>Genel Bakış' : '<i class="fas fa-table-list"></i>Ayrıntılı Tablolar'; oa.title = ay ? 'Tek ekranlık yönetim özetine dön' : 'Tam tablolar: şirket risk görünümü, yaşlandırma, şirket özeti, aylık tablolar'; oa.classList.toggle('acik', ay); }
    requestAnimationFrame(sigdir);
    const rol = Y().rol || 'Yönetici', b = document.body.classList; b.toggle('vr-gir-yok', !VR.yetki('gir')); b.toggle('vr-onay-yok', !VR.yetki('onay')); b.toggle('vr-yonet-yok', rol !== 'Yönetici');
    const bilgi = $('#vrBilgi'); if (bilgi && Y().yetkiTanimli) bilgi.textContent += ` · ${rol}`;
    if (VR.aktif === 'detay') { const n = VR.detayGizli(), ks = $('#vrP-detay .vr-kart-b .sag') || $('#vrP-detay .vr-kart-b'); if (ks && (n || kontrolGoster)) ks.insertAdjacentHTML('afterbegin', `<button type="button" class="vr-dgm${kontrolGoster ? ' acik' : ''}" data-kontrolgoster title="Uygulanıp uygulanmadığı Ayarlar'da belirlenmemiş yükümlülüklerin boş satırları">${kontrolGoster ? 'Kontrol Edilecek Satırlar Gösteriliyor' : `Kontrol Edilecek ${n.toLocaleString(TR)} Boş Satır Gizli`}</button>`); }
  };
  VR.tiklama.push(t => {
    if (t.closest('#vrKalite')) { penKalite(); return true; }
    const pg = t.closest('[data-prg]'); if (pg) { prG = pg.dataset.prg; VR.ciz(); return true; }
    const ps = t.closest('[data-prs]'); if (ps) { prSatir = ps.dataset.prs; VR.ciz(); return true; }
    const dm = t.closest('[data-dmay]'); if (dm) { dmAy = +dm.dataset.dmay; VR.ciz(); return true; }
    const da = t.closest('[data-dmadim]'); if (da) { dmAy = Math.max(1, Math.min(12, dmAy + (+da.dataset.dmadim))); VR.ciz(); return true; }
    if (t.closest('#vrOzAlt')) { VR.altSec('ozet', VR.altSecili('ozet') === 'ayrinti' ? 'genel' : 'ayrinti'); VR.ciz(); return true; }
    const al = t.closest('[data-alt]'); if (al) { const [a, k] = al.dataset.alt.split(':'); altDurum[a] = k; VR.ciz(); return true; }
    if (t.closest('[data-kontrolgoster]')) { kontrolGoster = !kontrolGoster; VR.ciz(); return true; }
    return false;
  });
})();
