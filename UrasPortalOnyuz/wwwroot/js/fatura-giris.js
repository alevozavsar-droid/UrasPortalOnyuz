// ============================================================
// OTOMATİK FATURA GİRİŞİ (/FaturaGiris, 7 Ara 2026)
// Fatura kalem metni → coz() → Marka · Model / Çeşit · Ürün · Ölçü · Ölçü Birimi · Kırılım. Standart ürün adı ve kodu alanlardan üretilir (adKod()).
// Kurallar sunucuda yeniden denetlenir (Data/FaturaGirisKayit.cs); buradaki sade() / baslik() / adKod() oradakilerle aynı sonucu vermelidir.
// Elle değiştirilen alan (r.elle[alan]) kalem metni değişse de ezilmez.
// ============================================================
(function () {
    'use strict';
    const kok = document.getElementById('fg');   // yoksa: kitaplık kipi (window.FaturaStandart), bkz. "başka fatura ekranlarına gömme"

    const ORNEK = 'LİPTON EARLY GREY ÇAY 1000 GR';
    const AYRAC = ' › ';
    let V = null;
    let sekme = (kok && kok.dataset.sekme) || 'qnb';
    let ara = '';
    let acikFatura = 0;
    let B = yeniBaslik();
    let S = [];

    const el = id => document.getElementById(id);
    const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const HARF = { 'İ': 'I', 'ı': 'I', 'i': 'I', 'I': 'I', 'ş': 'S', 'Ş': 'S', 'ç': 'C', 'Ç': 'C', 'ğ': 'G', 'Ğ': 'G', 'ü': 'U', 'Ü': 'U', 'ö': 'O', 'Ö': 'O', 'é': 'E', 'É': 'E', 'â': 'A', 'Â': 'A' };

    function sade(s) {
        let o = '';
        for (const c0 of String(s || '')) {
            const c = HARF[c0] || c0.toUpperCase();
            if (/^[A-Z0-9]+$/.test(c)) o += c;
            else if (o && o[o.length - 1] !== ' ') o += ' ';
        }
        return o.trim();
    }
    function kirp(s) { return String(s || '').trim().split(/\s+/).filter(Boolean).join(' '); }
    function baslik(s) {
        return kirp(s).split(' ').filter(Boolean).map(k => k.charAt(0).toLocaleUpperCase('tr') + k.slice(1).toLocaleLowerCase('tr')).join(' ');
    }
    function sayiOku(s) {
        let t = String(s == null ? '' : s).replace(/\s/g, '');
        if (t === '') return null;
        if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
        const n = Number(t);
        return isFinite(n) ? n : null;
    }
    const sayiYaz = n => Number(n).toLocaleString('tr-TR', { maximumFractionDigits: 3, useGrouping: false });
    const para = (n, p) => Number(n || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + (p || '₺');
    const tarihYaz = t => (t && t.length >= 10) ? t.slice(8, 10) + '.' + t.slice(5, 7) + '.' + t.slice(0, 4) : '';
    function bugun() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

    function yeniBaslik() { return { id: 0, sirket: '', tedarikci: '', faturaNo: '', tarih: bugun(), paraBirimi: '₺' }; }
    function yeniSatir(ham) {
        const r = { ham: ham || '', marka: '', model: '', urun: '', olcu: '', olcuBirim: '', grup: '', miktar: '1', birim: 'Adet', fiyat: '', kdv: '20', elle: {}, notlar: [], tahmin: {}, sa: 'Hayır', saSirket: '', saTur: '', saMiktar: '', saMarj: '', saKdv: '', saTarih: '', saTeslim: '' };
        if (r.ham) hamDegisti(r);
        return r;
    }

    // ---------- sözlük ----------
    function sozluk(tur) { return (V.sozluk || []).filter(x => x.tur === tur); }
    function sozBul(tur, yazi) {
        const k = sade(yazi);
        if (!k) return null;
        return sozluk(tur).find(x => sade(x.ad) === k || (x.esler || []).some(e => sade(e) === k)) || null;
    }
    function standart(tur, yazi) {
        const y = kirp(yazi);
        if (!y) return '';
        if (tur === 'marka' && sade(y) === sade(V.markasiz)) return V.markasiz;
        const k = sozBul(tur, y);
        return k ? k.ad : baslik(y);
    }
    function birimBul(ad) {
        const k = sade(ad);
        if (!k) return null;
        return V.birimler.find(b => sade(b.ad) === k || (b.esler || []).indexOf(k) >= 0) || null;
    }
    function gruplar() {
        const l = [];
        sozluk('urun').forEach(u => { if (u.anaGrup && u.altGrup) l.push(u.anaGrup + AYRAC + u.altGrup); });
        (V.kartlar || []).forEach(k => { if (k.anaGrup && k.altGrup) l.push(k.anaGrup + AYRAC + k.altGrup); });
        return Array.from(new Set(l)).sort((a, b) => a.localeCompare(b, 'tr'));
    }
    function grupAyir(g) {
        const p = String(g || '').split(/[›>\/]/).map(x => baslik(x));
        return { ana: p[0] || '', alt: p.slice(1).filter(Boolean).join(' ') };
    }

    // ---------- kalem metnini ayrıştırma ----------
    function coz(ham) {
        const c = { marka: '', model: '', urun: '', olcu: '', olcuBirim: '', notlar: [], tahmin: {} };
        let metin = String(ham || '');
        // 1) ölçü: sayı + ölçü birimi (son geçen); "1000 GR", "1000GR", "1,5 LT"
        const re = /(\d+(?:[.,]\d+)?)\s*([A-Za-zÇĞİÖŞÜçğıöşü]+[23]?)/g;
        let m, son = null;
        while ((m = re.exec(metin)) !== null) {
            const b = birimBul(m[2]);
            if (b && b.olcu) son = { i: m.index, n: m[0].length, sayi: m[1], birim: b };
        }
        if (son) {
            c.olcu = sayiYaz(Number(son.sayi.replace(',', '.')));
            c.olcuBirim = son.birim.ad;
            metin = metin.slice(0, son.i) + ' ' + metin.slice(son.i + son.n);
        }
        // 1b) paket içi adet: "6 LI", "12'Lİ", "24 LÜ" → Model / Çeşit sonuna "6'lı" (ek sayıya göre yazılır)
        let paket = '';
        metin = metin.replace(/(\d+)\s*'?\s*(?:LI|Lİ|LU|LÜ|lı|li|lu|lü)(?![0-9A-Za-zÇĞİÖŞÜçğıöşü])/, function (_, n) { paket = n + "'" + ekBul(n); return ' '; });
        // 2) kelimeler: r = yazıldığı gibi, s = karşılaştırma anahtarı
        const tok = metin.split(/[^0-9A-Za-zÇĞİÖŞÜçğıöşüÉéÂâ]+/).filter(Boolean).map(r => ({ r: r, s: sade(r), kul: null }));
        function bul(tur) {
            let en = null;
            sozluk(tur).forEach(k => {
                [sade(k.ad)].concat((k.esler || []).map(sade)).forEach(a => {
                    const p = a.split(' ').filter(Boolean);
                    if (!p.length) return;
                    for (let i = 0; i + p.length <= tok.length; i++) {
                        if (p.every((w, j) => !tok[i + j].kul && tok[i + j].s === w)) {
                            if (!en || p.length > en.n || (p.length === en.n && i < en.i)) en = { i: i, n: p.length, kayit: k, anahtar: a };
                            break;
                        }
                    }
                });
            });
            if (!en) return null;
            const yazilan = tok.slice(en.i, en.i + en.n).map(t => t.r).join(' ');
            for (let j = 0; j < en.n; j++) tok[en.i + j].kul = tur;
            tok[en.i].ad = en.kayit.ad;
            if (en.anahtar !== sade(en.kayit.ad)) c.notlar.push('Düzeltildi: ' + baslik(yazilan) + ' → ' + en.kayit.ad);
            return en.kayit;
        }
        const mk = bul('marka');
        const uk = bul('urun');
        bul('cesit');
        if (mk) c.marka = mk.ad;
        if (uk) c.urun = uk.ad;
        // 3) sözlükte olmayanlar: ürün adı çoğunlukla sonda, marka başta yazılır → öneri (kaydedince sözlüğe eklenir)
        let bos = tok.filter(t => !t.kul);
        if (!uk && bos.length) { const t = bos[bos.length - 1]; t.kul = 'urun'; c.urun = baslik(t.r); c.tahmin.urun = true; bos = tok.filter(x => !x.kul); }
        if (!mk && bos.length && tok[0] === bos[0] && (bos.length > 1 || c.urun)) { bos[0].kul = 'marka'; c.marka = baslik(bos[0].r); c.tahmin.marka = true; }
        // 4) kalan her şey Model / Çeşit
        const model = [];
        tok.forEach(t => { if (t.kul === 'cesit') { if (t.ad) model.push(t.ad); } else if (!t.kul) model.push(baslik(t.r)); });
        if (paket) model.push(paket);
        c.model = model.join(' ');
        return c;
    }
    /** Sayıya gelen -li eki (6'lı, 3'lü, 10'lu, 12'li). */
    function ekBul(n) {
        const s = String(n).replace(/^0+/, '');
        const son = s.slice(-1);
        if (son !== '0') return { '1': 'li', '2': 'li', '3': 'lü', '4': 'lü', '5': 'li', '6': 'lı', '7': 'li', '8': 'li', '9': 'lu' }[son];
        if (/000$/.test(s)) return 'li';
        if (/00$/.test(s)) return 'lü';
        return { '1': 'lu', '2': 'li', '3': 'lu', '4': 'lı', '5': 'li', '6': 'lı', '7': 'li', '8': 'li', '9': 'lı' }[s.slice(-2, -1)] || 'li';
    }

    function adKod(marka, model, urun, olcu, birim) {
        const ad = [], kod = [];
        if (marka && marka !== V.markasiz) ad.push(marka);
        kod.push(sade(marka).replace(/ /g, ''));
        if (model) { ad.push(model); kod.push(sade(model).replace(/ /g, '')); }
        ad.push(urun); kod.push(sade(urun).replace(/ /g, ''));
        if (olcu != null && birim) {
            ad.push(sayiYaz(olcu) + ' ' + birim.ad);
            kod.push(String(+(olcu * birim.carpan).toFixed(3)).replace('.', '_') + sade(birim.temel).replace(/ /g, ''));
        }
        return { ad: ad.filter(Boolean).join(' '), kod: kod.filter(Boolean).join('-') };
    }

    /** Satırın türetilmiş durumu: standart alanlar, ad / kod, eşleşen kart, eksikler. */
    function hesap(r) {
        const marka = standart('marka', r.marka), model = standart('cesit', r.model), urun = standart('urun', r.urun);
        const olcu = sayiOku(r.olcu), ob = birimBul(r.olcuBirim), g = grupAyir(r.grup);
        const miktar = sayiOku(r.miktar), fiyat = sayiOku(r.fiyat), kdv = Number(r.kdv);
        const eksik = [];
        if (!marka) eksik.push('Marka');
        if (!urun) eksik.push('Ürün');
        if ((olcu != null || r.olcuBirim) && (!(olcu > 0) || !ob)) eksik.push('Ölçü');
        if (!g.ana || !g.alt) eksik.push('Kırılım');
        if (!(miktar > 0)) eksik.push('Miktar');
        if (fiyat == null || fiyat < 0) eksik.push('Birim Fiyat');
        const ak = (marka && urun) ? adKod(marka, model, urun, (olcu > 0 && ob) ? olcu : null, ob) : { ad: '', kod: '' };
        const kart = ak.kod ? (V.kartlar || []).find(k => k.kod === ak.kod) || null : null;
        const yeni = [];
        if (marka && marka !== V.markasiz && !sozBul('marka', marka)) yeni.push('Marka');
        if (urun && !sozBul('urun', urun)) yeni.push('Ürün');
        if (model && !sozBul('cesit', model)) yeni.push('Model / Çeşit');
        const tutar = (miktar > 0 && fiyat != null) ? Math.round(miktar * fiyat * 100) / 100 : 0;
        const sa = saHesap(r, ak.kod, g, miktar, fiyat);
        sa.eksik.forEach(x => eksik.push(x));
        return { sa: sa, marka: marka, model: model, urun: urun, olcu: olcu, ob: ob, grup: g, miktar: miktar, fiyat: fiyat, kdv: kdv, eksik: eksik, yeni: yeni, ad: kart ? kart.ad : ak.ad, kod: ak.kod, kart: kart, tutar: tutar, kdvTutar: Math.round(tutar * kdv) / 100 };
    }

    function bosMu(r) { return !kirp(r.ham) && !kirp(r.marka) && !kirp(r.urun) && !kirp(r.model) && !kirp(r.fiyat); }

    function otomatik(r) {
        let hs = hesap(r);
        if (!r.elle.grup) {
            const u = sozBul('urun', r.urun);
            r.grup = hs.kart ? hs.kart.anaGrup + AYRAC + hs.kart.altGrup : (u && u.anaGrup ? u.anaGrup + AYRAC + u.altGrup : '');
        }
        if (hs.kart) {
            if (!r.elle.birim && hs.kart.sonBirim) r.birim = hs.kart.sonBirim;
            if (!r.elle.kdv && hs.kart.sonKdv != null) r.kdv = String(hs.kart.sonKdv);
        }
    }
    function hamDegisti(r) {
        const c = coz(r.ham);
        ['marka', 'model', 'urun', 'olcu', 'olcuBirim'].forEach(a => { if (!r.elle[a]) r[a] = c[a]; });
        r.notlar = c.notlar; r.tahmin = c.tahmin;
        otomatik(r);
    }

    // ---------- sunucu ----------
    function mesaj(metin, hata) {
        const k = el('fgSonuc');
        if (!metin) { k.style.display = 'none'; return; }
        k.className = 'alert py-2 px-3 mb-2 ' + (hata ? 'alert-danger' : 'alert-success');
        k.textContent = metin; k.style.display = '';
    }
    function gonder(yol, govde) {
        return fetch('/FaturaGiris/' + yol, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(govde || {}) })
            .then(y => { if (!y.ok) throw new Error('Sunucu yanıtı: ' + y.status); return y.json(); })
            .then(j => { V = j.veri; mesaj(j.mesaj, !j.ok); return j; })
            .catch(e => { mesaj('İşlem yapılamadı: ' + e.message, true); return { ok: false }; });
    }
    function yukle() {
        fetch('/FaturaGiris/Veri').then(y => { if (!y.ok) throw new Error('Sunucu yanıtı: ' + y.status); return y.json(); })
            .then(j => {
                V = j.veri;
                S = [yeniSatir((V.faturalar || []).length === 0 ? ORNEK : '')];
                ciz();
            })
            .catch(e => mesaj('Veri yüklenemedi: ' + e.message, true));
    }

    // ---------- çizim ----------
    function ciz() {
        kok.querySelectorAll('#fgSekmeler button').forEach(b => b.classList.toggle('aktif', b.dataset.p === sekme));
        kok.querySelectorAll('.fg-panel').forEach(p => p.classList.toggle('aktif', p.dataset.p === sekme));
        el('fgAra').style.visibility = (sekme === 'giris' || sekme === 'ayar' || sekme === 'qnb') ? 'hidden' : 'visible';
        kok.dataset.acik = sekme;
        kpiCiz();
        if (sekme === 'qnb') qnbCiz();
        else if (sekme === 'giris') girisCiz();
        else if (sekme === 'faturalar') faturalarCiz();
        else if (sekme === 'kartlar') kartlarCiz();
        else if (sekme === 'takip') takipCiz();
        else if (sekme === 'marj') marjCiz();
        else if (sekme === 'ayar') ayarCiz();
        else sozlukCiz();
    }

    /** QNB Faturaları: QNB'den düşen faturalar ve aktarım penceresi (Views/Rapor87) çerçevede; ilk açılışta yüklenir. Aktarım penceresi açılınca çerçeve tam ekran olur (Rapor87 postMessage). */
    function qnbCiz() {
        const c = el('fgQnb');
        if (c && !c.getAttribute('src')) c.setAttribute('src', '/Rapor87/Index?birlesik=1');
    }
    window.addEventListener('message', e => {
        if (e.origin !== location.origin || !e.data || e.data.fgQnbTam == null) return;
        const c = el('fgQnb'); if (c) c.classList.toggle('tam', !!e.data.fgQnbTam);
    });

    function kpiCiz() {
        const f = V.faturalar || [];
        const kalem = f.reduce((t, x) => t + (x.satirlar || []).length, 0);
        const isl = V.islemler || [], kar = {};
        isl.filter(x => x.durum === 'Tamamlandı').forEach(x => { kar[x.paraBirimi] = (kar[x.paraBirimi] || 0) + x.kar; });
        const karYaz = Object.keys(kar).map(p => para(kar[p], p)).join(' · ');
        const k = [
            ['Girilen Fatura', f.length, 'faturalar'], ['Fatura Kalemi', kalem, 'faturalar'], ['Standart Ürün Kartı', (V.kartlar || []).length, 'kartlar'],
            ['Şirketler Arası İşlem', isl.filter(x => x.durum !== 'İptal Edildi').length, 'takip'], ['Onay Bekleyen', isl.filter(x => x.durum === 'Onay Bekliyor').length, 'takip'], ['Elde Edilen Kâr', karYaz || para(0, '₺'), 'takip']
        ];
        el('fgKpi').innerHTML = k.map(x => '<div data-git="' + x[2] + '" style="--k:#475569"><div class="l">' + x[0] + '</div><div class="v">' + x[1] + '</div></div>').join('');
    }

    function secenek(liste, secili, bosAd) {
        return (bosAd != null ? '<option value="">' + h(bosAd) + '</option>' : '') + liste.map(x => '<option' + (String(x) === String(secili) ? ' selected' : '') + '>' + h(x) + '</option>').join('');
    }

    function girisCiz() {
        const olcuBirimleri = V.birimler.filter(b => b.olcu).map(b => b.ad), tumBirimler = V.birimler.map(b => b.ad);
        let o = '<div class="fg-form">';
        if (B.id) o += '<div class="fg-duzen">Kayıtlı Fatura Düzenleniyor: ' + h(B.faturaNo) + '</div>';
        o += '<div><label>Şirket</label><select data-b="sirket">' + secenek(V.sirketler, B.sirket, 'Seçiniz') + '</select></div>';
        o += '<div><label>Tedarikçi</label><input data-b="tedarikci" list="fgTedarikci" value="' + h(B.tedarikci) + '" autocomplete="off" /></div>';
        o += '<div><label>Fatura No</label><input data-b="faturaNo" value="' + h(B.faturaNo) + '" autocomplete="off" /></div>';
        o += '<div><label>Fatura Tarihi</label><input type="date" data-b="tarih" value="' + h(B.tarih) + '" /></div>';
        o += '<div><label>Para Birimi</label><select data-b="paraBirimi">' + secenek(V.paraBirimleri, B.paraBirimi) + '</select></div>';
        o += '<div class="fg-dgmler"><button type="button" class="fg-dgm" id="fgTemizle"><i class="fas fa-eraser"></i>Temizle</button><button type="button" class="fg-dgm ana" id="fgKaydet"><i class="fas fa-check"></i>Faturayı Kaydet</button></div>';
        o += '</div>';
        o += '<datalist id="fgTedarikci">' + (V.tedarikciler || []).map(x => '<option value="' + h(x) + '">').join('') + '</datalist>';
        o += '<datalist id="fgMarka"><option value="' + h(V.markasiz) + '">' + sozluk('marka').map(x => '<option value="' + h(x.ad) + '">').join('') + '</datalist>';
        o += '<datalist id="fgUrun">' + sozluk('urun').map(x => '<option value="' + h(x.ad) + '">').join('') + '</datalist>';
        o += '<datalist id="fgCesit">' + sozluk('cesit').map(x => '<option value="' + h(x.ad) + '">').join('') + '</datalist>';
        o += '<datalist id="fgGrup">' + gruplar().map(x => '<option value="' + h(x) + '">').join('') + '</datalist>';
        // 8 Ara 2026 tasarım: kalem = iki satır (portal çerçevesinde 15 sütun sığmıyordu). 1. satır: metin · standart ad · miktar / fiyat / tutar; 2. satır: ayrıştırılan standart alanlar; 3. satır (isteğe bağlı): şirketler arası.
        o += '<section class="fg-kap giris"><table class="fg-tablo fg-giris" id="fgSatirlar" data-dinamik="kapali"><colgroup><col style="width:38px"><col style="width:24%"><col><col style="width:84px"><col style="width:94px"><col style="width:116px"><col style="width:72px"><col style="width:128px"><col style="width:92px"><col style="width:32px"></colgroup>';
        o += '<thead><tr><th>#</th><th>Fatura Kalem Metni</th><th>Standart Ürün Adı</th><th>Miktar</th><th>Birim</th><th>Birim Fiyat</th><th>KDV %</th><th>Tutar</th><th class="kume2">Şirketler Arası</th><th></th></tr></thead>';
        S.forEach((r, i) => {
            o += '<tbody class="fg-kalem" data-k="' + i + '"><tr class="fg-k1" data-i="' + i + '"><td class="sira" rowspan="2">' + (i + 1) + '</td>';
            o += '<td><input class="ham" data-a="ham" value="' + h(r.ham) + '" placeholder="' + h(ORNEK) + '" autocomplete="off" /></td>';
            o += '<td><div class="fg-std" data-c="ad"></div><div class="fg-kod" data-c="kod"></div></td>';
            o += '<td><input data-a="miktar" value="' + h(r.miktar) + '" inputmode="decimal" autocomplete="off" /></td>';
            o += '<td><select data-a="birim">' + secenek(tumBirimler, r.birim) + '</select></td>';
            o += '<td><input data-a="fiyat" value="' + h(r.fiyat) + '" inputmode="decimal" autocomplete="off" /><div class="fg-ipucu" data-c="son"></div></td>';
            o += '<td><select data-a="kdv">' + secenek(V.kdvOranlari, r.kdv) + '</select></td>';
            o += '<td class="tutar" data-c="tutar"></td>';
            o += '<td><select data-a="sa">' + secenek(['Hayır', 'Evet'], r.sa) + '</select></td>';
            o += '<td><button type="button" class="fg-x" data-sil="' + i + '" title="Kalemi Sil"><i class="fas fa-xmark"></i></button></td></tr>';
            o += '<tr class="fg-k2" data-si="' + i + '"><td colspan="9"><div class="fg-k2-ic"><div class="fg-alan">';
            o += '<label><span>Marka</span><input data-a="marka" list="fgMarka" value="' + h(r.marka) + '" autocomplete="off" /></label>';
            o += '<label><span>Model / Çeşit</span><input data-a="model" list="fgCesit" value="' + h(r.model) + '" autocomplete="off" /></label>';
            o += '<label><span>Ürün</span><input data-a="urun" list="fgUrun" value="' + h(r.urun) + '" autocomplete="off" /></label>';
            o += '<label class="olcu"><span>Ölçü</span><input data-a="olcu" value="' + h(r.olcu) + '" inputmode="decimal" autocomplete="off" /><select data-a="olcuBirim">' + secenek(olcuBirimleri, r.olcuBirim, '') + '</select></label>';
            o += '<label><span>Kırılım</span><input data-a="grup" list="fgGrup" value="' + h(r.grup) + '" placeholder="Ana Grup › Alt Grup" autocomplete="off" /></label>';
            o += '</div><div class="fg-kart" data-c="kart"></div></div><div class="fg-durum"><span data-c="rozet"></span><span class="fg-not" data-c="not"></span></div></td></tr>';
            o += saSatirHtml(r, i) + '</tbody>';
        });
        o += '</table></section>';
        o += '<div class="fg-dip"><button type="button" class="fg-dgm" id="fgSatirEkle"><i class="fas fa-plus"></i>Kalem Ekle</button><span class="fg-saozet" id="fgSaOzet"></span>';
        o += '<span class="sag"><span>Ara Toplam<b id="fgAra1"></b></span><span>KDV<b id="fgKdv1"></b></span><span class="genel">Genel Toplam<b id="fgGenel1"></b></span></span></div>';
        el('fgP-giris').innerHTML = o;
        S.forEach((r, i) => satirTazele(i));
    }

    /** Kalemin stok kartı ayrıntısı (7 Ara 2026, kullanıcı: "stok kartı no vs detayları görelim"): kart no, son alış, fiyat farkı, son fatura, son tedarikçi, fatura adedi. Kart yoksa: kaydedince açılacak no. */
    function kartHtml(hs) {
        const k = hs.kart, hc = (ad, deger, sinif) => '<div' + (sinif ? ' class="' + sinif + '"' : '') + '><span>' + ad + '</span><b title="' + h(deger) + '">' + h(deger) + '</b></div>';
        if (!hs.kod) return hc('Stok Kartı No', 'Marka Ve Ürün Girilince Oluşur', 'soluk genis');
        let o = hc('Stok Kartı No', hs.kod, 'no') + hc('Kart Durumu', k ? 'Kayıtlı' : 'Yeni · Kaydedince Açılır', k ? 'iyi' : 'soluk');
        if (!k) return o;
        o += hc('Son Alış Fiyatı', k.sonFiyat != null ? para(k.sonFiyat, k.sonPara) + (k.sonBirim ? ' / ' + k.sonBirim : '') : '—');
        let fark = '—', fs = '';
        if (k.sonFiyat > 0 && hs.fiyat != null && hs.fiyat > 0 && (k.sonPara || '₺') === B.paraBirimi) {
            const y = Math.round((hs.fiyat - k.sonFiyat) / k.sonFiyat * 1000) / 10;
            fark = (y > 0 ? '+' : '') + sayiYaz(y) + ' %'; fs = y > 0 ? 'kotu' : (y < 0 ? 'iyi' : '');
        }
        o += hc('Fiyat Farkı', fark, fs) + hc('Son Fatura', tarihYaz(k.sonTarih) || '—') + hc('Son Tedarikçi', k.sonTedarikci || '—', 'genis') + hc('Fatura', String(k.faturaAdet || 0) + ' Adet');
        return o;
    }

    /** Bir giriş kutusunu satır durumuna göre günceller: değer (odakta değilse), eksik / sözlükte yok işareti. */
    function kutuIsaretle(k, r, hs, bos) {
        const a = k.dataset.a;
        if (k !== document.activeElement && k.value !== String(r[a])) k.value = r[a];
        if (a === 'ham' || a === 'grup') k.title = r[a];
        const eksik = !bos && ((a === 'marka' && hs.eksik.indexOf('Marka') >= 0) || (a === 'urun' && hs.eksik.indexOf('Ürün') >= 0) || (a === 'grup' && hs.eksik.indexOf('Kırılım') >= 0) ||
            ((a === 'olcu' || a === 'olcuBirim') && hs.eksik.indexOf('Ölçü') >= 0) || (a === 'miktar' && hs.eksik.indexOf('Miktar') >= 0) || (a === 'fiyat' && hs.eksik.indexOf('Birim Fiyat') >= 0));
        k.classList.toggle('eksik', eksik);
        k.classList.toggle('yeni', !bos && !eksik && ((a === 'marka' && hs.yeni.indexOf('Marka') >= 0) || (a === 'urun' && hs.yeni.indexOf('Ürün') >= 0) || (a === 'model' && hs.yeni.indexOf('Model / Çeşit') >= 0)));
    }

    /** Kalemin türetilmiş hücrelerini ve (odakta olmayan) kutularını günceller; tabloyu yeniden çizmez (yazarken odak kaybolmasın). */
    function satirTazele(i) {
        const tr = kok.querySelector('#fgSatirlar tbody[data-k="' + i + '"]'), r = S[i];
        if (!tr || !r) return;
        const hs = hesap(r), bos = bosMu(r);
        const alt = tr.querySelector('tr.fg-sa');
        if (alt) saTazele(alt, r, hs);
        tr.querySelectorAll('tr:not(.fg-sa) [data-a]').forEach(k => kutuIsaretle(k, r, hs, bos));

        const c = ad => tr.querySelector('[data-c="' + ad + '"]');
        const notlar = (r.notlar || []).slice();
        if (!bos && hs.yeni.length) notlar.push('Sözlükte Yok: ' + hs.yeni.join(', ') + ' (Kaydedince Eklenir)');
        c('not').textContent = bos ? '' : notlar.join(' · ');
        c('ad').textContent = bos ? '' : hs.ad;
        c('kod').textContent = bos ? '' : hs.kod;
        let rozet = '';
        if (!bos) {
            if (hs.eksik.length) rozet = '<span class="fg-rozet eksik">Eksik: ' + h(hs.eksik.join(', ')) + '</span>';
            else if (hs.kart) rozet = '<span class="fg-rozet tamam">Standart · Kayıtlı Kart</span>';
            else rozet = '<span class="fg-rozet tamam">Standart</span> <span class="fg-rozet gri">Yeni Kart</span>';
        }
        c('rozet').innerHTML = rozet;
        c('kart').innerHTML = bos ? '' : kartHtml(hs);
        tr.classList.toggle('tamam', !bos && !hs.eksik.length);
        tr.classList.toggle('eksik', !bos && hs.eksik.length > 0);
        tr.classList.toggle('sa', r.sa === 'Evet');
        c('son').textContent = (!bos && hs.kart && hs.kart.sonFiyat != null) ? 'Son: ' + para(hs.kart.sonFiyat, hs.kart.sonPara) : '';
        c('tutar').textContent = bos ? '' : para(hs.tutar, B.paraBirimi);
        toplamTazele();
    }
    function toplamTazele() {
        let ara1 = 0, kdv = 0;
        S.forEach(r => { if (!bosMu(r)) { const hs = hesap(r); ara1 += hs.tutar; kdv += hs.kdvTutar; } });
        if (!el('fgAra1')) return;
        el('fgAra1').textContent = para(ara1, B.paraBirimi);
        el('fgKdv1').textContent = para(kdv, B.paraBirimi);
        el('fgGenel1').textContent = para(ara1 + kdv, B.paraBirimi);
        let saT = 0, saK = 0, saN = 0;
        S.forEach(r => { if (!bosMu(r) && r.sa === 'Evet') { const x = hesap(r).sa; saN++; saT += x.tutar; saK += x.kar; } });
        el('fgSaOzet').textContent = saN ? 'Şirketler Arası: ' + saN + ' Kalem · Fatura Tutarı ' + para(saT, B.paraBirimi) + ' · Kâr ' + para(saK, B.paraBirimi) : '';
    }

    function uyar(metin) { return metin.toLocaleLowerCase('tr').indexOf(ara) >= 0; }

    function faturalarCiz() {
        const l = (V.faturalar || []).filter(f => !ara || uyar([f.faturaNo, f.sirket, f.tedarikci, f.giren, tarihYaz(f.tarih)].concat((f.satirlar || []).map(s => s.standartAd + ' ' + s.hamMetin)).join(' ')));
        let o = '<section class="fg-kap"><table class="fg-tablo" data-dinamik="kapali"><colgroup><col style="width:8.5%"><col style="width:14.5%"><col style="width:12%"><col style="width:18%"><col style="width:5.5%"><col style="width:10%"><col style="width:9%"><col style="width:10.5%"><col style="width:8.5%"><col style="width:3.5%"></colgroup>';
        o += '<thead><tr><th>Fatura Tarihi</th><th>Fatura No</th><th>Şirket</th><th>Tedarikçi</th><th>Kalem</th><th>Ara Toplam</th><th>KDV</th><th>Genel Toplam</th><th>Giren</th><th></th></tr></thead><tbody>';
        if (!l.length) o += '<tr><td colspan="10" class="bos">' + (ara ? 'Aramaya Uyan Fatura Yok' : 'Henüz Fatura Girilmedi') + '</td></tr>';
        const top = {};
        l.forEach(f => {
            const p = f.paraBirimi || '₺';
            top[p] = top[p] || { a: 0, k: 0, g: 0 }; top[p].a += f.araToplam; top[p].k += f.kdvToplam; top[p].g += f.genelToplam;
            o += '<tr class="tik' + (acikFatura === f.id ? ' acik' : '') + '" data-fatura="' + f.id + '"><td class="tek"><i class="fas fa-chevron-' + (acikFatura === f.id ? 'down' : 'right') + ' fg-ok"></i>' + tarihYaz(f.tarih) + '</td><td class="kir"><b>' + h(f.faturaNo) + '</b></td><td>' + h(f.sirket) + '</td><td>' + h(f.tedarikci) + '</td><td>' + (f.satirlar || []).length + '</td>';
            o += '<td class="tutar">' + para(f.araToplam, p) + '</td><td class="tutar">' + para(f.kdvToplam, p) + '</td><td class="tutar">' + para(f.genelToplam, p) + '</td><td>' + h(f.giren) + '</td>';
            o += '<td><button type="button" class="fg-x" data-fsil="' + f.id + '" title="Faturayı Sil"><i class="fas fa-trash"></i></button></td></tr>';
            if (acikFatura === f.id) {
                o += '<tr class="ayrinti"><td colspan="10"><section><table class="fg-tablo" data-dinamik="kapali"><colgroup><col style="width:20%"><col style="width:20%"><col style="width:17%"><col style="width:14%"><col style="width:8%"><col style="width:8%"><col style="width:5%"><col style="width:8%"></colgroup>';
                o += '<thead><tr><th>Fatura Kalem Metni</th><th>Standart Ürün Adı</th><th>Standart Ürün Kodu</th><th>Kırılım</th><th>Miktar</th><th>Birim Fiyat</th><th>KDV %</th><th>Tutar</th></tr></thead><tbody>';
                (f.satirlar || []).forEach(s => {
                    o += '<tr><td>' + h(s.hamMetin) + '</td><td><b>' + h(s.standartAd) + '</b></td><td><span class="fg-kod">' + h(s.kartKod) + '</span></td><td>' + h(s.anaGrup + AYRAC + s.altGrup) + '</td><td>' + sayiYaz(s.miktar) + ' ' + h(s.birim) + '</td><td class="tutar">' + para(s.birimFiyat, p) + '</td><td>' + sayiYaz(s.kdv) + '</td><td class="tutar">' + para(s.tutar, p) + '</td></tr>';
                });
                o += '</tbody><tfoot><tr><td colspan="7">Ara Toplam</td><td class="tutar">' + para(f.araToplam, p) + '</td></tr></tfoot></table></section>';
                o += '<div class="fg-alt"><span class="sag"><button type="button" class="fg-dgm kucuk" data-fduzenle="' + f.id + '"><i class="fas fa-pen"></i>Düzenle</button></span></div></td></tr>';
            }
        });
        const pb = Object.keys(top);
        const tp = a => pb.map(p => para(top[p][a], p)).join(' · ');
        o += '</tbody><tfoot><tr><td colspan="4">Toplam</td><td>' + l.reduce((t, f) => t + (f.satirlar || []).length, 0) + '</td><td class="tutar">' + tp('a') + '</td><td class="tutar">' + tp('k') + '</td><td class="tutar">' + tp('g') + '</td><td colspan="2">' + l.length + ' Fatura</td></tr></tfoot></table></section>';
        el('fgP-faturalar').innerHTML = o;
    }

    function kartlarCiz() {
        const l = (V.kartlar || []).filter(k => !ara || uyar([k.kod, k.ad, k.marka, k.model, k.urun, k.anaGrup, k.altGrup, k.sonTedarikci].join(' ')));
        let o = '<section class="fg-kap"><table class="fg-tablo" data-dinamik="kapali"><colgroup><col style="width:14%"><col style="width:15%"><col style="width:7.5%"><col style="width:8.5%"><col style="width:7.5%"><col style="width:6%"><col style="width:12%"><col style="width:8.5%"><col style="width:4.5%"><col style="width:8%"><col style="width:5.5%"><col style="width:3%"></colgroup>';
        o += '<thead><tr><th>Standart Ürün Kodu</th><th>Standart Ürün Adı</th><th>Marka</th><th>Model / Çeşit</th><th>Ürün</th><th>Ölçü</th><th>Kırılım</th><th>Son Birim Fiyat</th><th>KDV %</th><th>Son Fatura</th><th>Fatura</th><th></th></tr></thead><tbody>';
        if (!l.length) o += '<tr><td colspan="12" class="bos">' + (ara ? 'Aramaya Uyan Kart Yok' : 'Kartlar İlk Fatura Kaydedilince Oluşur') + '</td></tr>';
        l.forEach(k => {
            o += '<tr><td><span class="fg-kod">' + h(k.kod) + '</span></td><td><b>' + h(k.ad) + '</b></td><td>' + h(k.marka) + '</td><td>' + h(k.model) + '</td><td>' + h(k.urun) + '</td><td>' + (k.olcu != null ? sayiYaz(k.olcu) + ' ' + h(k.olcuBirim) : '') + '</td><td>' + h(k.anaGrup + AYRAC + k.altGrup) + '</td>';
            o += '<td class="tutar">' + (k.sonFiyat != null ? para(k.sonFiyat, k.sonPara) : '') + '</td><td>' + (k.sonKdv != null ? sayiYaz(k.sonKdv) : '') + '</td><td>' + tarihYaz(k.sonTarih) + '</td><td>' + k.faturaAdet + '</td>';
            o += '<td>' + (k.faturaAdet ? '' : '<button type="button" class="fg-x" data-ksil="' + h(k.kod) + '" title="Kartı Sil"><i class="fas fa-trash"></i></button>') + '</td></tr>';
        });
        o += '</tbody><tfoot><tr><td colspan="12">' + l.length + ' Standart Ürün Kartı</td></tr></tfoot></table></section>';
        el('fgP-kartlar').innerHTML = o;
    }

    function sozlukCiz() {
        function kutu(tur, ad, urunMu) {
            const l = sozluk(tur).filter(x => !ara || uyar([x.ad, x.anaGrup, x.altGrup].concat(x.esler || []).join(' ')));
            let o = '<div class="kutu"><h6>' + ad + '</h6><div class="ekle' + (urunMu ? ' iki' : '') + '" data-tur="' + tur + '">';
            o += '<input data-s="ad" placeholder="' + ad.replace(/lar$|ler$/, '') + ' Adı" autocomplete="off"' + (urunMu ? '' : ' class="tam"') + ' />';
            if (urunMu) o += '<input data-s="esler" placeholder="Eş Yazımlar (Virgülle)" autocomplete="off" /><input data-s="anaGrup" list="fgAna" placeholder="Ana Grup" autocomplete="off" /><input data-s="altGrup" list="fgAltG" placeholder="Alt Grup" autocomplete="off" />';
            else o += '<input data-s="esler" placeholder="Eş Yazımlar (Virgülle)" autocomplete="off" />';
            o += '<button type="button" class="fg-dgm kucuk tam" data-sekle="' + tur + '"><i class="fas fa-plus"></i>Ekle / Güncelle</button></div>';
            o += '<section class="fg-kap"><table class="fg-tablo" data-dinamik="kapali"><colgroup>' + (urunMu ? '<col style="width:30%"><col style="width:38%"><col style="width:24%"><col style="width:8%">' : '<col style="width:42%"><col style="width:48%"><col style="width:10%">') + '</colgroup>';
            o += '<thead><tr><th>Standart Ad</th>' + (urunMu ? '<th>Kırılım</th>' : '') + '<th>Eş Yazımlar</th><th></th></tr></thead><tbody>';
            if (!l.length) o += '<tr><td colspan="' + (urunMu ? 4 : 3) + '" class="bos">Kayıt Yok</td></tr>';
            l.forEach(x => {
                o += '<tr class="tik" data-sdoldur="' + tur + '" data-ad="' + h(x.ad) + '"><td><b>' + h(x.ad) + '</b></td>' + (urunMu ? '<td>' + h((x.anaGrup || '') + AYRAC + (x.altGrup || '')) + '</td>' : '') + '<td><span class="fg-es">' + h((x.esler || []).join(', ')) + '</span></td>';
                o += '<td>' + (x.kullanici ? '<button type="button" class="fg-x" data-ssil="' + tur + '" data-ad="' + h(x.ad) + '" title="Sil"><i class="fas fa-trash"></i></button>' : '') + '</td></tr>';
            });
            o += '</tbody><tfoot><tr><td colspan="' + (urunMu ? 4 : 3) + '">' + l.length + ' Kayıt</td></tr></tfoot></table></section></div>';
            return o;
        }
        const ana = Array.from(new Set(sozluk('urun').map(x => x.anaGrup).filter(Boolean))), alt = Array.from(new Set(sozluk('urun').map(x => x.altGrup).filter(Boolean)));
        let o = '<datalist id="fgAna">' + ana.map(x => '<option value="' + h(x) + '">').join('') + '</datalist><datalist id="fgAltG">' + alt.map(x => '<option value="' + h(x) + '">').join('') + '</datalist>';
        o += '<div class="fg-soz">' + kutu('marka', 'Markalar', false) + kutu('urun', 'Ürünler', true) + kutu('cesit', 'Model / Çeşitler', false);
        const bl = V.birimler.filter(b => !ara || uyar([b.ad].concat(b.esler).join(' ')));
        o += '<div class="kutu"><h6>Ölçü Birimleri</h6><section class="fg-kap"><table class="fg-tablo" data-dinamik="kapali"><colgroup><col style="width:26%"><col style="width:30%"><col style="width:44%"></colgroup><thead><tr><th>Birim</th><th>Tür</th><th>Eş Yazımlar</th></tr></thead><tbody>';
        bl.forEach(b => { o += '<tr><td><b>' + h(b.ad) + '</b></td><td>' + (b.olcu ? 'Ölçü' : 'Sayım') + '</td><td><span class="fg-es">' + h(b.esler.join(', ')) + '</span></td></tr>'; });
        o += '</tbody><tfoot><tr><td colspan="3">' + bl.length + ' Birim</td></tr></tfoot></table></section></div></div>';
        el('fgP-sozluk').innerHTML = o;
    }

    // ---------- şirketler arası faturalandırma (kurallar: Data/FaturaGirisSirketlerArasi.cs) ----------
    const HIZMET = 'Hizmet Yansıtma', HAMMADDE = 'Hammadde Satışı';
    const zamanYaz = z => z ? tarihYaz(z) + ' ' + String(z).slice(11, 16) : '';
    const islemNo = id => 'SA-' + String(id).padStart(4, '0');

    /** Tanımlı kâr marjı: Stok Kartı › Hammadde Grubu › Tedarikçi › Şirket (ilk bulunan). */
    function marjBul(kod, g, tedarikci, hedef) {
        const M = V.marjlar || [];
        const m = M.find(x => x.duzey === 'Stok Kartı' && x.anahtar === kod)
            || M.find(x => x.duzey === 'Hammadde Grubu' && sade(x.anahtar) === sade(g.ana + ' ' + g.alt))
            || M.find(x => x.duzey === 'Hammadde Grubu' && sade(x.anahtar) === sade(g.ana))
            || M.find(x => x.duzey === 'Tedarikçi' && sade(x.anahtar) === sade(tedarikci))
            || M.find(x => x.duzey === 'Şirket' && x.anahtar === hedef);
        return m ? { oran: m.oran, kaynak: m.duzey + ': ' + m.anahtar } : null;
    }

    function saHesap(r, kod, g, miktar, fiyat) {
        const s = { eksik: [], miktar: null, marj: null, elle: false, kaynak: '', kdv: null, fiyat: 0, tutar: 0, kar: 0 };
        if (r.sa !== 'Evet') return s;
        if (!r.saSirket) s.eksik.push('Fatura Edilecek Şirket');
        if (!r.saTur) s.eksik.push('İşlem Türü');
        s.miktar = r.saMiktar === '' ? miktar : sayiOku(r.saMiktar);
        if (!(s.miktar > 0) || (miktar > 0 && s.miktar > miktar)) s.eksik.push('Faturalandırılacak Miktar');
        if (r.saTur === HIZMET) { s.marj = 0; s.kaynak = 'Yansıtma (Marjsız)'; }
        else if (r.saTur === HAMMADDE) {
            if (r.saMarj !== '') { s.marj = sayiOku(r.saMarj); s.elle = true; s.kaynak = 'Fatura Satırı'; if (s.marj == null || s.marj < 0) s.eksik.push('Kâr Marjı'); }
            else { const m = marjBul(kod, g, B.tedarikci, r.saSirket); if (m) { s.marj = m.oran; s.kaynak = m.kaynak; } else { s.kaynak = 'Tanım Yok'; s.eksik.push('Kâr Marjı'); } }
        }
        s.kdv = r.saKdv === '' ? null : Number(r.saKdv);
        if (fiyat != null && s.marj != null && s.miktar > 0) {
            s.fiyat = Math.round(fiyat * (1 + s.marj / 100) * 10000) / 10000;
            s.tutar = Math.round(s.miktar * s.fiyat * 100) / 100;
            s.kar = Math.round((s.tutar - Math.round(s.miktar * fiyat * 100) / 100) * 100) / 100;
        }
        return s;
    }

    /** Şirketler Arası = Evet seçilince ya da işlem türü değişince: varsayılan şirket, KDV (türe göre tanımlı oran), tarih, teslim. */
    function saVarsayilan(r) {
        if (r.sa !== 'Evet') return;
        if (!r.saSirket) { const u = (V.sirketler || []).find(x => x !== B.sirket && sade(x).indexOf('URAS KIMYA') >= 0); if (u && /SELVI/.test(sade(B.sirket))) r.saSirket = u; }
        if (!r.elle.saKdv && r.saTur) r.saKdv = String(r.saTur === HIZMET ? V.ayar.kdvHizmet : V.ayar.kdvHammadde);
        if (!r.saTarih) r.saTarih = B.tarih;
        if (r.saTur === HAMMADDE && !r.saTeslim) r.saTeslim = V.saTeslimler[0];
        if (r.saTur !== HAMMADDE) { r.saTeslim = ''; r.saMarj = ''; r.elle.saMarj = false; }
    }

    function saSatirHtml(r, i) {
        const sirketler = (V.sirketler || []).filter(x => x !== B.sirket);
        let o = '<tr class="fg-sa" data-si="' + i + '"><td></td><td colspan="9"><div class="fg-sa-baslik"><i class="fas fa-right-left"></i>Şirketler Arası Faturalandırma</div>' + saKutuHtml(r) + '</td></tr>';
        return o;
    }
    function saKutuHtml(r) {
        const sirketler = (V.sirketler || []).filter(x => x !== B.sirket);
        let o = '<div class="fg-sa-kutu">';
        o += '<div><label>Fatura Edilecek Şirket</label><select data-a="saSirket">' + secenek(sirketler, r.saSirket, 'Seçiniz') + '</select></div>';
        o += '<div><label>İşlem Türü</label><select data-a="saTur">' + secenek(V.saTurleri, r.saTur, 'Seçiniz') + '</select></div>';
        o += '<div><label>Faturalandırılacak Miktar</label><input data-a="saMiktar" value="' + h(r.saMiktar) + '" inputmode="decimal" autocomplete="off" /></div>';
        o += '<div><label>Alış Maliyeti</label><div class="fg-sa-d" data-c="saMaliyet"></div></div>';
        o += '<div><label>Kâr Marjı %</label><input data-a="saMarj" value="' + h(r.saMarj) + '" inputmode="decimal" autocomplete="off" /><div class="fg-ipucu" data-c="saKaynak"></div></div>';
        o += '<div><label>Satış Birim Fiyatı</label><div class="fg-sa-d" data-c="saFiyat"></div></div>';
        o += '<div><label>Fatura Tutarı</label><div class="fg-sa-d" data-c="saTutar"></div><div class="fg-ipucu" data-c="saKar"></div></div>';
        o += '<div><label>KDV %</label><select data-a="saKdv">' + secenek(V.kdvOranlari, r.saKdv, '') + '</select></div>';
        o += '<div><label>Faturalandırma Tarihi</label><input type="date" data-a="saTarih" value="' + h(r.saTarih) + '" /></div>';
        o += '<div><label>Mal Teslimi</label><select data-a="saTeslim">' + secenek(V.saTeslimler, r.saTeslim, '') + '</select></div>';
        return o + '</div>';
    }

    function saTazele(tr, r, hs) {
        tr.style.display = r.sa === 'Evet' ? '' : 'none';
        if (r.sa !== 'Evet') return;
        const s = hs.sa, c = ad => tr.querySelector('[data-c="' + ad + '"]');
        const adlar = { saSirket: 'Fatura Edilecek Şirket', saTur: 'İşlem Türü', saMiktar: 'Faturalandırılacak Miktar', saMarj: 'Kâr Marjı' };
        tr.querySelectorAll('[data-a]').forEach(k => {
            const a = k.dataset.a;
            if (k !== document.activeElement && k.value !== String(r[a])) k.value = r[a];
            k.classList.toggle('eksik', !!adlar[a] && s.eksik.indexOf(adlar[a]) >= 0);
            if (a === 'saMiktar') k.placeholder = hs.miktar > 0 ? 'Tamamı (' + sayiYaz(hs.miktar) + ')' : 'Tamamı';
            if (a === 'saMarj') { k.disabled = r.saTur !== HAMMADDE; k.placeholder = r.saTur === HAMMADDE && !s.elle && s.marj != null ? sayiYaz(s.marj) : (r.saTur === HIZMET ? '0' : ''); }
            if (a === 'saTeslim') k.disabled = r.saTur !== HAMMADDE;
        });
        c('saMaliyet').textContent = hs.fiyat != null ? para(hs.fiyat, B.paraBirimi) : '';
        c('saKaynak').textContent = s.kaynak;
        c('saFiyat').textContent = s.fiyat ? para(s.fiyat, B.paraBirimi) : '';
        c('saTutar').textContent = s.tutar ? para(s.tutar, B.paraBirimi) : '';
        c('saKar').textContent = s.tutar ? 'Kâr: ' + para(s.kar, B.paraBirimi) : '';
    }

    const DURUM_SINIF = { 'Faturalandırma Bekliyor': 'gri', 'Onay Bekliyor': 'eksik', 'Fatura Oluşturuldu': 'gri', 'Karşı Şirkete Kaydedildi': 'gri', 'Tamamlandı': 'tamam', 'Hatalı İşlem': 'hata', 'İptal Edildi': 'iptal' };
    let durumSuz = '';
    let acikIslem = 0;

    function takipCiz() {
        const tum = V.islemler || [];
        const l = tum.filter(x => (!durumSuz || x.durum === durumSuz) && (!ara || uyar([islemNo(x.id), x.durum, x.faturaNo, x.tedarikci, x.kaynak, x.hedef, x.tur, x.satisFaturaNo, x.karsiKayitNo].concat(x.satirlar.map(s => s.ad)).join(' '))));
        let o = '<div class="fg-cipler"><button type="button" class="fg-cip' + (durumSuz ? '' : ' aktif') + '" data-durum="">Tümü<b>' + tum.length + '</b></button>';
        V.saDurumlar.forEach(d => { o += '<button type="button" class="fg-cip' + (durumSuz === d ? ' aktif' : '') + '" data-durum="' + h(d) + '">' + h(d) + '<b>' + tum.filter(x => x.durum === d).length + '</b></button>'; });
        o += '</div>';
        // 8 Ara 2026 tasarım: 15 sütun portal çerçevesine sığmadığı için ilişkili bilgiler aynı hücrede iki satır (bilgi eksilmedi): fatura + tedarikçi, faturalayan → fatura edilen, satış faturası + karşı alış kaydı.
        o += '<section class="fg-kap takip"><table class="fg-tablo" data-dinamik="kapali"><colgroup><col style="width:7.5%"><col style="width:8.5%"><col style="width:11%"><col style="width:9.5%"><col style="width:8.5%"><col style="width:9%"><col style="width:11%"><col style="width:8%"><col style="width:6%"><col style="width:7%"><col style="width:8%"><col style="width:8%"></colgroup>';
        o += '<thead><tr><th>İşlem</th><th>Durum</th><th>Orijinal Alış Faturası</th><th>Faturalayan → Fatura Edilen</th><th>İşlem Türü</th><th>Faturalan&shy;dırma Tarihi</th><th>Satış / Yansıtma Faturası · Karşı Alış Kaydı</th><th>Maliyet</th><th>Kâr Marjı</th><th>Kâr</th><th>Fatura Tutarı</th><th>Genel Toplam</th></tr></thead><tbody>';
        if (!l.length) o += '<tr><td colspan="12" class="bos">' + (tum.length ? 'Seçime Uyan İşlem Yok' : 'Henüz Şirketler Arası İşlem Yok') + '</td></tr>';
        const top = {};
        l.forEach(x => {
            const p = x.paraBirimi || '₺';
            if (x.durum !== 'İptal Edildi') { top[p] = top[p] || { m: 0, k: 0, t: 0, g: 0 }; top[p].m += x.maliyetToplam; top[p].k += x.kar; top[p].t += x.tutar; top[p].g += x.genelToplam; }
            o += '<tr class="tik' + (acikIslem === x.id ? ' acik' : '') + '" data-takip="' + x.id + '"><td class="tek"><i class="fas fa-chevron-' + (acikIslem === x.id ? 'down' : 'right') + ' fg-ok"></i><b>' + islemNo(x.id) + '</b></td><td><span class="fg-rozet sar ' + (DURUM_SINIF[x.durum] || 'gri') + '">' + h(x.durum) + '</span></td>';
            o += '<td class="kir">' + h(x.faturaNo) + '<div class="fg-ipucu sar">' + tarihYaz(x.faturaTarihi) + ' · ' + h(x.tedarikci) + '</div></td><td>' + h(x.kaynak) + '<div class="fg-ipucu sar">→ ' + h(x.hedef) + '</div></td><td>' + h(x.tur) + '</td><td>' + tarihYaz(x.tarih) + '</td>';
            o += '<td class="kir">' + (x.satisFaturaNo ? h(x.satisFaturaNo) + '<div class="fg-ipucu">Kayıt: ' + h(x.karsiKayitNo || '') + '</div>' : '<span class="fg-ipucu">Oluşmadı</span>') + '</td><td class="tutar">' + para(x.maliyetToplam, p) + '</td><td>' + (x.maliyetToplam ? '%' + sayiYaz(Math.round(x.kar / x.maliyetToplam * 10000) / 100) : '') + '</td>';
            o += '<td class="tutar">' + para(x.kar, p) + '</td><td class="tutar">' + para(x.tutar, p) + '</td><td class="tutar">' + para(x.genelToplam, p) + '</td></tr>';
            if (acikIslem === x.id) o += '<tr class="ayrinti"><td colspan="12">' + islemAyrinti(x) + '</td></tr>';
        });
        const pb = Object.keys(top), tp = a => pb.map(p => para(top[p][a], p)).join(' · ');
        o += '</tbody><tfoot><tr><td colspan="7">Toplam (İptal Edilenler Hariç) · ' + l.length + ' İşlem</td><td class="tutar">' + tp('m') + '</td><td></td><td class="tutar">' + tp('k') + '</td><td class="tutar">' + tp('t') + '</td><td class="tutar">' + tp('g') + '</td></tr></tfoot></table></section>';
        el('fgP-takip').innerHTML = o;
    }

    function islemAyrinti(x) {
        const p = x.paraBirimi || '₺', hammadde = x.tur === HAMMADDE;
        const dgm = (islem, ad, ikon, sinif) => '<button type="button" class="fg-dgm kucuk' + (sinif ? ' ' + sinif : '') + '" data-islem="' + islem + '" data-id="' + x.id + '"><i class="fas ' + ikon + '"></i>' + ad + '</button>';
        let o = '<div class="fg-ay-ust">';
        if (x.hata) o += '<span class="fg-rozet hata">' + h(x.hata) + '</span>';
        o += '<span class="sag">';
        if (x.durum === 'Onay Bekliyor') o += dgm('onay', 'Onayla', 'fa-check', 'ana') + dgm('red', 'Reddet', 'fa-xmark', 'sil');
        if (x.durum === 'Faturalandırma Bekliyor') o += dgm('simdi', 'Şimdi Faturalandır', 'fa-bolt', 'ana');
        if (x.durum === 'Hatalı İşlem') o += dgm('yeniden', 'Yeniden Dene', 'fa-rotate-right', 'ana');
        if (x.durum === 'İptal Edildi') o += dgm('yeniden', 'Yeniden Oluştur', 'fa-rotate-right', '');
        if (x.durum !== 'İptal Edildi' && x.durum !== 'Onay Bekliyor') o += dgm('iptal', 'İptal Et', 'fa-ban', 'sil');
        o += '</span></div>';
        // belge zinciri
        o += '<div class="fg-zincir"><div><span>Orijinal Alış Faturası</span><b>' + h(x.faturaNo) + '</b><i>' + h(x.tedarikci) + ' → ' + h(x.kaynak) + (x.alisKayitNo ? ' · Kayıt ' + h(x.alisKayitNo) : '') + '</i></div><em>→</em>';
        o += '<div><span>' + (hammadde ? 'Satış Faturası' : 'Yansıtma Faturası') + '</span><b>' + h(x.satisFaturaNo || 'Oluşmadı') + '</b><i>' + h(x.kaynak) + ' → ' + h(x.hedef) + (x.eFatura ? ' · E-Fatura: ' + h(x.eFatura) : '') + '</i></div><em>→</em>';
        o += '<div><span>Karşı Şirket Alış Kaydı</span><b>' + h(x.karsiKayitNo || 'Oluşmadı') + '</b><i>' + h(x.hedef) + '</i></div></div>';
        const tablo = (baslik, kolonlar, basliklar, govde, dip) => '<h6>' + baslik + '</h6><section><table class="fg-tablo" data-dinamik="kapali"><colgroup>' + kolonlar.map(w => '<col style="width:' + w + '%">').join('') + '</colgroup><thead><tr>' + basliklar.map(b => '<th>' + b + '</th>').join('') + '</tr></thead><tbody>' + (govde || '<tr><td colspan="' + basliklar.length + '" class="bos">Kayıt Yok</td></tr>') + '</tbody>' + (dip ? '<tfoot>' + dip + '</tfoot>' : '') + '</table></section>';
        // kalemler
        let g = '';
        x.satirlar.forEach(s => {
            g += '<tr><td><b>' + h(s.ad) + '</b><div class="fg-kod">' + h(s.kartKod) + '</div></td><td>' + sayiYaz(s.alisMiktar) + ' ' + h(s.birim) + '</td><td>' + sayiYaz(s.miktar) + ' ' + h(s.birim) + '</td><td class="tutar">' + para(s.maliyet, p) + '</td><td>%' + sayiYaz(s.marj) + '<div class="fg-ipucu">' + h(s.marjKaynak || '') + '</div></td>';
            g += '<td class="tutar">' + para(s.satisFiyat, p) + '</td><td class="tutar">' + para(s.maliyetTutar, p) + '</td><td class="tutar">' + para(s.tutar, p) + '</td><td class="tutar">' + para(s.kar, p) + '</td><td>' + sayiYaz(s.kdv) + '</td><td>' + h(s.teslim || '') + '</td></tr>';
        });
        o += tablo('Kalemler', [17, 8, 12, 8, 10, 8, 8, 8, 8, 4.5, 8.5], ['Standart Ürün Adı', 'Alınan Miktar', 'Faturalandırılan Miktar', 'Alış Maliyeti', 'Kâr Marjı', 'Satış Birim Fiyatı', 'Maliyet', 'Fatura Tutarı', 'Kâr', 'KDV %', 'Mal Teslimi'], g,
            '<tr><td colspan="6">Toplam</td><td class="tutar">' + para(x.maliyetToplam, p) + '</td><td class="tutar">' + para(x.tutar, p) + '</td><td class="tutar">' + para(x.kar, p) + '</td><td colspan="2">KDV ' + para(x.kdvToplam, p) + ' · Genel ' + para(x.genelToplam, p) + '</td></tr>');
        // muhasebe
        g = ''; let tb = 0, ta = 0;
        (x.fisler || []).forEach(f => f.satirlar.forEach((s, n) => {
            tb += s.borc; ta += s.alacak;
            g += '<tr' + (f.ters ? ' class="ters"' : '') + '><td>' + (n ? '' : '<b>' + h(f.no) + '</b>') + '</td><td>' + (n ? '' : h(f.sirket)) + '</td><td>' + (n ? '' : h(f.tur)) + '</td><td>' + (n ? '' : tarihYaz(f.tarih)) + '</td><td><b>' + h(s.hesap) + '</b></td><td>' + h(s.hesapAdi) + '</td><td>' + h(s.aciklama) + '</td><td class="tutar">' + (s.borc ? para(s.borc, p) : '') + '</td><td class="tutar">' + (s.alacak ? para(s.alacak, p) : '') + '</td></tr>';
        }));
        o += tablo('Muhasebe Kayıtları', [9, 12, 14, 8, 6, 14, 17, 10, 10], ['Fiş', 'Şirket', 'Kayıt Türü', 'Tarih', 'Hesap', 'Hesap Adı', 'Açıklama', 'Borç', 'Alacak'], g, '<tr><td colspan="7">Toplam</td><td class="tutar">' + para(tb, p) + '</td><td class="tutar">' + para(ta, p) + '</td></tr>');
        // cari + stok yan yana
        g = ''; let cb = 0, ca = 0;
        (x.cariHareketler || []).forEach(c => { cb += c.borc; ca += c.alacak; g += '<tr' + (c.ters ? ' class="ters"' : '') + '><td>' + h(c.sirket) + '</td><td>' + h(c.cari) + '</td><td>' + h(c.belge) + '</td><td>' + h(c.aciklama) + '</td><td class="tutar">' + (c.borc ? para(c.borc, p) : '') + '</td><td class="tutar">' + (c.alacak ? para(c.alacak, p) : '') + '</td></tr>'; });
        o += '<div class="fg-iki"><div>' + tablo('Cari Hesap Hareketleri', [18, 22, 18, 18, 12, 12], ['Şirket', 'Cari', 'Belge', 'Açıklama', 'Borç', 'Alacak'], g, '<tr><td colspan="4">Toplam</td><td class="tutar">' + para(cb, p) + '</td><td class="tutar">' + para(ca, p) + '</td></tr>') + '</div>';
        g = '';
        (x.stokHareketleri || []).forEach(s => { g += '<tr' + (s.ters ? ' class="ters"' : '') + '><td>' + h(s.sirket) + '</td><td>' + h(s.yon) + '</td><td>' + h(s.ad) + '</td><td>' + sayiYaz(s.miktar) + ' ' + h(s.birim) + '</td><td class="tutar">' + para(s.birimMaliyet, p) + '</td><td>' + h(s.aciklama) + '</td></tr>'; });
        o += '<div>' + tablo('Stok Hareketleri', [18, 9, 26, 12, 13, 22], ['Şirket', 'Yön', 'Standart Ürün Adı', 'Miktar', 'Birim Maliyet', 'Açıklama'], g || '<tr><td colspan="6" class="bos">' + (hammadde ? 'Kayıt Yok' : 'Hizmet Yansıtmada Stok Hareketi Oluşmaz') + '</td></tr>', '<tr><td colspan="6">' + (x.stokHareketleri || []).length + ' Hareket</td></tr>') + '</div></div>';
        // geçmiş
        g = '';
        (x.gecmis || []).forEach(e => { g += '<tr><td>' + zamanYaz(e.zaman) + '</td><td>' + h(e.kisi) + '</td><td class="sol">' + h(e.metin) + '</td></tr>'; });
        o += tablo('İşlem Geçmişi', [14, 14, 72], ['Zaman', 'Kişi', 'İşlem'], g, '<tr><td colspan="3">' + (x.gecmis || []).length + ' Kayıt</td></tr>');
        return o;
    }

    let marjDuzey = 'Stok Kartı';
    function marjCiz() {
        const l = (V.marjlar || []).filter(m => !ara || uyar([m.duzey, m.anahtar, m.giren].join(' ')));
        const kartAd = kod => { const k = (V.kartlar || []).find(x => x.kod === kod); return k ? k.ad : ''; };
        let liste = [];
        if (marjDuzey === 'Stok Kartı') liste = (V.kartlar || []).map(k => k.kod);
        else if (marjDuzey === 'Hammadde Grubu') liste = gruplar().concat(Array.from(new Set(gruplar().map(x => x.split(AYRAC)[0]))));
        else if (marjDuzey === 'Tedarikçi') liste = Array.from(new Set((V.tedarikciler || []).concat((V.faturalar || []).map(f => f.tedarikci))));
        else liste = V.sirketler || [];
        let o = '<div class="fg-form marj"><div><label>Düzey</label><select id="fgMarjDuzey">' + secenek(V.marjDuzeyleri, marjDuzey) + '</select></div>';
        o += '<div><label>' + h(marjDuzey) + '</label><input id="fgMarjAnahtar" list="fgMarjListe" autocomplete="off" /><datalist id="fgMarjListe">' + liste.map(x => '<option value="' + h(x) + '">' + h(marjDuzey === 'Stok Kartı' ? kartAd(x) : '') + '</option>').join('') + '</datalist></div>';
        o += '<div><label>Kâr Marjı %</label><input id="fgMarjOran" inputmode="decimal" autocomplete="off" /></div>';
        o += '<div class="fg-dgmler"><button type="button" class="fg-dgm ana" id="fgMarjEkle"><i class="fas fa-plus"></i>Ekle / Güncelle</button></div></div>';
        o += '<section class="fg-kap"><table class="fg-tablo" data-dinamik="kapali"><colgroup><col style="width:8%"><col style="width:16%"><col style="width:36%"><col style="width:12%"><col style="width:13%"><col style="width:11%"><col style="width:4%"></colgroup>';
        o += '<thead><tr><th>Öncelik</th><th>Düzey</th><th>Tanım</th><th>Kâr Marjı %</th><th>Giren</th><th>Tarih</th><th></th></tr></thead><tbody>';
        o += '<tr><td>1</td><td><b>Fatura Satırı</b></td><td>Fatura Girişinde Satıra Elle Yazılan Oran</td><td>Satırda</td><td></td><td></td><td></td></tr>';
        o += '<tr><td>—</td><td><b>Hizmet Yansıtma</b></td><td>Maliyet Aynen Yansıtılır</td><td>0</td><td></td><td></td><td></td></tr>';
        l.forEach(m => {
            o += '<tr><td>' + (V.marjDuzeyleri.indexOf(m.duzey) + 2) + '</td><td><b>' + h(m.duzey) + '</b></td><td>' + h(m.anahtar) + (m.duzey === 'Stok Kartı' ? '<div class="fg-ipucu">' + h(kartAd(m.anahtar)) + '</div>' : '') + '</td><td><b>' + sayiYaz(m.oran) + '</b></td><td>' + h(m.giren) + '</td><td>' + tarihYaz(m.zaman) + '</td>';
            o += '<td><button type="button" class="fg-x" data-msil="' + m.id + '" title="Tanımı Sil"><i class="fas fa-trash"></i></button></td></tr>';
        });
        o += '</tbody><tfoot><tr><td colspan="7">' + l.length + ' Tanım</td></tr></tfoot></table></section>';
        el('fgP-marj').innerHTML = o;
    }

    function ayarCiz() {
        const a = V.ayar || {};
        let o = '<div class="fg-ayar"><div class="kutu"><h6>Onay Ve Yetki</h6>';
        o += '<label class="fg-onay"><input type="checkbox" data-y="onayGerekli"' + (a.onayGerekli ? ' checked' : '') + ' />Faturalandırma Öncesi Onay Gerekli</label>';
        o += '<label>Onaycılar</label><input data-y="onaycilar" value="' + h((a.onaycilar || []).join(', ')) + '" placeholder="Boşsa Herkes · Adlar Virgülle" autocomplete="off" />';
        o += '<label>Marj Değiştirme Yetkilileri</label><input data-y="marjYetkilileri" value="' + h((a.marjYetkilileri || []).join(', ')) + '" placeholder="Boşsa Herkes · Adlar Virgülle" autocomplete="off" />';
        o += '<div class="fg-ipucu">Oturum: ' + h(V.kullanici) + '</div></div>';
        o += '<div class="kutu"><h6>KDV Uygulaması</h6><label>Hizmet Yansıtma KDV %</label><select data-y="kdvHizmet">' + secenek(V.kdvOranlari, a.kdvHizmet) + '</select><label>Hammadde Satışı KDV %</label><select data-y="kdvHammadde">' + secenek(V.kdvOranlari, a.kdvHammadde) + '</select></div>';
        o += '<div class="kutu genis"><h6>Muhasebe Hesapları</h6><div class="fg-hesap">';
        (V.hesapAlanlari || []).forEach(x => { o += '<div><label>' + h(x.ad) + '</label><input data-y="' + x.alan + '" value="' + h(a[x.alan] || '') + '" autocomplete="off" /></div>'; });
        o += '</div></div></div>';
        o += '<div class="fg-alt"><span class="fg-ipucu">' + (a.guncelleyen ? 'Son Güncelleme: ' + h(a.guncelleyen) + ' · ' + zamanYaz(a.zaman) : 'Varsayılan Tanımlar') + '</span><span class="sag"><button type="button" class="fg-dgm ana" id="fgAyarKaydet"><i class="fas fa-check"></i>Tanımları Kaydet</button></span></div>';
        el('fgP-ayar').innerHTML = o;
    }

    // ---------- kaydetme ----------
    function faturaKaydet() {
        const dolu = S.filter(r => !bosMu(r));
        if (!B.sirket) return mesaj('Şirket seçilmeli.', true);
        if (!kirp(B.tedarikci)) return mesaj('Tedarikçi girilmeli.', true);
        if (!kirp(B.faturaNo)) return mesaj('Fatura no girilmeli.', true);
        if (!dolu.length) return mesaj('En az bir fatura kalemi girilmeli.', true);
        for (let i = 0; i < dolu.length; i++) {
            const hs = hesap(dolu[i]);
            if (hs.eksik.length) return mesaj((S.indexOf(dolu[i]) + 1) + '. kalem standarda uymuyor — eksik: ' + hs.eksik.join(', ') + '.', true);
        }
        const govde = {
            id: B.id, sirket: B.sirket, tedarikci: kirp(B.tedarikci), faturaNo: kirp(B.faturaNo), tarih: B.tarih, paraBirimi: B.paraBirimi,
            satirlar: dolu.map(govdeSatir)
        };
        gonder('FaturaKaydet', govde).then(j => {
            if (!j.ok) return;
            B = yeniBaslik(); S = [yeniSatir('')];
            ciz();
        });
    }
    function govdeSatir(r) {
        const hs = hesap(r);
        return { hamMetin: kirp(r.ham), marka: hs.marka, model: hs.model, urun: hs.urun, olcu: hs.ob ? hs.olcu : null, olcuBirim: hs.ob ? hs.ob.ad : '', anaGrup: hs.grup.ana, altGrup: hs.grup.alt, miktar: hs.miktar, birim: r.birim, birimFiyat: hs.fiyat, kdv: hs.kdv,
                    saFatura: r.sa === 'Evet', saSirket: r.saSirket, saTur: r.saTur, saMiktar: hs.sa.miktar, saMarj: hs.sa.elle ? hs.sa.marj : null, saMarjElle: hs.sa.elle, saKdv: hs.sa.kdv, saTarih: r.saTarih || B.tarih, saTeslim: r.saTeslim };
    }

    /** Kullanıcı bir kutuyu değiştirdi: elle işaretle, gerekiyorsa metinden yeniden türet. */
    function alanUygula(r, a, deger) {
        r[a] = deger;
        if (a === 'sa' || a === 'saTur') saVarsayilan(r);
        if (a === 'ham') { hamDegisti(r); }
        else {
            r.elle[a] = deger !== '' || a === 'model';
            if (!r.elle[a]) { const c = coz(r.ham); if (c[a] != null && a !== 'grup') r[a] = c[a]; }
            otomatik(r);
        }
    }

    // ---------- başka fatura ekranlarına gömme (7 Ara 2026: QNB Fatura Mutabakatı › aktarım penceresi "Satırlar") ----------
    // Ekranda #fg yoksa bu dosya kitaplık gibi çalışır: window.FaturaStandart. Aynı ayrıştırma, aynı standart, aynı kayıt (/FaturaGiris/FaturaKaydet).
    function listeleriKur() {
        let d = el('fgListeler');
        if (!d) { d = document.createElement('div'); d.id = 'fgListeler'; document.body.appendChild(d); }
        d.innerHTML = '<datalist id="fgMarka"><option value="' + h(V.markasiz) + '">' + sozluk('marka').map(x => '<option value="' + h(x.ad) + '">').join('') + '</datalist>'
            + '<datalist id="fgUrun">' + sozluk('urun').map(x => '<option value="' + h(x.ad) + '">').join('') + '</datalist>'
            + '<datalist id="fgCesit">' + sozluk('cesit').map(x => '<option value="' + h(x.ad) + '">').join('') + '</datalist>'
            + '<datalist id="fgGrup">' + gruplar().map(x => '<option value="' + h(x) + '">').join('') + '</datalist>';
    }
    /** Ev sahibi tablonun bir satırının (tr) altına standart alanları taşıyan satırı ekler. ilk: { metin, miktar, fiyat, kdv }; kolon: ev sahibi tablonun sütun sayısı. */
    function gomuluSatir(tr, ilk, kolon) {
        const r = yeniSatir('');
        r.miktar = ilk.miktar != null ? String(ilk.miktar) : '1';
        r.fiyat = ilk.fiyat != null ? String(ilk.fiyat) : '';
        r.kdv = V.kdvOranlari.map(String).indexOf(String(ilk.kdv)) >= 0 ? String(ilk.kdv) : '20';
        r.ham = ilk.metin || '';
        hamDegisti(r);
        const olcuBirimleri = V.birimler.filter(b => b.olcu).map(b => b.ad), tumBirimler = V.birimler.map(b => b.ad);
        const tr2 = document.createElement('tr');
        tr2.className = 'fgk-satir';
        let o = '<td class="fgk-serit"></td><td colspan="' + (kolon - 1) + '"><div class="fgg" lang="tr"><div class="fg-alan">';
        o += '<label><span>Marka</span><input data-a="marka" list="fgMarka" autocomplete="off" /></label>';
        o += '<label><span>Model / Çeşit</span><input data-a="model" list="fgCesit" autocomplete="off" /></label>';
        o += '<label><span>Ürün</span><input data-a="urun" list="fgUrun" autocomplete="off" /></label>';
        o += '<label class="olcu"><span>Ölçü</span><input data-a="olcu" inputmode="decimal" autocomplete="off" /><select data-a="olcuBirim">' + secenek(olcuBirimleri, r.olcuBirim, '') + '</select></label>';
        o += '<label class="genis"><span>Kırılım</span><input data-a="grup" list="fgGrup" placeholder="Ana Grup › Alt Grup" autocomplete="off" /></label>';
        o += '<label><span>Birim</span><select data-a="birim">' + secenek(tumBirimler, r.birim) + '</select></label>';
        o += '<label><span>KDV %</span><select data-a="kdv">' + secenek(V.kdvOranlari, r.kdv) + '</select></label>';
        o += '<label><span>Şirketler Arası</span><select data-a="sa">' + secenek(['Hayır', 'Evet'], r.sa) + '</select></label>';
        o += '</div><div class="fg-durum"><span data-c="rozet"></span><b class="fg-std" data-c="ad"></b><span class="fg-kod" data-c="kod"></span><span class="fg-not" data-c="not"></span></div>';
        o += '<div class="fgk-sa"></div></div></td>';
        tr2.innerHTML = o;
        tr.after(tr2);
        const sa = tr2.querySelector('.fgk-sa');
        function saKur() { sa.innerHTML = '<div class="fg-sa-baslik"><i class="fas fa-right-left"></i>Şirketler Arası Faturalandırma</div>' + saKutuHtml(r); }
        function tazele() {
            const hs = hesap(r), bos = bosMu(r);
            tr2.querySelectorAll('.fg-alan [data-a]').forEach(k => kutuIsaretle(k, r, hs, bos));
            saTazele(sa, r, hs);
            const c = ad => tr2.querySelector('[data-c="' + ad + '"]');
            const notlar = (r.notlar || []).slice();
            if (!bos && hs.yeni.length) notlar.push('Sözlükte Yok: ' + hs.yeni.join(', ') + ' (Kaydedince Eklenir)');
            c('not').textContent = bos ? '' : notlar.join(' · ');
            c('ad').textContent = bos ? '' : hs.ad;
            c('kod').textContent = bos ? '' : hs.kod;
            c('rozet').innerHTML = bos ? '' : (hs.eksik.length ? '<span class="fg-rozet eksik">Eksik: ' + h(hs.eksik.join(', ')) + '</span>' : (hs.kart ? '<span class="fg-rozet tamam">Standart · Kayıtlı Kart</span>' : '<span class="fg-rozet tamam">Standart</span> <span class="fg-rozet gri">Yeni Kart</span>'));
            tr2.classList.toggle('tamam', !bos && !hs.eksik.length);
            tr2.classList.toggle('eksik', !bos && hs.eksik.length > 0);
        }
        function degisti(e) { const a = e.target.dataset.a; if (!a) return; alanUygula(r, a, e.target.value); tazele(); }
        tr2.addEventListener('input', degisti);
        tr2.addEventListener('change', e => { if (e.target.tagName === 'SELECT' || e.target.type === 'date') degisti(e); });
        saKur(); tazele();
        return {
            satir: tr2,
            /** Ev sahibi ekrandaki kutu değişince: alan = ham | miktar | fiyat. */
            ayarla: function (alan, deger) { r[alan] = deger == null ? '' : String(deger); if (alan === 'ham') hamDegisti(r); tazele(); },
            tazele: function () { saKur(); tazele(); },
            bos: function () { return bosMu(r); },
            eksik: function () { return hesap(r).eksik; },
            govde: function () { return govdeSatir(r); },
            kaldir: function () { tr2.remove(); }
        };
    }
    window.FaturaStandart = {
        /** Sözlük, kartlar, şirketler, marjlar: bir kez yüklenir. */
        hazirla: function () {
            return fetch('/FaturaGiris/Veri').then(y => { if (!y.ok) throw new Error('Sunucu yanıtı: ' + y.status); return y.json(); }).then(j => { V = j.veri; listeleriKur(); return V; });
        },
        veri: function () { return V; },
        /** Fatura başlığı (sirket, tedarikci, faturaNo, tarih, paraBirimi): marj araması ve para simgesi buna bakar. */
        baslik: function (b) { Object.assign(B, b || {}); return B; },
        satir: gomuluSatir,
        kaydet: function (satirlar) {
            const govde = { id: 0, sirket: B.sirket, tedarikci: kirp(B.tedarikci), faturaNo: kirp(B.faturaNo), tarih: B.tarih, paraBirimi: B.paraBirimi, satirlar: satirlar };
            return fetch('/FaturaGiris/FaturaKaydet', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(govde) })
                .then(y => { if (!y.ok) throw new Error('Sunucu yanıtı: ' + y.status); return y.json(); })
                .then(j => { V = j.veri; listeleriKur(); return j; });
        },
        sil: function (id) {
            return fetch('/FaturaGiris/FaturaSil', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id }) }).then(y => y.json()).then(j => { V = j.veri; return j; });
        }
    };
    if (!kok) return;

    // ---------- olaylar ----------
    kok.addEventListener('click', e => {
        const t = e.target.closest('button, [data-git], tr.tik');
        if (!t || !V) return;
        if (t.parentElement && t.parentElement.id === 'fgSekmeler') {
            const onceki = sekme; sekme = t.dataset.p; mesaj('');
            // QNB sekmesinde kaydedilen faturalar öbür sekmelere yansısın
            if (onceki === 'qnb' && sekme !== 'qnb') fetch('/FaturaGiris/Veri').then(y => y.json()).then(j => { V = j.veri; ciz(); }).catch(() => ciz());
            else ciz();
            return;
        }
        if (t.dataset.git) { sekme = t.dataset.git; ciz(); return; }
        if (t.id === 'fgSatirEkle') { S.push(yeniSatir('')); girisCiz(); const hamlar = kok.querySelectorAll('#fgSatirlar input.ham'); if (hamlar.length) hamlar[hamlar.length - 1].focus(); return; }
        if (t.id === 'fgTemizle') { B = yeniBaslik(); S = [yeniSatir('')]; mesaj(''); girisCiz(); return; }
        if (t.id === 'fgKaydet') { faturaKaydet(); return; }
        if (t.dataset.sil != null) { S.splice(Number(t.dataset.sil), 1); if (!S.length) S.push(yeniSatir('')); girisCiz(); return; }
        if (t.dataset.fsil) {
            e.stopPropagation();
            const f = V.faturalar.find(x => x.id === Number(t.dataset.fsil));
            if (f && confirm(f.faturaNo + ' numaralı fatura silinsin mi?')) gonder('FaturaSil', { id: f.id }).then(ciz);
            return;
        }
        if (t.dataset.fduzenle) {
            const f = V.faturalar.find(x => x.id === Number(t.dataset.fduzenle));
            if (!f) return;
            B = { id: f.id, sirket: f.sirket, tedarikci: f.tedarikci, faturaNo: f.faturaNo, tarih: f.tarih, paraBirimi: f.paraBirimi };
            S = (f.satirlar || []).map(s => {
                const r = yeniSatir('');
                r.ham = s.hamMetin || ''; r.marka = s.marka || ''; r.model = s.model || ''; r.urun = s.urun || ''; r.olcu = s.olcu != null ? sayiYaz(s.olcu) : ''; r.olcuBirim = s.olcuBirim || '';
                r.grup = s.anaGrup + AYRAC + s.altGrup; r.miktar = sayiYaz(s.miktar); r.birim = s.birim; r.fiyat = String(s.birimFiyat).replace('.', ','); r.kdv = String(s.kdv);
                r.elle = { marka: true, model: true, urun: true, olcu: true, olcuBirim: true, grup: true, birim: true, kdv: true };
                if (s.saFatura) {
                    r.sa = 'Evet'; r.saSirket = s.saSirket || ''; r.saTur = s.saTur || ''; r.saMiktar = s.saMiktar != null ? sayiYaz(s.saMiktar) : ''; r.saKdv = s.saKdv != null ? String(s.saKdv) : ''; r.saTarih = s.saTarih || ''; r.saTeslim = s.saTeslim || '';
                    if (s.saMarjElle) { r.saMarj = sayiYaz(s.saMarj); r.elle.saMarj = true; }
                    r.elle.saKdv = true;
                }
                return r;
            });
            sekme = 'giris'; mesaj(''); ciz();
            return;
        }
        if (t.dataset.durum != null && t.classList.contains('fg-cip')) { durumSuz = t.dataset.durum; takipCiz(); return; }
        if (t.dataset.islem) {
            e.stopPropagation();
            const id = Number(t.dataset.id), islem = t.dataset.islem;
            let not = '';
            if (islem === 'iptal' || islem === 'red') {
                not = prompt(islemNo(id) + (islem === 'iptal' ? ' iptal edilecek; oluşan satış / yansıtma faturası ve karşı şirket kaydı ters çevrilir. Neden:' : ' reddedilecek. Neden:'), '');
                if (not === null) return;
            }
            gonder('IslemYap', { id: id, islem: islem, not: not }).then(j => { if (j.ok && V.islemler.length && islem === 'yeniden') acikIslem = V.islemler[0].id; ciz(); });
            return;
        }
        if (t.dataset.takip) { const id = Number(t.dataset.takip); acikIslem = acikIslem === id ? 0 : id; takipCiz(); return; }
        if (t.id === 'fgMarjEkle') {
            const oran = sayiOku(el('fgMarjOran').value);
            if (oran == null) { mesaj('Kâr marjı girilmeli.', true); return; }
            gonder('MarjKaydet', { duzey: marjDuzey, anahtar: el('fgMarjAnahtar').value, oran: oran }).then(j => { if (j.ok) ciz(); });
            return;
        }
        if (t.dataset.msil) { if (confirm('Kâr marjı tanımı silinsin mi?')) gonder('MarjSil', { id: Number(t.dataset.msil) }).then(ciz); return; }
        if (t.id === 'fgAyarKaydet') {
            const g = {}, p = el('fgP-ayar');
            p.querySelectorAll('[data-y]').forEach(k => {
                const a = k.dataset.y;
                if (k.type === 'checkbox') g[a] = k.checked;
                else if (a === 'onaycilar' || a === 'marjYetkilileri') g[a] = k.value.split(',').map(kirp).filter(Boolean);
                else if (a === 'kdvHizmet' || a === 'kdvHammadde') g[a] = Number(k.value);
                else g[a] = k.value;
            });
            gonder('AyarKaydet', g).then(ciz);
            return;
        }
        if (t.dataset.ksil) { if (confirm('Standart ürün kartı silinsin mi?')) gonder('KartSil', { kod: t.dataset.ksil }).then(ciz); return; }
        if (t.dataset.sekle) {
            const k = t.closest('.ekle'), al = a => { const x = k.querySelector('[data-s="' + a + '"]'); return x ? x.value : ''; };
            gonder('SozlukKaydet', { tur: t.dataset.sekle, ad: al('ad'), esler: al('esler').split(',').map(kirp).filter(Boolean), anaGrup: al('anaGrup'), altGrup: al('altGrup') }).then(j => { if (j.ok) ciz(); });
            return;
        }
        if (t.dataset.ssil) {
            e.stopPropagation();
            if (confirm(t.dataset.ad + ' sözlükten silinsin mi?')) gonder('SozlukSil', { tur: t.dataset.ssil, ad: t.dataset.ad }).then(ciz);
            return;
        }
        if (t.dataset.sdoldur) {
            const x = sozluk(t.dataset.sdoldur).find(y => y.ad === t.dataset.ad), k = kok.querySelector('.ekle[data-tur="' + t.dataset.sdoldur + '"]');
            if (!x || !k) return;
            const yaz = (a, d) => { const g = k.querySelector('[data-s="' + a + '"]'); if (g) g.value = d || ''; };
            yaz('ad', x.ad); yaz('esler', (x.esler || []).join(', ')); yaz('anaGrup', x.anaGrup); yaz('altGrup', x.altGrup);
            return;
        }
        if (t.dataset.fatura) { const id = Number(t.dataset.fatura); acikFatura = acikFatura === id ? 0 : id; faturalarCiz(); }
    });

    function alanDegisti(e) {
        const k = e.target;
        if (k.dataset.b) {
            B[k.dataset.b] = k.value;
            if (k.dataset.b === 'sirket') { S.forEach(r => { if (r.saSirket === B.sirket) r.saSirket = ''; }); girisCiz(); return; }
            S.forEach((r, i) => satirTazele(i));
            return;
        }
        const tr = k.closest('tr[data-i], tr[data-si]');
        if (!k.dataset.a || !tr) return;
        const i = Number(tr.dataset.i != null ? tr.dataset.i : tr.dataset.si), r = S[i], a = k.dataset.a;
        alanUygula(r, a, k.value);
        satirTazele(i);
    }
    kok.addEventListener('input', e => {
        if (e.target.id === 'fgAra') { ara = e.target.value.trim().toLocaleLowerCase('tr'); ciz(); return; }
        if (V) alanDegisti(e);
    });
    kok.addEventListener('change', e => {
        if (!V) return;
        if (e.target.id === 'fgMarjDuzey') { marjDuzey = e.target.value; marjCiz(); return; }
        if (e.target.tagName === 'SELECT' || e.target.type === 'date') alanDegisti(e);
    });
    kok.addEventListener('keydown', e => {
        if (e.key !== 'Enter' || !e.target.closest('#fgSatirlar')) return;
        e.preventDefault();
        const etr = e.target.closest('tr');
        const i = Number(etr.dataset.i != null ? etr.dataset.i : etr.dataset.si);
        if (i === S.length - 1 && !bosMu(S[i])) { S.push(yeniSatir('')); girisCiz(); }
        const sonraki = kok.querySelector('#fgSatirlar tbody[data-k="' + (i + 1) + '"] input.ham');
        if (sonraki) sonraki.focus();
    });

    yukle();
})();
