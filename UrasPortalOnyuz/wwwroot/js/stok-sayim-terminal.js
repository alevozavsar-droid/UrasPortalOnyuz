// ============================================================
// STOK SAYIM · EL TERMİNALİ — 9 Ara 2026 (Views/StokSayim/Terminal.cshtml · Controllers/StokSayimController.cs · Data/StokSayimBelge.cs)
// Kullanıcı: "Stok Sayım Raporu el terminali ile de sayılabilsin."
// Akış: barkod okut (el terminali okuyucusu klavye gibi yazar + Enter) → ürün kartı → ambalaj · net KG · adet → Kaydet → okutma kutusuna dönülür.
// Okutulan değer sırayla aranır: stok kodu → lot / parti → barkod eşlemesi (V.barkodlar). Tanınmayan barkod bir ürüne eşlenir (/StokSayim/BarkodKaydet) ya da
// stok kartı varsa seçili deponun sayımına "listede olmayan ürün" olarak eklenir. Birden çok satır eşleşirse (aynı ürünün partileri / depoları) seçim listesi çıkar.
// KÖR SAYIM: yalnız V.sayimlar (personel görünümü) kullanılır; V.belgeler (yetkili katmanı: sistem miktarı, fark) bu sayfada HİÇ okunmaz.
// Kayıt kuralları Stok Sayım Raporu ile aynıdır (toplam net KG'yi sunucu yeniden hesaplar; net KG'si olmayan ambalaj reddedilir).
// ============================================================
(() => {
  'use strict';
  const kok = document.getElementById('st'); if (!kok) return;
  const $ = s => kok.querySelector(s), $$ = s => [...kok.querySelectorAll(s)], TR = 'tr-TR';
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const kucuk = s => String(s ?? '').toLocaleLowerCase(TR);
  const say = (v, d) => (+v || 0).toLocaleString(TR, { minimumFractionDigits: 0, maximumFractionDigits: d == null ? 3 : d });
  /** "12,5" · "12.5" · "1.250,5" → sayı; boş → null; geçersiz → NaN */
  const oku = s => { s = String(s ?? '').trim().replace(/\s/g, ''); if (s === '') return null; const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s); return isFinite(n) ? n : NaN; };
  const RENK = { 'Sayım Bekliyor': '#94a3b8', 'Sayıldı': '#15803d', 'Ürün Bulunamadı': '#b91c1c', 'Tekrar Sayım Bekliyor': '#d97706', 'Alış Faturası': '#b45309', 'Son Sayımda Sayılmadı': '#475569', 'Hiç Sayılmadı': '#7c3aed', 'Planlı Sayım': '#2563eb', 'Sonradan Eklendi': '#7c3aed' };
  const rz = d => d ? `<span class="t-rz" style="--n:${RENK[d] || '#94a3b8'}">${esc(d)}</span>` : '';
  const sayildi = s => s.durum !== 'Sayım Bekliyor' && s.durum !== 'Tekrar Sayım Bekliyor';
  const sakla = (k, v) => { try { localStorage.setItem(k, v); } catch (x) { } }, getir = k => { try { return localStorage.getItem(k) || ''; } catch (x) { return ''; } };

  let V = null, L = [], KARTLAR = null, depo = getir('ssTerminalDepo'), klavye = getir('ssTerminalKlavye') === '1';
  let FRM = null;      // açık sayım kartı: { r | ekle: { sirket, depoKod, depo, kod, ad, birim }, alan, yer, amb: [{ tip, netKg, adet, sabit }], kismi, miktar, not }
  let SECIM = null;    // { tur: 'coklu' | 'yok' | 'esle', kod (okutulan), satirlar, ara }

  function mesaj(tur, m) { const el = $('#tMesaj'); el.className = 't-mesaj ' + (tur || ''); el.textContent = m || ''; clearTimeout(mesaj.z); if (m && tur !== 'hata') mesaj.z = setTimeout(() => { el.textContent = ''; }, 6000); }
  const oturumBitti = () => { mesaj('hata', 'Oturum Kapandı · Yeniden Giriş Yapın'); setTimeout(() => { location.href = '/Account/Login?ReturnUrl=' + encodeURIComponent('/StokSayim/Terminal'); }, 1500); };
  async function iste(adres, govde) {
    const r = await fetch(adres, govde === undefined ? { headers: { 'X-Requested-With': 'XMLHttpRequest' } } : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, body: JSON.stringify(govde) });
    if (r.redirected || r.status === 401 || !(r.headers.get('content-type') || '').includes('json')) { oturumBitti(); throw new Error('Oturum Kapandı'); }
    if (!r.ok) throw new Error('Sunucu Yanıtı ' + r.status); return r.json();
  }
  async function yukle() { try { V = await iste('/StokSayim/Veri'); hazirla(); ciz(); } catch (x) { mesaj('hata', 'Veri Alınamadı: ' + x.message); } }
  async function gonder(adres, govde) { try { const j = await iste(adres, govde); V = j; hazirla(); return j; } catch (x) { return { ok: false, mesaj: 'İşlem Tamamlanamadı: ' + x.message }; } }

  function hazirla() {
    $('#tKim').textContent = ' · ' + V.kullanici;
    L = (V.sayimlar || []).flatMap(b => b.satirlar.map(s => { const sy = s.sayimlar || []; return Object.assign({}, s, { b, depoAn: s.sirket + '|' + s.depoKod, depoAd: s.sirket + ' · ' + s.depoKod + ' · ' + s.depo, nedenAd: s.neden || (s.eklendi ? 'Sonradan Eklendi' : 'Planlı Sayım'),
      sayilan: sayildi(s) ? sy.reduce((t, a) => t + a.toplam, 0) : null, _ara: kucuk([s.kod, s.ad, s.lot].join(' ')) }); }));
    if (depo && !L.some(r => r.depoAn === depo)) depo = '';
  }
  const havuz = () => depo ? L.filter(r => r.depoAn === depo) : L;
  const tanimli = kod => (V.ambalajlar || []).filter(a => kucuk(a.kod) === kucuk(kod));

  // ---------- liste ekranı ----------
  function listeCiz() {
    const m = new Map(); L.forEach(r => { let o = m.get(r.depoAn); if (!o) m.set(r.depoAn, o = { ad: r.depoAd, n: 0, k: 0 }); o.n++; if (!sayildi(r)) o.k++; });
    $('#tDepo').innerHTML = `<option value="">Tüm Depolar · ${L.filter(r => !sayildi(r)).length} Sayılmamış</option>` + [...m.entries()].sort((a, b) => a[1].ad.localeCompare(b[1].ad, TR)).map(([k, o]) => `<option value="${esc(k)}"${k === depo ? ' selected' : ''}>${esc(o.ad)} · ${o.k} Sayılmamış</option>`).join('');
    const h = havuz(), n = h.length, ns = h.filter(sayildi).length;
    $('#tIlerleme').innerHTML = `<span><b>${ns}</b> / ${n} Sayıldı</span><i style="--o:${n ? ns / n * 100 : 0}%"></i><span>${n - ns} Sayılmamış</span>`;
    const o = $('#tOku'); o.setAttribute('inputmode', klavye ? 'text' : 'none'); $('#tKlavye').classList.toggle('acik', klavye);
    secimCiz();
    const esle = SECIM && SECIM.tur === 'esle', q = esle ? kucuk(SECIM.ara || '') : '';
    let l = esle ? [...new Map(L.filter(r => !q || r._ara.includes(q)).map(r => [kucuk(r.kod), r])).values()] : h.filter(r => !$('#tYalniz').checked || !sayildi(r));
    $('#tYalniz').closest('label').hidden = esle;
    $('#tListe').innerHTML = l.slice(0, 300).map(r => esle
      ? `<button type="button" class="t-satir" data-esle="${esc(r.kod)}"><span class="k">${esc(r.kod)}</span><span class="a">${esc(r.ad)}</span><span class="z">Eşle</span></button>`
      : `<button type="button" class="t-satir" data-b="${r.b.id}" data-s="${r.id}"><span class="k">${esc(r.kod)}</span><span class="a">${esc(r.ad)}</span><span class="d">${esc([depo ? '' : r.depoAd, r.lot ? 'Lot ' + r.lot : '', r.birim].filter(Boolean).join(' · '))}</span><span class="z">${rz(r.durum)}${r.sayilan != null ? '<span>' + say(r.sayilan) + ' ' + esc(r.birim) + '</span>' : rz(r.nedenAd)}</span></button>`).join('')
      || `<div class="t-bos">${L.length ? (esle ? 'Ürün Bulunamadı' : n ? 'Sayılmamış Ürün Kalmadı' : 'Kayıt Yok') : 'Size Açık Sayım Yok'}</div>`;
  }
  function secimCiz() {
    const el = $('#tSecim'); if (!SECIM) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    if (SECIM.tur === 'coklu') el.innerHTML = `<div class="b">${esc(SECIM.kod)} · ${SECIM.satirlar.length} Satır${SECIM.baska ? ' · Seçili Depoda Yok' : ''}</div>` + SECIM.satirlar.map(r => `<button type="button" class="t-satir" data-b="${r.b.id}" data-s="${r.id}"><span class="k">${esc(r.kod)}${r.lot ? ' · Lot ' + esc(r.lot) : ''}</span><span class="a">${esc(r.ad)}</span><span class="d">${esc(r.depoAd)}</span><span class="z">${rz(r.durum)}</span></button>`).join('') + '<div class="d"><button type="button" class="t-d kucuk" data-sv="1">Vazgeç</button></div>';
    else if (SECIM.tur === 'yok') el.innerHTML = `<div class="b">${esc(SECIM.kod)} · Sayım Listesinde Yok</div><div class="d"><button type="button" class="t-d kucuk" data-se="1">Bir Ürüne Eşle</button>${SECIM.kart ? `<button type="button" class="t-d kucuk" data-sk="1"${depo ? '' : ' disabled title="Önce Depo Seçin"'}>Listeye Ekle · ${esc(SECIM.kart.kod)}</button>` : ''}<button type="button" class="t-d kucuk" data-sv="1">Vazgeç</button></div>`;
    else el.innerHTML = `<div class="b">${esc(SECIM.kod)} · Eşlenecek Ürünü Seçin</div><input type="text" id="tEsleAra" value="${esc(SECIM.ara || '')}" placeholder="Stok Kodu, Ürün Ara…" autocomplete="off"><div class="d"><button type="button" class="t-d kucuk" data-sv="1">Vazgeç</button></div>`;
  }
  /** okutulan / yazılan değeri arar: stok kodu → lot → barkod eşlemesi; önce seçili depoda, yoksa bütün depolarda */
  async function bul(ham) {
    const kod = String(ham || '').trim(), k = kucuk(kod); if (!k) return; $('#tOku').value = ''; mesaj('', '');
    const es = l => { let m = l.filter(r => kucuk(r.kod) === k); if (!m.length) m = l.filter(r => r.lot && kucuk(r.lot) === k); if (!m.length) { const b = (V.barkodlar || []).find(x => kucuk(x.barkod) === k); if (b) m = l.filter(r => kucuk(r.kod) === kucuk(b.kod)); } return m; };
    let m = es(havuz()), baska = false; if (!m.length && depo) { m = es(L); baska = m.length > 0; }
    if (m.length === 1 && !baska) { SECIM = null; ac(m[0]); return; }
    if (m.length) { SECIM = { tur: 'coklu', kod, satirlar: m, baska }; listeCiz(); return; }
    // listede yok: stok kartı varsa "Listeye Ekle" önerilir
    if (!KARTLAR) { try { KARTLAR = await iste('/StokSayim/Kartlar'); } catch (x) { KARTLAR = []; } }
    const bk = (V.barkodlar || []).find(x => kucuk(x.barkod) === k), kk = bk ? kucuk(bk.kod) : k, sir = depo ? depo.split('|')[0] : '';
    const kart = KARTLAR.find(c => kucuk(c.kod) === kk && (!sir || c.sirket === sir)) || KARTLAR.find(c => kucuk(c.kod) === kk) || null;
    SECIM = { tur: 'yok', kod, kart }; listeCiz();
  }

  // ---------- sayım kartı ----------
  function ac(r) {
    const kg = kucuk(r.birim) === 'kg', tan = kg ? tanimli(r.kod) : [];
    const amb = kg ? tan.map(a => ({ tip: a.tip, netKg: String(a.netKg).replace('.', ','), adet: '', sabit: true })).concat((V.urunAmbalaj || []).filter(a => kucuk(a.kod) === kucuk(r.kod) && !tan.some(x => x.tip === a.tip)).map(a => ({ tip: a.tip, netKg: String(a.netKg).replace('.', ','), adet: '' }))) : [];
    if (kg && !amb.length) amb.push({ tip: '', netKg: '', adet: '' });
    FRM = { r: r.b ? r : null, ekle: r.b ? null : r, alan: 'Kayıtlı Alanda', yer: '', amb, kismi: '', miktar: '', not: '' }; SECIM = null; ciz();
    const ilk = $('#tKartEkran input[data-ea]') || $('#tKartEkran input[data-f="miktar"]'); if (ilk) ilk.focus();
  }
  function toplam() {
    let t = 0, hata = false;
    FRM.amb.forEach(a => { const n = oku(a.adet), kg = oku(a.netKg); if (Number.isNaN(n) || Number.isNaN(kg)) hata = true; else if (n) { if (kg > 0) t += n * kg; else hata = true; } });
    [FRM.kismi, FRM.miktar].forEach(v => { const n = oku(v); if (Number.isNaN(n)) hata = true; else if (n) t += n; });
    return hata ? null : t;
  }
  function kartCiz() {
    const u = FRM.r || FRM.ekle, kg = kucuk(u.birim) === 'kg', top = toplam(), el = $('#tKartEkran');
    const onceki = FRM.r && (FRM.r.sayimlar || []).length ? FRM.r.sayimlar.map(a => ((a.ambalajlar || []).map(x => x.adet + ' × ' + x.tip).concat((a.kismiler || []).map(x => 'Açık ' + say(x.net))).concat(a.miktar != null ? [say(a.miktar)] : []).join(' · ') || a.alanDurum) + ' = ' + say(a.toplam) + ' ' + u.birim + ' · ' + a.sayan).join(' | ') : '';
    el.innerHTML = `<div class="t-kb">${esc(u.kod)}<span>${esc(u.ad)}</span></div>
      <div class="t-kd">${esc([FRM.r ? u.depoAd : u.sirket + ' · ' + u.depoKod + ' · ' + u.depo, u.lot ? 'Lot ' + u.lot : '', u.birim, FRM.r ? u.b.no : ''].filter(Boolean).join(' · '))}</div>
      <div class="t-etk">${FRM.r ? rz(u.durum) + rz(u.nedenAd) : rz('Sonradan Eklendi')}</div>
      ${onceki ? `<div class="t-onceki">Önceki Giriş · ${esc(onceki)}</div>` : ''}
      <div class="t-blok">${kg ? `<div class="t-bb"><span>Ambalaj</span><button type="button" class="t-d kucuk" data-ambekle="1">+ Ambalaj</button></div>
        <div class="t-amb bas"><span>Ambalaj Tipi</span><span>Net KG</span><span>Adet</span></div>
        ${FRM.amb.map((a, i) => `<div class="t-amb">${a.sabit ? `<span class="sabit">${esc(a.tip)}</span><span class="sabit">${esc(a.netKg)}</span>` : `<input class="g sol" data-et="${i}" value="${esc(a.tip)}" list="tAmbTip" maxlength="40" autocomplete="off" placeholder="Tip"><input class="g" data-en="${i}" value="${esc(a.netKg)}" inputmode="decimal" autocomplete="off" placeholder="KG">`}<input class="g" data-ea="${i}" value="${esc(a.adet)}" inputmode="numeric" autocomplete="off" placeholder="Adet"></div>`).join('')}
        <datalist id="tAmbTip">${[...new Set((V.ambalajTipleri || []).concat((V.urunAmbalaj || []).map(a => a.tip), (V.ambalajlar || []).map(a => a.tip)))].map(a => `<option value="${esc(a)}">`).join('')}</datalist>
        <div class="t-iki"><label class="t-et">Açık Ambalaj Net KG<input class="g" data-f="kismi" value="${esc(FRM.kismi)}" inputmode="decimal" autocomplete="off"></label><label class="t-et">Doğrudan Net KG<input class="g" data-f="miktar" value="${esc(FRM.miktar)}" inputmode="decimal" autocomplete="off"></label></div>`
        : `<label class="t-et">Sayılan Miktar (${esc(u.birim)})<input class="g" data-f="miktar" value="${esc(FRM.miktar)}" inputmode="decimal" autocomplete="off"></label>`}
        <div class="t-top"><span>Toplam</span><b id="tTop">${top == null ? '—' : say(top) + ' ' + esc(u.birim)}</b></div></div>
      <div class="t-alan"><button type="button" class="t-d${FRM.alan === 'Kayıtlı Alanda' ? ' sec' : ''}" data-alan="Kayıtlı Alanda">${FRM.ekle ? 'Seçilen Depoda' : 'Kayıtlı Alanda'}</button><button type="button" class="t-d${FRM.alan === 'Farklı Alanda' ? ' sec' : ''}" data-alan="Farklı Alanda">Farklı Alanda</button></div>
      ${FRM.alan === 'Farklı Alanda' ? `<input class="g sol" data-f="yer" value="${esc(FRM.yer)}" placeholder="Bölüm · Koridor · Raf" maxlength="80" autocomplete="off">` : ''}
      <input class="g sol" data-f="not" value="${esc(FRM.not)}" placeholder="Not" maxlength="300" autocomplete="off">
      <div class="t-hata" id="tHata"></div>
      <div class="t-alt"><button type="button" class="t-d" data-geri="1">Geri</button>${FRM.ekle ? '<span></span>' : '<button type="button" class="t-d yok" data-yok="1">Ürün Bulunamadı</button>'}<button type="button" class="t-d ana" data-kaydet="1">Kaydet</button></div>`;
  }
  async function kaydet(yok) {
    const u = FRM.r || FRM.ekle, hata = m => { $('#tHata').textContent = m; };
    const b = FRM.r ? FRM.r.b : (V.sayimlar.find(x => x.satirlar.some(z => z.sirket === u.sirket && z.depoKod === u.depoKod)) || V.sayimlar.find(x => x.satirlar.some(z => z.sirket === u.sirket)) || V.sayimlar[0]);
    if (!b) { hata('Açık Sayım Yok'); return; }
    const g = { belgeId: b.id, satirId: FRM.r ? FRM.r.id : 0, alanDurum: yok ? 'Ürün Bulunamadı' : FRM.alan, depoKod: FRM.ekle ? u.depoKod : '', yer: FRM.yer, lot: '', not: FRM.not, ambalajlar: [], kismiler: [], miktar: null };
    if (FRM.ekle) Object.assign(g, { sirket: u.sirket, kod: u.kod, ad: u.ad, birim: u.birim, ekAciklama: 'El Terminali' });
    if (!yok) {
      if (FRM.alan === 'Farklı Alanda' && !FRM.yer.trim()) { hata('Bölüm · Koridor · Raf Girin'); return; }
      for (const a of FRM.amb) { const n = oku(a.adet), kg = oku(a.netKg), tip = a.tip.trim(); if (n == null || n === 0) continue; if (Number.isNaN(n) || n < 0 || n % 1) { hata((tip || 'Ambalaj') + ': Adet Tam Sayı Olmalı'); return; } if (!tip) { hata('Ambalaj Tipi Girin'); return; } if (!(kg > 0)) { hata(tip + ': Ambalajın Net KG Değerini Girin'); return; } g.ambalajlar.push({ tip, adet: n, netKg: kg }); }
      const ks = oku(FRM.kismi); if (Number.isNaN(ks) || (ks != null && ks < 0)) { hata('Açık Ambalaj KG Geçersiz'); return; } if (ks != null) g.kismiler.push({ netKg: ks });
      const m = oku(FRM.miktar); if (Number.isNaN(m) || (m != null && m < 0)) { hata('Miktar Geçersiz'); return; } g.miktar = m;
      if (!g.ambalajlar.length && !g.kismiler.length && g.miktar == null) { hata('Miktar Girin · Ürün Yoksa Ürün Bulunamadı Seçin'); return; }
    } else if (!confirm(u.kod + ' · Ürün Bulunamadı Olarak Kaydedilsin Mi?')) return;
    const top = toplam(), dgm = $('#tKartEkran [data-kaydet]'); if (dgm) dgm.disabled = true;
    const j = await gonder('/StokSayim/Say', g);
    if (!j.ok) { if (dgm) dgm.disabled = false; hata(j.mesaj || 'Kaydedilemedi'); return; }
    FRM = null; ciz(); mesaj('ok', u.kod + (yok ? ' · Ürün Bulunamadı Kaydedildi' : ' · ' + say(top) + ' ' + u.birim + ' Kaydedildi'));
  }

  // ---------- çizim · olaylar ----------
  function ciz() {
    if (!V) return; const kart = !!FRM; $('#tListeEkran').hidden = kart; $('#tKartEkran').hidden = !kart;
    if (kart) { kartCiz(); window.scrollTo(0, 0); } else { listeCiz(); if (!(SECIM && SECIM.tur === 'esle')) $('#tOku').focus(); }
  }
  $('#tOku').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); bul(e.target.value); } });
  $('#tBul').addEventListener('click', () => bul($('#tOku').value));
  $('#tKlavye').addEventListener('click', () => { klavye = !klavye; sakla('ssTerminalKlavye', klavye ? '1' : ''); const o = $('#tOku'); o.setAttribute('inputmode', klavye ? 'text' : 'none'); $('#tKlavye').classList.toggle('acik', klavye); o.blur(); o.focus(); });
  $('#tDepo').addEventListener('change', e => { depo = e.target.value; sakla('ssTerminalDepo', depo); SECIM = null; listeCiz(); $('#tOku').focus(); });
  $('#tYalniz').addEventListener('change', listeCiz);
  $('#tYenile').addEventListener('click', () => { mesaj('bilgi', 'Yenileniyor…'); yukle().then(() => { if (V) mesaj('', ''); }); });
  const satirAc = e => { const d = e.target.closest('[data-s]'); if (!d) return false; const r = L.find(x => x.b.id === +d.dataset.b && x.id === +d.dataset.s); if (r) ac(r); return true; };
  $('#tListe').addEventListener('click', async e => {
    const es = e.target.closest('[data-esle]');
    if (es && SECIM) { const kod = SECIM.kod, j = await gonder('/StokSayim/BarkodKaydet', { barkod: kod, kod: es.dataset.esle }); if (!j.ok) { mesaj('hata', j.mesaj); return; } SECIM = null; mesaj('ok', kod + ' → ' + es.dataset.esle + ' Eşlendi'); bul(kod); return; }
    satirAc(e);
  });
  $('#tSecim').addEventListener('click', e => {
    if (satirAc(e)) return;
    if (e.target.closest('[data-sv]')) { SECIM = null; ciz(); }
    else if (e.target.closest('[data-se]')) { SECIM = { tur: 'esle', kod: SECIM.kod, ara: '' }; listeCiz(); const a = $('#tEsleAra'); if (a) a.focus(); }
    else if (e.target.closest('[data-sk]') && SECIM.kart && depo) { const d0 = L.find(r => r.depoAn === depo), c = SECIM.kart; ac({ sirket: d0.sirket, depoKod: d0.depoKod, depo: d0.depo, kod: c.kod, ad: c.ad, birim: c.birim, lot: '' }); }
  });
  $('#tSecim').addEventListener('input', e => { if (e.target.id === 'tEsleAra' && SECIM) { SECIM.ara = e.target.value; const l = $('#tListe'); clearTimeout(secimCiz.z); secimCiz.z = setTimeout(() => { const y = e.target.selectionStart; listeCiz(); const a = $('#tEsleAra'); if (a) { a.focus(); a.setSelectionRange(y, y); } }, 200); } });
  $('#tKartEkran').addEventListener('input', e => {
    const t = e.target; if (!FRM) return;
    if (t.dataset.et != null) FRM.amb[+t.dataset.et].tip = t.value; else if (t.dataset.en != null) FRM.amb[+t.dataset.en].netKg = t.value; else if (t.dataset.ea != null) FRM.amb[+t.dataset.ea].adet = t.value; else if (t.dataset.f) FRM[t.dataset.f] = t.value; else return;
    $('#tHata').textContent = ''; const top = toplam(), u = FRM.r || FRM.ekle; $('#tTop').textContent = top == null ? '—' : say(top) + ' ' + u.birim;
  });
  $('#tKartEkran').addEventListener('click', e => {
    if (!FRM) return; const a = e.target.closest('[data-alan]');
    if (a) { FRM.alan = a.dataset.alan; kartCiz(); if (FRM.alan === 'Farklı Alanda') $('#tKartEkran [data-f="yer"]').focus(); }
    else if (e.target.closest('[data-ambekle]')) { FRM.amb.push({ tip: '', netKg: '', adet: '' }); kartCiz(); const l = $$('#tKartEkran input[data-et]'); if (l.length) l[l.length - 1].focus(); }
    else if (e.target.closest('[data-geri]')) { FRM = null; ciz(); }
    else if (e.target.closest('[data-yok]')) kaydet(true);
    else if (e.target.closest('[data-kaydet]')) kaydet(false);
  });
  // Enter: sıradaki kutuya geçer; son kutuda kaydeder (el terminali tuş takımı)
  $('#tKartEkran').addEventListener('keydown', e => { if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return; e.preventDefault(); const l = $$('#tKartEkran input.g').filter(i => i.dataset.f !== 'not' || i === e.target), n = l[l.indexOf(e.target) + 1]; if (n && n.dataset.f !== 'not') n.focus(); else kaydet(false); });
  // okuyucu odak dışındayken yazarsa (liste ekranı) tuşlar okutma kutusuna düşer
  document.addEventListener('keydown', e => { if (FRM || !V || e.ctrlKey || e.altKey || e.metaKey) return; const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return; if (e.key.length === 1) $('#tOku').focus(); });
  yukle();
})();
