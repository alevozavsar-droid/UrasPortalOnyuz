/* ============================================================
   ORTAK "TEMİZLE" — 8 Ara 2026 (kullanıcı: "tüm raporlarda temizle olsun, kolaylıkla filtreler temizlenebilsin").
   Her rapor sayfasına yüklenir (_Layout + _UretimLayout). Sekme çubuğunun sağındaki "Temizle" düğmesi (#kmTemizle, _Layout)
   açık sekmenin penceresinde RaporTemizle.calistir() çağırır. Sıra:
     1. Sayfa window.raporTemizle tanımlamışsa yalnız o çalışır (özel durumlar için kanca).
     2. Sayfanın kendi "Temizle" düğmeleri (ortak süzgeç çubuğu .sz-temizle dahil) tıklanır.
     3. Kalan süzgeç kutuları (metin · tarih · sayı · seçim · onay kutusu) İLK GÖRÜLDÜKLERİ değere döner; input / keyup / change olayları tetiklenir.
     4. Sunucuya gönderilen süzgeç formu varsa adres süzgeç parametreleri olmadan yeniden açılır.
   DOKUNULMAZ: pencereler (.modal · dialog), veri giriş formları (içinde Kaydet · Gönder · Ekle … düğmesi, textarea ya da dosya kutusu olan kap),
   tablo gövdesindeki kutular, data-temizle="yok" taşıyan kap.
   ============================================================ */
(function () {
    'use strict';
    if (window.RaporTemizle) return;
    var ILK = new WeakMap(), GIRIS = new WeakMap();
    var KUTU = 'input, select';
    var ATLA = { hidden: 1, file: 1, button: 1, submit: 1, reset: 1, image: 1, password: 1, range: 1, color: 1 };
    var KAYIT = /(^|[\s·])(kaydet|kaydı|gönder|oluştur|onayla|talebi aç|güncelle|ekle|giriş yap)([\s·]|$)/;
    var TEMIZ = /^(filtreleri |filtreyi |süzgeçleri |süzgeci )?temizle$/;

    function kok() { return document.getElementById('sekmeAna') || document.querySelector('main') || document.body; }
    function metin(el) { return ((el.value && el.tagName === 'INPUT' ? el.value : el.textContent) || '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('tr'); }
    function gorunur(el) { return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length); }

    /** Kutu bir veri giriş alanında mı (temizlenmez)? */
    function girisMi(el) {
        if (el.closest('.modal, .offcanvas, [role="dialog"], [data-temizle="yok"], #sekmeCubuguKap')) return true;
        var k = el.closest('form, fieldset, .na-kart, .card, .mzi-kart');
        if (!k) return false;
        if (GIRIS.has(k)) return GIRIS.get(k);
        var g = !!k.querySelector('textarea, input[type="file"], input[type="password"]');
        if (!g) {
            var d = k.querySelectorAll('button, input[type="submit"], a.btn');
            for (var i = 0; i < d.length && !g; i++) if (!d[i].closest('tbody') && KAYIT.test(metin(d[i]))) g = true;
        }
        GIRIS.set(k, g); return g;
    }
    /* Süzgeç kabı: sütun süzgeç satırı, ortak süzgeç çubuğu, sunucuya GET ile giden form, başlığında "Filtreler / Süzgeçler" yazan kart. */
    var SUZ_KAP = 'tr.filter-row, .filter-row, .filter-bar, .sz-cubuk, form#raporForm, form#filterForm, .action-toolbar, [data-temizle="suzgec"]';
    var KAPF = new WeakMap();
    function suzgecKabinda(el) {
        if (el.closest(SUZ_KAP)) return true;
        var f = el.closest('form'); if (f && (f.getAttribute('method') || 'get').toLowerCase() !== 'post') return true;
        var k = el.closest('.na-kart, .card'); if (!k) return false;
        if (KAPF.has(k)) return KAPF.get(k);
        var b = k.querySelector('.na-kart-b, .card-header'), v = !!b && /filtre|süzgeç/.test(metin(b)); KAPF.set(k, v); return v;
    }
    /* Kap belli değilse kutunun kendisi süzgece benziyor mu: arama kutusu, tarih, "Tümü" ile başlayan seçim, süzgeç adlandırması (fXxx · xxxF · xxxAra). */
    var AD_SUZ = /^f[A-Z]|[a-z0-9]F$|Ara(ma)?$|^ara|[Ss]earch|[Ff]ilt|[Ss]uz/;
    var AD_SEC = /yil|year|month|donem|period|sirket|firma|company|durum|grup|depo|whs|banka|kisi|temsilci|kategori|marka|musteri|departman|plaka/i;
    var YAZI_ARA = /(^|[\s,·:])ara(\b|ma|yın)|search|filtre|süz/;
    function suzgecGibi(el) {
        var ad = el.id || el.name || '';
        if (/filter|filtre|suzgec/i.test(el.className || '')) return true;
        if (el.tagName === 'SELECT') {
            var o = el.options[0];
            if (o && !el.multiple && (o.value === '' || /^(tüm|hepsi|seç|—|-)/.test((o.textContent || '').trim().toLocaleLowerCase('tr')))) return true;
            return AD_SUZ.test(ad) || AD_SEC.test(ad);
        }
        var t = (el.type || 'text').toLowerCase();
        if (t === 'search' || t === 'date' || t === 'month' || t === 'week' || t === 'datetime-local') return true;
        return AD_SUZ.test(ad) || YAZI_ARA.test(((el.placeholder || '') + ' ' + (el.title || '')).toLocaleLowerCase('tr'));
    }
    function suzgecMi(el) {
        var t = (el.type || '').toLowerCase();
        if (el.tagName === 'INPUT' && (ATLA[t] || t === 'checkbox' || t === 'radio')) return false;   /* onay kutuları ayar da olabilir: dokunulmaz */
        if (el.disabled || el.readOnly) return false;
        if (el.closest('tbody')) return false;
        if (el.closest('.modal, .offcanvas, [role="dialog"], [data-temizle="yok"], #sekmeCubuguKap')) return false;
        if (suzgecKabinda(el)) return true;   /* süzgeç kabı açıkça belli: içinde "Ekle" düğmesi olsa da süzgeçtir */
        if (girisMi(el)) return false;
        return suzgecGibi(el);
    }
    function durum(el) {
        if (el.tagName === 'SELECT') { var s = []; for (var i = 0; i < el.options.length; i++) if (el.options[i].selected) s.push(el.options[i].value); return { s: s }; }
        if (el.type === 'checkbox' || el.type === 'radio') return { c: el.checked };
        return { v: el.value };
    }
    function ayni(a, b) { return a.v === b.v && a.c === b.c && (a.s || []).join('\u0001') === (b.s || []).join('\u0001'); }

    /** Görülmemiş kutuların o anki değeri "ilk değer" olarak saklanır (sayfa süzgeçleri sonradan kurabilir). */
    function tara(yenile) { var l = kok().querySelectorAll(KUTU); for (var i = 0; i < l.length; i++) if (!ILK.has(l[i]) || (yenile === true && !DOKUN.has(l[i]))) ILK.set(l[i], durum(l[i])); }
    /* Kullanıcının bir kutuya İLK dokunuşundaki değer kesin ilk değerdir (sayfa açılış değerini sonradan yazmış olabilir). */
    var DOKUN = new WeakSet();
    function dokun(e) { var el = e.target; if (el && el.matches && el.matches(KUTU) && !DOKUN.has(el)) { DOKUN.add(el); ILK.set(el, durum(el)); } }
    var zaman = null;
    function taraSonra() { if (zaman) return; zaman = setTimeout(function () { zaman = null; tara(); }, 350); }

    function olay(el, ad) { try { el.dispatchEvent(new Event(ad, { bubbles: true })); } catch (e) { /* eski tarayıcı */ } }
    function geriAl(el) {
        var ilk = ILK.get(el), simdi = durum(el); if (!ilk || ayni(ilk, simdi)) return false;
        if (el.tagName === 'SELECT') {
            for (var i = 0; i < el.options.length; i++) el.options[i].selected = ilk.s.indexOf(el.options[i].value) >= 0;
            if (!el.multiple && !ilk.s.length && el.options.length) el.selectedIndex = 0;
            var jq = window.jQuery;
            if (jq && jq.fn && jq.fn.selectpicker && (el.classList.contains('selectpicker') || el.classList.contains('filter-select-bs') || (el.parentElement && el.parentElement.classList.contains('bootstrap-select')))) { try { jq(el).selectpicker('refresh'); } catch (e) { /* kurulmamış */ } }
            olay(el, 'input'); olay(el, 'change');
        } else if (el.type === 'checkbox' || el.type === 'radio') { el.checked = ilk.c; olay(el, 'input'); olay(el, 'change'); }
        else { el.value = ilk.v; olay(el, 'input'); olay(el, 'keyup'); olay(el, 'change'); }
        return true;
    }
    function suzgecler() { tara(); return Array.prototype.filter.call(kok().querySelectorAll(KUTU), suzgecMi); }
    /** Sayfanın kendi "Temizle" düğmeleri (veri giriş formunun Temizle'si değil). */
    function kendiDugmeler() {
        return Array.prototype.filter.call(kok().querySelectorAll('button, a, [role="button"], input[type="button"]'), function (b) {
            if (b.type === 'reset' || b.type === 'submit' || b.id === 'kmTemizle') return false;
            if (b.closest('.modal, .offcanvas, [role="dialog"], [data-temizle="yok"]')) return false;
            if (b.classList.contains('sz-temizle') || b.getAttribute('data-temizle') === 'suzgec') return true;
            var m = TEMIZ.exec(metin(b)); if (!m) return /filtre.*temizle/i.test(b.id || '');
            /* yalın "Temizle": yalnız süzgeç düğmesi olduğu belliyse (açıklaması süzgeç diyor ya da "Filtreler" kart başlığında) — başka Temizle'ler kayıt silebilir */
            return !!m[1] || /filtre|süzgeç/.test((b.title || '').toLocaleLowerCase('tr')) || (!!b.closest('.na-kart-b') && /filtre|süzgeç/.test(metin(b.closest('.na-kart-b'))));
        });
    }
    /** Sunucuya gönderilen süzgeç formu: adresteki süzgeç parametreleri atılır (POST formunda sayfa yalın adresle açılır). */
    function adresTemiz() {
        var f = kok().querySelectorAll('form'), u = new URL(location.href), degisti = false, post = false;
        for (var i = 0; i < f.length; i++) {
            var fr = f[i]; if (fr.closest('.modal, [role="dialog"], [data-temizle="yok"]')) continue;
            var k = Array.prototype.filter.call(fr.querySelectorAll(KUTU), suzgecMi); if (!k.length) continue;
            if ((fr.getAttribute('method') || 'get').toLowerCase() === 'post') { post = true; continue; }
            k.forEach(function (el) { if (el.name && u.searchParams.has(el.name) && el.name !== 'db' && el.name !== '_sekme') { u.searchParams.delete(el.name); degisti = true; } });
        }
        return degisti || post ? u : null;
    }

    function varMi() { return !!(typeof window.raporTemizle === 'function' || kendiDugmeler().length || suzgecler().length); }
    /** @returns {{temizlenen:number, yenilenecek:boolean, var:boolean}} */
    function calistir() {
        var r = { temizlenen: 0, yenilenecek: false, var: false };
        if (typeof window.raporTemizle === 'function') { r.var = true; if (window.raporTemizle() !== false) { r.temizlenen = 1; return r; } }
        var d = kendiDugmeler(), k = suzgecler(); r.var = !!(d.length || k.length);
        d.forEach(function (b) { if (gorunur(b)) { try { b.click(); r.temizlenen++; } catch (e) { /* düğmenin kendi hatası */ } } });
        /* sayfanın kendi Temizle'si varsa yalnız süzgeç kabı belli olan görünür kutular ve sütun süzgeç satırı tamamlanır (ada bakarak tahmin yok) */
        k = suzgecler(); if (d.length) k = k.filter(function (el) { return !!el.closest('tr.filter-row') || (gorunur(el) && suzgecKabinda(el)); });
        k.forEach(function (el) { try { if (geriAl(el)) r.temizlenen++; } catch (e) { /* tek kutu */ } });
        ['clearReportFilters', 'filterTableAndRender', 'filterTable'].some(function (ad) { if (typeof window[ad] === 'function' && k.length) { try { window[ad](); } catch (e) { /* sayfa kancası */ } return true; } return false; });
        var u = adresTemiz(); if (u) { r.yenilenecek = true; r.temizlenen++; setTimeout(function () { location.href = u.pathname + u.search; }, 60); }
        return r;
    }
    window.RaporTemizle = { calistir: calistir, varMi: varMi, tara: tara, suzgecler: suzgecler, kendiDugmeler: kendiDugmeler };

    /* Kabuk düğmesi (#kmTemizle, sekme çubuğunun sağında): açık sekme bu sayfaysa burada, başka sekmeyse onun çerçevesinde çalışır. */
    function kabukBagla() {
        var b = document.getElementById('kmTemizle'); if (!b) return;
        b.addEventListener('click', function () {
            var w = window, cr = document.querySelectorAll('#sekmeCerceveler iframe.sekme-cerceve');
            for (var i = 0; i < cr.length; i++) if (cr[i].style.display === 'block') { try { w = cr[i].contentWindow; } catch (e) { w = null; } break; }
            var r = null; try { r = w && w.RaporTemizle ? w.RaporTemizle.calistir() : null; } catch (e) { r = null; }
            var t = window.toastr; if (!t) return;
            if (!r || !r.var) t.info('Bu Ekranda Temizlenecek Süzgeç Yok'); else if (r.temizlenen) t.success('Süzgeçler Temizlendi'); else t.info('Seçili Süzgeç Yok');
        });
    }
    function basla() {
        kabukBagla();
        tara(); setTimeout(function () { tara(true); }, 800); setTimeout(function () { tara(true); }, 2500);   /* ilk 2,5 sn: sayfanın açılışta yazdığı değerler ilk değer sayılır */
        document.addEventListener('pointerdown', dokun, true); document.addEventListener('focusin', dokun, true);
        try { new MutationObserver(taraSonra).observe(kok(), { childList: true, subtree: true }); } catch (e) { /* gözlemci yok */ }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', basla); else basla();
})();
