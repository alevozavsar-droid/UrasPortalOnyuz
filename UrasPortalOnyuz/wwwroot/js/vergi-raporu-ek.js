// ============================================================
// VERGİ VE SGK RAPORU — EK PARÇA (1 Ara 2026, kullanıcı: "hepsini, tüm maddeleri düzelt; kusursuz, kurumsal, modern bir rapor olmalı")
//   vergi-raporu.js'in dış arayüzüne (window.VergiRaporu) bağlanır; sunucu tarafı Data/VergiRaporEk.cs.
//   · Bütün sekmelerde aynı yedi gösterge kartı (kpiCiz) · Örnek / gerçek veri anahtarı · Yönetim sunumu (tek sayfa, yazdır → PDF)
//   · Vergi Detayı: seçim kutuları, seçili toplamı, seçilenleri Nakit Akış Planlama'ya gönderme (aylık tahakkuklar), onay / nakit akış işaretleri
//   · Kontrol Listesi: şirket × yükümlülük için Beyan · Tahakkuk Fişi · Ödeme · Dekont · Onay adımları (eksik kırmızı; tıklayınca işaretle / yükle)
//   · İnceleme penceresi: Beyan Verildi / Onayla düğmeleri, Kontrol Ve Belgeler kartı (kayıt belgeleri: yükleyen, onaylayan)
//   · Yapılandırmalar: tecil ihlal göstergesi (yılda en çok N taksit aksayabilir; aksayan izleyen ay içinde ödenmeli)
//   · Vergi Planlama: gecikme maliyeti (aylık oran kullanıcıdan), SGK teşvikleri (Konsolide İK Paneli kataloğu)
//   · Bütçe (bütçe · gerçekleşen · geçen yıl · ciro → efektif vergi yükü) · Mutabakat (rapordaki kalan borç ↔ muhasebe hesap bakiyesi)
//   · Hesaplama: Bordrodan Getir · Ayarlar: sorumlular ve gecikme zammı oranı
// ============================================================
(() => {
  'use strict';
  const VR = window.VergiRaporu; if (!VR) return;
  const { $, $$, esc, n2, tl, tl0, tlM, trh, zmn, yuvarla, yuzde, topla, kisa, kisi, rozet, kart, tabloHtml, ac, penAc, penKapat, penDetay, penListe, penOdeme, gonder, sonrasi, mesaj, sayiOku, sayiYaz, slotGovde, uy, uyH, araUy, suz, sayilan, odemeler,
    AYLAR, AY12, KOL_DETAY, dipDetay, hesapAd, iso, BUGUN, BU_YIL, BU_AY } = VR;
  const TR = 'tr-TR', NB = ' ', tire = '<span class="text-muted">—</span>';
  const alt = t => `<small class="vr-alt">${t}</small>`;
  const sorumlu = yuk => { const s = (VR.EK.sorumlular || []).find(x => x.yukumluluk === yuk); return s ? s.kisi : ''; };
  const nakitK = r => r.k && r.tip === 'cari' ? (VR.NAKIT['VRG-K' + r.k.id + '|001'] || (r.k.nakitAkis ? 'Gönderildi' : '')) : '';
  const sayi = (id, ad) => { const v = sayiOku($(id).value); if (Number.isNaN(v)) { window.alert(`${ad} sayı olarak okunamadı.`); throw new Error('sayi'); } return v; };
  /** dosya yükleme (çok parçalı): yanıt ana betiğin "sonrasi" akışından geçer (veri tazelenir, açık pencere yeniden çizilir) */
  async function dosyaGonder(uc, fd) {
    let res; try { res = await fetch('/VergiRaporu/' + uc, { method: 'POST', body: fd }).then(r => r.json()); } catch (e) { window.alert('Yüklenemedi: ' + e.message); return false; }
    if (!res.ok) { window.alert(res.mesaj || 'Yüklenemedi.'); return false; }
    return sonrasi(res);
  }
  const slotForm = (r, tur, dosya) => { const s = slotGovde(r), fd = new FormData(); ['id', 'tip', 'sirket', 'yil', 'ay', 'yukumluluk', 'kurum', 'donem', 'elle'].forEach(k => fd.append(k, s[k] == null ? '' : s[k])); fd.append('tur', tur); fd.append('dosya', dosya); return fd; };
  VR.kpiGizle.push('kontrol', 'mutabakat', 'butce');

  // ---------- gösterge kartları: bütün sekmelerde Yönetim Özeti'ndeki yedi kart ----------
  const kutu = (ad, v, altMetin, o) => `<div class="vr-oz-k${o.kotu ? ' kotu' : ''}"${o.ac ? ` data-ac="${ac(o.ac)}"` : o.kpi ? ` data-kpi="${o.kpi}"` : ''}${o.sinif ? ` data-kf="${o.sinif}"` : ''}${o.ac || o.kpi || o.sinif ? '' : ' style="cursor:default"'} title="${esc(o.ipucu || '')}"><div class="l">${ad}</div><div class="v">${o.ham != null ? o.ham : kisa(v)}</div><div class="t">${o.tam != null ? o.tam : tlM(v)}</div>${o.ek || ''}<div class="s">${altMetin}</div></div>`;
  VR.kpiCiz = () => {
    const l = sayilan(), odTum = odemeler(), tah = topla(l, r => (r.tah || 0) + (r.ceza || 0)), od = topla(odTum, x => x.o.tutar), odRow = topla(l, r => r.nakit + r.mahsup), kalan = topla(l, r => r.kalan);
    const gec = l.filter(r => r.durum === 'Gecikmiş'), yakin = l.filter(r => r.kalan > 0 && r.gun != null && r.gun >= 0 && r.gun <= 30), enYakin = yakin.reduce((m, r) => !m || r.vade < m ? r.vade : m, '');
    const yapR = VR.YAP.filter(r => uy('sirket', r.sirket)), yapGec = yapR.filter(r => r.durum === 'Gecikmiş'), yapSay = new Set(yapR.map(r => r.k.yapId)).size;
    const bkL = odTum.filter(x => x.o.tur !== 'Mahsup'), mhL = odTum.filter(x => x.o.tur === 'Mahsup'), bkT = topla(bkL, x => x.o.tutar), mhT = topla(mhL, x => x.o.tutar);
    return kutu('Toplam Tahakkuk', tah, `${l.filter(r => r.veri).length.toLocaleString(TR)} Kayıt · Ceza / Faiz ${kisa(topla(l, r => r.ceza))}`, { kpi: 'detay' })
      + kutu('Ödenen (Banka / Kasa)', bkT, `${yuzde(bkT, od)} · ${bkL.length.toLocaleString(TR)} Ödeme`, { ac: () => penOdeme('Ödenen (Banka / Kasa)', String(VR.yil), bkL) })
      + kutu('Mahsup Edilen', mhT, `${yuzde(mhT, od)} · ${mhL.length.toLocaleString(TR)} Mahsup`, { ac: () => penOdeme('Mahsup Edilen', String(VR.yil), mhL) })
      + kutu('Kalan Net Borç', kalan, `Ödeme Oranı ${yuzde(odRow, tah)}`, { kpi: 'acik' })
      + kutu('Vadesi Geçmiş Borç', topla(gec, r => r.kalan), `${gec.length} Satır Ödenmedi`, { kpi: 'gecikmis', kotu: gec.length > 0 })
      + kutu('30 Gün İçinde Vadesi Gelen', topla(yakin, r => r.kalan), yakin.length ? `${yakin.length} Satır · En Yakın ${trh(enYakin)}` : 'Yaklaşan Vade Yok', { kpi: 'yakin' })
      + kutu('Yapılandırma Kalan Borç', topla(yapR, r => r.kalan), `${yapSay} Yapılandırma · ${yapGec.length} Geciken Taksit`, { kpi: 'yap', kotu: yapGec.length > 0 });
  };

  // ---------- VERGİ DETAYI: seçim + seçilenleri Nakit Akış'a gönderme ----------
  const detSec = new Set();
  const onayIkon = k => k.tahakkuk == null ? '' : k.onaylayan ? ` <i class="fas fa-circle-check vr-ok" title="Onaylayan ${esc(k.onaylayan)} · ${zmn(k.onayZamani)}"></i>` : ' <i class="far fa-clock vr-bek" title="Kayıt onay bekliyor"></i>';
  VR.sekmeler.detay = () => {
    const l = VR.detaySuz ? VR.detaySuz(suz()) : suz(), dolu = l.filter(r => r.veri).length, secilebilir = l.filter(r => r.k && r.tip === 'cari' && r.kalan > 0);   // detaySuz: "Kontrol Edilecek" boş satırlar varsayılan olarak gizli (vergi-raporu-pano.js)
    // 1 Ara 2026 (kullanıcı: "tüm satırların başına kutucuk koy; rahatlıkla toplanıp Nakit Akış'a gidebilmeli"): seçim satır kimliğiyle (rid) tutulur → HER satırda kutucuk; seçilenler toplanır, Nakit Akış'a yalnız kalan borcu olan tahakkuklar gider (öbürleri atlanır ve söylenir)
    const ridler = new Set(l.map(r => r.rid)); [...detSec].forEach(id => { if (!ridler.has(id)) detSec.delete(id); });
    const secR = l.filter(r => detSec.has(r.rid)), secG = secR.filter(r => secilebilir.includes(r)), gonderilen = l.filter(r => r.k && r.k.nakitAkis);
    const kol = [{ k: 'sec', ad: 'Seç', adHtml: `<label class="vr-tum" title="Listedeki bütün satırları seç / bırak"><input type="checkbox" data-dsec-tum${l.length && secR.length === l.length ? ' checked' : ''}>Tümü</label>`, v: r => detSec.has(r.rid) ? 0 : 1, h: r => `<input type="checkbox" data-dsec="${esc(r.rid)}"${detSec.has(r.rid) ? ' checked' : ''} title="Seç">` }]
      .concat(KOL_DETAY.filter(c => !['uyg', 'gun', 'ay', 'sonOdeme', 'kurum', 'ceza', 'hesap'].includes(c.k)).map(c =>
        c.k === 'yuk' ? Object.assign({}, c, { h: r => esc(r.yuk) + (r.elle ? ' <span class="vr-rz">Ek Satır</span>' : '') + `<small class="vr-alt" title="${esc(r.hesap.map(VR.hesapTam).join('\n'))}">${esc([r.kurum].concat(r.hesap).join(' · '))}</small>` })
        : c.k === 'tah' ? Object.assign({}, c, { h: r => tl(r.tah) + (r.ceza ? alt(`+ Ceza / Faiz ${tlM(r.ceza)}`) : '') })
        : c.k === 'donem' ? Object.assign({}, c, { v: r => r.ay * 100 + (VR.YUKM[r.yuk] ? VR.YUKM[r.yuk].sira : 99), h: r => esc(r.donem) + alt(`Rapor Ayı ${AYLAR[r.ay - 1] || '—'}`) })
        : c.k === 'nakit' ? Object.assign({}, c, { h: r => tl0(r.nakit) + (r.sonOdeme ? alt(trh(r.sonOdeme)) : '') })
        : c.k === 'vade' ? Object.assign({}, c, { h: r => trh(r.vade) + (r.gun != null ? alt(r.gun < 0 ? -r.gun + ' Gün Gecikti' : r.gun + ' Gün Kaldı') : '') })
        : c.k === 'islem' ? Object.assign({}, c, { h: r => `<span${r.mahsupImkan ? ` title="Aynı kurumdaki fazla ödemeden ${tlM(r.mahsupImkan)} mahsup edilebilir"` : ''}>${rozet(r.islem)}</span>` + (nakitK(r) ? alt('Nakit Akış: ' + esc(nakitK(r))) : '') })
        : c.k === 'giren' ? Object.assign({}, c, { h: r => r.k ? kisi(r.k.giren, r.k.girisZamani).replace('<small', onayIkon(r.k) + '<small') : tire })
        : c.k === 'fis' ? Object.assign({}, c, { s: 'kir g2' })
        : c));
    const secDip = secR.length ? `<tr class="vr-secili"><td></td><td>Seçili · ${secR.length} Satır</td><td></td><td></td><td></td><td>${tl(yuvarla(topla(secR, r => (r.tah || 0) + (r.ceza || 0))))}</td><td>${tl0(yuvarla(topla(secR, r => r.nakit)))}</td><td>${tl0(yuvarla(topla(secR, r => r.mahsup)))}</td><td>${tl(yuvarla(topla(secR, r => r.kalan)))}</td><td colspan="${kol.length - 9}"></td></tr>` : '';
    const dgm = (secR.length ? `<span class="vr-rz acik" style="font-size:.78rem" title="Nakit Akış'a gönderilebilecek (kalan borcu olan) ${secG.length} satır">Seçili ${secR.length} Satır · Kalan ${tlM(topla(secR, r => Math.max(0, r.kalan || 0)))}</span>` : '')
      + `<button type="button" class="vr-dgm${secR.length ? ' acik' : ''}" data-is="det-nakit" data-aktar="1" title="Seçili tahakkukları Nakit Akış Planlama › Planlı Ödemeler'e gönderir; orada onaylanınca rapora geçer"><i class="fas fa-paper-plane"></i>Seçilenleri Nakit Akışa Gönder</button>`
      + (gonderilen.length ? `<a class="vr-dgm" href="/Rapor79" target="_blank" rel="noopener" title="${gonderilen.length} tahakkuk gönderildi · Nakit Akış Planlama › Yeni Ödeme Kaydı › Planlı Ödemeler'de onaylayın"><i class="fas fa-arrow-up-right-from-square"></i>Planlı Ödemeler'de Aç</a><button type="button" class="vr-dgm" data-is="det-nakit" data-aktar="0"><i class="fas fa-rotate-left"></i>${secR.some(r => r.k && r.k.nakitAkis) ? 'Seçilenleri Geri Al' : 'Gönderilenleri Geri Al'}</button>` : '');
    $('#vrP-detay').innerHTML = kart('Tahakkuk ve Ödeme Detayı', `${l.length.toLocaleString(TR)} Satır · ${dolu.toLocaleString(TR)} Kayıtlı`,
      tabloHtml('detay', kol, l, dipDetay(l), { rid: r => r.rid, sinif: r => (r.sayilir ? '' : 'pasif') + (detSec.has(r.rid) ? ' secili' : ''), ex: 'Vergi Detayı' }).replace('</tfoot>', secDip + '</tfoot>'), { tam: true, sag: dgm });
  };
  VR.islemler['det-nakit'] = async el => {
    const l = suz(), secTum = l.filter(r => detSec.has(r.rid)), secR = secTum.filter(r => r.k && r.tip === 'cari' && r.kalan > 0), atlanan = secTum.length - secR.length;
    if (el.dataset.aktar !== '1') {
      const geri = (secTum.length ? secTum : l).filter(r => r.k && r.k.nakitAkis); if (!geri.length) { mesaj('info', 'Seçili satırlar arasında Nakit Akış\'a gönderilmiş olan yok.'); return; }
      if (window.confirm(`${geri.length} tahakkuk Nakit Akış'tan geri alınsın mı? Ödenmemiş satırlar kaldırılır.`) && await gonder('NakitAktarKayit', { satirlar: geri.map(r => ({ id: r.k.id })), aktar: false })) { detSec.clear(); VR.ciz(); }
      return;
    }
    if (!secTum.length) { mesaj('warning', 'Önce gönderilecek satırları seçin; hepsi için başlıktaki "Tümü" kutusunu işaretleyin.'); return; }
    if (!secR.length) { mesaj('warning', 'Seçili ' + secTum.length + ' satırda Nakit Akış\'a gönderilecek kalan borç yok (tahakkuku girilmemiş ya da kapanmış satırlar gönderilmez).'); return; }
    const tanimsiz = [...new Set(secR.map(r => r.sirket).filter(s => !VR.NAKIT_SIRKET.includes(s)))], vadeler = secR.map(r => r.vade).filter(Boolean).sort();
    VR.acik = null;
    penAc('Nakit Akışa Gönder', `${secR.length} Tahakkuk · ${tlM(topla(secR, r => r.kalan))}${atlanan ? ` · ${atlanan} Satır Atlanır (Kalan Borç Yok)` : ''}`, `<div class="vr-kart"><div class="vr-form">
      <label>Gönderilecek<span class="salt">${secR.length} Tahakkuk · ${tlM(topla(secR, r => r.kalan))}</span></label><label>İlk / Son Vade<span class="salt">${vadeler.length ? trh(vadeler[0]) + ' → ' + trh(vadeler[vadeler.length - 1]) : '—'}</span></label>
      ${tanimsiz.length ? `<label class="genis">Ödeyen Şirket (${esc(tanimsiz.join(', '))} İçin)<select id="vdnSirket"><option value="">Seçin…</option>${VR.NAKIT_SIRKET.map(s => `<option>${esc(s)}</option>`).join('')}</select></label>` : '<label class="genis">Ödeyen Şirket<span class="salt">Her Satır Kendi Şirketinin Nakit Akışına Yazılır</span></label>'}
      <label class="tam">Akış<span class="salt">Tahakkuklar Havale / EFT Satırı Olarak Nakit Akış Planlama › Yeni Ödeme Kaydı › Planlı Ödemeler'e Düşer; Orada Onaylanınca Rapora Geçer. Nakit Akış'ta Ödendi İşaretlenen Satır Bu Rapora Ödeme Olarak Geri Yazılır.</span></label></div>
      <div class="vr-form-alt"><button type="button" class="vr-dgm ana" data-is="det-nakit-onay"><i class="fas fa-paper-plane"></i>Gönder</button><button type="button" class="vr-dgm" data-is="pen-kapat">Vazgeç</button></div></div>`);
  };
  VR.islemler['det-nakit-onay'] = async () => {
    const s = $('#vdnSirket'); if (s && !s.value) { window.alert('Ödeyen şirket seçilmeli.'); return; }
    const secR = suz().filter(r => detSec.has(r.rid) && r.k && r.tip === 'cari' && r.kalan > 0);
    if (await gonder('NakitAktarKayit', { satirlar: secR.map(r => ({ id: r.k.id, vade: r.vade })), aktar: true, sirket: s ? s.value : '' })) { detSec.clear(); penKapat(); VR.ciz(); }
  };

  // ---------- KONTROL LİSTESİ ----------
  let kontrolAy = new Date().getDate() >= 20 ? BU_AY : Math.max(1, BU_AY - 1), kontrolF = '', bekleyenBelge = null;
  const belgeVar = (k, re) => !!k && (k.belgeler || []).some(b => re.test(b.tur));
  /** adım durumları: ok · yok · kismi · na (tahakkuk 0 / devreden ise ödeme ve dekont gerekmez) */
  function adimlar(r) {
    const k = r.k, odGerek = !(r.veri && (r.tah || 0) + (r.ceza || 0) === 0);
    const a = { beyan: k && k.beyanVeren ? 'ok' : 'yok', fis: belgeVar(k, /Tahakkuk/i) ? 'ok' : 'yok', odeme: !odGerek ? 'na' : r.veri && r.kalan <= 0 ? 'ok' : r.nakit + r.mahsup > 0 ? 'kismi' : 'yok', dekont: !odGerek ? 'na' : belgeVar(k, /Dekont/i) ? 'ok' : 'yok', onay: k && k.onaylayan ? 'ok' : 'yok' };
    const dort = [a.beyan, a.fis, a.odeme, a.dekont].filter(x => x !== 'na'); a.tamam = dort.filter(x => x === 'ok').length; a.gerek = dort.length; return a;
  }
  const ADIM = { ok: 'fa-circle-check', yok: 'fa-circle-xmark', kismi: 'fa-circle-half-stroke', na: 'fa-minus' };
  const adimH = (d, ipucu, oz) => `<span class="vr-adim ${d}"${oz ? ' ' + oz : ''} title="${esc(ipucu)}"><i class="fas ${ADIM[d]}"></i></span>`;
  VR.sekmeler.kontrol = () => {
    const tum = VR.ROWS.filter(r => r.ay === kontrolAy && r.sayilir && (r.uyg === 'Uygulanır' || r.veri) && uy('sirket', r.sirket) && uy('yuk', r.yuk) && uy('kurum', r.kurum) && uyH(r.hesap) && araUy(r.sirket, r.yuk, r.donem, sorumlu(r.yuk)));
    tum.forEach(r => { r._a = adimlar(r); });
    const F = { beyan: r => r._a.beyan === 'yok', fis: r => r._a.fis === 'yok', odeme: r => r._a.odeme === 'yok' || r._a.odeme === 'kismi', dekont: r => r._a.dekont === 'yok', onay: r => r._a.onay === 'yok' && r.tah != null, tamam: r => r._a.tamam === r._a.gerek };
    const rows = kontrolF && F[kontrolF] ? tum.filter(F[kontrolF]) : tum, say = k => tum.filter(F[k]).length, N = tum.length;
    const kk = (ad, n, altMetin, f, kotu) => kutu(ad, n, altMetin, { sinif: f, ham: n.toLocaleString(TR), tam: kontrolF === f ? 'Yalnız Bunlar Gösteriliyor' : 'Tıklayınca Süz', kotu: kotu && n > 0, ipucu: 'Tıklayınca yalnız bu satırlar; yeniden tıklayınca hepsi' });
    const kpis = `<div class="vr-oz-kpi alti">${kk('Tamamlanan', say('tamam'), `${N} Satırdan · ${yuzde(say('tamam'), N)}`, 'tamam', false)}${kk('Beyanı Verilmeyen', say('beyan'), 'Beyan Verildi İşareti Yok', 'beyan', true)}${kk('Tahakkuk Fişi Eksik', say('fis'), 'Belge Yüklenmedi', 'fis', true)}${kk('Ödenmeyen', say('odeme'), tlM(topla(tum.filter(F.odeme), r => r.kalan)), 'odeme', true)}${kk('Dekontu Eksik', say('dekont'), 'Ödeme Dekontu Yüklenmedi', 'dekont', true)}${kk('Onay Bekleyen', say('onay'), 'Giren Ve Onaylayan Ayrı Kişi', 'onay', true)}</div>`;
    const tik = (r, is, ek) => `data-is="${is}" data-rid="${esc(r.rid)}"${ek || ''}`;
    const kol = [{ k: 'sirket', ad: 'Şirket', v: r => r.sirket, s: 'ad' }, { k: 'yuk', ad: 'Yükümlülük', v: r => r.yuk, h: r => esc(r.yuk) + alt(esc(r.donem)) }, { k: 'sor', ad: 'Sorumlu', v: r => sorumlu(r.yuk) || '—' },
      { k: 'vade', ad: 'Kesin Vade', v: r => r.vade, h: r => trh(r.vade) + (r.vade ? alt(VR.gunFark(r.vade) < 0 ? -VR.gunFark(r.vade) + ' Gün Geçti' : VR.gunFark(r.vade) + ' Gün Kaldı') : '') },
      { k: 'beyan', ad: 'Beyan', v: r => r._a.beyan, h: r => adimH(r._a.beyan, r._a.beyan === 'ok' ? `Beyan verildi · ${r.k.beyanVeren} · ${zmn(r.k.beyanZamani)} (tıklayınca işareti kaldır)` : 'Beyan verildi olarak işaretle', tik(r, 'k-beyan')) },
      { k: 'fis', ad: 'Tahakkuk Fişi', v: r => r._a.fis, h: r => r._a.fis === 'ok' ? adimH('ok', 'Tahakkuk fişi yüklü · tıklayınca inceleme', `data-ac="${ac(() => penDetay(r.rid))}"`) : adimH('yok', 'Tahakkuk fişini yükle (PDF / resim)', tik(r, 'k-belge', ' data-tur="Tahakkuk Fişi"')) },
      { k: 'odeme', ad: 'Ödeme', v: r => r._a.odeme, h: r => adimH(r._a.odeme, r._a.odeme === 'na' ? 'Tahakkuk 0 / devreden: ödeme gerekmez' : r._a.odeme === 'ok' ? 'Tamamı ödendi / mahsup edildi' : r._a.odeme === 'kismi' ? 'Kısmi ödeme' : 'Ödenmedi', `data-ac="${ac(() => penDetay(r.rid))}"`) },
      { k: 'dekont', ad: 'Dekont', v: r => r._a.dekont, h: r => r._a.dekont === 'na' ? adimH('na', 'Ödeme gerekmediği için dekont da gerekmez') : r._a.dekont === 'ok' ? adimH('ok', 'Dekont yüklü · tıklayınca inceleme', `data-ac="${ac(() => penDetay(r.rid))}"`) : adimH('yok', 'Ödeme dekontunu yükle (PDF / resim)', tik(r, 'k-belge', ' data-tur="Ödeme Dekontu"')) },
      { k: 'onay', ad: 'Kayıt Onayı', v: r => r._a.onay, h: r => r._a.onay === 'ok' ? adimH('ok', `Onaylayan ${r.k.onaylayan} · ${zmn(r.k.onayZamani)}`) : r.tah == null ? adimH('na', 'Tahakkuk girilmeden onaylanamaz') : (r.k.guncelleyen || r.k.giren) === VR.KULLANICI ? adimH('yok', 'Onay bekliyor · kaydı siz girdiniz / düzelttiniz; onayı başka bir kullanıcı vermeli') : adimH('yok', `Onayla (giren ${r.k.giren})`, tik(r, 'k-onay')) },
      { k: 'tamam', ad: 'Tamamlanma', v: r => r._a.gerek ? r._a.tamam / r._a.gerek : 1, h: r => `<span class="vr-oz-oran"><i><b style="width:${r._a.gerek ? r._a.tamam / r._a.gerek * 100 : 100}%"></b></i>${r._a.tamam}${NB}/${NB}${r._a.gerek}</span>` },
      { k: 'kalan', ad: 'Kalan Borç', v: r => r.kalan ?? -1, h: r => r.kalan == null ? tire : `<b>${tl(r.kalan)}</b>` }];
    const okS = k => `${rows.filter(r => r._a[k] === 'ok').length}${NB}/${NB}${rows.filter(r => r._a[k] !== 'na').length}`;
    const aylar = `<span class="vr-yil">${AY12.map(a => `<button type="button" data-kay="${a}" class="${a === kontrolAy ? 'aktif' : ''}">${AYLAR[a - 1]}</button>`).join('')}</span>`;
    $('#vrP-kontrol').innerHTML = kpis + kart('Beyanname Ve Ödeme Kontrol Listesi', `Rapor Ayı ${AYLAR[kontrolAy - 1]} ${VR.yil} · ${rows.length} Satır${kontrolF ? ' · Süzülmüş' : ''}`,
      tabloHtml('kontrol', kol, rows, { sirket: 'Toplam', beyan: okS('beyan'), fis: okS('fis'), odeme: okS('odeme'), dekont: okS('dekont'), onay: okS('onay'), kalan: tl(yuvarla(topla(rows, r => r.kalan))) }, { rid: r => r.rid, ex: 'Kontrol Listesi' }), { tam: true, sag: aylar })
      + '<input type="file" id="vrKDosya" accept=".pdf,.png,.jpg,.jpeg" hidden>';
  };
  const kayitIslem = (r, islem) => gonder('KayitIslem', { kayit: slotGovde(r), islem });
  VR.islemler['k-beyan'] = async el => { const r = VR.RM.get(el.dataset.rid); if (!r) return; if (r.k && r.k.beyanVeren) { if (window.confirm(`${r.sirket} · ${r.yuk} · ${r.donem}: beyan verildi işareti kaldırılsın mı?`)) await kayitIslem(r, 'beyanKaldir'); } else await kayitIslem(r, 'beyan'); };
  VR.islemler['k-onay'] = async el => { const r = VR.RM.get(el.dataset.rid); if (r && window.confirm(`${r.sirket} · ${r.yuk} · ${r.donem}: ${tlM(r.tah || 0)} tahakkuk onaylansın mı?`)) await kayitIslem(r, 'onay'); };
  VR.islemler['k-belge'] = async el => { bekleyenBelge = { rid: el.dataset.rid, tur: el.dataset.tur }; const g = $('#vrKDosya'); if (g) { g.value = ''; g.click(); } };

  // ---------- inceleme penceresi: beyan / onay düğmeleri + Kontrol Ve Belgeler kartı ----------
  VR.penDgm = r => {
    if (r.tip !== 'cari') return ''; const k = r.k;
    return `<button type="button" class="vr-dgm" data-is="p-beyan"><i class="fas fa-file-signature"></i>${k && k.beyanVeren ? 'Beyan İşaretini Kaldır' : 'Beyan Verildi'}</button>`
      + (k && k.tahakkuk != null ? `<button type="button" class="vr-dgm" data-is="p-onay"${!k.onaylayan && (k.guncelleyen || k.giren) === VR.KULLANICI ? ' disabled title="Kaydı siz girdiniz / düzelttiniz; onayı başka bir kullanıcı vermeli" style="opacity:.5;cursor:not-allowed"' : ''}><i class="fas fa-user-check"></i>${k.onaylayan ? 'Onayı Kaldır' : 'Onayla'}</button>` : '');
  };
  VR.penSag = r => {
    const k = r.k, bl = k ? (k.belgeler || []) : [], cari = r.tip === 'cari';
    const kv = (a, v) => `<div><span class="k">${a}</span><span class="v">${v || '—'}</span></div>`;
    const bilgi = `<div class="vr-kv iki">${cari ? kv('Beyan', k && k.beyanVeren ? `${esc(k.beyanVeren)} · ${zmn(k.beyanZamani)}` : '<span class="vr-rz acik">Verilmedi</span>') + kv('Kayıt Onayı', k && k.onaylayan ? `${esc(k.onaylayan)} · ${zmn(k.onayZamani)}` : k && k.tahakkuk != null ? '<span class="vr-rz acik">Onay Bekliyor</span>' : '') + kv('Sorumlu', esc(sorumlu(r.yuk))) : ''}
      ${kv('Nakit Akış', cari ? esc(nakitK(r)) || 'Gönderilmedi' : r.tip === 'yap' ? esc(VR.NAKIT['VRG-' + String(k.yapId).padStart(3, '0') + '|' + String(k.taksitNo).padStart(3, '0')] || (k.nakitAkis ? 'Gönderildi' : 'Gönderilmedi')) : '')}${kv('Veri Kaynağı', !k ? '' : k.ornek ? 'Örnek Kayıt' : k.kaynak === 'Bordro' ? 'Konsolide İK Paneli Bordrosu' : 'Elle Giriş')}</div>`;
    const kol = [{ k: 'ad', ad: 'Belge', v: b => b.ad, h: b => `<a class="vr-git" href="/VergiRaporu/Belge?id=${b.id}" target="_blank" rel="noopener" title="Yeni sekmede aç">${esc(b.ad)}</a>` + alt(`${esc(b.tur)} · ${Math.max(1, Math.round(b.boyut / 1024)).toLocaleString(TR)} KB`), s: 'kir' },
      { k: 'yuk', ad: 'Yükleyen', v: b => b.yukleyen, h: b => kisi(b.yukleyen, b.yuklemeZamani) }, { k: 'onay', ad: 'Onaylayan', v: b => b.onaylayan || '', h: b => b.onaylayan ? kisi(b.onaylayan, b.onayZamani) : '<span class="vr-rz acik">Onay Bekliyor</span>' },
      { k: 'is', ad: '', v: () => '', h: b => `${b.onaylayan ? `<button type="button" class="vr-dgm" data-is="kb-islem" data-i="onayKaldir" data-o="${b.id}">Onayı Kaldır</button>` : `<button type="button" class="vr-dgm ana" data-is="kb-islem" data-i="onay" data-o="${b.id}"><i class="fas fa-check"></i>Onayla</button>`} <button type="button" class="vr-sil" data-is="kb-islem" data-i="sil" data-o="${b.id}" title="Belgeyi sil"><i class="fas fa-xmark"></i></button>` }];
    return kart('Kontrol Ve Belgeler', bl.length ? `${bl.length} Belge · ${bl.filter(b => b.onaylayan).length} Onaylı` : 'Belge Yüklenmedi', bilgi + tabloHtml(null, kol, bl, null)
      + `<div class="vr-form-alt" style="padding-top:10px"><select class="vr-gir" id="vkbTur" style="width:auto"><option>Tahakkuk Fişi</option><option>Ödeme Dekontu</option><option>Beyanname</option><option>Diğer</option></select><input type="file" id="vkbDosya" accept=".pdf,.png,.jpg,.jpeg" class="vr-gir" style="width:auto;flex:1;min-width:0"><button type="button" class="vr-dgm ana" data-is="kb-yukle"><i class="fas fa-upload"></i>Yükle</button></div>`);
  };
  VR.islemler['p-beyan'] = async () => { const r = VR.acik; if (r) await kayitIslem(r, r.k && r.k.beyanVeren ? 'beyanKaldir' : 'beyan'); };
  VR.islemler['p-onay'] = async () => { const r = VR.acik; if (r) await kayitIslem(r, r.k && r.k.onaylayan ? 'onayKaldir' : 'onay'); };
  VR.islemler['kb-islem'] = async el => { if (el.dataset.i === 'sil' && !window.confirm('Belge silinsin mi? Silme işlemi günlüğe yazılır.')) return; await gonder('BelgeIslem', { id: +el.dataset.o, islem: el.dataset.i }); };
  VR.islemler['kb-yukle'] = async () => { const r = VR.acik, f = $('#vkbDosya').files[0]; if (!r) return; if (!f) { window.alert('Dosya seçilmedi.'); return; } await dosyaGonder('KayitBelgeYukle', slotForm(r, $('#vkbTur').value, f)); };

  // ---------- YAPILANDIRMA: tecil ihlal göstergesi ----------
  VR.ihlal = p => {
    const t = VR.YAP.filter(r => r.k.yapId === p.id), hak = p.ihlalHakki == null ? 2 : p.ihlalHakki;
    const aks = t.filter(r => r.vade && r.vade < BUGUN && (r.kalan > 0 || (r.sonOdeme && r.sonOdeme > r.vade)));
    const yilSay = {}; aks.forEach(r => { const y = r.vade.slice(0, 4); yilSay[y] = (yilSay[y] || 0) + 1; });
    const buYil = yilSay[String(BU_YIL)] || 0, enCok = Math.max(0, ...Object.values(yilSay));
    const izleyenAySonu = v => { const d = new Date(v + 'T00:00:00'); return iso(new Date(d.getFullYear(), d.getMonth() + 2, 0)); };
    const bozan = aks.filter(r => (r.kalan > 0 && izleyenAySonu(r.vade) < BUGUN) || (r.sonOdeme && r.sonOdeme > izleyenAySonu(r.vade)));
    const d = bozan.length || enCok > hak ? ['İhlal', 'gecikmis', 3] : enCok === hak && hak > 0 ? ['Hak Doldu', 'acik', 2] : enCok > 0 ? ['Aksama Var', 'acik', 1] : ['Uygun', 'kapandi', 0];
    const ipucu = `Bir takvim yılında en çok ${hak} taksit süresinde ödenmeyebilir; aksayan taksit izleyen ay içinde ödenmelidir. ${BU_YIL}: ${buYil} taksit aksadı${bozan.length ? ' · ' + bozan.length + ' taksit izleyen ay içinde de ödenmedi' : ''}. Girilen ödemelere göre hesaplanır.`;
    return { sira: d[2] * 100 + buYil, durum: d[0], html: `<span class="vr-rz ${d[1]}" title="${esc(ipucu)}">${d[0]}</span>` + alt(`${buYil}${NB}/${NB}${hak} Hak Kullanıldı`) };
  };

  // ---------- VERGİ PLANLAMA: gecikme maliyeti + SGK teşvikleri ----------
  let TESVIK = null, tesvikIstendi = false;
  function gecikmeKart() {
    // gecikmiş kalemler tek tanımdan (vergi-raporu-pano.js › borcModel): bütün yılların gecikmiş tahakkukları + geciken taksitler + vadesi girilmiş geçmiş dönem borçları
    const oran = VR.EK.gecikmeOrani, rows = (VR.borcModel ? VR.borcModel().gecikmis.filter(r => r.vade) : sayilan().filter(r => r.durum === 'Gecikmiş').concat(VR.YAP.filter(r => uy('sirket', r.sirket) && r.durum === 'Gecikmiş'))).slice().sort((a, b) => b.kalan - a.kalan);
    const bugun = new Date(BUGUN + 'T00:00:00'), ekGun = Math.round((new Date(bugun.getFullYear(), bugun.getMonth() + 1, 0) - bugun) / 86400000);
    const gunluk = r => { const a = zam(r, -r.gun + 1), b = zam(r, -r.gun); return a == null || b == null ? null : yuvarla(a - b); };   // bugünün oranıyla bir günün maliyeti
    // 1 Ara 2026: oran tarihçesi (Ayarlar) varsa her gün kendi döneminin oranıyla hesaplanır (VR.zamHesap, vergi-raporu-pano.js); yoksa tek oran
    const zam = (r, gun) => VR.zamHesap ? VR.zamHesap(r, gun) : oran == null ? null : yuvarla(r.kalan * oran / 100 * gun / 30), z = v => v == null ? tire : tl(v), oranVar = VR.zamHesap ? !!VR.oranMetin() : oran != null;
    const kol = [{ k: 'sirket', ad: 'Şirket', v: r => r.sirket, s: 'ad' }, { k: 'yuk', ad: 'Yükümlülük', v: r => r.yuk, h: r => esc(r.yuk) + alt(esc(r.donem)), s: 'kir' }, { k: 'vade', ad: 'Vade', v: r => r.vade, h: r => trh(r.vade) }, { k: 'gun', ad: 'Gecikme (Gün)', v: r => -r.gun },
      { k: 'kalan', ad: 'Kalan Borç', v: r => r.kalan, h: r => `<a class="vr-git" data-ac="${ac(() => penDetay(r.rid))}">${tl(r.kalan)}</a>` }, { k: 'bugun', ad: 'Bugüne Kadar Gecikme Maliyeti', v: r => zam(r, -r.gun) || 0, h: r => `<b>${z(zam(r, -r.gun))}</b>` },
      { k: 'aysonu', ad: 'Ay Sonunda Ödenirse', v: r => zam(r, -r.gun + ekGun) || 0, h: r => z(zam(r, -r.gun + ekGun)) }, { k: 'gunluk', ad: 'Günlük Maliyet', v: r => gunluk(r) || 0, h: r => z(gunluk(r)) }];
    const dip = { sirket: 'Toplam', kalan: tl(yuvarla(topla(rows, r => r.kalan))), bugun: z(!oranVar ? null : yuvarla(topla(rows, r => zam(r, -r.gun)))), aysonu: z(!oranVar ? null : yuvarla(topla(rows, r => zam(r, -r.gun + ekGun)))), gunluk: !oranVar ? '—' : tl(yuvarla(topla(rows, r => gunluk(r)))) };
    return kart('Gecikme Maliyeti · Bugün Ödersem / Ay Sonu Ödersem', !oranVar ? `${rows.length} Gecikmiş Kalem · Aylık Oran Girilmedi; Sağdan Girin` : `${rows.length} Gecikmiş Kalem · ${VR.oranMetin ? VR.oranMetin() : 'Aylık % ' + String(oran).replace('.', ',')} · Kalan Borç × Oran × Gün ÷ 30 · Hesap Örneğidir`,
      tabloHtml('planG', kol, rows, dip, { rid: r => r.rid, ex: 'Gecikme Maliyeti' }), { sag: `<label class="vr-satirici">Aylık Gecikme Zammı Oranı %<input class="vr-gir sayi" id="vrGzOran" value="${oran == null ? '' : String(oran).replace('.', ',')}" inputmode="decimal" placeholder="—"></label><button type="button" class="vr-dgm" data-is="gz-kaydet" data-g="#vrGzOran"><i class="fas fa-floppy-disk"></i>Kaydet</button>` });
  }
  function tesvikKart() {
    if (!TESVIK) return kart('SGK Teşvikleri', 'Konsolide İK Paneli', '<div class="vr-bos">Teşvik verisi okunuyor…</div>');
    const l = (TESVIK.satirlar || []).filter(x => x.hesap === 'Evet' && (x.secili || x.tutar > 0)), yar = l.filter(x => x.secili), yok = l.filter(x => !x.secili);
    const kol = [{ k: 'sirket', ad: 'SGK İşvereni', v: x => x.sirket, s: 'ad' }, { k: 'ad', ad: 'Teşvik', v: x => x.ad, h: x => esc(x.ad) + alt(esc(x.dayanak)), s: 'kir' }, { k: 'tur', ad: 'Tür', v: x => x.tur },
      { k: 'durum', ad: 'Durum', v: x => x.secili ? 0 : 1, h: x => x.secili ? '<span class="vr-rz kapandi">Yararlanılıyor</span>' : '<span class="vr-rz acik">Yararlanılmıyor</span>' }, { k: 'kisi', ad: 'Kapsamdaki Kişi', v: x => x.kisi, h: x => `${x.kisi}${NB}/${NB}${x.toplamKisi}` },
      { k: 'tutar', ad: 'Aylık Tutar', v: x => x.tutar, h: x => `<b class="${x.secili ? 'arti' : ''}">${tl(x.tutar)}</b>` }, { k: 'yillik', ad: 'Yıllık Karşılığı', v: x => x.tutar * 12, h: x => tl(yuvarla(x.tutar * 12)) }];
    return kart('SGK Teşvikleri · Yararlanılan Ve Yararlanılmayan', `Bordro Dönemi ${TESVIK.donem || '—'} · Yararlanılan ${tlM(topla(yar, x => x.tutar))} / Ay · Şartlar Uygunsa Yararlanılabilecek ${tlM(topla(yok, x => x.tutar))} / Ay`,
      tabloHtml('planT', kol, l, { sirket: 'Toplam', tutar: tl(yuvarla(topla(l, x => x.tutar))), yillik: tl(yuvarla(topla(l, x => x.tutar) * 12)) }, { ex: 'SGK Teşvikleri' }), { sag: '<a class="vr-dgm" href="/PersonelMaliyet" target="_blank" rel="noopener"><i class="fas fa-arrow-up-right-from-square"></i>İK Paneli\'nde Teşvik Seçimi</a>' });
  }
  VR.sekmeler.plan = () => {
    VR.cizPlan(); $('#vrP-plan').insertAdjacentHTML('beforeend', gecikmeKart() + tesvikKart());
    if (!tesvikIstendi) { tesvikIstendi = true; fetch('/VergiRaporu/Tesvik').then(r => r.json()).then(j => { TESVIK = j; if (VR.aktif === 'plan') VR.ciz(); }).catch(() => { TESVIK = { satirlar: [] }; }); }
  };
  VR.islemler['gz-kaydet'] = async el => { try { const v = sayi(el.dataset.g, 'Oran'); await gonder('TanimKaydet', { oranGonderildi: true, gecikmeOrani: v }); } catch (e) { if (e.message !== 'sayi') throw e; } };

  // ---------- MUTABAKAT: rapordaki kalan borç ↔ muhasebe hesap bakiyesi (bakiye elle girilir; portalda gerçek mizan kaynağı yok) ----------
  const MUT_HESAP = ['360', '361', '368', '370'];
  const borcHesap = r => r.tip === 'yap' ? '368' : /^SGK/.test(r.yuk) ? '361' : /^Kurumlar/.test(r.yuk) ? '370' : '360';
  VR.sekmeler.mutabakat = () => {
    const mutL = (VR.EK.mutabakatlar || []).filter(m => VR.ornekGoster || !m.ornek), tum = [...VR.KR.values()].filter(r => r.sayilir && r.kalan && uy('sirket', r.sirket)), rows = [];
    VR.SIRKET.filter(s => uy('sirket', s) && araUy(s)).forEach(s => MUT_HESAP.forEach(h => {
      const rs = tum.filter(r => r.sirket === s && borcHesap(r) === h), rapor = yuvarla(topla(rs, r => r.kalan)), m = mutL.filter(x => x.sirket === s && x.hesap === h).sort((a, b) => b.tarih.localeCompare(a.tarih))[0] || null;
      if (!rs.length && !m) return; const fark = m ? yuvarla(m.bakiye - rapor) : null;
      rows.push({ s, h, rs, rapor, m, fark, durum: !m ? 'Bakiye Girilmedi' : Math.abs(fark) < 1 ? 'Uyumlu' : 'Fark Var' });
    }));
    const n = d => rows.filter(x => x.durum === d).length, farkli = rows.filter(x => x.durum === 'Fark Var');
    const kpis = `<div class="vr-oz-kpi dort">${kutu('Rapordaki Kalan Borç', topla(rows, x => x.rapor), `${rows.length} Şirket × Hesap`, {})}${kutu('Uyumlu', 0, 'Muhasebe Bakiyesiyle Aynı', { ham: String(n('Uyumlu')), tam: `${yuzde(n('Uyumlu'), rows.length)}` })}${kutu('Fark Var', topla(farkli, x => Math.abs(x.fark)), `${farkli.length} Hesapta Fark`, { kotu: farkli.length > 0 })}${kutu('Bakiye Girilmedi', 0, 'Muhasebe Bakiyesi Bekleniyor', { ham: String(n('Bakiye Girilmedi')), tam: 'Bakiye Gir İle Girilir' })}</div>`;
    const kol = [{ k: 's', ad: 'Şirket', v: x => x.s, s: 'ad' }, { k: 'h', ad: 'Hesap', v: x => x.h, h: x => `<b>${x.h}</b>` + alt(esc(hesapAd(x.h))), s: 'kir' },
      { k: 'rapor', ad: 'Rapordaki Kalan Borç', v: x => x.rapor, h: x => x.rs.length ? `<a class="vr-git" data-ac="${ac(() => penListe(`${x.s} · ${x.h} · Rapordaki Kalan Borç`, 'Bütün Dönemler', x.rs))}">${tl(x.rapor)}</a>` : tl(0) },
      { k: 'muh', ad: 'Muhasebe Bakiyesi', v: x => x.m ? x.m.bakiye : -1, h: x => x.m ? tl(x.m.bakiye) + alt(trh(x.m.tarih) + ' İtibarıyla') : tire },
      { k: 'fark', ad: 'Fark (Muhasebe − Rapor)', v: x => x.fark ?? 0, h: x => x.fark == null ? tire : Math.abs(x.fark) < 1 ? tl(0) : `<b class="eksi">${n2(x.fark)}${NB}₺</b>` },
      { k: 'durum', ad: 'Durum', v: x => x.durum, h: x => `<span class="vr-rz ${x.durum === 'Uyumlu' ? 'kapandi' : x.durum === 'Fark Var' ? 'gecikmis' : ''}">${x.durum}</span>` }, { k: 'not', ad: 'Not', v: x => x.m ? x.m.not || '' : '', h: x => x.m && x.m.not ? esc(x.m.not) : tire, s: 'kir' },
      { k: 'giren', ad: 'Bakiyeyi Giren', v: x => x.m ? x.m.giren : '', h: x => x.m ? kisi(x.m.giren, x.m.zaman) : tire },
      { k: 'is', ad: '', v: () => '', h: x => `<button type="button" class="vr-dgm" data-is="mut-gir" data-s="${esc(x.s)}" data-h="${x.h}"><i class="fas fa-pen"></i>Bakiye Gir</button>${x.m ? ` <button type="button" class="vr-sil" data-is="mut-sil" data-o="${x.m.id}" title="Bakiye kaydını sil"><i class="fas fa-xmark"></i></button>` : ''}` }];
    $('#vrP-mutabakat').innerHTML = kpis + kart('Muhasebe Mutabakatı', 'Rapordaki Kalan Borç ↔ 360 · 361 · 368 · 370 Hesap Bakiyeleri · Muhasebe Bakiyesi Elle Girilir',
      tabloHtml('mutabakat', kol, rows, { s: 'Toplam', rapor: tl(yuvarla(topla(rows, x => x.rapor))), muh: tl(yuvarla(topla(rows, x => x.m ? x.m.bakiye : 0))), fark: tl(yuvarla(topla(rows, x => x.fark || 0))) }, { ex: 'Mutabakat' }), { tam: true });
  };
  VR.islemler['mut-gir'] = async el => {
    const s = el.dataset.s, h = el.dataset.h; VR.acik = null;
    penAc('Muhasebe Bakiyesi Gir', `${s} · ${h} ${hesapAd(h)}`, `<div class="vr-kart"><div class="vr-form" data-mut-s="${esc(s)}" data-mut-h="${h}">
      <label>Şirket<span class="salt">${esc(s)}</span></label><label>Hesap<span class="salt">${h} ${esc(hesapAd(h))}</span></label><label>Bakiye Tarihi<input type="date" id="vmTarih" value="${BUGUN}"></label><label>Muhasebe Bakiyesi (₺)<input class="vr-gir sayi" id="vmBakiye" inputmode="decimal" placeholder="0,00"></label>
      <label class="tam">Not<input id="vmNot" maxlength="300" placeholder="Mizan tarihi, fişi, fark nedeni…"></label></div>
      <div class="vr-form-alt"><button type="button" class="vr-dgm ana" data-is="mut-kaydet"><i class="fas fa-floppy-disk"></i>Kaydet</button><button type="button" class="vr-dgm" data-is="pen-kapat">Vazgeç</button></div></div>`);
    $('#vmBakiye').focus();
  };
  VR.islemler['mut-kaydet'] = async () => {
    try { const f = $('[data-mut-s]'), b = sayi('#vmBakiye', 'Bakiye'); if (b == null) { window.alert('Bakiye girilmeli.'); return; }
      if (await gonder('MutabakatKaydet', { sirket: f.dataset.mutS, hesap: f.dataset.mutH, tarih: $('#vmTarih').value, bakiye: b, not: $('#vmNot').value })) penKapat(); } catch (e) { if (e.message !== 'sayi') throw e; }
  };
  VR.islemler['mut-sil'] = async el => { if (window.confirm('Bu muhasebe bakiyesi kaydı silinsin mi?')) await gonder('MutabakatSil', { id: +el.dataset.o }); };

  // ---------- BÜTÇE: bütçe · gerçekleşen · geçen yıl · ciro → efektif vergi yükü (grup toplamı) ----------
  const BT = {};   // taslak: yıl → ay → { butce, ciro, gecen } (kaydedilmemiş giriş metinleri)
  function butceVeri() {
    const yil = VR.yil, kayit = (VR.EK.butceler || []).filter(b => b.yil === yil && (VR.ornekGoster || !b.ornek)), tas = BT[yil] || (BT[yil] = {});
    const gercek = AY12.map(a => yuvarla(topla(VR.ROWS.filter(r => r.sayilir && r.ay === a), r => (r.tah || 0) + (r.ceza || 0))));
    const onceki = AY12.map(a => yuvarla(topla([...VR.KR.values()].filter(r => r.tip === 'cari' && r.sayilir && r.yil === yil - 1 && r.ay === a), r => (r.tah || 0) + (r.ceza || 0)))), oncekiVar = onceki.some(v => v > 0);
    const deger = (a, alan, k) => { const t = tas[a] && tas[a][alan]; if (t !== undefined) { const v = sayiOku(t); return Number.isNaN(v) ? null : v; } const b = kayit.find(x => x.ay === a); return b && b[k] != null ? b[k] : null; };
    return { yil, kayit, tas, gercek, onceki, oncekiVar, butce: AY12.map(a => deger(a, 'butce', 'butce')), ciro: AY12.map(a => deger(a, 'ciro', 'ciro')), gecen: AY12.map((a, i) => oncekiVar ? onceki[i] : deger(a, 'gecen', 'gecenYil')) };
  }
  const yz = (a, b) => b ? '%' + NB + ((a / b - 1) * 100).toLocaleString(TR, { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero' }) : '—';

  // ---------- Bütçe grafikleri (1 Ara 2026, kullanıcı: "bu grafiği düzelt, kocaman, hiç modern ve kurumsal değil") ----------
  //   Eski hâli: tam genişlikte ölçeklenen üç çizgili grafik (kart genişledikçe yazılar ve noktalar da büyüyordu). Yeni hâli: yan yana iki alçak grafik, ekran pikseliyle birebir çizilir
  //   (genişlik = kabın genişliği, yükseklik sabit → geniş ekranda yazı / çizgi büyümez; kabın genişliği değişince ResizeObserver yeniden çizer).
  //   1) Geçen Yıl (gri sütun) + Gerçekleşen (mavi sütun; Yönetim Özeti'ndeki "Tahakkuk" ile aynı renk) yan yana, Bütçe = sütunların üstünde koyu hedef çizgisi. Tek eksen.
  //   2) Aylık sapma (Gerçekleşen − Bütçe): sıfır çizgisinin üstü = bütçenin üstünde (kırmızı), altı = bütçenin altında (yeşil); renk tablodaki Fark sütunuyla aynı anlamda, yön de aynı bilgiyi taşır.
  //   Sayı yalnız uç değerlerde (her sütunda değil); tam değerler ipucunda ve alttaki tabloda. Aya tıklayınca o ayın tahakkuk kayıtları açılır.
  const GR_Y = 216, GR = { sol: 46, sag: 8, ust: 18, dip: 24 };
  let btAc = [], czGoz = null, czW = 0;
  const eksi = s => s.replace('-', '−');   // grafik yazılarında gerçek eksi işareti
  const kisaSayi = v => eksi(kisa(v).replace(NB + '₺', '')), isaretli = v => (v > 0 ? '+' : '') + kisaSayi(v), isaretliTl = v => (v > 0 ? '+' : '') + eksi(tlM(v));
  /** temiz adımlı eksen çizgileri (1 · 2 · 2,5 · 5 × 10ⁿ); mn < 0 ise sıfır çizgisi de listede */
  function tikler(mn, mx, adet) {
    const ham = ((mx - mn) || 1) / (adet || 4), us = Math.pow(10, Math.floor(Math.log10(ham))), adim = [1, 2, 2.5, 5, 10].map(k => k * us).find(k => k >= ham) || ham;
    const bas = Math.floor(mn / adim + 1e-9) * adim, son = Math.ceil(mx / adim - 1e-9) * adim, t = [];
    for (let k = 0, v = bas; v <= son + adim * 0.001; k++, v = bas + k * adim) t.push(Math.abs(v) < adim * 1e-6 ? 0 : v);
    return t;
  }
  const icGenislik = el => { const cs = getComputedStyle(el); return Math.floor(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)); };
  const f1 = v => String(Math.round(v * 10) / 10);
  const izgara = (tk, y, W, yaz) => tk.filter(v => v !== 0).map(v => { const yy = Math.round(y(v)) + 0.5; return `<line x1="${GR.sol}" x2="${W - GR.sag}" y1="${yy}" y2="${yy}" class="iz"/><text x="${GR.sol - 8}" y="${yy + 3.5}" text-anchor="end" class="ek">${yaz(v)}</text>`; }).join('');
  const taban = (y0, W) => `<line x1="${GR.sol}" x2="${W - GR.sag}" y1="${y0 + 0.5}" y2="${y0 + 0.5}" class="eksen"/><text x="${GR.sol - 8}" y="${y0 + 4}" text-anchor="end" class="ek">0</text>`;
  const ayYazi = (i, x, buAy) => `<text x="${f1(x)}" y="${GR_Y - 7}" text-anchor="middle" class="ek${i + 1 === buAy ? ' koyu' : ''}">${AYLAR[i].slice(0, 3)}</text>`;
  const ipSatir = (k, ad, deger) => `<span><i class="k ${k}"></i>${ad}<em>${deger}</em></span>`;
  const bantAlan = (i, bant, ip) => `<rect x="${f1(GR.sol + bant * i)}" y="${GR.ust}" width="${f1(bant)}" height="${GR_Y - GR.ust - GR.dip}" class="alan" data-ip="${esc(ip)}"${btAc[i] != null ? ` data-ac="${btAc[i]}"` : ''}/>`;
  function butceGrafik(el, d) {
    const enCok = Math.max(0, ...d.gercek, ...d.butce.map(v => v || 0), ...d.gecen.map(v => v || 0));
    if (enCok <= 0) { el.innerHTML = '<div class="vr-bos">Bu Yıl İçin Veri Yok</div>'; return; }
    const W = Math.max(320, icGenislik(el)), H = GR_Y, ph = H - GR.ust - GR.dip, bant = (W - GR.sol - GR.sag) / 12;
    const wA = Math.max(8, Math.min(22, Math.round(bant * 0.27))), wG = Math.max(5, Math.min(14, Math.round(bant * 0.18))), grup = wG + 2 + wA;   // sütunlar ≤ 22 px, aralarında 2 px boşluk
    // ölçek en büyük değerde biter (yuvarlak bir üst sınıra uzatılmaz → çizim alanı boşa gitmez); yatay çizgiler bu aralığın içindeki temiz adımlardadır
    const tk = tikler(0, enCok, 4).filter(v => v <= enCok * 1.0001), ymax = enCok, y = v => GR.ust + ph * (1 - v / ymax), y0 = Math.round(y(0)), xm = i => GR.sol + bant * i + bant / 2;
    const buAy = d.yil === BU_YIL ? BU_AY : 0, enB = d.gercek.indexOf(Math.max(...d.gercek)), sonAy = d.gercek.reduce((m, v, i) => v > 0 ? i : m, -1);
    const sutun = (x, w, v, sinif) => { const h = Math.max(1, y0 - y(v)), r = Math.min(4, h, w / 2); return `<path d="M${x},${y0}V${f1(y0 - h + r)}q0,${f1(-r)} ${f1(r)},${f1(-r)}H${f1(x + w - r)}q${f1(r)},0 ${f1(r)},${f1(r)}V${y0}Z" class="${sinif}"/>`; };
    let isaret = '', hedef = '', yazi = '', alan = '';
    AY12.forEach((a, i) => {
      const x0 = Math.round(xm(i) - grup / 2), xA = x0 + wG + 2, g = d.gercek[i] || 0, b = d.butce[i] || 0, gy = d.gecen[i] || 0;
      if (gy > 0) isaret += sutun(x0, wG, gy, 'gecen');
      if (g > 0) isaret += sutun(xA, wA, g, 'gercek');
      if (b > 0) { const yb = Math.round(y(b)), c = `x1="${x0 - 3}" x2="${x0 + grup + 3}" y1="${yb}" y2="${yb}"`; hedef += `<line ${c} class="hedef-h"/><line ${c} class="hedef"/>`; }
      if (g > 0 && (i === enB || (i === sonAy && (Math.abs(sonAy - enB) > 1 || bant >= 56)))) {
        const yg = y0 - Math.max(1, y0 - y(g)), yb = b > 0 ? Math.round(y(b)) : null;   // hedef çizgisi sütun başının hemen üstündeyse yazı çizginin üstüne çıkar
        yazi += `<text x="${f1(xA + wA / 2)}" y="${f1((yb != null && yb <= yg + 2 && yg - yb < 17 ? yb : yg) - 6)}" text-anchor="middle" class="deger">${kisaSayi(g)}</text>`;
      }
      yazi += ayYazi(i, xm(i), buAy);
      const sp = b > 0 && g > 0 ? g - b : null;
      alan += bantAlan(i, bant, `<b>${AYLAR[i]} ${d.yil}</b>` + ipSatir('g', 'Gerçekleşen', g > 0 ? tlM(g) : '—') + ipSatir('b', 'Bütçe', b > 0 ? tlM(b) : '—') + (sp != null ? ipSatir(sp > 0 ? 'u' : 'a', 'Sapma', isaretliTl(sp) + ' · ' + eksi(yz(g, b))) : '') + ipSatir('y', 'Geçen Yıl', gy > 0 ? tlM(gy) : '—'));
    });
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="vr-cz-svg" role="img" aria-label="Aylık bütçe, gerçekleşen tahakkuk ve geçen yıl">${izgara(tk, y, W, kisaSayi)}${isaret}${taban(y0, W)}${hedef}${yazi}${alan}</svg>`;
  }
  function sapmaGrafik(el, d) {
    const sap = AY12.map((a, i) => d.butce[i] > 0 && d.gercek[i] > 0 ? yuvarla(d.gercek[i] - d.butce[i]) : null), dolu = sap.filter(v => v != null);
    if (!dolu.length) { el.innerHTML = '<div class="vr-bos">Bütçesi Ve Gerçekleşeni Olan Ay Yok</div>'; return; }
    const W = Math.max(280, icGenislik(el)), H = GR_Y, ph = H - GR.ust - GR.dip, bant = (W - GR.sol - GR.sag) / 12, bw = Math.max(8, Math.min(22, Math.round(bant * 0.42)));
    const mn = Math.min(0, ...dolu), mx = Math.max(0, ...dolu), ara = (mx - mn) || 1, tk = tikler(mn, mx, 4).filter(v => v >= mn - ara * 1e-4 && v <= mx + ara * 1e-4), y = v => GR.ust + ph * (mx - v) / ara, y0 = Math.round(y(0)), xm = i => GR.sol + bant * i + bant / 2;
    const buAy = d.yil === BU_YIL ? BU_AY : 0, enUst = Math.max(...dolu) > 0 ? sap.indexOf(Math.max(...dolu)) : -1, enAlt = Math.min(...dolu) < 0 ? sap.indexOf(Math.min(...dolu)) : -1;
    let isaret = '', yazi = '', alan = '';
    AY12.forEach((a, i) => {
      const v = sap[i], x = Math.round(xm(i) - bw / 2);
      if (v != null && Math.abs(v) >= 0.005) {
        const h = Math.max(1, Math.abs(y(v) - y0)), r = Math.min(4, h, bw / 2);
        isaret += v > 0 ? `<path d="M${x},${y0}V${f1(y0 - h + r)}q0,${f1(-r)} ${f1(r)},${f1(-r)}H${f1(x + bw - r)}q${f1(r)},0 ${f1(r)},${f1(r)}V${y0}Z" class="ustu"/>`
          : `<path d="M${x},${y0}V${f1(y0 + h - r)}q0,${f1(r)} ${f1(r)},${f1(r)}H${f1(x + bw - r)}q${f1(r)},0 ${f1(r)},${f1(-r)}V${y0}Z" class="alti"/>`;
        if (i === enUst || i === enAlt) yazi += `<text x="${f1(xm(i))}" y="${f1((v > 0 ? y0 - h : y0) - 6)}" text-anchor="middle" class="deger">${isaretli(v)}</text>`;   // eksi sütunun yazısı sıfır çizgisinin üstünde (alt uç ay adlarına değmesin)
      }
      yazi += ayYazi(i, xm(i), buAy);
      const g = d.gercek[i] || 0, b = d.butce[i] || 0;
      alan += bantAlan(i, bant, `<b>${AYLAR[i]} ${d.yil}</b>` + ipSatir('g', 'Gerçekleşen', g > 0 ? tlM(g) : '—') + ipSatir('b', 'Bütçe', b > 0 ? tlM(b) : '—') + (v != null ? ipSatir(v > 0 ? 'u' : 'a', v > 0 ? 'Bütçenin Üstünde' : 'Bütçenin Altında', isaretliTl(v) + ' · ' + eksi(yz(g, b))) : ''));
    });
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="vr-cz-svg" role="img" aria-label="Aylık bütçe sapması">${izgara(tk, y, W, isaretli)}${isaret}${taban(y0, W)}${yazi}${alan}</svg>`;
  }
  function butceGrafikCiz(d) { const a = $('#vrCzButce'), b = $('#vrCzSapma'); if (!a || !b || !a.clientWidth) return; czW = a.clientWidth; d = d || butceVeri(); butceGrafik(a, d); sapmaGrafik(b, d); }
  /** kabın genişliği değişince (pencere, yan menünün gizlenmesi, sekmenin görünür olması) grafikler yeni genişliğe göre yeniden çizilir */
  function czIzle() { if (czGoz) { czGoz.disconnect(); czGoz = null; } const a = $('#vrCzButce'); if (!a || !window.ResizeObserver) return; czGoz = new ResizeObserver(() => { if (a.clientWidth && a.clientWidth !== czW) butceGrafikCiz(); }); czGoz.observe(a); }
  // ortak ipucu kutusu: data-ip taşıyan grafik alanının üstünde imleci izler (beyaz kart; seri rengi yalnız küçük çizgide, yazı metin renginde). İçerik bu dosyada üretilen ay adı + biçimlenmiş sayıdır.
  const ipucu = document.createElement('div'); ipucu.className = 'vr-ipucu'; ipucu.hidden = true; document.body.appendChild(ipucu);
  const ipKapat = () => { if (!ipucu.hidden) { ipucu.hidden = true; ipucu._k = null; } };
  document.addEventListener('mousemove', e => {
    const t = e.target && e.target.closest ? e.target.closest('[data-ip]') : null; if (!t) { ipKapat(); return; }
    if (ipucu._k !== t) { ipucu._k = t; ipucu.innerHTML = t.dataset.ip; }
    ipucu.hidden = false; const r = ipucu.getBoundingClientRect(); let x = e.clientX + 14, yy = e.clientY + 16;
    if (x + r.width > window.innerWidth - 8) x = e.clientX - r.width - 14; if (yy + r.height > window.innerHeight - 8) yy = e.clientY - r.height - 12;
    ipucu.style.left = Math.max(4, x) + 'px'; ipucu.style.top = Math.max(4, yy) + 'px';
  });
  document.addEventListener('mouseleave', ipKapat); window.addEventListener('scroll', ipKapat, true); document.addEventListener('click', ipKapat, true);
  function butceYaz() {
    const d = butceVeri(), p = $('#vrP-butce'); if (!p) return; const T = { butce: 0, gercek: 0, gecen: 0, ciro: 0 };
    butceGrafikCiz(d);   // yazarken grafikler de tazelenir
    AY12.forEach((a, i) => { const tr = $(`tr[data-bt="${a}"]`, p); if (!tr) return; const b = d.butce[i], g = d.gercek[i], gy = d.gecen[i], c = d.ciro[i];
      $('.f', tr).innerHTML = b == null ? tire : `<span class="${g - b > 0.004 ? 'eksi' : 'arti'}">${n2(g - b)}${NB}₺</span>`; $('.o', tr).innerHTML = b ? yuzde(g, b) : tire; $('.d', tr).innerHTML = gy ? yz(g, gy) : tire; $('.e', tr).innerHTML = c ? yuzde(g, c) : tire;
      T.butce += b || 0; T.gercek += g; T.gecen += gy || 0; T.ciro += c || 0; });
    const dip = $('tr[data-bt-dip]', p); if (!dip) return;
    dip.innerHTML = `<td>Toplam</td><td>${tl(yuvarla(T.butce))}</td><td>${tl(yuvarla(T.gercek))}</td><td><span class="${T.gercek - T.butce > 0.004 ? 'eksi' : 'arti'}">${n2(T.gercek - T.butce)}${NB}₺</span></td><td>${T.butce ? yuzde(T.gercek, T.butce) : '—'}</td><td>${tl(yuvarla(T.gecen))}</td><td>${T.gecen ? yz(T.gercek, T.gecen) : '—'}</td><td>${tl(yuvarla(T.ciro))}</td><td>${T.ciro ? yuzde(T.gercek, T.ciro) : '—'}</td>`;
  }
  VR.sekmeler.butce = () => {
    const d = butceVeri(), sonAy = d.yil === BU_YIL ? BU_AY : 12, top = (l, n) => topla(l.slice(0, n), v => v || 0), metin = (a, alan, v) => d.tas[a] && d.tas[a][alan] !== undefined ? d.tas[a][alan] : sayiYaz(v);
    const gir = (a, alan, v) => `<input class="vr-gir sayi" data-bt-a="${a}" data-bt-alan="${alan}" value="${esc(metin(a, alan, v))}" inputmode="decimal" placeholder="—">`;
    const gB = top(d.butce, sonAy), gG = top(d.gercek, sonAy), gY = top(d.gecen, sonAy), gC = top(d.ciro, sonAy);
    const kpis = `<div class="vr-oz-kpi bes">${kutu('Bütçe (Dönem)', gB, `Ocak – ${AYLAR[sonAy - 1]} ${d.yil}`, {})}${kutu('Gerçekleşen Tahakkuk', gG, `Bütçenin ${gB ? yuzde(gG, gB) : '—'}`, { kpi: 'detay' })}${kutu('Bütçe Sapması', gG - gB, gB ? yz(gG, gB) + ' · ' + (gG > gB ? 'Bütçenin Üstünde' : 'Bütçenin Altında') : 'Bütçe Girilmedi', { kotu: gB > 0 && gG > gB })}${kutu('Geçen Yıla Göre', gG - gY, gY ? yz(gG, gY) : 'Geçen Yıl Verisi Yok', {})}${kutu('Efektif Vergi Yükü', 0, gC ? `Tahakkuk ÷ Ciro · Ciro ${kisa(gC)}` : 'Ciro Girilmedi', { ham: gC ? yuzde(gG, gC) : '—', tam: 'Dönem Ortalaması' })}</div>`;
    btAc = AY12.map((a, i) => d.gercek[i] ? ac(() => penListe(`Tahakkuk · ${AYLAR[i]} ${d.yil}`, 'Grup Toplamı', VR.ROWS.filter(r => r.sayilir && r.ay === a && r.veri))) : null);   // grafikte aya tıklayınca o ayın tahakkukları
    const lej1 = '<span class="vr-cz-lej"><span><i class="y"></i>Geçen Yıl</span><span><i class="g"></i>Gerçekleşen Tahakkuk</span><span><i class="b"></i>Bütçe</span></span>', lej2 = '<span class="vr-cz-lej"><span><i class="u"></i>Bütçenin Üstünde</span><span><i class="a"></i>Bütçenin Altında</span></span>';
    const tablo = `<table class="vr-tablo" data-dinamik="kapali"><thead><tr><th>Ay</th><th>Bütçe</th><th>Gerçekleşen Tahakkuk</th><th>Fark</th><th>Gerçekleşme</th><th>Geçen Yıl</th><th>Geçen Yıla Göre</th><th>Ciro</th><th>Efektif Vergi Yükü</th></tr></thead><tbody>${AY12.map((a, i) => `<tr data-bt="${a}"><td class="ad">${AYLAR[i]}</td><td>${gir(a, 'butce', d.butce[i])}</td><td>${d.gercek[i] ? `<a class="vr-git" data-ac="${ac(() => penListe(`Tahakkuk · ${AYLAR[i]} ${d.yil}`, 'Grup Toplamı', VR.ROWS.filter(r => r.sayilir && r.ay === a && r.veri)))}">${tl(d.gercek[i])}</a>` : tire}</td><td class="f"></td><td class="o"></td><td>${d.oncekiVar ? tl0(d.gecen[i]) : gir(a, 'gecen', d.gecen[i])}</td><td class="d"></td><td>${gir(a, 'ciro', d.ciro[i])}</td><td class="e"></td></tr>`).join('')}</tbody><tfoot><tr data-bt-dip></tr></tfoot></table>`;
    const ornekVar = d.kayit.some(b => b.ornek);
    // 1 Ara 2026 (kullanıcı: "bu grafiği düzelt, kocaman, hiç modern ve kurumsal değil"): tam genişlikte ölçeklenip büyüyen üç çizgili grafik yerine yan yana iki alçak grafik —
    //   solda sütun (gerçekleşen) + hedef çizgisi (bütçe) + ince çizgi (geçen yıl), sağda aylık sapma; ikisi de ekran pikseliyle birebir çizilir (yazılar büyümez), lejant kart başlığında, üzerine gelince ipucu
    $('#vrP-butce').innerHTML = kpis + `<div class="vr-oz-iki"><div class="vr-kart"><div class="vr-kart-b"><span class="b">Bütçe ↔ Gerçekleşen ↔ Geçen Yıl</span><span class="say">${d.yil} · Grup Toplamı (Şirket Süzgeci Uygulanmaz)</span><span class="sag">${lej1}</span></div><div class="vr-cz" id="vrCzButce"></div></div>`
      + `<div class="vr-kart"><div class="vr-kart-b"><span class="b">Aylık Bütçe Sapması</span><span class="say">Gerçekleşen − Bütçe</span><span class="sag">${lej2}</span></div><div class="vr-cz" id="vrCzSapma"></div></div></div>`
      + kart('Aylık Bütçe Tablosu', `Bütçe, Ciro${d.oncekiVar ? '' : ' Ve Geçen Yıl'} Elle Girilir${ornekVar ? ' · Örnek Rakamlar İçerir' : ''}`, tablo, { sag: '<button type="button" class="vr-dgm acik" data-is="butce-kaydet"><i class="fas fa-floppy-disk"></i>Kaydet</button>' });
    butceYaz(); czIzle();
  };
  VR.islemler['butce-kaydet'] = async () => {
    const d = butceVeri(), p = $('#vrP-butce'), oku = (a, alan) => { const el = $(`[data-bt-a="${a}"][data-bt-alan="${alan}"]`, p); return el ? sayiOku(el.value) : null; };
    const satirlar = AY12.map(a => ({ ay: a, butce: oku(a, 'butce'), ciro: oku(a, 'ciro'), gecenYil: d.oncekiVar ? null : oku(a, 'gecen') }));
    if (satirlar.some(s => [s.butce, s.ciro, s.gecenYil].some(v => Number.isNaN(v)))) { mesaj('warning', 'Sayı olarak okunamayan bir alan var.'); return; }
    if (await gonder('ButceKaydet', { yil: d.yil, satirlar })) { delete BT[d.yil]; VR.ciz(); }
  };

  // ---------- AYARLAR: sorumlular ve oranlar ----------
  VR.sekmeler.ayar = () => {
    VR.cizAyar(); const kisiler = VR.EK.kullanicilar || [], oran = VR.EK.gecikmeOrani;
    const t = `<table class="vr-tablo" data-dinamik="kapali"><thead><tr><th>Yükümlülük</th><th>Kurum</th><th>Sorumlu</th></tr></thead><tbody>${VR.YUK.map(y => `<tr><td class="ad">${esc(y.ad)}</td><td>${esc(y.kurum)}</td><td><select class="vr-gir" data-sor="${esc(y.ad)}"><option value="">—</option>${kisiler.concat(sorumlu(y.ad) && !kisiler.includes(sorumlu(y.ad)) ? [sorumlu(y.ad)] : []).map(k => `<option${k === sorumlu(y.ad) ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table>`;
    $('#vrP-ayar').insertAdjacentHTML('afterbegin', kart('Sorumlular Ve Oranlar', 'Kontrol Listesi Ve İnceleme Penceresinde Görünür', t, { sag: `<label class="vr-satirici">Aylık Gecikme Zammı Oranı %<input class="vr-gir sayi" id="vrAyGz" value="${oran == null ? '' : String(oran).replace('.', ',')}" inputmode="decimal" placeholder="—"></label><button type="button" class="vr-dgm acik" data-is="tanim-kaydet"><i class="fas fa-floppy-disk"></i>Sorumluları Ve Oranı Kaydet</button>` }));
  };
  VR.islemler['tanim-kaydet'] = async () => {
    try { const v = sayi('#vrAyGz', 'Oran'); await gonder('TanimKaydet', { oranGonderildi: true, gecikmeOrani: v, sorumlular: $$('#vrP-ayar select[data-sor]').filter(s => s.value).map(s => ({ yukumluluk: s.dataset.sor, kisi: s.value })) }); } catch (e) { if (e.message !== 'sayi') throw e; }
  };

  // ---------- HESAPLAMA: Bordrodan Getir (Konsolide İK Paneli) ----------
  VR.sekmeler.hesap = () => {
    VR.cizHesap(); const d = VR.EK.bordroDonemleri || []; if (!d.length) return;
    const ad = k => { const y = +k.slice(0, 4), a = +k.slice(5, 7), ra = a === 12 ? 1 : a + 1, ry = a === 12 ? y + 1 : y; return `${AYLAR[a - 1]} ${y} Bordrosu → Rapor Ayı ${AYLAR[ra - 1]} ${ry}`; };
    $('#vrP-hesap').insertAdjacentHTML('afterbegin', `<div class="vr-kart"><div class="vr-kart-b"><span class="b">Bordrodan Getir</span><span class="say">Konsolide İK Paneli Bordrosundan SGK Ve Muhtasar (Personel Gelir + Damga Vergisi) Tahakkuku</span><span class="sag"><select class="vr-gir" id="vrBordroDonem" style="width:auto">${d.map(k => `<option value="${esc(k)}">${esc(ad(k))}</option>`).join('')}</select><button type="button" class="vr-dgm acik" data-is="bordro-getir"><i class="fas fa-file-import"></i>Bordrodan Getir</button></span></div></div>`);
  };
  VR.islemler['bordro-getir'] = async () => {
    const s = $('#vrBordroDonem'); if (!s) return;
    if (window.confirm(`${s.options[s.selectedIndex].text}\n\nBordrosu olan şirketlerin SGK ve Muhtasar (personel gelir + damga vergisi) tahakkukları İK Paneli'ndeki tutarlarla yazılsın mı? Aynı satırdaki örnek kayıt silinir, gerçek kayıtta yalnız bu kalemler güncellenir.`)) await gonder('BordroGetir', { donem: s.value });
  };

  // ---------- YÖNETİM SUNUMU: tek sayfa (A4 yatay); yazdırma penceresinden "PDF Olarak Kaydet" ----------
  function sunum() {
    // 1 Ara 2026: sunum = gösterge şeridi + Genel Bakış'ın ilk iki satırı (nakit projeksiyonu · dikkat gerektirenler · şirket × yükümlülük durumu · yaşlandırma)
    if (VR.altSec) VR.altSec('ozet', 'genel'); if (VR.aktif !== 'ozet') VR.sekme('ozet'); else VR.ciz();
    const p = $('#vrP-ozet'), parca = [$('#vrKpi'), $('#vrTek', p)].filter(Boolean).map(x => x.outerHTML).join('');
    const css = $$('link[rel="stylesheet"]').filter(l => /vergi-raporu/i.test(l.href)).map(l => `<link rel="stylesheet" href="${l.href}">`).join(''), ornek = VR.ornekGoster && VR.V.kayitlar.some(k => k.ornek);
    const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Vergi ve SGK Raporu · Yönetim Sunumu</title>${css}<style>
      @page { size: A4 landscape; margin: 9mm; } html, body { margin: 0; background: #fff; } body { font-family: Inter, "Segoe UI", Arial, sans-serif; color: #0f172a; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .sn { zoom: .6; width: 1740px; } .sn-ust { display: flex; align-items: baseline; gap: 16px; border-bottom: 2px solid #1f2937; padding-bottom: 8px; margin-bottom: 12px; } .sn-ust h1 { font-size: 27px; margin: 0; font-weight: 800; } .sn-ust span { font-size: 15px; color: #475569; } .sn-ust .sag { margin-left: auto; }
      .vgr .vr-yil, .vgr .vr-dgm { display: none !important; } .vgr .sn-ilk table tbody tr:nth-child(n+8) { display: none; } .vgr table.vr-tablo th, .vgr table.vr-tablo td { text-align: center; } .vgr a { color: inherit; text-decoration: none; border: 0 !important; }
      .vgr .vr-oz-kpi { grid-template-columns: repeat(7, minmax(0, 1fr)); margin-bottom: 10px; } .vgr .vr-tek { grid-template-columns: minmax(0, 1.22fr) minmax(0, 1.12fr) minmax(0, 1fr) !important; grid-template-rows: minmax(0, 1fr) minmax(0, 1fr) !important; } .vgr .vr-kart { break-inside: avoid; }
    </style></head><body><div class="vgr sn"><div class="sn-ust"><h1>Vergi ve SGK Raporu · Yönetim Özeti</h1><span>${esc(VR.kapsam())}</span><span class="sag">${trh(BUGUN)} · ${esc(VR.KULLANICI)}${ornek ? ' · Örnek Veri İçerir' : ''}</span></div>${parca}</div></body></html>`;
    let f = $('#vrSunumCerceve'); if (f) f.remove(); f = document.createElement('iframe'); f.id = 'vrSunumCerceve'; f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;left:-12000px;top:0;width:1123px;height:794px;border:0'; document.body.appendChild(f);
    f.contentDocument.open(); f.contentDocument.write(html); f.contentDocument.close();
    mesaj('info', 'Yönetim sunumu hazırlanıyor; açılan yazdırma penceresinde hedef olarak "PDF Olarak Kaydet" seçin (A4 yatay, tek sayfa).');
    setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { mesaj('danger', 'Sunum açılamadı: ' + e.message); } }, 800);   // stil dosyası yüklensin
  }
  VR.sunum = sunum;

  // ---------- başlık düğmeleri, ay / süzgeç tıklamaları, giriş dinleyicileri ----------
  VR.cizSonra = () => {
    const b = $('#vrOrnek'), s = $('#vrSunum'), n = VR.VT ? VR.VT.kayitlar.filter(k => k.ornek).length : 0;
    if (b) { b.style.display = n ? '' : 'none'; b.innerHTML = VR.ornekGoster ? `<i class="fas fa-flask"></i>Örnek Veri Dahil · ${n.toLocaleString(TR)}` : '<i class="fas fa-circle-check"></i>Yalnız Gerçek Veri'; b.classList.toggle('acik', !VR.ornekGoster); b.title = VR.ornekGoster ? 'Rapor örnek kayıtları da içeriyor; tıklayınca yalnız gerçek kayıtlar gösterilir (örnekler silinmez)' : 'Yalnız gerçek kayıtlar gösteriliyor; tıklayınca örnek kayıtlar da dahil edilir'; }
    if (s) s.style.display = VR.aktif === 'ozet' ? '' : 'none';
  };
  VR.tiklama.push(t => {
    if (t.closest('#vrOrnek')) { VR.ornekDegistir(); return true; }
    if (t.closest('#vrSunum')) { sunum(); return true; }
    const ka = t.closest('[data-kay]'); if (ka) { kontrolAy = +ka.dataset.kay; VR.ciz(); return true; }
    const kf = t.closest('.vr-oz-k[data-kf]'); if (kf) { kontrolF = kontrolF === kf.dataset.kf ? '' : kf.dataset.kf; VR.ciz(); return true; }
    return false;
  });
  VR.girdi.push((el, e) => {
    if (el.dataset.dsec || el.dataset.dsecTum !== undefined) {
      if (e.type !== 'change') return true;
      if (el.dataset.dsec) { if (el.checked) detSec.add(el.dataset.dsec); else detSec.delete(el.dataset.dsec); }
      else { detSec.clear(); if (el.checked) (VR.detaySuz ? VR.detaySuz(suz()) : suz()).forEach(r => detSec.add(r.rid)); }
      VR.ciz(); return true;
    }
    if (el.id === 'vrKDosya') { if (e.type === 'change' && el.files[0] && bekleyenBelge) { const r = VR.RM.get(bekleyenBelge.rid); if (r) dosyaGonder('KayitBelgeYukle', slotForm(r, bekleyenBelge.tur, el.files[0])); bekleyenBelge = null; } return true; }
    if (el.dataset.btA) { if (e.type === 'input') { const y = VR.yil, a = +el.dataset.btA; ((BT[y] = BT[y] || {})[a] = BT[y][a] || {})[el.dataset.btAlan] = el.value; butceYaz(); } return true; }
    return false;
  });
})();
