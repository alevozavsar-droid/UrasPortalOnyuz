// ============================================================
// VERGİ VE SGK RAPORU — SİMÜLASYON · ÇEYREKLİK ANALİZ · YIL SONU PROJEKSİYONU (1 Ara 2026; "Geliştirme Talepleri" 3 – 5. başlıklar)
//   vergi-raporu-yonetim.js'ten SONRA yüklenir; sunucu tarafı Data/VergiRaporAnaliz.cs.
//   AMAÇ: yükümlülüğü oluştuktan sonra izlemek yerine oluşmadan önce görmek. Üç sekme aynı hesap motorunu kullanır ve birbirine bağlıdır:
//   · SİMÜLASYON (rapor ayı): tahakkuk girilmeden önce tahmini yükümlülük — SGK ve muhtasarın personel kısmı Konsolide İK Paneli bordrosundan (gerçek), KDV 1 son ayların 391 / 191 ortalaması − devreden,
//       geçici vergi mali verilerden, öbürleri son tahakkukların ortalamasından. Senaryo düzeltmesi (±) anında etkiyi gösterir; düzeltmeler kesinleşmiş tahakkuktan AYRI saklanır (SimKaydet).
//       Kesinleşen tahakkuk varsa tahminle sapması yazılır. Tahminler Nakit Akış'a "Vergi / SGK Tahmini" türüyle gider.
//   · ÇEYREKLİK ANALİZ: yükümlülük × çeyrek (dönemsel / kümülatif; tahakkuk · ödenen · kalan) + geçici vergi hesabı (kümülatif mali kâr × oran − önceki dönemler). IV. dönem geçici vergi beyanı yoktur.
//   · YIL SONU: ticari kâr → + KKEG − istisna = mali kâr → − geçmiş yıl zararı = matrah → × oran = kurumlar vergisi → − ödenen geçici vergi − mahsup = tahmini net vergi; efektif oran.
//       Yıl sonu verisi yoksa en son çeyreğin kümülatifi yıllıklandırılır (× 4 ÷ çeyrek) ve "Projeksiyon" diye işaretlenir.
//   Mali veriler (ticari kâr, KKEG, istisna, geçmiş yıl zararı, mahsup, oran) portalda muhasebe bağlantısı olmadığı için elle girilir; kaynağı her satırda yazar (Elle · Örnek · Veri Yok).
//   VR.tahminOzel: Nakit Çıkış Projeksiyonu da aynı motoru kullanır (simülasyon senaryosu ve yıl sonu projeksiyonu projeksiyona yansır).
// ============================================================
(() => {
  'use strict';
  const VR = window.VergiRaporu; if (!VR || !VR.altSekme) return;
  const { $, $$, esc, n2, tl, tlM, trh, yuvarla, yuzde, topla, kisa, kart, tabloHtml, ac, penAc, penKapat, penDetay, penListe, penOdeme, gonder, mesaj, sayiOku, sayiYaz, uy, sayilan, odemeler, AYLAR, YUKM, BU_YIL, BU_AY } = VR;
  const TR = 'tr-TR', NB = ' ', tire = '<span class="text-muted">—</span>';
  const alt = t => `<small class="vr-alt">${t}</small>`;
  VR.kpiGizle.push('sim', 'ceyrek', 'yilsonu');
  const AN = () => (VR.SON && VR.SON.analiz) || {};
  const kutu = (ad, deger, tam, altMetin, o) => { o = o || {}; return `<div class="vr-oz-k${o.kotu ? ' kotu' : ''}"${o.ac ? ` data-ac="${ac(o.ac)}"` : ' style="cursor:default"'} title="${esc(o.ipucu || '')}"><div class="l">${ad}</div><div class="v">${deger}</div><div class="t">${tam}</div><div class="s">${altMetin}</div></div>`; };
  const isaretli = v => (v > 0.004 ? '+' : '') + n2(v) + NB + '₺', fark = v => v == null ? tire : `<span class="${v > 0.004 ? 'eksi' : v < -0.004 ? 'arti' : ''}">${isaretli(v)}</span>`;

  // ---------- kayıt dizini ----------
  let IDX = null;
  function idx() {
    if (IDX && IDX.kr === VR.KR) return IDX; const slot = new Map(), gec = new Map();
    VR.KR.forEach(r => { if (r.tip !== 'cari' || r.elle) return; slot.set([r.sirket, r.yil, r.ay, r.yuk].join('|'), r); if (r.tah > 0) { const a = r.sirket + '|' + r.yuk; if (!gec.has(a)) gec.set(a, []); gec.get(a).push(r); } });
    gec.forEach(l => l.sort((a, b) => (b.yil * 12 + b.ay) - (a.yil * 12 + a.ay))); IDX = { kr: VR.KR, slot, gec }; return IDX;
  }
  const slotR = (s, yil, ay, yuk) => idx().slot.get([s, yil, ay, yuk].join('|')) || null;
  /** hedef aydan geriye doğru kaydı olan son n ay (tahakkuku 0 / devreden aylar dahil) */
  const sonKayitlar = (s, yuk, yil, ay, n) => { const l = []; let y = yil, a = ay; for (let i = 0; i < 12 && l.length < n; i++) { a--; if (a < 1) { a = 12; y--; } const r = slotR(s, y, a, yuk); if (r && r.k) l.push(r); } return l; };
  const ort = (l, f) => l.length ? yuvarla(topla(l, f) / l.length) : null;

  // ---------- mali veriler → geçici vergi / yıl sonu ----------
  const KV_ORAN = 25;   // kurumlar vergisi genel oranı (%): şirket bazında Mali Veriler'den değiştirilir
  const MV = () => (AN().maliVeriler || []).filter(m => VR.ornekGoster || !m.ornek);
  const mv = (s, yil, c) => MV().find(m => m.sirket === s && m.yil === yil && m.ceyrek === c) || null;
  /** çeyrek sonu KÜMÜLATİF: ticari kâr + KKEG − istisna ve indirimler = mali kâr; − geçmiş yıl zararı (en çok mali kâr kadar) = matrah; × oran = vergi. kat: yıllıklandırma katsayısı */
  function hesap(m, kat) {
    if (!m || m.ticariKar == null) return null; const k = kat || 1, ticari = yuvarla(m.ticariKar * k), kkeg = yuvarla((m.kkeg || 0) * k), istisna = yuvarla((m.istisna || 0) * k), mali = yuvarla(ticari + kkeg - istisna), zarar = Math.min(m.gecmisZarar || 0, Math.max(0, mali)), matrah = Math.max(0, yuvarla(mali - zarar)), oran = m.oran != null ? m.oran : KV_ORAN;
    return { m, ticari, kkeg, istisna, mali, zarar, matrah, oran, vergi: yuvarla(matrah * oran / 100) };
  }
  const gvKum = (s, yil, c) => hesap(mv(s, yil, c));
  /** dönemin geçici vergisi = kümülatif hesaplanan − önceki dönemlerde hesaplanan (eksi olmaz) */
  const gvDonem = (s, yil, c) => { const h = gvKum(s, yil, c); if (!h) return null; let once = 0; for (let i = c - 1; i >= 1; i--) { const o = gvKum(s, yil, i); if (o) { once = o.vergi; break; } } return Object.assign({ onceki: once, donem: Math.max(0, yuvarla(h.vergi - once)) }, h); };
  const GV_AY = [5, 8, 11], GV = 'Geçici Kurumlar Vergisi', KV = 'Kurumlar Vergisi';
  const gvKayit = (s, yil, c) => slotR(s, yil, GV_AY[c - 1], GV);
  const gvOdenen = (s, yil) => yuvarla(topla([1, 2, 3].map(c => gvKayit(s, yil, c)).filter(Boolean), r => r.nakit + r.mahsup)), gvTahakkuk = (s, yil) => yuvarla(topla([1, 2, 3].map(c => gvKayit(s, yil, c)).filter(Boolean), r => r.tah || 0));
  /** yıl sonu: 4. çeyrek verisi varsa o; yoksa en son çeyreğin kümülatifi yıllıklandırılır */
  function yilSonu(s, yil) {
    let h = null; const m4 = mv(s, yil, 4);
    if (m4 && m4.ticariKar != null) h = Object.assign({ dayanak: 'Yıl Sonu Verisi', proj: false, c: 4 }, hesap(m4));
    else for (let c = 3; c >= 1 && !h; c--) { const m = mv(s, yil, c); if (m && m.ticariKar != null) h = Object.assign({ dayanak: `Projeksiyon · ${c}. Çeyrek × 4 ÷ ${c}`, proj: true, c }, hesap(m, 4 / c)); }
    if (!h) return null;
    const mahsup = Math.max(0, ...[1, 2, 3, 4].map(c => (mv(s, yil, c) || {}).mahsup || 0)), odenen = gvOdenen(s, yil), tahGv = gvTahakkuk(s, yil);
    return Object.assign(h, { mahsup, odenen, tahGv, net: Math.max(0, yuvarla(h.vergi - odenen - mahsup)), efektif: h.ticari > 0 ? h.vergi / h.ticari * 100 : null, ornek: !!h.m.ornek });
  }

  // ---------- bordro özeti (Konsolide İK Paneli) ----------
  let BORDRO = null, bordroIstendi = false;
  function bordroAl() { if (bordroIstendi) return; bordroIstendi = true; fetch('/VergiRaporu/BordroOzet').then(r => r.json()).then(j => { BORDRO = j.satirlar || []; if (['sim', 'takvim', 'ozet'].includes(VR.aktif)) VR.ciz(); }).catch(() => { BORDRO = []; }); }
  /** rapor ayının bordrosu = bir önceki ayın bordrosu; yoksa DAHA ESKİ en son bordro taşınır (taşındığı yazar) */
  function bordro(s, yil, ay) {
    if (!BORDRO) return null; const d = new Date(yil, ay - 2, 1), donem = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'), l = BORDRO.filter(x => x.sirket === s), tam = l.find(x => x.donem === donem); if (tam) return Object.assign({ tasindi: false }, tam);
    const son = l.filter(x => x.donem < donem).sort((a, b) => b.donem.localeCompare(a.donem))[0]; return son ? Object.assign({ tasindi: true }, son) : null;
  }

  // ---------- TAHMİN MOTORU ----------
  /** dönüş: { v: tahmini tutar, d: dayanak, dev: sonraki döneme devreden (KDV), tesvik, gercek: gerçek veriden mi } ya da null */
  function tahmin(s, y, yil, ay) {
    const gecmis = (idx().gec.get(s + '|' + y.ad) || []).filter(x => x.yil * 12 + x.ay < yil * 12 + ay), son3 = gecmis.slice(0, 3);
    const genel = () => { if (y.periyot.startsWith('Aylık')) return son3.length ? { v: ort(son3, x => x.tah), d: `Son ${son3.length} Tahakkukun Ortalaması` } : null; const gy = gecmis.find(x => x.yil === yil - 1 && x.ay === ay); return gy ? { v: gy.tah, d: 'Geçen Yılın Aynı Dönemi' } : gecmis.length ? { v: gecmis[0].tah, d: 'Son Tahakkuk' } : null; };
    if (y.ad === 'SGK (İşsizlik Dahil)') { const b = bordro(s, yil, ay); return b ? { v: b.sgk, d: `Bordro ${b.donem}${b.tasindi ? ' (Son Bordro Taşındı)' : ''} · ${b.kisi} Kişi`, tesvik: b.tesvik, gercek: !b.tasindi } : genel(); }
    if (y.ad === 'Muhtasar (Stopaj)') {
      const b = bordro(s, yil, ay); if (!b) return genel();
      const diger = Math.max(0, ort(sonKayitlar(s, y.ad, yil, ay, 3).filter(x => x.k.hesap && x.k.hesap.kalemler && !x.k.kaynak), x => topla(x.k.hesap.kalemler.filter(q => !/^Personel/.test(q.ad)), q => q.isaret * q.tutar)) || 0);
      return { v: yuvarla(b.gv + b.dv + diger), d: `Bordro ${b.donem}${b.tasindi ? ' (Taşındı)' : ''} ${kisa(b.gv + b.dv)}${diger ? ' + Diğer Stopaj Ortalaması ' + kisa(diger) : ''}`, gercek: !b.tasindi && !diger };
    }
    if (y.ad === 'KDV 1') {
      const h3 = sonKayitlar(s, y.ad, yil, ay, 3).filter(x => x.k.hesap && x.k.hesap.kalemler && x.k.hesap.kalemler.length); if (!h3.length) return genel();
      const al = (x, re) => topla(x.k.hesap.kalemler.filter(q => re.test(q.hesap || q.ad || '')), q => q.tutar), a391 = ort(h3, x => al(x, /^391/)), a191 = ort(h3, x => al(x, /^191/)), dev = Math.max(0, (h3[0].k.hesap.devreden || 0)), sonuc = yuvarla(a391 - a191 - dev);
      return { v: Math.max(0, sonuc), dev: Math.max(0, -sonuc), d: `391 ${kisa(a391)} − 191 ${kisa(a191)}${dev ? ' − Devreden ' + kisa(dev) : ''} · Son ${h3.length} Ay Ortalaması` };
    }
    if (y.ad === GV && GV_AY.includes(ay)) { const c = GV_AY.indexOf(ay) + 1, g = gvDonem(s, yil, c); return g ? { v: g.donem, d: `Mali Veriler · ${c}. Çeyrek Matrah ${kisa(g.matrah)} × % ${g.oran}${g.onceki ? ' − Önceki ' + kisa(g.onceki) : ''}${g.m.ornek ? ' · Örnek' : ''}` } : genel(); }
    if (y.ad === KV && ay === 4) { const ys = yilSonu(s, yil - 1); return ys ? { v: ys.net, d: `Yıl Sonu ${ys.dayanak} · Vergi ${kisa(ys.vergi)} − Geçici ${kisa(ys.odenen)}${ys.mahsup ? ' − Mahsup ' + kisa(ys.mahsup) : ''}` } : genel(); }
    return genel();
  }
  // senaryo düzeltmeleri: kayıtlı (sunucu) + ekrandaki taslak
  const SD = {}, sdAnahtar = (s, yil, ay, yuk) => [yil, ay, s, yuk].join('|');
  const simKayitli = (s, yil, ay, yuk) => (AN().simulasyonlar || []).find(x => x.sirket === s && x.yil === yil && x.ay === ay && x.yukumluluk === yuk) || null;
  const simDuz = (s, yil, ay, yuk) => { const t = SD[sdAnahtar(s, yil, ay, yuk)]; if (t !== undefined) { const v = sayiOku(t); return v == null || Number.isNaN(v) ? 0 : v; } const k = simKayitli(s, yil, ay, yuk); return k ? k.tutar : 0; };
  /** Nakit Çıkış Projeksiyonu aynı motoru kullanır (senaryo düzeltmesi dahil) */
  VR.tahminOzel = (s, yukAd, yil, ay) => { const y = YUKM[yukAd]; if (!y) return null; const t = tahmin(s, y, yil, ay); if (!t || t.v == null) return null; const dz = simDuz(s, yil, ay, yukAd); return { tutar: Math.max(0, yuvarla(t.v + dz)), dayanak: t.d + (dz ? ' · Senaryo ' + isaretli(dz) : '') }; };

  // ---------- SİMÜLASYON ----------
  let simY = BU_YIL, simA = BU_AY;
  const SIM_YUK = ay => ['KDV 1', 'KDV 2', 'Muhtasar (Stopaj)', 'SGK (İşsizlik Dahil)', 'Damga Vergisi'].concat(GV_AY.includes(ay) ? [GV] : [], ay === 4 ? [KV] : []);
  function simSatirlar(yil, ay) {
    const l = [], fazla = new Map(); VR.KR.forEach(r => { if (r.sayilir && r.kalan < -0.004) { const a = r.sirket + '|' + r.kurum; fazla.set(a, yuvarla((fazla.get(a) || 0) - r.kalan)); } });
    VR.SIRKET.forEach(s => { if (!uy('sirket', s)) return; SIM_YUK(ay).forEach(ad => {
      const y = YUKM[ad]; if (!y || !uy('yuk', ad) || !uy('kurum', y.kurum)) return; const uyg = VR.durumAyar(s, ad); if (uyg === 'Uygulanmaz') return;
      const r = slotR(s, yil, ay, ad), t = tahmin(s, y, yil, ay); if (!t && !(r && r.veri) && uyg !== 'Uygulanır') return;
      const py = ay === 1 ? yil - 1 : yil, pm = ay === 1 ? 12 : ay - 1, onc = y.periyot.startsWith('Aylık') ? slotR(s, py, pm, ad) : (idx().gec.get(s + '|' + ad) || []).find(x => x.yil * 12 + x.ay < yil * 12 + ay) || null;
      const sistem = t ? t.v : null, dz = simDuz(s, yil, ay, ad), brut = sistem == null ? (dz > 0 ? dz : null) : Math.max(0, yuvarla(sistem + dz)), fa = s + '|' + y.kurum, mah = brut ? Math.min(brut, fazla.get(fa) || 0) : 0; if (mah) fazla.set(fa, yuvarla(fazla.get(fa) - mah));
      l.push({ s, yuk: ad, kurum: y.kurum, donem: (y.aylar(yil).find(x => x.ay === ay) || {}).donem || '', yil, ay, vade: VR.vadeHesap(yil, ay, y.gun), onceki: onc && onc.tah != null ? onc.tah : null, sistem, dayanak: t ? t.d : 'Tahmin Edilemedi · Geçmiş Tahakkuk Yok', dev: t && t.dev ? t.dev : 0, tesvik: t && t.tesvik ? t.tesvik : 0, gercek: !!(t && t.gercek), dz, brut, mahsup: mah, net: brut == null ? null : yuvarla(brut - mah), r, kesin: r && r.tah != null ? r.tah : null });
    }); });
    return l;
  }
  VR.sekmeler.sim = () => {
    bordroAl(); const l = simSatirlar(simY, simA), p = $('#vrP-sim'), T = f => yuvarla(topla(l, f));
    const brut = T(x => x.brut), dz = T(x => x.dz), mah = T(x => x.mahsup), net = T(x => x.net), tesvik = T(x => x.tesvik), dev = T(x => x.dev), onc = T(x => x.onceki), kes = l.filter(x => x.kesin != null && x.brut != null), sapma = yuvarla(topla(kes, x => x.brut - x.kesin)), bekleyen = l.filter(x => x.kesin == null && x.net > 0);
    const kpis = `<div class="vr-oz-kpi alti">${kutu('Tahmini Yükümlülük', kisa(brut), tlM(brut), `${l.filter(x => x.brut != null).length} Kalem · ${l.filter(x => x.gercek).length} Gerçek Veriden`, { ipucu: 'Sistem tahmini + senaryo düzeltmesi' })}${kutu('Senaryo Etkisi', dz ? isaretli(dz) : '—', dz ? `${l.filter(x => x.dz).length} Düzeltme` : 'Düzeltme Girilmedi', 'Kesinleşmiş Tahakkuku Etkilemez', { kotu: dz > 0.004 })}${kutu('Mahsup Ve Teşvik', kisa(mah + tesvik), `Mahsup ${tlM(mah)}`, `Teşvik ${kisa(tesvik)}${dev ? ' · Devreden KDV ' + kisa(dev) : ''}`, { ipucu: 'Mahsup: aynı kurumdaki fazla ödemeden düşülebilecek tutar · Teşvik: bordrodaki SGK teşvik indirimi (tahminde düşülmüş)' })}${kutu('Tahmini Net Ödeme', kisa(net), tlM(net), `${bekleyen.length} Kalemin Tahakkuku Bekleniyor`)}${kutu('Önceki Döneme Göre', isaretli(yuvarla(brut - onc)), `Önceki ${tlM(onc)}`, onc ? yuzde(brut - onc, onc).replace('% ', brut >= onc ? '% +' : '% ') : 'Önceki Dönem Yok', { kotu: brut - onc > 0.004 })}${kutu('Kesinleşenle Sapma', kes.length ? isaretli(sapma) : '—', kes.length ? `${kes.length} Kalem Kesinleşti` : 'Henüz Tahakkuk Yok', 'Tahmin − Kesinleşen Tahakkuk')}</div>`;
    const kol = [{ k: 's', ad: 'Şirket', v: x => x.s, s: 'ad' }, { k: 'y', ad: 'Yükümlülük', v: x => x.yuk, h: x => esc(x.yuk) + alt(esc(x.donem)) }, { k: 'd', ad: 'Tahminin Dayanağı', v: x => x.dayanak, h: x => (x.gercek ? '<span class="vr-rz kapandi">Gerçek Veri</span> ' : x.sistem == null ? '<span class="vr-rz acik">Tahmin Yok</span> ' : '') + esc(x.dayanak), s: 'kir' },
      { k: 'o', ad: 'Önceki Dönem', v: x => x.onceki ?? -1, h: x => x.onceki == null ? tire : tl(x.onceki) }, { k: 't', ad: 'Sistem Tahmini', v: x => x.sistem ?? -1, h: x => x.sistem == null ? tire : tl(x.sistem) + (x.dev ? alt('Devreden ' + tlM(x.dev)) : x.tesvik ? alt('Teşvik ' + tlM(x.tesvik) + ' Düşüldü') : '') },
      { k: 'dz', ad: 'Senaryo Düzeltmesi (±)', v: x => x.dz, h: x => `<input class="vr-gir sayi" data-sd="${esc(sdAnahtar(x.s, x.yil, x.ay, x.yuk))}" value="${esc(SD[sdAnahtar(x.s, x.yil, x.ay, x.yuk)] !== undefined ? SD[sdAnahtar(x.s, x.yil, x.ay, x.yuk)] : x.dz ? sayiYaz(x.dz) : '')}" inputmode="decimal" placeholder="—" title="Olası düzenlemenin etkisi: + artırır, − azaltır (ör. ek alış faturasının KDV'si için eksi tutar)" style="text-align:center;min-width:110px">` },
      { k: 'm', ad: 'Mahsup', v: x => x.mahsup, h: x => x.mahsup ? tl(x.mahsup) : tire }, { k: 'n', ad: 'Tahmini Net Ödeme', adHtml: 'Tahmini Net Ödeme<small class="vr-alt">Ödeme Tarihi</small>', v: x => x.net ?? -1, h: x => (x.net == null ? tire : `<b>${tl(x.net)}</b>`) + alt(trh(x.vade)) },
      { k: 'k', ad: 'Kesinleşen Tahakkuk', v: x => x.kesin ?? -1, h: x => x.kesin == null ? '<span class="vr-rz acik">Bekleniyor</span>' : `<a class="vr-git" data-ac="${ac(() => penDetay(x.r.rid))}">${tl(x.kesin)}</a>` }, { k: 'sp', ad: 'Sapma', v: x => x.kesin != null && x.brut != null ? x.brut - x.kesin : 0, h: x => x.kesin != null && x.brut != null ? fark(yuvarla(x.brut - x.kesin)) : tire }];
    const dip = { s: 'Toplam', o: tl(onc), t: tl(T(x => x.sistem)), dz: dz ? isaretli(dz) : '—', m: tl(mah), n: tl(net), k: tl(T(x => x.kesin)), sp: kes.length ? isaretli(sapma) : '—' };
    const buAy = simY === BU_YIL && simA === BU_AY, gel = new Date(BU_YIL, BU_AY, 1), gelecek = simY === gel.getFullYear() && simA === gel.getMonth() + 1;
    const sec = `<span class="vr-yil"><button type="button" data-simay="bu" class="${buAy ? 'aktif' : ''}">Bu Ay</button><button type="button" data-simay="gelecek" class="${gelecek ? 'aktif' : ''}">Gelecek Ay</button></span><span class="vr-ay-sec"><button type="button" data-simadim="-1" title="Önceki rapor ayı">‹</button><b>${AYLAR[simA - 1]} ${simY}</b><button type="button" data-simadim="1" title="Sonraki rapor ayı">›</button></span>`;
    const dgm = sec + (VR.yetki('gir') ? `<button type="button" class="vr-dgm" data-is="sim-nakit" title="Tahakkuku henüz girilmemiş ${bekleyen.length} kalemin tahmini net tutarını Nakit Akış Planlama'ya 'Vergi / SGK Tahmini' türüyle gönderir"><i class="fas fa-paper-plane"></i>Tahminleri Nakit Akışa Gönder</button><button type="button" class="vr-dgm" data-is="sim-sifirla"><i class="fas fa-rotate-left"></i>Senaryoyu Sıfırla</button><button type="button" class="vr-dgm acik" data-is="sim-kaydet"><i class="fas fa-floppy-disk"></i>Senaryoyu Kaydet</button>` : '');
    // tahmini nakit çıkışı: ödeme tarihine göre (kesinleşen = kaydın kalan borcu, bekleyen = tahmini net)
    const nk = new Map(); l.forEach(x => { const v = x.kesin != null ? Math.max(0, x.r.kalan || 0) : (x.net || 0); if (!v || !x.vade) return; if (!nk.has(x.vade)) nk.set(x.vade, { vade: x.vade, kesin: 0, tahmin: 0, l: [] }); const g = nk.get(x.vade); if (x.kesin != null) g.kesin += v; else g.tahmin += v; g.l.push(x); });
    const nkR = [...nk.values()].sort((a, b) => a.vade.localeCompare(b.vade)), kolN = [{ k: 'v', ad: 'Ödeme Tarihi', v: g => g.vade, h: g => trh(g.vade) + alt([...new Set(g.l.map(x => x.yuk.replace(' (İşsizlik Dahil)', '').replace(' (Stopaj)', '')))].join(' · ')), s: 'ad' }, { k: 'k', ad: 'Kesinleşen', v: g => g.kesin, h: g => g.kesin ? tl(yuvarla(g.kesin)) : tire }, { k: 't', ad: 'Tahmini', v: g => g.tahmin, h: g => g.tahmin ? tl(yuvarla(g.tahmin)) : tire }];   // toplam kart başlığında (dar kartta dördüncü sütun taşıyordu)
    p.innerHTML = kpis + `<div class="vr-sim-iki">${kart('Vergi Ve SGK Simülasyonu', `Rapor Ayı ${AYLAR[simA - 1]} ${simY} · Senaryo Kesinleşmiş Tahakkuktan Ayrı Saklanır${BORDRO ? '' : ' · Bordro Okunuyor…'}`, tabloHtml('sim', kol, l, dip, { ex: 'Simülasyon' }), { sag: dgm })}${kart('Tahmini Nakit Çıkışı', `${nkR.length} Ödeme Günü · ${kisa(yuvarla(topla(nkR, g => g.kesin + g.tahmin)))}`, tabloHtml(null, kolN, nkR, { v: 'Toplam', k: tl(yuvarla(topla(nkR, g => g.kesin))), t: tl(yuvarla(topla(nkR, g => g.tahmin))) }, { ex: 'Tahmini Nakit Çıkışı' }))}</div>`;
  };
  VR.islemler['sim-kaydet'] = async () => { const l = simSatirlar(simY, simA).filter(x => x.dz).map(x => ({ sirket: x.s, yukumluluk: x.yuk, tutar: x.dz })); if (await gonder('SimKaydet', { yil: simY, ay: simA, satirlar: l })) Object.keys(SD).forEach(k => { if (k.startsWith(simY + '|' + simA + '|')) delete SD[k]; }); };
  VR.islemler['sim-sifirla'] = async () => { if (!window.confirm(`${AYLAR[simA - 1]} ${simY} senaryo düzeltmeleri silinsin mi? Kesinleşmiş tahakkuklar etkilenmez.`)) return; Object.keys(SD).forEach(k => { if (k.startsWith(simY + '|' + simA + '|')) delete SD[k]; }); await gonder('SimKaydet', { yil: simY, ay: simA, satirlar: [] }); };
  VR.islemler['sim-nakit'] = async () => { const l = simSatirlar(simY, simA).filter(x => x.kesin == null && x.net > 0 && x.vade); if (!l.length) { mesaj('info', 'Gönderilecek tahmini yükümlülük yok (hepsinin tahakkuku girilmiş ya da tahmin edilemedi).'); return; }
    if (window.confirm(`${l.length} tahmini yükümlülük (toplam ${tlM(topla(l, x => x.net))}) Nakit Akış Planlama'ya "Vergi / SGK Tahmini" olarak gönderilsin mi?\nTahakkuk girildiğinde tahmini satır kaldırılır, kesin satır geçer.`)) await gonder('NakitTahminAktar', { aktar: true, satirlar: l.map(x => ({ sirket: x.s, yukumluluk: x.yuk, kurum: x.kurum, donem: x.donem, yil: x.yil, ay: x.ay, vade: x.vade, tutar: x.net, dayanak: 'Simülasyon · ' + x.dayanak.slice(0, 60) })) }); };

  // ---------- MALİ VERİ GİRİŞİ (pencere): şirket × yıl, dört çeyrek kümülatif ----------
  const MV_ALAN = [['ticariKar', 'Ticari Kâr / Zarar'], ['kkeg', 'Kanunen Kabul Edilmeyen Gider'], ['istisna', 'İstisna Ve İndirimler'], ['gecmisZarar', 'Mahsup Edilecek Geçmiş Yıl Zararı'], ['mahsup', 'Mahsup Edilecek Vergiler'], ['oran', 'Vergi Oranı %']];
  let mvForm = null;
  function penMali(s, yil) {
    mvForm = { s, yil }; VR.acik = null; const gercek = (AN().maliVeriler || []);
    const satir = [1, 2, 3, 4].map(c => { const m = gercek.find(x => x.sirket === s && x.yil === yil && x.ceyrek === c) || {}; return `<tr><td class="ad">${c}. Çeyrek${c === 4 ? ' · Yıl Sonu' : ''}${alt(['Oca – Mar', 'Oca – Haz', 'Oca – Eyl', 'Oca – Ara'][c - 1] + ' Kümülatif' + (m.ornek ? ' · Örnek Veri' : m.giren ? ' · ' + esc(m.giren) : ''))}</td>${MV_ALAN.map(a => `<td><input class="vr-gir sayi" data-mvc="${c}" data-mva="${a[0]}" value="${m[a[0]] == null ? '' : esc(a[0] === 'oran' ? String(m[a[0]]).replace('.', ',') : sayiYaz(m[a[0]]))}" inputmode="decimal" placeholder="${a[0] === 'oran' ? String(KV_ORAN) : '—'}" style="text-align:center;min-width:120px"></td>`).join('')}</tr>`; }).join('');
    penAc(`Mali Veriler · ${esc(s)}`, `${yil} · Yılbaşından Çeyrek Sonuna Kümülatif Tutarlar`, kart('Geçici Vergi Ve Yıl Sonu Hesabının Girdileri', 'Boş Bırakılan Çeyrek Hesaba Girmez · Yıl Sonu Verisi Yoksa Son Çeyrek Yıllıklandırılır', `<table class="vr-tablo" data-dinamik="kapali"><thead><tr><th>Dönem</th>${MV_ALAN.map(a => `<th>${a[1]}</th>`).join('')}</tr></thead><tbody>${satir}</tbody></table>
      <div class="vr-form-alt" style="padding:10px 14px"><button type="button" class="vr-dgm ana" data-is="mali-kaydet"><i class="fas fa-floppy-disk"></i>Mali Verileri Kaydet</button><button type="button" class="vr-dgm" data-is="pen-kapat">Vazgeç</button></div>`));
  }
  VR.islemler['mali-kaydet'] = async () => {
    if (!mvForm) return; const satirlar = [1, 2, 3, 4].map(c => { const o = { sirket: mvForm.s, yil: mvForm.yil, ceyrek: c }; MV_ALAN.forEach(a => { const el = $(`#vrPen input[data-mvc="${c}"][data-mva="${a[0]}"]`), v = el ? sayiOku(el.value) : null; o[a[0]] = v == null || Number.isNaN(v) ? null : v; }); return o; });
    if ($$('#vrPen input[data-mvc]').some(el => el.value.trim() && Number.isNaN(sayiOku(el.value)))) { mesaj('warning', 'Sayı olarak okunamayan bir alan var.'); return; }
    if (await gonder('MaliKaydet', { satirlar })) penKapat();
  };
  const veriRozet = m => !m ? '<span class="vr-rz acik">Veri Yok</span>' : m.ornek ? '<span class="vr-rz kontrol">Örnek</span>' : '<span class="vr-rz kapandi">Elle Girildi</span>';
  const maliDgm = (s, yil) => `<button type="button" class="vr-dgm" data-is="mali-gir" data-s="${esc(s)}" data-y="${yil}" title="Ticari kâr, KKEG, istisna, geçmiş yıl zararı, mahsup ve oran"><i class="fas fa-pen"></i>Mali Veri</button>`;
  VR.islemler['mali-gir'] = async el => penMali(el.dataset.s, +el.dataset.y);

  // ---------- ÇEYREKLİK ANALİZ ----------
  let cyMod = 'donem', cyOlcu = 'tah';
  const CQ = a => Math.ceil(a / 3), QK = ['Oca – Mar', 'Nis – Haz', 'Tem – Eyl', 'Eki – Ara'];
  VR.sekmeler.ceyrek = () => {
    const yil = VR.yil, l = sayilan(), od = odemeler(), kum = cyMod === 'kum', icinde = (q, c) => kum ? q <= c : q === c;
    const rsQ = (c, f) => l.filter(r => icinde(CQ(r.ay), c) && (!f || f(r))), odQ = (c, f) => od.filter(x => icinde(CQ(x.ay), c) && (!f || f(x)));
    const tahT = c => yuvarla(topla(rsQ(c), r => (r.tah || 0) + (r.ceza || 0))), odT = c => yuvarla(topla(odQ(c), x => x.o.tutar)), kalT = c => yuvarla(topla(rsQ(c), r => Math.max(0, r.kalan || 0)));
    const buQ = yil === BU_YIL ? CQ(BU_AY) : 0;
    const kpis = `<div class="vr-oz-kpi dort">${[1, 2, 3, 4].map(c => { const t = tahT(c), o = odT(c), onc = c > 1 && !kum ? tahT(c - 1) : 0; return kutu(`${c}. Çeyrek · ${QK[c - 1]}${kum ? ' (Kümülatif)' : ''}${c === buQ ? ' · İçinde Bulunulan' : ''}`, kisa(t), `Tahakkuk ${tlM(t)}`, `Ödenen ${kisa(o)} · Kalan ${kisa(kalT(c))}${onc ? ' · Önceki Çeyreğe Göre ' + yuzde(t - onc, onc).replace('% ', t >= onc ? '% +' : '% ') : ''}`, { ac: () => penListe(`${c}. Çeyrek Tahakkukları${kum ? ' (Kümülatif)' : ''}`, String(yil), rsQ(c, r => r.veri)) }); }).join('')}</div>`;
    // yükümlülük × çeyrek
    const yukler = [...new Set(l.filter(r => r.veri).map(r => r.yuk).concat(od.map(x => x.r.tip === 'yap' ? 'Yapılandırma Taksiti' : x.r.yuk)))].sort((a, b) => (YUKM[a] ? YUKM[a].sira : 99) - (YUKM[b] ? YUKM[b].sira : 99) || a.localeCompare(b, TR));
    const odAd = x => x.r.tip === 'yap' ? 'Yapılandırma Taksiti' : x.r.yuk, deger = (y, c) => cyOlcu === 'tah' ? yuvarla(topla(rsQ(c, r => r.yuk === y), r => (r.tah || 0) + (r.ceza || 0))) : cyOlcu === 'od' ? yuvarla(topla(odQ(c, x => odAd(x) === y), x => x.o.tutar)) : yuvarla(topla(rsQ(c, r => r.yuk === y), r => Math.max(0, r.kalan || 0)));
    const hucre = (y, c) => { const v = deger(y, c); if (Math.abs(v) < 0.005) return tire; return cyOlcu === 'od' ? `<a class="vr-git" data-ac="${ac(() => penOdeme(`${y} · ${c}. Çeyrek Ödemeleri`, String(yil), odQ(c, x => odAd(x) === y)))}">${tl(v)}</a>` : `<a class="vr-git" data-ac="${ac(() => penListe(`${y} · ${c}. Çeyrek`, String(yil), rsQ(c, r => r.yuk === y && r.veri)))}">${tl(v)}</a>`; };
    const yilD = y => kum ? deger(y, 4) : yuvarla(topla([1, 2, 3, 4], c => deger(y, c))), topC = c => yuvarla(topla(yukler, y => deger(y, c))), topY = yuvarla(topla(yukler, yilD));
    const kolQ = [{ k: 'y', ad: 'Yükümlülük', v: y => y, s: 'ad' }].concat([1, 2, 3, 4].map(c => ({ k: 'q' + c, ad: `${c}. Çeyrek`, adHtml: `${c}. Çeyrek<small class="vr-alt">${kum ? 'Oca – ' + QK[c - 1].split(' – ')[1] : QK[c - 1]}</small>`, v: y => deger(y, c), h: y => hucre(y, c) })), [{ k: 't', ad: kum ? 'Yıl Sonu' : 'Yıl Toplamı', v: yilD, h: y => `<b>${yilD(y) ? tl(yilD(y)) : '—'}</b>` }, { k: 'p', ad: 'Pay', v: yilD, h: y => yuzde(yilD(y), topY) }]);
    const dipQ = { y: 'Toplam', t: tl(topY), p: topY ? yuzde(1, 1) : '—' }; [1, 2, 3, 4].forEach(c => { dipQ['q' + c] = tl(topC(c)); });
    const dgm = `<span class="vr-yil">${[['tah', 'Tahakkuk'], ['od', 'Ödenen'], ['kalan', 'Kalan Borç']].map(g => `<button type="button" data-cyolcu="${g[0]}" class="${g[0] === cyOlcu ? 'aktif' : ''}">${g[1]}</button>`).join('')}</span><span class="vr-yil">${[['donem', 'Dönemsel'], ['kum', 'Kümülatif']].map(g => `<button type="button" data-cymod="${g[0]}" class="${g[0] === cyMod ? 'aktif' : ''}">${g[1]}</button>`).join('')}</span>`;
    // geçici vergi hesabı
    const sirketler = VR.SIRKET.filter(s => uy('sirket', s) && ([1, 2, 3, 4].some(c => mv(s, yil, c)) || [1, 2, 3].some(c => gvKayit(s, yil, c))));
    const gvV = (s, c) => { const g = gvDonem(s, yil, c); return g ? (kum ? g.vergi : g.donem) : null; }, gvK = (s, c) => { const rs = (kum ? [1, 2, 3].filter(q => q <= c) : [c]).map(q => gvKayit(s, yil, q)).filter(r => r && r.tah != null); return rs.length ? yuvarla(topla(rs, r => r.tah)) : null; };
    const kolG = [{ k: 's', ad: 'Şirket', v: s => s, s: 'ad' }].concat([1, 2, 3].flatMap(c => [
      { k: 'm' + c, ad: `${c}. Çeyrek Mali Kâr`, adHtml: `${c}. Çeyrek<small class="vr-alt">Mali Kâr (Kümülatif)</small>`, v: s => (gvKum(s, yil, c) || {}).mali ?? -1e15, h: s => { const g = gvKum(s, yil, c); return g ? `<span class="${g.mali < 0 ? 'eksi' : ''}" title="Ticari kâr ${tlM(g.ticari)} + KKEG ${tlM(g.kkeg)} − istisna ${tlM(g.istisna)} = mali kâr ${tlM(g.mali)}; − geçmiş yıl zararı ${tlM(g.zarar)} = matrah ${tlM(g.matrah)}; × % ${g.oran}">${n2(g.mali)}${NB}₺</span>` : tire; } },
      { k: 'h' + c, ad: `${c}. Çeyrek Hesaplanan`, adHtml: `Hesaplanan<small class="vr-alt">Geçici Vergi${kum ? ' (Kümülatif)' : ''}</small>`, v: s => gvV(s, c) ?? -1, h: s => gvV(s, c) == null ? tire : `<b>${tl(gvV(s, c))}</b>` },
      { k: 'k' + c, ad: `${c}. Çeyrek Kayıtlı`, adHtml: 'Kayıtlı<small class="vr-alt">Tahakkuk</small>', v: s => gvK(s, c) ?? -1, h: s => { const r = gvKayit(s, yil, c); return gvK(s, c) == null ? tire : `<a class="vr-git" data-ac="${ac(() => r ? penDetay(r.rid) : null)}">${tl(gvK(s, c))}</a>`; } },
      { k: 'f' + c, ad: `${c}. Çeyrek Fark`, adHtml: 'Fark<small class="vr-alt">Hesaplanan − Kayıtlı</small>', v: s => gvV(s, c) != null && gvK(s, c) != null ? gvV(s, c) - gvK(s, c) : 0, h: s => gvV(s, c) != null && gvK(s, c) != null ? fark(yuvarla(gvV(s, c) - gvK(s, c))) : tire }]),
      [{ k: 'v', ad: 'Veri', v: s => [1, 2, 3].filter(c => mv(s, yil, c)).length, h: s => veriRozet([3, 2, 1].map(c => mv(s, yil, c)).find(Boolean)) }, { k: 'i', ad: '', v: () => '', h: s => maliDgm(s, yil) }]);
    const dipG = { s: 'Toplam' }; [1, 2, 3].forEach(c => { dipG['m' + c] = tl(yuvarla(topla(sirketler, s => (gvKum(s, yil, c) || {}).mali))); dipG['h' + c] = tl(yuvarla(topla(sirketler, s => gvV(s, c)))); dipG['k' + c] = tl(yuvarla(topla(sirketler, s => gvK(s, c)))); dipG['f' + c] = isaretli(yuvarla(topla(sirketler.filter(s => gvV(s, c) != null && gvK(s, c) != null), s => gvV(s, c) - gvK(s, c)))); });
    const ekle = VR.SIRKET.filter(s => uy('sirket', s) && !sirketler.includes(s));
    $('#vrP-ceyrek').innerHTML = kpis + kart('Çeyreklik Vergi Ve SGK Yükümlülükleri', `${yil} · ${kum ? 'Yılbaşından Kümülatif' : 'Döneme Özel'} · ${cyOlcu === 'tah' ? 'Tahakkuk (Rapor Ayına Göre)' : cyOlcu === 'od' ? 'Ödenen (Ödeme Tarihine Göre)' : 'Kalan Borç'}`, tabloHtml('ceyrek', kolQ, yukler, dipQ, { ex: 'Çeyreklik Yükümlülükler' }), { sag: dgm })
      + kart('Geçici Vergi Hesabı', `${yil} · Kümülatif Mali Kâr × Oran − Önceki Dönemler · IV. Dönem Geçici Vergi Beyanı Yoktur (Yıl Sonu Beyannamesiyle Kapanır)`, tabloHtml('gecici', kolG, sirketler, dipG, { ex: 'Geçici Vergi Hesabı' }), { sag: ekle.length ? `<select class="vr-gir" id="vrMaliSirket" style="width:auto"><option value="">Mali Veri Girilecek Şirket…</option>${ekle.map(s => `<option>${esc(s)}</option>`).join('')}</select>` : '' });
  };

  // ---------- YIL SONU VERGİ ANALİZİ VE PROJEKSİYONU ----------
  VR.sekmeler.yilsonu = () => {
    const yil = VR.yil, rows = VR.SIRKET.filter(s => uy('sirket', s)).map(s => ({ s, y: yilSonu(s, yil), tahGv: gvTahakkuk(s, yil), odGv: gvOdenen(s, yil) })).filter(x => x.y || x.tahGv), dolu = rows.filter(x => x.y), T = f => yuvarla(topla(dolu, x => f(x.y)));
    const ticari = T(y => y.ticari), mali = T(y => y.mali), vergi = T(y => y.vergi), odenen = T(y => y.odenen), mahsup = T(y => y.mahsup), net = T(y => y.net), gvKalan = yuvarla(topla(rows, x => Math.max(0, x.tahGv - x.odGv))), proj = dolu.filter(x => x.y.proj).length, vadeKv = VR.vadeHesap(yil + 1, 4, 'son');
    const kpis = `<div class="vr-oz-kpi alti">${kutu('Tahmini Mali Kâr', kisa(mali), tlM(mali), `Ticari Kâr ${kisa(ticari)} · ${dolu.length} Şirket`, { kotu: mali < 0 })}${kutu('Hesaplanan Kurumlar Vergisi', kisa(vergi), tlM(vergi), `Matrah ${kisa(T(y => y.matrah))}`)}${kutu('Ödenen Geçici Vergi', kisa(odenen), tlM(odenen), `Tahakkuk Eden ${kisa(yuvarla(topla(rows, x => x.tahGv)))}${gvKalan ? ' · Ödenmemiş ' + kisa(gvKalan) : ''}`)}${kutu('Tahmini Net Kurumlar Vergisi', kisa(net), tlM(net), `Mahsup Edilecek ${kisa(mahsup)}`, { kotu: net > 0 })}${kutu('Efektif Vergi Oranı', ticari > 0 ? yuzde(vergi, ticari) : '—', 'Kurumlar Vergisi ÷ Ticari Kâr', ticari > 0 ? 'Grup Ortalaması' : 'Ticari Kâr Yok')}${kutu('Yıl Sonu Tahmini Nakit Çıkışı', kisa(net + gvKalan), tlM(net + gvKalan), `Net Vergi ${trh(vadeKv)}${gvKalan ? ' · Ödenmemiş Geçici ' + kisa(gvKalan) : ''}`)}</div>`;
    const p = (x, f, sinif) => x.y ? `<span class="${sinif && f(x.y) < 0 ? 'eksi' : ''}">${n2(f(x.y))}${NB}₺</span>` : tire, sv = (x, f) => x.y ? f(x.y) : -1e15;
    const kol = [{ k: 's', ad: 'Şirket', v: x => x.s, s: 'ad' }, { k: 'tk', ad: 'Ticari Kâr / Zarar', v: x => sv(x, y => y.ticari), h: x => p(x, y => y.ticari, true) }, { k: 'kk', ad: 'Kanunen Kabul Edilmeyen Giderler', v: x => sv(x, y => y.kkeg), h: x => p(x, y => y.kkeg) }, { k: 'is', ad: 'İstisna Ve İndirimler', v: x => sv(x, y => y.istisna), h: x => p(x, y => y.istisna) },
      { k: 'mk', ad: 'Mali Kâr / Zarar', v: x => sv(x, y => y.mali), h: x => x.y ? `<b>${p(x, y => y.mali, true)}</b>` : tire }, { k: 'gz', ad: 'Mahsup Edilen Geçmiş Yıl Zararı', v: x => sv(x, y => y.zarar), h: x => p(x, y => y.zarar) },
      { k: 'or', ad: 'Oran', v: x => sv(x, y => y.oran), h: x => x.y ? '%' + NB + String(x.y.oran).replace('.', ',') : tire }, { k: 'kv', ad: 'Hesaplanan Kurumlar Vergisi', v: x => sv(x, y => y.vergi), h: x => x.y ? `<b>${tl(x.y.vergi)}</b>` : tire },
      { k: 'gv', ad: 'Ödenen Geçici Vergi', v: x => x.odGv, h: x => x.odGv || x.tahGv ? tl(x.odGv) + (x.tahGv - x.odGv > 0.004 ? alt(`Tahakkuk ${tlM(x.tahGv)}`) : '') : tire }, { k: 'mh', ad: 'Mahsup Edilecek Vergiler', v: x => sv(x, y => y.mahsup), h: x => x.y && x.y.mahsup ? tl(x.y.mahsup) : tire },
      { k: 'nt', ad: 'Tahmini Net Kurumlar Vergisi', v: x => sv(x, y => y.net), h: x => x.y ? `<b class="${x.y.net > 0 ? 'eksi' : ''}">${n2(x.y.net)}${NB}₺</b>` : tire }, { k: 'ef', ad: 'Efektif Oran', v: x => x.y && x.y.efektif != null ? x.y.efektif : -1, h: x => x.y && x.y.efektif != null ? '%' + NB + x.y.efektif.toLocaleString(TR, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : tire },
      { k: 'dy', ad: 'Dayanak', v: x => x.y ? x.y.dayanak : 'z', h: x => x.y ? `<span class="vr-rz ${x.y.proj ? 'acik' : 'kapandi'}">${esc(x.y.proj ? 'Projeksiyon' : 'Yıl Sonu Verisi')}</span>` + alt((x.y.proj ? `${x.y.c}. Çeyrek × 4 ÷ ${x.y.c}` : 'Dört Çeyrek') + (x.y.ornek ? ' · Örnek' : ' · Elle')) : '<span class="vr-rz acik">Mali Veri Yok</span>', s: 'kir' }, { k: 'i', ad: '', v: () => '', h: x => maliDgm(x.s, yil) }];
    const dip = { s: 'Konsolide Toplam', tk: tl(ticari), kk: tl(T(y => y.kkeg)), is: tl(T(y => y.istisna)), mk: tl(mali), gz: tl(T(y => y.zarar)), kv: tl(vergi), gv: tl(yuvarla(topla(rows, x => x.odGv))), mh: tl(mahsup), nt: tl(net), ef: ticari > 0 ? yuzde(vergi, ticari) : '—' };
    const ekle = VR.SIRKET.filter(s => uy('sirket', s) && !rows.some(x => x.s === s));
    const dgm = (ekle.length ? `<select class="vr-gir" id="vrMaliSirket" style="width:auto"><option value="">Mali Veri Girilecek Şirket…</option>${ekle.map(s => `<option>${esc(s)}</option>`).join('')}</select>` : '') + (VR.yetki('gir') && net > 0 ? `<button type="button" class="vr-dgm" data-is="ys-nakit" title="Tahmini net kurumlar vergisini ${trh(vadeKv)} vadesiyle Nakit Akış Planlama'ya 'Vergi / SGK Tahmini' türüyle gönderir"><i class="fas fa-paper-plane"></i>Net Vergiyi Nakit Akışa Gönder</button>` : '');
    $('#vrP-yilsonu').innerHTML = kpis + kart('Yıl Sonu Vergi Analizi Ve Projeksiyonu', `${yil} Hesap Dönemi · ${proj ? proj + ' Şirkette Projeksiyon (Son Çeyrek Yıllıklandırıldı)' : 'Yıl Sonu Verisi'} · Beyan Ve Ödeme ${trh(vadeKv)}`, tabloHtml('yilsonu', kol, rows, dip, { ex: 'Yıl Sonu Projeksiyonu' }), { tam: true, sag: dgm });
  };
  VR.islemler['ys-nakit'] = async () => { const yil = VR.yil, vade = VR.vadeHesap(yil + 1, 4, 'son'), l = VR.SIRKET.filter(s => uy('sirket', s)).map(s => ({ s, y: yilSonu(s, yil) })).filter(x => x.y && x.y.net > 0); if (!l.length) return;
    if (window.confirm(`${l.length} şirketin tahmini net kurumlar vergisi (toplam ${tlM(topla(l, x => x.y.net))}) ${trh(vade)} vadesiyle Nakit Akış Planlama'ya "Vergi / SGK Tahmini" olarak gönderilsin mi?`)) await gonder('NakitTahminAktar', { aktar: true, satirlar: l.map(x => ({ sirket: x.s, yukumluluk: KV, kurum: 'GİB', donem: `${yil} Hesap Dönemi`, yil: yil + 1, ay: 4, vade, tutar: x.y.net, dayanak: 'Yıl Sonu ' + x.y.dayanak })) }); };

  // ---------- tıklama / giriş ----------
  VR.tiklama.push(t => {
    const sa = t.closest('[data-simay]'); if (sa) { const d = sa.dataset.simay === 'bu' ? new Date(BU_YIL, BU_AY - 1, 1) : new Date(BU_YIL, BU_AY, 1); simY = d.getFullYear(); simA = d.getMonth() + 1; VR.ciz(); return true; }
    const sd = t.closest('[data-simadim]'); if (sd) { const d = new Date(simY, simA - 1 + (+sd.dataset.simadim), 1); simY = d.getFullYear(); simA = d.getMonth() + 1; VR.ciz(); return true; }
    const co = t.closest('[data-cyolcu]'); if (co) { cyOlcu = co.dataset.cyolcu; VR.ciz(); return true; }
    const cm = t.closest('[data-cymod]'); if (cm) { cyMod = cm.dataset.cymod; VR.ciz(); return true; }
    return false;
  });
  VR.girdi.push((el, e) => {
    if (el.dataset.sd !== undefined) { SD[el.dataset.sd] = el.value; if (e.type === 'change') VR.ciz(); return true; }   // yazarken taslak; alandan çıkınca tablo ve kartlar yeniden hesaplanır
    if (el.id === 'vrMaliSirket') { if (e.type === 'change' && el.value) penMali(el.value, VR.yil); return true; }
    return false;
  });
})();
