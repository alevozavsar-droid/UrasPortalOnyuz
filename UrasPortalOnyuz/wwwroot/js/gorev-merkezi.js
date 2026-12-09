// ============================================================
// GÖREV, BİLDİRİM VE TALEP YÖNETİM MERKEZİ · ÇEKİRDEK — 8 Ara 2026 kapsamlı yapı (/GorevMerkezi; sunucu: Data/GorevMerkezi.cs + Data/GorevMerkeziEk.cs)
// Bu dosya: ortak yardımcılar (window.GM), sekmeler, görev listeleri (Bana Atananlar · Açtıklarım · Onayımı Bekleyenler · Tüm Görevler · Tamamlanan Görevler), süzgeç çubuğu, toplu işlem,
//           görev penceresi (alanlar · aşama · türe göre görev bilgileri · belgeler · geçmiş · işlemler), belge ön izleme, yeni talep, hatırlatma zili, performans ölçümü.
// Öbür sekmeler (Yönetim Özeti · Aylık Takvim · Toplantı Yönetimi · Sabit Ve Periyodik Görevler · Personel Görev Tanımları · Personel / Departman Performans Analizi): gorev-merkezi-ek.js — GM.sekmeler'e kaydolur.
// "Gecikti" ayrı durum değildir: termini geçmiş açık görevin işaretidir, asıl durum korunur. Kayıtta "İptal" yazar, ekranda "İptal Edildi".
// Tablo: on dokuz alan on üç birleşik sütunda (1440'ta yatay kaydırma yok); başlıktaki her alan adı ayrı ayrı sıralar, hepsi süzgeç çubuğundan süzülür.
// ============================================================
(function () {
    'use strict';
    const kok = document.getElementById('gm'); if (!kok) return;
    const $ = (s, k) => (k || document).querySelector(s), $$ = (s, k) => Array.from((k || document).querySelectorAll(s));
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    const metin = s => esc(s).replace(/ ₺/g, '&nbsp;₺');
    const tarih = s => { if (!s) return '—'; const p = String(s).slice(0, 10).split('-'); return p.length === 3 ? `${p[2]}.${p[1]}.${p[0]}` : s; };
    const zaman = s => s ? `${tarih(s)} ${String(s).slice(11, 16)}` : '—';
    const kucuk = s => String(s ?? '').toLocaleLowerCase('tr-TR');
    const kisalt = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
    const chip = (m, c, t) => `<span class="mzi-chip ${c || ''}"${t ? ` title="${esc(t)}"` : ''}>${esc(m)}</span>`;
    const kutu = (ad, deger) => `<div class="mzi-kutu"><span>${ad}</span><b>${deger}</b></div>`;
    const csrf = ($('input[name="__RequestVerificationToken"]') || {}).value || '';
    const mesaj = (ok, m) => { const e = $('#gmMesaj'); e.className = ok ? 'ok' : 'hata'; e.textContent = m || ''; clearTimeout(mesaj.t); mesaj.t = setTimeout(() => { e.textContent = ''; }, 12000); };
    const jpost = (u, govde) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json', 'RequestVerificationToken': csrf }, body: JSON.stringify(govde) }).then(r => r.json()).catch(() => ({ success: false, message: 'Sunucuya ulaşılamadı.' }));
    const post = govde => jpost('/GorevMerkezi/Islem', govde), ekPost = govde => jpost('/GorevMerkezi/EkIslem', govde);
    const sure = h => { if (h == null) return '—'; if (h < 1) return `${Math.max(1, Math.round(h * 60))} Dk`; if (h < 24) return `${(Math.round(h * 10) / 10).toLocaleString('tr-TR')} Saat`; const g = Math.floor(h / 24), s = Math.round(h - g * 24); return `${g} Gün${s ? ` ${s} Saat` : ''}`; };
    const oran = (a, b) => b ? `%${(Math.round(a * 1000 / b) / 10).toLocaleString('tr-TR')}` : '—';
    const yuzde = v => v == null ? '—' : `%${(Math.round(v * 1000) / 10).toLocaleString('tr-TR')}`;
    const para = v => (Number(v) || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const tl = v => `${para(v)}&nbsp;₺`;
    const sayiCoz = s => { s = String(s ?? '').trim().replace(/[₺\s]/g, ''); if (s === '') return null; if (s.includes(',') || /^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); const v = Number(s); return isFinite(v) ? v : null; };
    const boyut = b => b >= 1048576 ? `${(b / 1048576).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB` : b >= 1024 ? `${Math.round(b / 1024)} KB` : `${b} B`;
    const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    const ayAd = s => { s = String(s || ''); const a = +s.slice(5, 7); return a >= 1 && a <= 12 ? `${AYLAR[a - 1]} ${s.slice(0, 4)}` : '—'; };
    // sabit görev dönemi: "2026-11" → Kasım 2026 · "2026-12-08" → 08.12.2026 · "2026-W50" → 50. Hafta 2026 · "2026-Q4" → 4. Çeyrek 2026 · "2026" → 2026
    const donemAd = d => { d = String(d || ''); const p = d.split('-'); return p.length === 3 ? tarih(d) : p.length === 1 ? (d || '—') : p[1][0] === 'W' ? `${+p[1].slice(1)}. Hafta ${p[0]}` : p[1][0] === 'Q' ? `${p[1].slice(1)}. Çeyrek ${p[0]}` : ayAd(d); };
    const gunEkle = (s, n) => { const t = new Date(String(s).slice(0, 10) + 'T12:00:00'); t.setDate(t.getDate() + n); return t.toLocaleDateString('sv-SE'); };
    const gunFark = (a, b) => Math.round((new Date(String(a).slice(0, 10) + 'T12:00:00') - new Date(String(b).slice(0, 10) + 'T12:00:00')) / 864e5);
    const DURUMLAR = ['Bekliyor', 'İşleme Alındı', 'Devam Ediyor', 'Bilgi / Belge Bekleniyor', 'Onay Bekliyor', 'Revize İstendi', 'Tamamlandı'], ONCELIK = ['Acil', 'Yüksek', 'Normal', 'Düşük'];
    const durumAd = d => d === 'İptal' ? 'İptal Edildi' : d;
    const durumRenk = d => d === 'Tamamlandı' ? 'yesil' : d === 'Onay Bekliyor' ? 'sari' : d === 'Revize İstendi' || d === 'Gecikti' || d === 'Reddedildi' ? 'kirmizi' : d === 'İşleme Alındı' || d === 'Devam Ediyor' ? 'mavi' : d === 'Bilgi / Belge Bekleniyor' ? 'mor' : '';
    const oncelikRenk = o => o === 'Acil' ? 'kirmizi' : o === 'Yüksek' ? 'sari' : '';
    const sonucRenk = s => s === 'Onaylandı' || s === 'Mutabık' || s === 'Katıldı' || s === 'Katılacak' ? 'yesil' : s ? 'kirmizi' : '';
    const SEKME_AD = { ozet: 'Yönetim Özeti', bende: 'Bana Atananlar', acan: 'Açtıklarım', onay: 'Onayımı Bekleyenler', tumu: 'Tüm Görevler', tamam: 'Tamamlanan Görevler', takvim: 'Aylık Takvim', toplanti: 'Toplantı Yönetimi', sabit: 'Sabit Ve Periyodik Görevler', tanim: 'Personel Görev Tanımları', performans: 'Personel Performans Analizi', departman: 'Departman Performans Analizi' };
    const LISTE = ['bende', 'acan', 'onay', 'tumu', 'tamam'], PANEL_KAP = { ozet: '#gmOzet', toplanti: '#gmToplanti', sabit: '#gmSabit', tanim: '#gmTanim', performans: '#gmPerf', departman: '#gmPerf' };

    let V = null, sekme = 'bende', DT = null, OZEL = null;
    const DS = new Set(), SIRA = { k: '', yon: 1 }, SEC = new Set();
    const anaModul = g => (g.modul || '').split(' · ')[0];
    const sorumlu = g => g.atananBirim ? (g.tamamlayan || g.atanan) : g.atanan;
    const belgeSay = g => g.belgeler.filter(b => !b.eski).length;
    const terminGrup = g => !g.acik ? 'Kapandı' : !g.termin ? 'Termin Yok' : g.gecikti ? 'Geçti' : g.termin === V.bugun ? 'Bugün' : gunFark(g.termin, V.bugun) <= 7 ? 'Yedi Gün İçinde' : 'Daha Sonra';
    // iç içe pencere: sonradan açılan üstte kalır
    function ac(el) {
        const acik = $$('.modal.show').filter(m => m !== el).length; el.style.zIndex = 1055 + acik * 20;
        el.addEventListener('shown.bs.modal', () => { const b = $$('.modal-backdrop'); if (b.length) b[b.length - 1].style.zIndex = 1050 + acik * 20; }, { once: true });
        bootstrap.Modal.getOrCreateInstance(el).show();
    }
    document.addEventListener('hidden.bs.modal', () => { if ($('.modal.show')) document.body.classList.add('modal-open'); });
    const kapat = el => bootstrap.Modal.getOrCreateInstance(el).hide();

    // ---------------- performans ölçümü (Yönetim Özeti · Personel / Departman Performans · Karne ortak kullanır) ----------------
    // Altı ölçüt (ağırlıkları yönetim belirler; pozisyona göre ayrı olabilir): yasal = yasal son tarihe uyum · termin = şirket içi termine uyum · sabit = sabit görevlerin tamamlanması ·
    // dogruluk = revize görmeden onaylanan iş · belge = zorunlu belgesi tam görev · ek = ek görevlerin zamanında tamamlanması. Görevi olmayan ölçüt puana KATILMAZ (sıfır sayılmaz).
    // Kritik yasal gecikme puanın yanında ayrıca gösterilir (yüksek puanın arkasına gizlenmez); Bilgi / Belge Bekleniyor süresi (beklemeSaat) personelin sorumluluğu dışındaki bekleme olarak ayrı tutulur.
    const OLCUT = [['yasal', 'Yasal Sürelere Uyum'], ['termin', 'Şirket İçi Terminlere Uyum'], ['sabit', 'Sabit Görevlerin Tamamlanması'], ['dogruluk', 'İşlem Doğruluğu'], ['belge', 'Belge Eksiksizliği'], ['ek', 'Ek Görev Performansı']];
    const zorunlu = g => { const s = g.sabitId ? (V.ek.sabitler.find(x => x.id === g.sabitId) || {}) : {}; return s.zorunluBelgeler || []; };
    const belgeTam = g => zorunlu(g).every(z => g.belgeler.some(b => !b.eski && b.dosya && b.etiket === z));
    function olc(l, agirlik) {
        l = l.filter(g => g.durum !== 'İptal' && g.tur !== 'Toplantı'); const bitti = g => g.durum === 'Tamamlandı', vadeli = g => g.termin && (bitti(g) || g.gecikti);   // termini henüz geçmemiş açık görev ve reddedilen talep ölçüme girmez
        const o = { n: l.length, sabitN: 0, ekN: 0, tamam: 0, acik: 0, gecAcik: 0, gecTamam: 0, yasalGec: 0, onayBek: 0, revizeBek: 0, red: 0, yanitT: 0, yanitN: 0, isT: 0, isN: 0, sunulan: 0, revizeli: 0, bekleme: 0, d: {}, pay: {} };
        const say = { yasal: [0, 0], termin: [0, 0], sabit: [0, 0], dogruluk: [0, 0], belge: [0, 0], ek: [0, 0] }, ekle = (k, ok) => { say[k][1]++; if (ok) say[k][0]++; };
        l.forEach(g => {
            if (g.sinif === 'Sabit') o.sabitN++; else o.ekN++; if (bitti(g)) o.tamam++; if (g.acik) o.acik++; if (g.gecikti) o.gecAcik++; if (g.gecTamam) o.gecTamam++; if (g.yasalGecikti) o.yasalGec++;
            if (g.durum === 'Onay Bekliyor') o.onayBek++; if (g.durum === 'Revize İstendi') o.revizeBek++; if (g.durum === 'Reddedildi') o.red++; o.bekleme += g.beklemeSaat || 0;
            if (g.yanitSaat != null) { o.yanitT += g.yanitSaat; o.yanitN++; } if (g.isSaat != null) { o.isT += g.isSaat; o.isN++; }
            if (g.ilkSunum && g.onayDurumu !== 'Onay Gerekmez' && g.durum !== 'Reddedildi') { o.sunulan++; if (g.revize) o.revizeli++; ekle('dogruluk', !g.revize); }
            if (g.yasalSon && (bitti(g) || g.yasalGecikti)) ekle('yasal', !g.yasalGecikti);
            if (vadeli(g)) { ekle('termin', bitti(g) && !g.gecTamam); if (g.sinif === 'Sabit') ekle('sabit', bitti(g)); else if (g.tur !== 'Bildirim') ekle('ek', bitti(g) && !g.gecTamam); }
            if (g.sinif === 'Sabit' && zorunlu(g).length && (bitti(g) || g.durum === 'Onay Bekliyor')) ekle('belge', belgeTam(g));
        });
        o.geciken = o.gecAcik + o.gecTamam; o.yanit = o.yanitN ? o.yanitT / o.yanitN : null; o.is = o.isN ? o.isT / o.isN : null; o.revize = o.sunulan ? o.revizeli / o.sunulan : null;
        o.zamaninda = o.tamam ? (o.tamam - o.gecTamam) / o.tamam : null; o.tamamOran = o.n ? o.tamam / o.n : null;
        let pt = 0, at = 0; const a = agirlik || (V.ek.agirliklar || {}).Genel || {};
        OLCUT.forEach(([k]) => { const [ok, n] = say[k]; o.pay[k] = [ok, n]; o.d[k] = n ? ok / n : null; if (n && a[k]) { pt += a[k] * ok / n; at += a[k]; } });
        o.puan = at ? Math.round(pt / at * 1000) / 10 : null; return o;
    }
    const puanRenk = p => p == null ? '' : p >= 85 ? 'yesil' : p >= 65 ? 'sari' : 'kirmizi';
    const puanYaz = o => o.puan == null ? '—' : `<span class="gm-puan ${puanRenk(o.puan)}">${o.puan.toLocaleString('tr-TR')}</span>` + (o.yasalGec ? ` ${chip(o.yasalGec + ' Yasal Gecikme', 'kirmizi', 'Yasal Son Tarihi Geçen Görev · Puandan Bağımsız Gösterilir')}` : '');
    const pozisyon = ad => ((V.ek.tanimlar || []).find(t => t.personel === ad) || {}).pozisyon || '';
    const agirlikBul = ad => { const a = V.ek.agirliklar || {}, p = pozisyon(ad); return (p && a[p]) || a.Genel || {}; };

    // ---------------- süzgeçler ----------------
    const SUZ = [
        { k: 'tur', ad: 'Talep Türü', v: g => [g.tur] }, { k: 'sirket', ad: 'Şirket', v: g => [g.sirket] }, { k: 'departman', ad: 'Departman', v: g => [g.departman] }, { k: 'oncelik', ad: 'Öncelik', v: g => [g.oncelik] }, { k: 'atanan', ad: 'Atanan', v: g => [g.atanan] },
        { k: 'modul', ad: 'Rapor / Modül', v: g => [anaModul(g)] }, { k: 'olusturan', ad: 'Oluşturan', v: g => [g.olusturan] }, { k: 'sorumlu', ad: 'Sorumlu Kişi', v: g => [sorumlu(g)] }, { k: 'onaylayan', ad: 'Onaylayacak', v: g => [g.onayDurumu === 'Onay Gerekmez' ? '' : g.onayci] },
        { k: 'onay', ad: 'Onay Durumu', v: g => [g.onayDurumu] }, { k: 'sonuc', ad: 'Sonuç', v: g => [g.sonuc || 'Sonuç Girilmedi'] }, { k: 'termin', ad: 'Termin', v: g => [terminGrup(g)] }, { k: 'donem', ad: 'Termin Ayı', v: g => [ayAd(g.termin || g.tarih)] },
        { k: 'sinif', ad: 'Görev Sınıfı', v: g => [g.sinif === 'Sabit' ? 'Sabit Görev' : 'Ek Görev'] }, { k: 'belge', ad: 'Belgeler', v: g => [belgeSay(g) ? 'Belgeli' : 'Belgesiz'] }, { k: 'kaynak', ad: 'Kayıt Kaynağı', v: g => [g.kaynak] }, { k: 'revize', ad: 'Revize', v: g => [g.revize ? 'Revize Gördü' : 'Revizesiz'] }];
    const HIZLI = ['tur', 'sirket', 'departman', 'oncelik', 'atanan'];
    const PANEL = [{ ad: 'Kişi', alanlar: ['olusturan', 'sorumlu', 'onaylayan'] }, { ad: 'Durum', alanlar: ['onay', 'sonuc', 'termin', 'donem', 'revize'] }, { ad: 'Kayıt', alanlar: ['modul', 'sinif', 'belge', 'kaynak'] }];
    const F = { ara: '' }; SUZ.forEach(s => { F[s.k] = []; });
    const tabanSekme = () => sekme === 'takvim' ? 'tumu' : sekme;
    const taban = () => { if (!V) return []; const p = tabanSekme(); return V.gorevler.filter(g => (p === 'bende' ? g.bende : p === 'acan' ? g.benim : p === 'onay' ? g.onayBende && g.durum === 'Onay Bekliyor' : p === 'tamam' ? g.durum === 'Tamamlandı' : true) && (!OZEL || OZEL.fn(g))); };
    const araMetin = g => kucuk([g.no, g.tur, g.baslik, g.aciklama, g.sirket, g.departman, g.modul, g.olusturan, g.atanan, durumAd(g.durum), g.onayDurumu, g.sonuc, g.sonucNotu, g.onayNotu, g.kaynak, g.sonNot, g.belgeler.map(b => b.ad + ' ' + b.etiket).join(' ')].join(' '));
    const uyar = (g, haric) => SUZ.every(s => s.k === haric || !F[s.k].length || s.v(g).some(v => F[s.k].includes(v))) && (!F.ara || araMetin(g).includes(kucuk(F.ara)));
    const durumUyar = g => !DS.size || DS.has(g.durum) || (DS.has('Gecikti') && g.gecikti);
    const secenek = k => { const s = SUZ.find(a => a.k === k), m = new Map(); taban().filter(g => uyar(g, k) && durumUyar(g)).forEach(g => s.v(g).filter(Boolean).forEach(v => m.set(v, (m.get(v) || 0) + 1))); return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'tr')).map(([v, n]) => ({ v, n })); };
    let sz = null;
    if (window.SuzgecCubuk) sz = window.SuzgecCubuk.kur({ kap: $('#gmSuzgec'), alanlar: SUZ, hizli: HIZLI, gruplar: PANEL, secenekler: secenek, F, ek: $('#gmEk'), araYer: 'Talep No, Konu, Kişi, Rapor, Not, Belge Ara…', degisti: () => { if (V) ciz(); } });
    else { $('#gmSuzgec').appendChild($('#gmEk')); $('#gmEk').hidden = false; }
    const suzTemizle = () => { DS.clear(); OZEL = null; if (sz) sz.temizle(); else { SUZ.forEach(s => { F[s.k] = []; }); F.ara = ''; } };
    // başka sekmeden görev listesine iniş: süzgeçler temizlenir, verilen süzgeçler / özel koşul / durumlar kurulur
    function listeAc(p, o) {
        suzTemizle(); o = o || {}; Object.keys(o.f || {}).forEach(k => { if (sz) sz.ayarla(k, o.f[k]); else F[k] = o.f[k]; }); (o.durum || []).forEach(d => DS.add(d)); if (o.ozel) OZEL = o.ozel; sekmeAc(p || 'tumu');
    }

    // ---------------- liste ----------------
    const onayYazi = g => g.onayDurumu + (g.revize ? ` · ${g.revize} Revize` : '');
    const SIRALA = {
        no: g => g.no, tur: g => kucuk(g.tur), baslik: g => kucuk(g.baslik), sirket: g => kucuk(g.sirket), departman: g => kucuk(g.departman), modul: g => kucuk(g.modul), olusturan: g => kucuk(g.olusturan), atanan: g => kucuk(g.atanan),
        tarih: g => g.tarih, termin: g => g.termin || '9999', oncelik: g => ONCELIK.indexOf(g.oncelik), durum: g => g.durum === 'İptal' ? 9 : g.durum === 'Reddedildi' ? 8 : DURUMLAR.indexOf(g.durum), onay: g => kucuk(g.onayDurumu),
        tamam: g => g.tamamlanma || '9999', sure: g => g.islemSaat == null ? -1 : g.islemSaat, gecikme: g => g.gecikmeSaat || 0, belge: g => belgeSay(g)
    };
    // varsayılan sıra: önce açıklar (geciken en üstte, sonra termin sırası), sonra kapananlar (en son kapanan üstte)
    const varsayilan = (a, b) => (b.acik - a.acik) || (a.acik ? (b.gecikti - a.gecikti) || (a.termin || '9999').localeCompare(b.termin || '9999') || b.tarih.localeCompare(a.tarih) : (b.tamamlanma || b.tarih).localeCompare(a.tamamlanma || a.tarih));
    const sunAd = g => g.tur === 'Bildirim' ? 'Okundu' : g.tur === 'Toplantı' ? 'Toplantı' : 'Onaya Sun';
    function islemDgm(g) {
        const y = g.yetki, d = [];
        if (y.al && g.bende) d.push('<button type="button" class="mzi-dgm koyu gm-al">İşleme Al</button>');
        else if (y.onayla && g.onayBende) d.push('<button type="button" class="mzi-dgm yesil gm-ac">Onayla · Revize</button>');
        else if (y.sun && g.bende) d.push(`<button type="button" class="mzi-dgm koyu gm-ac">${sunAd(g)}</button>`);
        if (g.url && !g.toplantiId) d.push('<button type="button" class="mzi-dgm gm-git" title="İlgili Rapora / İşlem Kaydına Git"><i class="fas fa-arrow-up-right-from-square"></i></button>');
        d.push('<button type="button" class="mzi-dgm gm-ac">Detay</button>');
        return d.join(' ');
    }
    function satir(g) {
        const bs = belgeSay(g), eksik = g.acik ? zorunlu(g).filter(z => !g.belgeler.some(b => !b.eski && b.dosya && b.etiket === z)).length : 0;
        return `<tr data-id="${esc(g.id)}"${g.durum === 'İptal' ? ' class="gm-iptal"' : ''}>
            <td>${g.merkez ? `<input type="checkbox" class="gm-sec"${SEC.has(g.id) ? ' checked' : ''}>` : ''}</td>
            <td><b class="mzi-link gm-ac" title="Görev Penceresini Aç">${esc(g.no)}</b><small>${chip(g.tur, g.tur === 'Toplantı' ? 'mor' : '')}</small></td>
            <td class="wrap"><span class="gm-bas gm-ac">${esc(g.baslik)}</span></td>
            <td>${esc(g.sirket || '—')}<small>${esc(g.departman || '—')}</small></td>
            <td>${g.url ? `<a href="#" class="gm-git" title="İlgili Rapora / İşlem Kaydına Git">${esc(g.modul || 'İlgili Kayıt')}</a>` : esc(g.modul || '—')}</td>
            <td>${esc(g.olusturan || '—')}<small>→ ${esc(g.atanan || '—')}${g.atananBirim ? ' · Birim' : ''}</small></td>
            <td class="nw">${zaman(g.tarih)}<small${g.gecikti ? ' class="gm-kirmizi"' : ''}>${g.termin ? 'Termin ' + tarih(g.termin) : 'Termin Yok'}</small>${g.yasalSon ? `<small${g.yasalGecikti ? ' class="gm-kirmizi"' : ''}>Yasal Son ${tarih(g.yasalSon)}</small>` : ''}</td>
            <td>${chip(g.oncelik, oncelikRenk(g.oncelik))}</td>
            <td>${chip(durumAd(g.durum), durumRenk(g.durum), g.bekleNeden)}${g.gecikti ? ' ' + chip('Gecikti', 'kirmizi') : ''}<small>${esc(onayYazi(g))}</small>${g.sonuc ? `<small>${chip(g.sonuc, sonucRenk(g.sonuc), g.fark != null ? 'Fark ' + para(g.fark) + ' ₺' : '')}</small>` : ''}</td>
            <td class="wrap"${g.aciklama.length > 110 ? ` title="${esc(g.aciklama)}"` : ''}>${metin(kisalt(g.aciklama, 110)) || '—'}${g.sonNot ? `<small title="${esc(g.sonNot)}">${metin(kisalt(g.sonNot, 100))}</small>` : ''}</td>
            <td class="nw">${g.tamamlanma ? zaman(g.tamamlanma) : '—'}<small>${g.durum === 'İptal' ? '—' : sure(g.islemSaat) + (g.acik ? ' · Sürüyor' : '')}</small>${g.gecikmeSaat > 0 ? `<small class="gm-kirmizi">${sure(g.gecikmeSaat)} Gecikme</small>` : ''}</td>
            <td>${bs || eksik ? `<button type="button" class="mzi-dgm gm-ac gm-bl-say${eksik ? ' kirmizi' : ''}" title="${bs} Belge${eksik ? ' · ' + eksik + ' Zorunlu Belge Eksik' : ''}"><i class="fas fa-paperclip"></i> ${bs}${eksik ? ' · ' + eksik + ' Eksik' : ''}</button>` : '—'}</td>
            <td class="islem">${islemDgm(g)}</td></tr>`;
    }
    function durumSeridi(l) {
        const say = d => l.filter(g => d === 'Gecikti' ? g.gecikti : g.durum === d).length;
        const dgm = d => `<button type="button" class="mzi-asama ${durumRenk(d)}${say(d) ? '' : ' sifir'}${DS.has(d) ? ' secili' : ''}" data-d="${d}" title="${durumAd(d)} Görevleri Süz"><b>${say(d)}</b>${durumAd(d)}</button>`;
        $('#gmDurumlar').innerHTML = `<span class="gm-etiket">Görev Durumu</span>${DURUMLAR.map(dgm).join('')}<span class="ayrac"></span>${dgm('Gecikti')}${dgm('Reddedildi')}${dgm('İptal')}`
            + (OZEL ? `<span class="ayrac"></span><button type="button" class="mzi-asama secili" id="gmOzelKaldir" title="Bu Süzgeci Kaldır">${esc(OZEL.ad)} <i class="fas fa-xmark"></i></button>` : '')
            + (DS.size || OZEL || (sz && (sz.aktif() || F.ara)) ? '<button type="button" class="mzi-asama temizle" id="gmTemizle" title="Bütün Süzgeçleri Kaldır"><i class="fas fa-xmark"></i> Temizle</button>' : '');
    }
    let GORUNEN = [];
    function topluCiz() {
        const l = V.gorevler.filter(g => SEC.has(g.id)), al = l.filter(g => g.yetki.al), on = l.filter(g => g.yetki.onayla), e = $('#gmToplu'); e.hidden = !l.length; if (!l.length) return;
        e.innerHTML = `<b>${l.length} Görev Seçili</b><span>${l.filter(g => g.acik).length} Açık · ${l.filter(g => g.gecikti).length} Geciken · ${l.filter(g => g.durum === 'Onay Bekliyor').length} Onay Bekliyor</span>
            <button type="button" class="mzi-dgm koyu" data-t="al"${al.length ? '' : ' disabled'}>İşleme Al (${al.length})</button><button type="button" class="mzi-dgm yesil" data-t="onayla"${on.length ? '' : ' disabled'}>Onayla (${on.length})</button>
            <button type="button" class="mzi-dgm" data-t="not">Not Ekle (${l.length})</button><button type="button" class="mzi-dgm" data-t="kaldir"><i class="fas fa-xmark me-1"></i>Seçimi Kaldır</button>`;
    }
    function ciz() {
        const kayit = GM.sekmeler[sekme]; if (!LISTE.includes(sekme) && sekme !== 'takvim') { if (kayit) kayit.ciz(); return; }
        const suzulen = taban().filter(g => uyar(g)); durumSeridi(suzulen); const l = suzulen.filter(durumUyar); GORUNEN = l;
        // takvimde de tablo (gizli) doldurulur: Excel · PDF süzülen görevleri verir
        l.sort(SIRA.k ? (a, b) => { const x = SIRALA[SIRA.k](a), y = SIRALA[SIRA.k](b); return ((x < y ? -1 : x > y ? 1 : 0) || a.no.localeCompare(b.no)) * SIRA.yon; } : varsayilan);
        $$('#gmTablo thead .sira').forEach(s => { const o = s.querySelector('.ok'); if (o) o.remove(); if (s.dataset.s === SIRA.k) s.insertAdjacentHTML('beforeend', `<span class="ok">${SIRA.yon > 0 ? '▲' : '▼'}</span>`); });
        const bos = sekme === 'bende' ? 'Size Atanmış Görev Yok' : sekme === 'acan' ? 'Açtığınız Talep Yok' : sekme === 'onay' ? 'Onayınızı Bekleyen Görev Yok' : sekme === 'tamam' ? 'Tamamlanan Görev Yok' : 'Görev Yok';
        $('#gmGovde').innerHTML = l.length ? l.map(satir).join('') : `<tr><td colspan="13" class="mzi-bos">${taban().length ? 'Süzgece Uyan Görev Yok' : bos}</td></tr>`;
        const acik = l.filter(g => g.acik), tamam = l.filter(g => g.durum === 'Tamamlandı'), sureli = tamam.filter(g => g.islemSaat != null), enYakin = acik.map(g => g.termin).filter(Boolean).sort()[0], say = f => new Set(l.map(f).filter(Boolean)).size;
        $('#gmAlt').innerHTML = `<tr><td colspan="3">Toplam · ${l.length} Görev · ${l.filter(g => g.sinif === 'Sabit').length} Sabit · ${l.filter(g => g.sinif !== 'Sabit').length} Ek</td><td>${say(g => g.sirket)} Şirket · ${say(g => g.departman)} Departman</td><td>${say(anaModul)} Modül</td><td>${say(g => g.atanan)} Atanan</td>
            <td class="nw">${enYakin ? 'En Yakın Termin ' + tarih(enYakin) : '—'}</td><td>${acik.filter(g => g.oncelik === 'Acil' || g.oncelik === 'Yüksek').length} Acil · Yüksek</td>
            <td>${acik.length} Açık · ${l.filter(g => g.gecikti).length} Geciken<small>${l.filter(g => g.durum === 'Onay Bekliyor').length} Onay Bekliyor · ${l.filter(g => g.durum === 'Revize İstendi').length} Revize</small></td><td></td>
            <td class="nw">${tamam.length} Tamamlandı<small>Ort. ${sure(sureli.length ? sureli.reduce((t, g) => t + g.islemSaat, 0) / sureli.length : null)}</small><small>${sure(l.reduce((t, g) => t + (g.gecikmeSaat || 0), 0) || null)} Gecikme</small></td><td>${l.reduce((t, g) => t + belgeSay(g), 0)} Belge</td><td></td></tr>`;
        const secilebilir = l.filter(g => g.merkez), tum = $('#gmTum'); tum.checked = secilebilir.length > 0 && secilebilir.every(g => SEC.has(g.id)); tum.indeterminate = !tum.checked && secilebilir.some(g => SEC.has(g.id)); topluCiz();
        if (sekme === 'takvim' && kayit) kayit.ciz(l);
    }

    // ---------------- ilgili kayda git ----------------
    function portalAc(ad, url) {
        if (!url) return; try { if (window.top && window.top.portalSekmeAc) { window.top.portalSekmeAc(ad || 'İlgili Kayıt', url); return; } } catch (e) { /* kabuk dışı: aynı pencerede açılır */ }
        window.location.href = url;
    }
    function git(g) { if (!g) return; if (g.toplantiId && GM.toplantiAc) { GM.toplantiAc(g.toplantiId); return; } portalAc(anaModul(g), g.url); }

    // ---------------- belgeler (görev GM-… · toplantı TP-… ortak) ----------------
    const INLINE = ['.pdf', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.txt'], TABLO = ['.xlsx', '.xls', '.csv'];
    const belgeIkon = b => !b.dosya ? 'fa-link' : b.uzanti === '.pdf' ? 'fa-file-pdf' : TABLO.includes(b.uzanti) ? 'fa-file-excel' : ['.doc', '.docx'].includes(b.uzanti) ? 'fa-file-word' : ['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(b.uzanti) ? 'fa-file-image' : 'fa-file';
    // kimlik: "GM-12" · "TP-3"; y: { belge (yükleme), belgeOnay, yon }; zor: zorunlu belge adları (yüklenmeyenler eksik satırı olarak görünür)
    function belgeBolum(kimlik, belgeler, y, zor) {
        zor = zor || []; const eksik = zor.filter(z => !belgeler.some(b => !b.eski && b.dosya && b.etiket === z)), guncel = belgeler.filter(b => !b.eski), arsiv = belgeler.filter(b => b.eski);
        const sat = b => `<tr data-b="${b.id}"${b.eski ? ' class="gm-eski"' : ''}><td class="sol"><i class="fas ${belgeIkon(b)} me-1"></i><a href="#" class="mzi-link gm-bl-ac">${esc(b.ad)}</a>${b.etiket && b.etiket !== b.ad ? `<small>${esc(b.etiket)}</small>` : ''}</td>
            <td>${b.dosya ? `Sürüm ${b.surum}${b.eski ? ' · Arşiv' : ''}` : 'Canlı Bağlantı'}</td><td>${esc(b.yukleyen || '—')}<small>${zaman(b.zaman)}</small></td><td>${b.dosya ? boyut(b.boyut) : '—'}</td>
            <td>${b.onay ? chip(b.onay, b.onay === 'Onaylandı' ? 'yesil' : 'kirmizi', b.not) + (b.not ? `<small>${esc(b.not)}</small>` : '') : b.eski ? '—' : chip('Değerlendirilmedi', '')}</td>
            <td class="islem"><button type="button" class="mzi-dgm gm-bl-ac">${b.dosya ? 'Ön İzle' : 'Aç'}</button>${b.dosya ? ` <a class="mzi-dgm" href="/GorevMerkezi/Belge?id=${encodeURIComponent(kimlik)}&b=${b.id}&indir=1" title="İndir"><i class="fas fa-download"></i></a>` : ''}${!b.eski && y.belgeOnay && b.onay !== 'Onaylandı' ? ' <button type="button" class="mzi-dgm yesil gm-bl-onay" data-k="Onaylandı" title="Belgeyi Onayla"><i class="fas fa-check"></i></button>' : ''}${!b.eski && y.belgeOnay && b.onay !== 'Revize İstendi' ? ' <button type="button" class="mzi-dgm kirmizi gm-bl-onay" data-k="Revize İstendi" title="Belge İçin Revize İste"><i class="fas fa-rotate-left"></i></button>' : ''}${y.belge && kimlik.startsWith('GM-') ? ' <button type="button" class="mzi-dgm gm-bl-sil" title="Belgeyi Kaldır"><i class="fas fa-trash"></i></button>' : ''}</td></tr>`;
        const eksikSat = z => `<tr class="gm-eksik"><td class="sol"><i class="fas fa-file-circle-exclamation me-1"></i>${esc(z)}</td><td colspan="4">${chip('Zorunlu Belge · Yüklenmedi', 'kirmizi')}</td><td class="islem">${y.belge ? `<button type="button" class="mzi-dgm koyu gm-bl-sec" data-e="${esc(z)}"><i class="fas fa-upload me-1"></i>Yükle</button>` : ''}</td></tr>`;
        const etiketler = [...new Set(zor.concat(['Diğer Destekleyici Belge']))];
        return `<div class="mzi-bolum">Belgeler</div><table class="mzi-tablo gm-belgeler" data-dinamik="kapali" data-kimlik="${esc(kimlik)}"><thead><tr><th>Belge</th><th>Sürüm</th><th>Yükleyen · Zaman</th><th>Boyut</th><th>Belge Onayı</th><th>İşlem</th></tr></thead>
            <tbody>${eksik.map(eksikSat).join('')}${guncel.map(sat).join('')}${arsiv.map(sat).join('')}${!belgeler.length && !eksik.length ? '<tr><td colspan="6" class="mzi-bos">Belge Yok</td></tr>' : ''}</tbody>
            <tfoot><tr><td class="sol">Toplam · ${guncel.length} Belge${arsiv.length ? ` · ${arsiv.length} Arşiv Sürümü` : ''}</td><td></td><td></td><td>${boyut(belgeler.reduce((t, b) => t + (b.boyut || 0), 0))}</td><td>${guncel.filter(b => b.onay === 'Onaylandı').length} Onaylı${eksik.length ? ` · <span class="gm-kirmizi">${eksik.length} Eksik</span>` : ''}</td><td></td></tr></tfoot></table>`
            + (y.belge ? `<div class="gm-yukle"><select class="gm-bl-etiket">${etiketler.map(e => `<option>${esc(e)}</option>`).join('')}</select><input type="file" class="gm-bl-dosya" multiple accept="${(V.belgeUzantilari || []).join(',')}" /><button type="button" class="mzi-dgm koyu gm-bl-yukle"><i class="fas fa-upload me-1"></i>Dosya / Belge Yükle</button><span class="gm-bl-durum"></span></div>` : '');
    }
    async function belgeYukle(kimlik, etiket, dosyalar, durum) {
        let ok = 0, son = '';
        for (const f of dosyalar) {
            if (durum) durum.textContent = `${f.name} yükleniyor…`; const fd = new FormData(); fd.append('id', kimlik); fd.append('etiket', etiket); fd.append('dosya', f);
            const d = await fetch('/GorevMerkezi/BelgeYukle', { method: 'POST', headers: { 'RequestVerificationToken': csrf }, body: fd }).then(r => r.json()).catch(() => ({ success: false, message: 'Dosya gönderilemedi.' }));
            son = d.message; if (d.success) ok++; else break;
        }
        return { success: ok === dosyalar.length, message: son };
    }
    const blM = $('#gmBelge');
    async function belgeOnizle(kimlik, b) {
        if (!b.dosya) { portalAc(b.ad, b.url); return; }
        const adres = `/GorevMerkezi/Belge?id=${encodeURIComponent(kimlik)}&b=${b.id}`, g = $('#gmBlGovde'); $('#gmBlBaslik').innerHTML = `<i class="fas ${belgeIkon(b)} me-1"></i>${esc(b.ad)} <span class="mzi-pill">${b.etiket ? esc(b.etiket) + ' · ' : ''}Sürüm ${b.surum}${b.eski ? ' · Arşiv' : ''}</span>`;
        $('#gmBlIndir').href = adres + '&indir=1'; $('#gmBlBilgi').textContent = `${b.yukleyen} · ${zaman(b.zaman)} · ${boyut(b.boyut)}`; g.innerHTML = '<div class="mzi-bos">Hazırlanıyor…</div>'; ac(blM);
        if (['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(b.uzanti)) g.innerHTML = `<div class="gm-bl-resim"><img src="${adres}" alt="${esc(b.ad)}" /></div>`;
        else if (INLINE.includes(b.uzanti)) g.innerHTML = `<iframe class="gm-bl-cerceve" src="${adres}" title="${esc(b.ad)}"></iframe>`;
        else if (TABLO.includes(b.uzanti)) {
            const d = await fetch(`/GorevMerkezi/BelgeTablo?id=${encodeURIComponent(kimlik)}&b=${b.id}`).then(r => r.json()).catch(() => null);
            if (!d || !d.success) { g.innerHTML = `<div class="mzi-bos">${esc((d && d.message) || 'Dosya okunamadı.')}</div>`; return; }
            const sayfa = i => { const s = d.sayfalar[i], kol = Math.max(1, ...s.satirlar.map(r => r.length)); return `<div class="mzi-surec gm-bl-sayfalar">${d.sayfalar.map((x, n) => `<button type="button" class="mzi-asama${n === i ? ' secili' : ''}" data-sayfa="${n}">${esc(x.ad)}</button>`).join('')}<span class="mzi-gorunum gm-etiket">${s.toplam} Satır${s.toplam > d.satirSiniri ? ` · İlk ${d.satirSiniri} Satır Gösteriliyor` : ''}</span></div><section class="gm-bl-tablo"><table class="mzi-tablo gm-cizgili" data-dinamik="kapali"><tbody>${s.satirlar.map((r, n) => `<tr${n === 0 ? ' class="gm-bl-ilk"' : ''}>${Array.from({ length: kol }, (_, c) => `<td>${esc(r[c] ?? '')}</td>`).join('')}</tr>`).join('') || '<tr><td class="mzi-bos">Sayfa Boş</td></tr>'}</tbody></table></section>`; };
            g.innerHTML = sayfa(0); g.onclick = e => { const s = e.target.closest('[data-sayfa]'); if (s) g.innerHTML = sayfa(+s.dataset.sayfa); };
        }
        else g.innerHTML = '<div class="mzi-bos">Bu Dosya Türü Tarayıcıda Açılmaz · İndirin</div>';
    }
    blM.addEventListener('hidden.bs.modal', () => { $('#gmBlGovde').innerHTML = ''; $('#gmBlGovde').onclick = null; });
    // belge tablosu olayları: kap içinde .gm-belgeler tablosu ve .gm-yukle satırı; bul(id) → belge; yenile(mesaj, ok) → pencereyi tazeler; not() → işlem notu
    function belgeOlay(e, kap, bul, yenile, not) {
        const t = e.target, tablo = $('.gm-belgeler', kap); if (!tablo) return false; const kimlik = tablo.dataset.kimlik, tr = t.closest('tr[data-b]'), b = tr ? bul(+tr.dataset.b) : null;
        if (t.closest('.gm-bl-ac') && b) { e.preventDefault(); belgeOnizle(kimlik, b); return true; }
        if (t.closest('.gm-bl-sec')) { $('.gm-bl-etiket', kap).value = t.closest('.gm-bl-sec').dataset.e; $('.gm-bl-dosya', kap).click(); return true; }
        if (t.closest('.gm-bl-yukle')) {
            const dosya = $('.gm-bl-dosya', kap), durum = $('.gm-bl-durum', kap); if (!dosya.files.length) { dosya.click(); return true; }
            t.closest('.gm-bl-yukle').disabled = true; belgeYukle(kimlik, $('.gm-bl-etiket', kap).value, [...dosya.files], durum).then(d => yenile(d.message, d.success)); return true;
        }
        if (t.closest('.gm-bl-onay') && b) { const karar = t.closest('.gm-bl-onay').dataset.k, n = not(); if (karar === 'Revize İstendi' && !n) { yenile('Belgede neyin düzeltileceğini not alanına yazın.', false, true); return true; } post({ Id: kimlik, Islem: 'belgeOnay', BelgeId: b.id, Karar: karar, Not: n }).then(d => yenile(d.message, d.success)); return true; }
        if (t.closest('.gm-bl-sil') && b) { const n = not(); if (!n) { yenile('Belgenin neden kaldırıldığını not alanına yazın.', false, true); return true; } post({ Id: kimlik, Islem: 'belgeSil', BelgeId: b.id, Not: n }).then(d => yenile(d.message, d.success)); return true; }
        return false;
    }

    // ---------------- görev penceresi ----------------
    const dtM = $('#gmDetay');
    function asama(g) {
        if (g.durum === 'İptal' || g.tur === 'Toplantı') return '';
        const onaysiz = g.onayDurumu === 'Onay Gerekmez', ad = g.tur === 'Bildirim' ? ['Bekliyor', 'Okundu'] : onaysiz ? ['Bekliyor', 'İşleme Alındı', 'Devam Ediyor', 'Tamamlandı'] : ['Bekliyor', 'İşleme Alındı', 'Devam Ediyor', 'Onay Bekliyor', 'Tamamlandı'];
        const rev = g.durum === 'Revize İstendi', red = g.durum === 'Reddedildi', bek = g.durum === 'Bilgi / Belge Bekleniyor', son = ad.length - 1, i = g.durum === 'Tamamlandı' ? son : red ? son : rev ? Math.min(3, son) : bek ? 2 : Math.max(0, ad.indexOf(g.durum));
        return `<div class="mzi-cizgi gm-cizgi">${ad.map((a, n) => { const bitti = (n < i || g.durum === 'Tamamlandı') && !(red && n === son); return `<div class="mzi-dg ${bitti ? 'yesil' : n === i ? (rev || red ? 'kirmizi' : 'sari') : ''}"><i>${bitti ? '✓' : n === i && rev ? '↩' : n === i && red ? '✕' : n + 1}</i><em>${n === i && rev ? 'Revize İstendi' : n === i && red ? 'Reddedildi' : n === i && bek ? 'Bilgi / Belge Bekleniyor' : a}</em></div>`; }).join('')}</div>`;
    }
    // ---- sabit görev türüne göre görev bilgileri (form): alanlar kayıtta metin olarak durur; "Verildi" seçilince beyanname alanları açılır; iki tutarın farkı kendiliğinden hesaplanır
    const BEYAN_DURUM = ['Hazırlanmadı', 'Hazırlanıyor', 'Kontrol Bekliyor', 'Verildi', 'Verilmedi', 'Düzeltme Beyannamesi Verildi', 'Yükümlülük Yok'], ODEME_DURUM = ['Ödendi', 'Ödenmedi', 'Kısmi Ödendi', 'Ödeme Yok'];
    const verildi = f => f.beyanDurum === 'Verildi' || f.beyanDurum === 'Düzeltme Beyannamesi Verildi', odemeli = f => f.odemeDurum === 'Ödendi' || f.odemeDurum === 'Kısmi Ödendi';
    const A = (k, ad, tip, o) => Object.assign({ k, ad, tip: tip || 'metin' }, o || {});
    const TIP_ALAN = {
        'Beyanname': [A('beyanDurum', 'Beyanname Durumu', 'sec', { sec: BEYAN_DURUM }), A('verilmeTarihi', 'Verilme Tarihi', 'tarih', { kosul: verildi }), A('tahakkukNo', 'Tahakkuk No', 'metin', { kosul: verildi }), A('tahakkukTutar', 'Tahakkuk Tutarı', 'tutar', { kosul: verildi }), A('odemeDurum', 'Ödeme Durumu', 'sec', { sec: ODEME_DURUM, kosul: verildi }), A('gerekce', 'Gerekçe', 'metin', { genis: true, kosul: f => f.beyanDurum === 'Verilmedi' || f.beyanDurum === 'Yükümlülük Yok' })],
        'Vergi Ödemesi': [A('tahakkukTutar', 'Tahakkuk Tutarı', 'tutar'), A('odemeDurum', 'Ödeme Durumu', 'sec', { sec: ODEME_DURUM })],
        'SGK': [A('tahakkukNo', 'Tahakkuk No'), A('tahakkukTutar', 'Tahakkuk Tutarı', 'tutar'), A('odemeDurum', 'Ödeme Durumu', 'sec', { sec: ODEME_DURUM })],
        'E-Defter': [A('beratDurum', 'Berat Durumu', 'sec', { sec: ['Oluşturuldu', 'Yüklendi', 'Onaylandı', 'Yüklenmedi'] }), A('yuklemeTarihi', 'Yükleme Tarihi', 'tarih')],
        'Banka Mutabakatı': [A('ekstreBakiye', 'Banka Ekstre Bakiyesi', 'tutar'), A('muhasebeBakiye', 'Muhasebe Bakiyesi', 'tutar'), A('farkNedeni', 'Fark Nedeni', 'metin', { genis: true })],
        'Kasa Kontrolü': [A('sayim', 'Fiili Sayım', 'tutar'), A('muhasebeBakiye', 'Muhasebe Bakiyesi', 'tutar'), A('farkNedeni', 'Fark Nedeni', 'metin', { genis: true })],
        'Cari Mutabakat': [A('gonderilen', 'Gönderilen Mutabakat', 'sayi'), A('mutabik', 'Mutabık', 'sayi'), A('mutabikDegil', 'Mutabık Değil', 'sayi'), A('yanitBekleyen', 'Yanıt Bekleyen', 'sayi')],
        'Grup Şirketleri Mutabakatı': [A('karsiSirket', 'Karşı Şirket', 'sirket'), A('bizBakiye', 'Bizdeki Bakiye', 'tutar'), A('karsiBakiye', 'Karşı Şirketteki Bakiye', 'tutar'), A('farkNedeni', 'Fark Nedeni', 'metin', { genis: true })],
        'Mizan Kontrolü': [A('kontrolEdilen', 'Kontrol Edilen Hesap', 'sayi'), A('tersBakiye', 'Ters Bakiyeli Hesap', 'sayi'), A('onaylanan', 'Onaylanan Hesap', 'sayi')],
        'Muavin Kontrolü': [A('incelenen', 'İncelenen Hesap', 'sayi'), A('hatali', 'Hatalı Kayıt', 'sayi'), A('duzeltilen', 'Düzeltilen Kayıt', 'sayi')],
        'Çek Ve Senet Kontrolü': [A('portfoy', 'Portföy Tutarı', 'tutar'), A('muhasebeBakiye', 'Muhasebe Tutarı', 'tutar'), A('farkNedeni', 'Fark Nedeni', 'metin', { genis: true })],
        'Stok Mutabakatı': [A('stokDeger', 'Stok Değeri', 'tutar'), A('muhasebeBakiye', 'Muhasebe Değeri', 'tutar'), A('farkNedeni', 'Fark Nedeni', 'metin', { genis: true })],
        'Fatura Kontrolü': [A('kontrolEdilen', 'Kontrol Edilen Fatura', 'sayi'), A('islenmeyen', 'İşlenmeyen Fatura', 'sayi'), A('hatali', 'Hatalı Fatura', 'sayi')],
        'Ay Sonu Kapanışı': [A('istisna', 'Yetkili İstisnası · Gerekçe', 'metin', { genis: true, yon: true })],
        'Rapor Hazırlama': [A('raporDonem', 'Rapor Dönemi'), A('raporOzet', 'Rapor Özeti', 'metin', { genis: true })]
    };
    const FARK = { 'Banka Mutabakatı': ['ekstreBakiye', 'muhasebeBakiye'], 'Kasa Kontrolü': ['sayim', 'muhasebeBakiye'], 'Çek Ve Senet Kontrolü': ['portfoy', 'muhasebeBakiye'], 'Stok Mutabakatı': ['stokDeger', 'muhasebeBakiye'], 'Grup Şirketleri Mutabakatı': ['bizBakiye', 'karsiBakiye'] };
    const ODEMELI = ['Beyanname', 'Vergi Ödemesi', 'SGK'];
    const sabitBul = g => g.sabitId ? V.ek.sabitler.find(x => x.id === g.sabitId) : null;
    let FM = null;
    function formBolum(g) {
        const s = sabitBul(g); if (!s) return ''; const alanlar = TIP_ALAN[s.tip] || []; if (!alanlar.length) return '';
        const f = FM.f, yaz = g.yetki.form, kap = yaz ? '' : ' disabled';
        const giris = a => {
            const v = f[a.k] || '', kilit = kap || (a.yon && !V.yonetici ? ' disabled' : '');
            if (a.tip === 'sec' || a.tip === 'sirket') return `<select data-f="${a.k}"${kilit}><option value="">Seçin</option>${(a.tip === 'sirket' ? V.sirketler : a.sec).map(x => `<option${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
            if (a.tip === 'tarih') return `<input type="date" data-f="${a.k}" value="${esc(v)}"${kilit} />`;
            return `<input type="text" data-f="${a.k}" value="${esc(a.tip === 'tutar' && v !== '' ? para(v) : v)}"${a.tip === 'tutar' || a.tip === 'sayi' ? ' class="sag" inputmode="decimal"' : ''}${kilit} />`;
        };
        const fk = FARK[s.tip], fark = fk && f[fk[0]] !== undefined && f[fk[1]] !== undefined && f[fk[0]] !== '' && f[fk[1]] !== '' ? Number(f[fk[0]]) - Number(f[fk[1]]) : null;
        let h = `<div class="mzi-bolum">Görev Bilgileri · ${esc(s.tip)}</div><div class="gm-form gm-dt-form">${alanlar.filter(a => !a.kosul || a.kosul(f)).map(a => `<label${a.genis ? ' class="uc"' : ''}>${a.ad}${giris(a)}</label>`).join('')}${fark != null ? `<label>Fark<input type="text" class="sag${Math.abs(fark) >= 0.005 ? ' gm-kirmizi' : ''}" value="${para(fark)}" disabled /></label>` : ''}</div>`;
        if (ODEMELI.includes(s.tip) && odemeli(f)) {
            const th = Number(f.tahakkukTutar) || 0, od = FM.o.reduce((t, o) => t + (Number(o.tutar) || 0), 0);
            h += `<table class="mzi-tablo gm-odeme" data-dinamik="kapali"><thead><tr><th>Ödeme Tarihi</th><th>Ödenen Tutar</th><th>Banka / Kanal</th><th>Not</th><th></th></tr></thead><tbody>${FM.o.map((o, i) => `<tr data-i="${i}"><td><input type="date" data-o="tarih" value="${esc(o.tarih)}"${kap} /></td><td><input type="text" class="sag" data-o="tutar" value="${o.tutar ? para(o.tutar) : ''}"${kap} /></td><td><input type="text" data-o="banka" value="${esc(o.banka)}"${kap} /></td><td><input type="text" data-o="not" value="${esc(o.not)}"${kap} /></td><td>${yaz ? '<button type="button" class="mzi-dgm gm-od-sil" title="Ödeme Satırını Kaldır"><i class="fas fa-xmark"></i></button>' : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="mzi-bos">Ödeme Kaydı Yok</td></tr>'}</tbody>
                <tfoot><tr><td>Toplam · ${FM.o.length} Ödeme</td><td class="para">${tl(od)}</td><td>Tahakkuk ${tl(th)}</td><td${th - od > 0.005 ? ' class="gm-kirmizi"' : ''}>Kalan ${tl(Math.max(0, th - od))}</td><td>${yaz ? '<button type="button" class="mzi-dgm gm-od-ekle"><i class="fas fa-plus me-1"></i>Ödeme</button>' : ''}</td></tr></tfoot></table>`;
        }
        if (s.tip === 'Ay Sonu Kapanışı' && GM.kapanisOzet) h += GM.kapanisOzet(g);
        return h + (yaz ? '<div class="gm-dt-kaydet"><button type="button" class="mzi-dgm koyu" data-is="form"><i class="fas fa-floppy-disk me-1"></i>Bilgileri Kaydet</button></div>' : '');
    }
    const formTopla = () => { const f = {}; Object.keys(FM.f).forEach(k => { f[k] = String(FM.f[k] ?? ''); }); return { Form: f, Odemeler: FM.o.filter(o => Number(o.tutar) > 0).map(o => ({ Tarih: o.tarih || '', Tutar: Number(o.tutar), Banka: o.banka || '', Not: o.not || '' })) }; };
    const formDegisti = g => JSON.stringify(formTopla().Form) !== JSON.stringify(Object.assign({}, ...Object.keys(FM.f).map(k => ({ [k]: String(g.form[k] ?? '') })))) || JSON.stringify(FM.o.filter(o => Number(o.tutar) > 0).map(o => [o.tarih, Number(o.tutar), o.banka, o.not])) !== JSON.stringify((g.odemeler || []).map(o => [o.tarih, o.tutar, o.banka, o.not]));
    function formHazirla(g) { const s = sabitBul(g), f = {}; ((s && TIP_ALAN[s.tip]) || []).forEach(a => { f[a.k] = g.form[a.k] || ''; }); FM = { f, o: (g.odemeler || []).map(o => ({ tarih: o.tarih, tutar: o.tutar, banka: o.banka, not: o.not })) }; }

    function atananSecenek(secili, bos) {
        const kisi = k => `<option value="${esc(k.ad)}"${k.ad === secili ? ' selected' : ''}>${esc(k.ad)}${k.birim ? ' · ' + esc(k.birim) : ''}</option>`;
        return `<option value="">${bos || 'Kişi Ya Da Birim Seçin'}</option><optgroup label="Birimler">${V.birimler.map(b => `<option value="${esc(b)}"${b === secili ? ' selected' : ''}>${esc(b)} · Birim</option>`).join('')}</optgroup><optgroup label="Kişiler">${kisiL(secili).map(kisi).join('')}</optgroup>`;
    }
    // kişi listesi güncel kişi listesiyle sınırlı; kayıtta seçili olan kişi listede yoksa seçenek olarak korunur (kayıt boşalmasın)
    const kisiL = secili => secili && !V.kisiler.some(k => k.ad === secili) && !(V.birimler || []).includes(secili) ? [...V.kisiler, { ad: secili }] : V.kisiler;
    const kisiSecenek = (secili, bos) => `<option value="">${bos || 'Kişi Seçin'}</option>` + kisiL(secili).map(k => `<option value="${esc(k.ad)}"${k.ad === secili ? ' selected' : ''}>${esc(k.ad)}${k.birim ? ' · ' + esc(k.birim) : ''}</option>`).join('');
    function dtCiz(sonuc, ok) {
        const g = DT, y = g.yetki, s = sabitBul(g), eskiNot = $('#gmDtNot') ? $('#gmDtNot').value : '';
        $('#gmDtBaslik').innerHTML = `${esc(g.no)} · ${esc(kisalt(g.baslik, 90))} <span class="mzi-pill">${esc(g.tur)}</span>${g.sinif === 'Sabit' && s ? `<span class="mzi-pill">${esc(s.grup)} · ${esc(s.periyot)}</span>` : ''}`;
        const kutular = [
            ['Talep Türü', esc(g.tur)], ['İlgili Şirket', esc(g.sirket || '—')], ['Departman', esc(g.departman || '—')], ['İlgili Rapor / Modül', g.url ? `<a href="#" class="mzi-link gm-dt-git">${esc(g.modul || 'İlgili Kayıt')}</a>` : esc(g.modul || '—')],
            ['Talebi Oluşturan', esc(g.olusturan || '—')], ['Görevin Atandığı Kişi', esc(g.atanan || '—') + (g.atananBirim ? ' · Birim' : '')], ['Onaylayacak', g.onayDurumu === 'Onay Gerekmez' ? 'Onay Gerekmez' : esc(g.onayci || '—')], ['Talep Tarihi Ve Saati', zaman(g.tarih)],
            ['Tamamlanması Gereken Tarih', tarih(g.termin) + (g.gecikti ? ` <span class="gm-kirmizi">· ${g.gecikmeGun} Gün Gecikti</span>` : '') + (g.ilkTermin && g.ilkTermin !== g.termin ? ` <span class="gm-soluk">· İlk Termin ${tarih(g.ilkTermin)}</span>` : '')],
            g.yasalSon ? ['Yasal Son Tarih', `<span${g.yasalGecikti ? ' class="gm-kirmizi"' : ''}>${tarih(g.yasalSon)}${g.acik ? ` · ${gunFark(g.yasalSon, V.bugun) < 0 ? -gunFark(g.yasalSon, V.bugun) + ' Gün Geçti' : gunFark(g.yasalSon, V.bugun) === 0 ? 'Bugün' : gunFark(g.yasalSon, V.bugun) + ' Gün Kaldı'}` : ''}</span>`] : null,
            ['Öncelik Derecesi', chip(g.oncelik, oncelikRenk(g.oncelik))], ['Görev Durumu', chip(durumAd(g.durum), durumRenk(g.durum)) + (g.gecikti ? ' ' + chip('Gecikti', 'kirmizi') : '') + (g.bekleNeden ? ` <span class="gm-soluk">· ${esc(g.bekleNeden)}</span>` : '')],
            ['Onay Durumu', esc(onayYazi(g))], g.sonuc ? ['Sonuç', chip(g.sonuc, sonucRenk(g.sonuc)) + (g.fark != null ? ` · Fark ${tl(g.fark)}` : '')] : null, ['Tamamlanma Tarihi Ve Saati', zaman(g.tamamlanma)],
            ['İşlem Süresi', g.durum === 'İptal' ? '—' : sure(g.islemSaat) + (g.acik ? ' · Sürüyor' : '')], ['İlk Yanıt Süresi', sure(g.yanitSaat)], g.gecikmeSaat > 0 ? ['Gecikme Süresi', `<span class="gm-kirmizi">${sure(g.gecikmeSaat)}</span>`] : null,
            g.beklemeSaat > 0 ? ['Bekleme · Sorumluluk Dışı', sure(g.beklemeSaat)] : null, g.donem ? ['Dönem', esc(donemAd(g.donem))] : null, ['Kayıt Kaynağı', esc(g.kaynak)]].filter(Boolean);
        const sonucSec = y.sun && y.sonuclar.length ? `<div class="gm-ata"><span class="gm-etiket">Sonuç</span><span class="gm-son-dgm">${y.sonuclar.map(x => `<button type="button" class="mzi-dgm ${sonucRenk(x) === 'yesil' ? 'yesil' : 'kirmizi'}" data-is="sun" data-sonuc="${esc(x)}">${esc(x)}</button>`).join('')}</span>${y.sonuclar.includes('Fark Var') ? '<input type="text" id="gmDtFark" class="sag" placeholder="Fark Tutarı (₺)" inputmode="decimal" />' : ''}</div>` : '';
        const islemler = g.merkez ? `<div class="mzi-bolum">Not · İşlem Açıklaması</div><textarea id="gmDtNot" rows="2" maxlength="1000" placeholder="Not, Yapılan İşlem, Onay · Ret · Revize · Fark Açıklaması"></textarea>${sonucSec}`
            + (y.bekle ? `<div class="gm-ata"><span class="gm-etiket">Bekleme</span><select id="gmDtNeden"><option value="">Ne Bekleniyor?</option>${V.bekleNedenleri.map(n => `<option>${esc(n)}</option>`).join('')}</select><button type="button" class="mzi-dgm" data-is="bekle">Bilgi / Belge Bekleniyor</button></div>` : '')
            + (y.ata ? `<div class="gm-ata"><span class="gm-etiket">Yönlendir</span><select id="gmDtAta">${atananSecenek(g.atanan)}</select><button type="button" class="mzi-dgm" data-is="ata">İlgili Departmana / Kişiye Yönlendir</button></div>` : '')
            + (y.termin ? `<div class="gm-ata"><span class="gm-etiket">Termin</span><input type="date" id="gmDtTermin" min="${V.bugun}" value="${esc(g.termin)}" /><button type="button" class="mzi-dgm" data-is="termin">Termini Değiştir</button></div>` : '')
            : `<div class="gm-bilgi"><i class="fas fa-circle-info me-1"></i>Bu Kayıt ${esc(g.kaynak)} Ekranında Yönetilir; İşlem İçin "İlgili Kayda Git" İle Açın.</div>`;
        $('#gmDtGovde').innerHTML = `<div class="mzi-ozet gm-dt-ozet">${kutular.map(([a, v]) => kutu(a, v)).join('')}</div>${asama(g)}
            <div class="mzi-bolum">Açıklama</div><div class="gm-metin">${metin(g.aciklama) || '—'}</div>
            ${g.sonucNotu ? `<div class="mzi-bolum">Yapılan İşlem · ${esc(g.tamamlayan)} · ${zaman(g.sunum)}</div><div class="gm-metin">${metin(g.sonucNotu)}</div>` : ''}
            ${g.onayNotu ? `<div class="mzi-bolum">${g.durum === 'Revize İstendi' ? 'Revize Notu' : g.durum === 'Reddedildi' ? 'Ret Gerekçesi' : 'Onay Notu'}${g.onaylayan ? ' · ' + esc(g.onaylayan) : ''}</div><div class="gm-metin">${metin(g.onayNotu)}</div>` : ''}
            <div id="gmDtForm">${formBolum(g)}</div>
            ${g.merkez ? belgeBolum(g.id, g.belgeler, y, zorunlu(g)) : ''}
            <div class="mzi-bolum">İşlem Geçmişi</div>
            <table class="mzi-tablo gm-gecmis" data-dinamik="kapali"><thead><tr><th>Tarih · Saat</th><th>Kullanıcı</th><th>İşlem</th><th>Açıklama · Not</th></tr></thead>
                <tbody>${g.gecmis.map(o => `<tr><td class="nw">${zaman(o.zaman)}</td><td class="nw">${esc(o.kullanici || '—')}</td><td class="nw">${esc(o.islem)}</td><td class="wrap">${metin(o.aciklama) || '—'}</td></tr>`).join('') || '<tr><td colspan="4" class="mzi-bos">Kayıt Yok</td></tr>'}</tbody>
                <tfoot><tr><td colspan="2">Toplam · ${g.gecmis.length} İşlem</td><td>${g.revize} Revize</td><td>${g.gecmis.length ? `İlk ${zaman(g.gecmis[0].zaman)} · Son ${zaman(g.gecmis[g.gecmis.length - 1].zaman)}` : '—'}</td></tr></tfoot></table>
            ${islemler}`;
        if (eskiNot && $('#gmDtNot') && !ok) $('#gmDtNot').value = eskiNot;
        const d = [];
        if (g.url || g.toplantiId) d.push(`<button type="button" class="mzi-dgm" data-is="git"><i class="fas fa-arrow-up-right-from-square me-1"></i>${g.toplantiId ? 'Toplantıyı Aç' : 'İlgili Kayda Git'}</button>`);
        if (g.merkez) d.push('<button type="button" class="mzi-dgm" data-is="duzeltme" title="Bu Görevle İlgili Düzeltme Talebi Aç">Düzeltme Talep Et</button>');
        if (y.not) d.push('<button type="button" class="mzi-dgm" data-is="not">Açıklama Ekle</button>');
        if (y.iptal) d.push('<button type="button" class="mzi-dgm kirmizi" data-is="iptal">İptal Et</button>');
        if (y.al) d.push('<button type="button" class="mzi-dgm" data-is="al">İşleme Al</button>');
        if (y.devam) d.push('<button type="button" class="mzi-dgm" data-is="devam">Devam Ediyor</button>');
        if (y.revize) d.push('<button type="button" class="mzi-dgm kirmizi" data-is="revize">Revizeye Gönder</button>');
        if (y.reddet) d.push('<button type="button" class="mzi-dgm kirmizi" data-is="reddet">Reddet</button>');
        if (y.sun && !y.sonuclar.length) d.push(`<button type="button" class="mzi-dgm koyu" data-is="sun">${sunAd(g)}</button>`);
        if (y.onayla) d.push('<button type="button" class="mzi-dgm koyu" data-is="onayla">Onayla</button>');
        $('#gmDtDgm').innerHTML = d.join('');
        const se = $('#gmDtSonuc'); se.textContent = sonuc || ''; se.className = 'gm-sonuc' + (ok ? ' ok' : '');
    }
    function dtAc(g) { if (typeof g === 'string') g = V.gorevler.find(x => x.id === g || x.no === g); if (!g) { mesaj(false, 'Görev bulunamadı ya da görme yetkiniz yok.'); return; } DT = g; formHazirla(g); dtCiz(); if (!dtM.classList.contains('show')) ac(dtM); }
    async function dtYenile(m, ok, yalnizMesaj) {
        if (yalnizMesaj) { const se = $('#gmDtSonuc'); se.textContent = m; se.className = 'gm-sonuc' + (ok ? ' ok' : ''); return; }
        if (ok) mesaj(true, m); await yukle(true); const yeni = V.gorevler.find(x => x.id === DT.id); if (!yeni) { kapat(dtM); return; } DT = yeni; if (ok) formHazirla(yeni); dtCiz(m, ok);
    }
    async function dtIslem(is, b) {
        const g = DT; if (is === 'git') { git(g); return; }
        if (is === 'duzeltme') { kapat(dtM); yeniAc({ tur: 'Düzeltme', sirket: g.sirket, modul: anaModul(g), url: g.url, baslik: `Düzeltme · ${g.no} · ${kisalt(g.baslik, 120)}`, atanan: g.atanan, aciklama: `İlgili Görev ${g.no}` }); return; }
        const not = $('#gmDtNot') ? $('#gmDtNot').value.trim() : '', govde = { Id: g.id, Islem: is, Not: not };
        if (is === 'ata') govde.Atanan = ($('#gmDtAta') || {}).value || ''; if (is === 'bekle') govde.Neden = ($('#gmDtNeden') || {}).value || ''; if (is === 'termin') govde.Termin = ($('#gmDtTermin') || {}).value || '';
        if (is === 'form') Object.assign(govde, formTopla());
        if (is === 'sun' && b && b.dataset.sonuc) { govde.Sonuc = b.dataset.sonuc; const fk = $('#gmDtFark'); if (fk && (govde.Sonuc === 'Fark Var' || govde.Sonuc === 'Mutabık Değil')) govde.Fark = sayiCoz(fk.value); }
        // görev bilgileri değiştiyse onaya sunmadan önce kaydedilir (zorunlu alan denetimi kayıtlı bilgiye bakar)
        if (is === 'sun' && FM && sabitBul(g) && g.yetki.form && formDegisti(g)) { const k = await post(Object.assign({ Id: g.id, Islem: 'form' }, formTopla())); if (!k.success) { dtYenile(k.message, false, true); return; } }
        $$('#gmDtDgm button, #gmDtGovde button').forEach(x => { x.disabled = true; });
        const d = await post(govde);
        if (!d.success) { $$('#gmDtDgm button, #gmDtGovde button').forEach(x => { x.disabled = false; }); dtYenile(d.message, false, true); return; }
        dtYenile(d.message, true);
    }
    dtM.addEventListener('click', e => {
        if (!DT) return; if (belgeOlay(e, dtM, id => DT.belgeler.find(x => x.id === id), dtYenile, () => ($('#gmDtNot') ? $('#gmDtNot').value.trim() : ''))) return;
        const b = e.target.closest('[data-is]'); if (b) { dtIslem(b.dataset.is, b); return; }
        if (e.target.closest('.gm-dt-git')) { e.preventDefault(); git(DT); return; }
        if (e.target.closest('.gm-od-ekle')) { FM.o.push({ tarih: V.bugun, tutar: 0, banka: '', not: '' }); $('#gmDtForm').innerHTML = formBolum(DT); return; }
        const sil = e.target.closest('.gm-od-sil'); if (sil) { FM.o.splice(+sil.closest('tr').dataset.i, 1); $('#gmDtForm').innerHTML = formBolum(DT); return; }
        const kg = e.target.closest('[data-kg]'); if (kg) dtAc(kg.dataset.kg);
    });
    dtM.addEventListener('change', e => {
        const t = e.target; if (!FM || !DT) return;
        if (t.dataset.f) { const s = sabitBul(DT), a = ((s && TIP_ALAN[s.tip]) || []).find(x => x.k === t.dataset.f); FM.f[a.k] = a.tip === 'tutar' || a.tip === 'sayi' ? (sayiCoz(t.value) == null ? '' : String(sayiCoz(t.value))) : t.value.trim(); $('#gmDtForm').innerHTML = formBolum(DT); }
        else if (t.dataset.o) { const o = FM.o[+t.closest('tr').dataset.i]; o[t.dataset.o] = t.dataset.o === 'tutar' ? (sayiCoz(t.value) || 0) : t.value.trim(); $('#gmDtForm').innerHTML = formBolum(DT); }
    });

    // ---------------- yeni talep ----------------
    const ynM = $('#gmYeni'); let terminElle = false;
    const secenekler = (l, secili, bos) => (bos != null ? `<option value="">${bos}</option>` : '') + l.map(v => `<option${v === secili ? ' selected' : ''}>${esc(v)}</option>`).join('');
    const terminOner = () => { if (terminElle) return; $('#gmYTermin').value = gunEkle(V.bugun, V.terminGun[$('#gmYOncelik').value] ?? 3); };
    // talep türüne göre form: bildirimde onaylayan sorulmaz; departman onayı ve mutabakat talebinde atananın seçeceği sonuçlar gösterilir
    function yeniTur() {
        const t = $('#gmYTur').value, son = t === 'Departman Onayı' ? ['Onaylandı', 'Reddedildi'] : t === 'Mutabakat Talebi' ? ['Mutabık', 'Mutabık Değil', 'Fark Var'] : [];
        $('#gmYOnayciKap').hidden = t === 'Bildirim'; $('#gmYSonuclar').innerHTML = son.length ? son.map(x => chip(x, sonucRenk(x))).join(' ') : chip(t === 'Bildirim' ? 'Okundu' : 'Onaya Sun · Onayla · Revize', '');
        $('#gmYBaslik').placeholder = t === 'Mutabakat Talebi' ? 'Hangi Hesap / Cari, Hangi Dönem?' : t === 'Departman Onayı' ? 'Neyin Onayı İsteniyor?' : t === 'Rapor Hazırlama' ? 'Hangi Rapor, Hangi Dönem?' : t === 'Bildirim' ? 'Ne Bildiriliyor?' : 'Ne İsteniyor?';
    }
    function yeniAc(on) {
        if (!V) return; on = on || {}; terminElle = !!on.termin;
        $('#gmYTur').innerHTML = secenekler(V.elleTurler || V.turler, on.tur || 'Düzeltme'); $('#gmYOncelik').innerHTML = secenekler(V.oncelikler, on.oncelik || 'Normal');
        $('#gmYSirket').innerHTML = secenekler(V.sirketler, on.sirket || '', 'Şirket Seçilmedi'); $('#gmYModuller').innerHTML = V.moduller.map(m => `<option value="${esc(m.ad)}"></option>`).join('');
        $('#gmYModul').value = on.modul || ''; $('#gmYUrl').value = on.url || ''; $('#gmYBaslik').value = on.baslik || ''; $('#gmYAciklama').value = on.aciklama || ''; $('#gmYAtanan').innerHTML = atananSecenek(on.atanan || ''); $('#gmYOnayci').innerHTML = atananSecenek('', 'Talebi Oluşturan Onaylar');
        $('#gmYTermin').min = V.bugun; if (on.termin) $('#gmYTermin').value = on.termin; else terminOner(); $('#gmYSonuc').textContent = ''; yeniTur();
        { const fd = $('#gmYDosya'); if (fd) { fd.value = ''; fd.accept = (V.belgeUzantilari || []).join(','); yeniDosya(); } }
        ac(ynM); setTimeout(() => $('#gmYBaslik').focus(), 350);
    }
    $('#gmYTur').addEventListener('change', yeniTur);
    $('#gmYOncelik').addEventListener('change', terminOner);
    $('#gmYTermin').addEventListener('change', () => { terminElle = true; });
    $('#gmYModul').addEventListener('change', () => { const m = V.moduller.find(x => x.ad === $('#gmYModul').value.trim()); if (m) $('#gmYUrl').value = m.url; });
    $('#gmYeniAc').addEventListener('click', () => yeniAc());
    // 8 Ara 2026 (kullanıcı: "Yeni Talep açarken excel pdf gibi dosyaları yüklemeye izin versin"): seçilen dosyalar talep kaydedilince göreve belge olarak yüklenir
    // (/GorevMerkezi/BelgeYukle; tür ve 20 MB sınırı sunucuda da denetlenir). Tür / boyut uygun değilse talep açılmadan önce uyarılır.
    const yeniDosyalar = () => Array.from(($('#gmYDosya') || {}).files || []);
    const yeniDosyaHata = () => { const uz = V.belgeUzantilari || [], l = yeniDosyalar(); if (l.length > 10) return 'En fazla 10 dosya eklenebilir.'; const t = l.find(f => !uz.includes((/\.[^.]+$/.exec(f.name) || [''])[0].toLowerCase())); if (t) return `${t.name}: bu dosya türü yüklenemez (Excel, PDF, Word, CSV, görsel, metin, e-posta, zip).`; const b = l.find(f => f.size > 20 * 1024 * 1024); return b ? `${b.name}: dosya 20 MB sınırını aşıyor.` : l.some(f => !f.size) ? 'Boş dosya yüklenemez.' : ''; };
    function yeniDosya() { const l = yeniDosyalar(), e = $('#gmYDosyaAd'); if (!e) return; const h = yeniDosyaHata(); e.className = 'gm-ydosya' + (h ? ' gm-kirmizi' : ''); e.textContent = h || (l.length ? `${l.length} Dosya · ${boyut(l.reduce((t, f) => t + f.size, 0))} · ${l.map(f => f.name).join(' · ')}` : 'Excel · PDF · Word · CSV · Görsel · Metin · E-Posta · Zip · En Çok 20 MB'); }
    if ($('#gmYDosya')) $('#gmYDosya').addEventListener('change', yeniDosya);
    $('#gmYKaydet').addEventListener('click', async () => {
        const b = $('#gmYKaydet'), dosyalar = yeniDosyalar(), dh = yeniDosyaHata(); if (dh) { $('#gmYSonuc').textContent = dh; return; } b.disabled = true;
        const d = await post({ Islem: 'olustur', Tur: $('#gmYTur').value, Oncelik: $('#gmYOncelik').value, Termin: $('#gmYTermin').value, Sirket: $('#gmYSirket').value, Modul: $('#gmYModul').value.trim(), Url: $('#gmYUrl').value.trim(), Baslik: $('#gmYBaslik').value.trim(), Aciklama: $('#gmYAciklama').value.trim(), Atanan: $('#gmYAtanan').value, Onayci: $('#gmYOnayciKap').hidden ? '' : $('#gmYOnayci').value });
        if (!d.success) { b.disabled = false; $('#gmYSonuc').textContent = d.message; return; }
        let m = d.message, ok = true;
        if (dosyalar.length) {   // talep açıldı: dosyalar yeni göreve yüklenir (görev kimliği talep numarasından: GRV-yyyy-0012 → GM-12)
            const no = /^GRV-\d{4}-(\d+)/.exec(d.message || ''), y = no ? await belgeYukle('GM-' + Number(no[1]), 'Diğer Destekleyici Belge', dosyalar, $('#gmYSonuc')) : { success: false, message: 'Görev numarası okunamadı.' };
            ok = y.success; m += ok ? ` · ${dosyalar.length} Dosya Yüklendi` : ` · Dosya Yüklenemedi: ${y.message} (Görevi Açıp Belgeler Bölümünden Yeniden Yükleyin)`;
        }
        b.disabled = false; kapat(ynM); mesaj(ok, m); await yukle(true); if (LISTE.includes(sekme) || sekme === 'takvim') { if (sekme !== 'takvim') sekmeAc('acan'); } else ciz();
    });

    // ---------------- genel pencere (ek sekmeler kullanır) ----------------
    const pnM = $('#gmPencere'); let PN = null;
    // o: { baslik, govde, dgm, genislik, tikla(e), degisti(e), giris(e) }
    function pencere(o) {
        PN = o; $('#gmPnBaslik').innerHTML = o.baslik; $('#gmPnGovde').innerHTML = o.govde; $('#gmPnDgm').innerHTML = o.dgm || ''; pencereSonuc('', true);
        $('.modal-dialog', pnM).style.maxWidth = o.genislik ? `min(${o.genislik}px, 96vw)` : ''; if (!pnM.classList.contains('show')) ac(pnM);
    }
    const pencereSonuc = (m, ok) => { const e = $('#gmPnSonuc'); e.textContent = m || ''; e.className = 'gm-sonuc' + (ok ? ' ok' : ''); };
    pnM.addEventListener('click', e => { if (PN && PN.tikla) PN.tikla(e); });
    pnM.addEventListener('change', e => { if (PN && PN.degisti) PN.degisti(e); });
    pnM.addEventListener('input', e => { if (PN && PN.giris) PN.giris(e); });
    pnM.addEventListener('hidden.bs.modal', () => { PN = null; });

    // ---------------- hatırlatma zili ----------------
    function zilCiz() {
        const l = (V.ek && V.ek.hatirlatmalar) || [], say = $('#gmZilSay'); say.textContent = l.length || ''; $('#gmZil').classList.toggle('dolu', l.length > 0);
        $('#gmZilListe').innerHTML = `<div class="gm-zil-bas"><b>Hatırlatmalar</b><span>${l.length} Kayıt</span></div>` + (l.length ? l.map((h, i) => `<a href="#" data-i="${i}"><span>${chip(h.tur, h.renk)}</span><em>${metin(h.metin)}</em>${h.tarih ? `<small>${tarih(h.tarih)}</small>` : ''}</a>`).join('') : '<div class="mzi-bos">Hatırlatma Yok</div>');
    }
    const hatirlatmaAc = h => { if (!h) return; if (h.id.startsWith('TP-')) { if (GM.toplantiAc) GM.toplantiAc(+h.id.slice(3)); } else dtAc(h.id); };
    $('#gmZil').addEventListener('click', e => { e.stopPropagation(); const l = $('#gmZilListe'); l.hidden = !l.hidden; });
    $('#gmZilListe').addEventListener('click', e => { const a = e.target.closest('a[data-i]'); if (!a) return; e.preventDefault(); $('#gmZilListe').hidden = true; hatirlatmaAc(V.ek.hatirlatmalar[+a.dataset.i]); });
    document.addEventListener('click', e => { if (!e.target.closest('#gmZilListe')) $('#gmZilListe').hidden = true; });

    // ---------------- sekmeler · olaylar ----------------
    function sekmeAc(p) {
        if (!SEKME_AD[p]) p = 'bende'; sekme = p; const liste = LISTE.includes(p), takvim = p === 'takvim';
        $$('#gmSekmeler .mzi-sekme').forEach(b => b.classList.toggle('aktif', b.dataset.p === p)); const ak = $('#gmSekmeler .mzi-sekme.aktif'); if (ak && ak.scrollIntoView) ak.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        const bs = $('#gmBaslik'); if (bs) bs.innerHTML = ak ? ak.innerHTML : '';   /* açık sekmenin adı raporun üstünde yazar */
        $('#gmListe').hidden = !liste && !takvim; $('#gmTabloKap').hidden = takvim; $('#gmTakvim').hidden = !takvim; if (!liste) { SEC.clear(); $('#gmToplu').hidden = true; }
        $$('.gm-panel').forEach(x => { x.hidden = '#' + x.id !== PANEL_KAP[p]; });
        const u = new URL(location.href); u.searchParams.set('sekme', p); history.replaceState(null, '', u);
        if (sz) sz.yaz(); if (V) ciz();
    }
    $('#gmSekmeler').addEventListener('click', e => { const b = e.target.closest('.mzi-sekme'); if (b) { if (OZEL && !LISTE.includes(b.dataset.p)) OZEL = null; sekmeAc(b.dataset.p); } });
    $('#gmDurumlar').addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.id === 'gmTemizle') { suzTemizle(); ciz(); return; } if (b.id === 'gmOzelKaldir') { OZEL = null; ciz(); return; }
        if (DS.has(b.dataset.d)) DS.delete(b.dataset.d); else DS.add(b.dataset.d); ciz();
    });
    $('#gmTablo').addEventListener('click', e => {
        const s = e.target.closest('thead .sira'); if (s) { if (SIRA.k === s.dataset.s) { if (SIRA.yon > 0) SIRA.yon = -1; else SIRA.k = ''; } else { SIRA.k = s.dataset.s; SIRA.yon = 1; } ciz(); return; }
        const tr = e.target.closest('tr[data-id]'); if (!tr) return; const g = V.gorevler.find(x => x.id === tr.dataset.id); if (!g) return;
        if (e.target.closest('.gm-git')) { e.preventDefault(); git(g); }
        else if (e.target.closest('.gm-al')) { post({ Id: g.id, Islem: 'al' }).then(d => { mesaj(d.success, d.message); if (d.success) yukle(true); }); }
        else if (e.target.closest('.gm-ac')) { if (g.toplantiId && g.tur === 'Toplantı' && GM.toplantiAc) GM.toplantiAc(g.toplantiId); else dtAc(g); }
    });
    $('#gmTablo').addEventListener('change', e => {
        const t = e.target; if (t.id === 'gmTum') { GORUNEN.filter(g => g.merkez).forEach(g => { if (t.checked) SEC.add(g.id); else SEC.delete(g.id); }); ciz(); return; }
        if (t.classList.contains('gm-sec')) { const id = t.closest('tr').dataset.id; if (t.checked) SEC.add(id); else SEC.delete(id); const tum = $('#gmTum'), sl = GORUNEN.filter(g => g.merkez); tum.checked = sl.length > 0 && sl.every(g => SEC.has(g.id)); tum.indeterminate = !tum.checked && sl.some(g => SEC.has(g.id)); topluCiz(); }
    });
    // toplu işlem: seçili görevlerde sırayla uygulanır; yetkisi olmayanlar atlanır
    $('#gmToplu').addEventListener('click', async e => {
        const b = e.target.closest('button'); if (!b) return; const is = b.dataset.t; if (is === 'kaldir') { SEC.clear(); ciz(); return; }
        const l = V.gorevler.filter(g => SEC.has(g.id) && (is === 'al' ? g.yetki.al : is === 'onayla' ? g.yetki.onayla : g.yetki.not)); if (!l.length) return;
        let not = ''; if (is === 'not') { not = prompt(`${l.length} göreve eklenecek not`, ''); if (not === null || !not.trim()) return; } else if (!confirm(`${l.length} görev ${is === 'al' ? 'işleme alınsın' : 'onaylansın'} mı?`)) return;
        $$('#gmToplu button').forEach(x => { x.disabled = true; }); let ok = 0, hata = '';
        for (const g of l) { const d = await post({ Id: g.id, Islem: is, Not: not }); if (d.success) ok++; else hata = d.message; }
        mesaj(!hata, `${ok} / ${l.length} görevde işlem yapıldı.${hata ? ' ' + hata : ''}`); SEC.clear(); yukle(true);
    });
    const disari = pdf => { if (!window.TabloExcel) { mesaj(false, 'Excel bileşeni yüklenemedi.'); return; } TabloExcel[pdf ? 'pdf' : 'indir']('Gorev_Merkezi', [{ tablo: '#gmTablo', ad: 'Görevler', baslik: 'Görev, Bildirim ve Talep Yönetim Merkezi', altBaslik: `${SEKME_AD[sekme]} · ${V.kullanici}${OZEL ? ' · ' + OZEL.ad : ''}` }]); };
    $('#gmExcel').addEventListener('click', () => disari(false)); $('#gmPdf').addEventListener('click', () => disari(true));
    $('#gmTpYeni').addEventListener('click', () => { if (GM.toplantiAc) GM.toplantiAc(0); });

    // ---------------- veri ----------------
    async function yukle(sessiz) {
        let d; try { d = await fetch('/GorevMerkezi/Veri', { headers: { 'X-Requested-With': 'XMLHttpRequest' } }).then(r => r.json()); } catch (e) { if (!sessiz) mesaj(false, 'Görevler okunamadı.'); return; }
        if (!d || !d.success) { if (!sessiz) mesaj(false, 'Görevler okunamadı.'); return; }
        d.ek = d.ek || { sabitler: [], tanimlar: [], sablonlar: [], toplantilar: [], agirliklar: {}, tatiller: [], hatirlatmalar: [], bagliPersonel: [] };
        V = d; $('#gmKim').textContent = `${d.kullanici}${d.birim ? ' · ' + d.birim : ''}${d.yonetici ? ' · Yönetici' : ''}`; [...SEC].forEach(id => { if (!d.gorevler.some(g => g.id === id)) SEC.delete(id); });
        zilCiz(); if (sz) sz.yaz(); ciz();
        try { if (window.top && window.top.gorevRozetYenile) window.top.gorevRozetYenile(); } catch (e) { /* kabuk dışı */ }
    }

    window.GM = {
        $, $$, esc, metin, tarih, zaman, kucuk, kisalt, chip, kutu, mesaj, post, ekPost, sure, oran, yuzde, para, tl, sayiCoz, boyut, AYLAR, ayAd, donemAd, gunEkle, gunFark, DURUMLAR, ONCELIK, OLCUT, durumAd, durumRenk, oncelikRenk, sonucRenk, puanRenk, puanYaz,
        get V() { return V; }, get sekme() { return sekme; }, sekmeler: {}, olc, agirlikBul, pozisyon, zorunlu, belgeTam, sabitBul, sorumlu, anaModul, belgeSay, yukle, ciz, sekmeAc, listeAc, dtAc, git, portalAc, yeniAc, ac, kapat,
        pencere, pencereSonuc, pencereKapat: () => kapat(pnM), belgeBolum, belgeOlay, atananSecenek, kisiSecenek, secenekler, TIP_ALAN, BEYAN_DURUM, ODEME_DURUM
    };
    // açılış: ek dosya (gorev-merkezi-ek.js) sekmelerini kaydettikten sonra — sayfa ayrıştırılırken DOMContentLoaded beklenir
    const basla = async () => {
        const q = new URLSearchParams(location.search); await yukle(); if (!V) return;
        sekmeAc(q.get('sekme') || kok.dataset.sekme || 'bende');   /* 8 Ara 2026: açılış sekmesi herkes için Bana Atananlar (eskiden yöneticide Yönetim Özeti) */
        const gid = q.get('gorev'), tid = q.get('toplanti');
        if (gid) { const g = V.gorevler.find(x => x.id === gid || x.no === gid); if (g) dtAc(g); else mesaj(false, 'Görev bulunamadı ya da görme yetkiniz yok.'); }
        else if (tid && GM.toplantiAc) GM.toplantiAc(+tid);
        else if (q.get('yeni')) yeniAc({ modul: q.get('modul') || '', url: q.get('url') || '', sirket: q.get('sirket') || '', baslik: q.get('baslik') || '', tur: q.get('tur') || '' });
        if (gid || tid || q.get('yeni')) { const u = new URL(location.href);['gorev', 'toplanti', 'yeni', 'modul', 'url', 'sirket', 'baslik', 'tur'].forEach(k => u.searchParams.delete(k)); history.replaceState(null, '', u); }
        // dinamik takip: pencere açık değilken dakikada bir tazelenir
        setInterval(() => { if (!document.hidden && !$('.modal.show')) yukle(true); }, 60000);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', basla); else setTimeout(basla, 50);
})();
