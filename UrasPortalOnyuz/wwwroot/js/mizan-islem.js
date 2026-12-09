// ============================================================
// FİNANSAL MİZAN RAPORU · İŞLEMLER (7 Ara 2026) — /Rapor28 (Views/Rapor28/Index.cshtml). Sunucu: /MizanIslem (Controllers/MizanIslemController.cs, Data/MizanIslem.cs).
//   Muavin Detayı: arama · işlem tipi süzgeci · başlığa tıklayınca sıralama · alt toplam · Excel'e Aktar; Yev. No → Yevmiye Fişi penceresi.
//   Akıllı Kontrol: mükerrer · belirsiz · ters bakiye (KURAL TABANLI; bu kopyada yapay zeka bağlantısı yok).
//   Sekmeler: Ay Sonu Onayı (dönem takibi, onay, düzeltme isteği, geçmiş) · Mutabakat (müşteri · tedarikçi · departman; kayıt + e-posta bağlantısı, gerçek posta yok) · Bağlı Cariler.
// ============================================================
(function () {
    'use strict';
    const kok = document.getElementById('mzi'); if (!kok) return;
    const $ = (s, k) => (k || document).querySelector(s), $$ = (s, k) => Array.from((k || document).querySelectorAll(s));
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    const para = v => (Number(v) || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const tl = v => `${para(v)}&nbsp;₺`;
    const tarih = s => { if (!s) return '—'; const p = String(s).slice(0, 10).split('-'); return p.length === 3 ? `${p[2]}.${p[1]}.${p[0]}` : s; };
    const zaman = s => s ? `${tarih(s)} ${String(s).slice(11, 16)}` : '—';
    const kucuk = s => String(s ?? '').toLocaleLowerCase('tr-TR');
    const DB = kok.dataset.db || '', SIRKET = kok.dataset.sirket || '';
    const csrf = ($('input[name="__RequestVerificationToken"]') || {}).value || '';
    const sorgu = o => Object.keys(o).filter(k => o[k] !== '' && o[k] != null).map(k => `${k}=${encodeURIComponent(o[k])}`).join('&');
    const getJ = (u, o) => fetch(`/MizanIslem/${u}?${sorgu(Object.assign({ db: DB }, o || {}))}`).then(r => r.json());
    let V = null, donem = '';
    const post = (u, govde) => fetch(`/MizanIslem/${u}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'RequestVerificationToken': csrf }, body: JSON.stringify(Object.assign({ Db: DB, Donem: donem }, govde)) }).then(r => r.json()).catch(() => ({ success: false, message: 'Sunucuya ulaşılamadı.' }));
    const rx = t => `<span class="mzi-rx ${t === 'R' ? 'r' : t === 'X' ? 'x' : 'd'}">${esc(t || '—')}</span>`;
    const chip = (m, c, t) => `<span class="mzi-chip ${c || ''}"${t ? ` title="${esc(t)}"` : ''}>${esc(m)}</span>`;
    const yon = b => b > 0 ? 'Borç Bakiye' : b < 0 ? 'Alacak Bakiye' : 'Kapalı';
    const mesaj = (ok, m) => { const e = $('#mziMesaj'); e.className = ok ? 'ok' : 'hata'; e.textContent = m || ''; clearTimeout(mesaj.t); mesaj.t = setTimeout(() => { e.textContent = ''; }, 12000); };
    // iç içe pencere: sonradan açılan üstte kalır
    function ac(el) {
        const acik = $$('.modal.show').filter(m => m !== el).length; el.style.zIndex = 1055 + acik * 20;
        el.addEventListener('shown.bs.modal', () => { const b = $$('.modal-backdrop'); if (b.length) b[b.length - 1].style.zIndex = 1050 + acik * 20; }, { once: true });
        bootstrap.Modal.getOrCreateInstance(el).show();
    }
    document.addEventListener('hidden.bs.modal', () => { if ($('.modal.show')) document.body.classList.add('modal-open'); });
    const excel = (dosya, tablo, ad, baslik, pdf) => { if (!window.TabloExcel) { mesaj(false, 'Excel bileşeni yüklenemedi.'); return; } if (!$(tablo)) { mesaj(false, 'Önce raporu hazırlayın (Raporla).'); return; } TabloExcel[pdf ? 'pdf' : 'indir'](dosya, [{ tablo, ad, baslik, altBaslik: `${SIRKET}${V && tablo !== '#mizanTable' ? ' · ' + V.donemAd : ''}` }]); };

    // ---------------- MUAVİN ----------------
    // 8 Ara 2026 (kullanıcı: "Muavin Detayı önüne kutucuklar koy, seçtiklerimi toplasın, hem adet hem tutarsal olarak alta yaz"; "o yevmiyeyi oluşturan ilgili kişinin ismi soyismi yazsın"):
    //   satır başında seçim kutusu (MF.sec: satır sıra noları) — seçilenlerin adedi, borç / alacak toplamı ve net tutarı tablonun altında "Seçili" satırında; Oluşturan sütunu yevmiyeyi oluşturan kişidir.
    //   Mizan işlem tipi süzgeciyle açıldıysa (ör. R + Y) muavin de aynı işlem tipleriyle süzülü açılır (MZ_TIP); çipler tıklanarak değiştirilir.
    let M = null, MB = null, MM = null; const MF = { ara: '', tip: [], kaynak: [], msonuc: [], bulgu: false, kol: 'tarih', yon: 1, sec: new Set() };   // kaynak: kayıt kaynağı süzgeci ('Modul' · 'Manuel'), boş = hepsi
    const MZ_TIP = (() => { const l = $$('#filterForm input[name="aktarimTipi"]:checked').map(i => i.value === 'BOS' ? 'Boş' : i.value); return l.length === 4 ? [] : l; })();
    // 8 Ara 2026 (kullanıcı: "Muavin Detayı Borç Alacak ve net bakiye sütunu olmalı"): Net Bakiye = görünen satırların TARİH SIRASIYLA yürüyen bakiyesi (borç − alacak); son satır alttaki toplam net bakiyeye eşittir.
    //   (kullanıcı: "akıllı kontrole tıkladım, temizle veya geri gelemiyorum"): kontrol sonrası Tüm Satırlar / Yalnız Bulgular ikilisi ve Temizle (arama + süzgeç + kontrol sonucu kalkar, açılış hâline döner).
    const SAYI = ['borc', 'alacak', 'net', 'dvz'];
    const mvNet = v => Math.abs(v) < 0.005 ? '0,00&nbsp;₺' : `<span class="${v > 0 ? 'mzi-nb b' : 'mzi-nb a'}">${para(Math.abs(v))}&nbsp;₺ <i>${v > 0 ? 'B' : 'A'}</i></span>`;
    const mvKolonlar = () => {
        const k = [['sec', ''], ['tarih', 'Tarih'], ['yevNo', 'Yev. No']]; if (M.altHesap > 1) k.push(['hesapKodu', 'Hesap']);
        k.push(['tur', 'Tür'], ['kaynak', 'Kayıt Kaynağı']); if (MM && !MF.mkIc) k.push(['msebep', 'Manuel Sebebi'], ['mk', 'Manuel Kontrolü']); k.push(['ref', 'Ref'], ['aciklama', 'Açıklama'], ['cekNo', 'Çek No'], ['vade', 'Vade'], ['kimden', 'Kimden / Banka'], ['kullanici', 'Oluşturan'], ['islemTipi', 'İşlem Tipi'], ['iptal', 'Yev. İptal'], ['borc', 'Borç (₺)'], ['alacak', 'Alacak (₺)'], ['net', 'Net Bakiye (₺)']);
        if (M.dovizli) k.push(['dvz', 'Döviz Tutarı']); if (MB && !MF.bulguIc) k.push(['bulgu', 'Bulgu']); return k;   // bulguIc: tablo sığmıyorsa bulgu rozeti ayrı sütun yerine Açıklama hücresinin altında
    };
    const mvAnahtar = x => x.hesapKodu + '|' + x.yevNo;
    // 8 Ara 2026 — MANUEL KAYIT KONTROLÜ (kullanıcı: "manuel yevmiyeleri filtrelediğimde Akıllı Kontrol gibi manuelin sebebini, doğru mu atılmış yanlış mı, analiz eden bir kontrol koyalım"):
    //   Manuel Kayıt çipi seçilince "Manuel Kayıt Kontrolü" düğmesi çıkar → /MizanIslem/ManuelKontrol (kural tabanlı, Data/MizanIslem.cs ManuelAnaliz). MM: hesap|yevNo → { sebep, sonuc, gerekce, oneri, karsi, ilgili }.
    //   İki sütun eklenir: Manuel Sebebi · Manuel Kontrolü (Doğru / Yanlış / İncelenmeli + gerekçe + öneri + ilgili fiş); tablo sığmazsa ikisi Açıklama hücresinin altına iner (MF.mkIc). Sonuç çipleri süzgeçtir (MF.msonuc).
    const MK_SIRA = ['Yanlış', 'İncelenmeli', 'Doğru', ''], MK_RENK = { 'Yanlış': 'kirmizi', 'İncelenmeli': 'sari', 'Doğru': 'yesil' };
    const mkHtml = (x, sebepli) => {
        const m = MM && MM.get(mvAnahtar(x)); if (!m) return '';
        return chip(m.sonuc, MK_RENK[m.sonuc], m.karsi ? 'Karşı Hesap: ' + m.karsi : '') + `<small>${sebepli ? '<b>Sebep · ' + esc(m.sebep) + '</b> · ' : ''}${esc(m.gerekce)}${m.ilgili ? ` · <a href="#" class="mzi-link mzi-fis-ac" data-h="${esc(x.hesapKodu)}" data-y="${esc(m.ilgili)}" title="İlgili yevmiye fişini aç">Fiş ${esc(m.ilgili)}</a>` : ''}</small>${m.oneri ? `<small class="mzi-mk-on">Öneri · ${esc(m.oneri)}</small>` : ''}`;
    };
    const mvHucre = (x, k) => {
        switch (k) {
            case 'sec': return `<td class="serbest"><input type="checkbox" class="mzi-mv-sec" data-i="${x._i}" ${MF.sec.has(x._i) ? 'checked' : ''} title="Seçilenler altta toplanır"></td>`;
            case 'kullanici': return `<td>${esc(x.kullanici || '—')}</td>`;
            case 'tarih': return `<td>${tarih(x.tarih)}</td>`;
            case 'yevNo': return `<td class="serbest nw"><a href="#" class="mzi-link mzi-fis-ac" data-h="${esc(x.hesapKodu)}" data-y="${esc(x.yevNo)}" title="Yevmiye fişini aç">${esc(x.yevNo)}</a></td>`;
            case 'hesapKodu': return `<td class="sol">${esc(x.hesapKodu)}<small>${esc(x.hesapAdi)}</small></td>`;
            case 'tur': return `<td>${esc(x.tur)}</td>`;
            case 'kaynak': return `<td>${x.manuel ? chip('Manuel Yevmiye', 'sari', 'Modül izi taşımayan, elle girilmiş yevmiye kaydı') : esc(x.kaynak || '—')}</td>`;
            case 'ref': return `<td>${esc(x.ref || '—')}</td>`;
            case 'msebep': { const m = MM.get(mvAnahtar(x)); return `<td>${m ? esc(m.sebep) : '—'}</td>`; }
            case 'mk': return `<td class="sol wrap serbest mzi-mk">${mkHtml(x) || '—'}</td>`;
            case 'aciklama': { const b = MB && MF.bulguIc ? MB.get(mvAnahtar(x)) || [] : [], mk = MM && MF.mkIc ? mkHtml(x, true) : ''; return `<td class="sol wrap${mk ? ' serbest' : ''}">${esc(x.aciklama || '—')}${b.length ? `<small class="mzi-mv-bulgu">${b.map(f => chip(f.tur, f.tur === 'Mükerrer' ? 'kirmizi' : 'sari', f.kural)).join(' ')} ${esc(b.map(f => f.kural).join(' · '))}</small>` : ''}${mk ? `<div class="mzi-mk">${mk}</div>` : ''}</td>`; }
            case 'cekNo': return `<td>${esc(x.cekNo || '—')}</td>`;
            case 'vade': return `<td>${x.vade ? tarih(x.vade) : '—'}</td>`;
            case 'kimden': return `<td class="sol">${esc(x.kimden || '—')}</td>`;
            case 'islemTipi': return `<td class="serbest">${rx(x.islemTipi)}</td>`;
            case 'iptal': return `<td class="serbest">${x.iptal ? chip('İptal', 'kirmizi') : '—'}</td>`;
            case 'borc': return `<td class="para">${x.borc ? tl(x.borc) : '—'}</td>`;
            case 'alacak': return `<td class="para">${x.alacak ? tl(x.alacak) : '—'}</td>`;
            case 'net': return `<td class="para" title="Bu Satıra Kadar · Tarih Sırasıyla Yürüyen Bakiye · ${x.net > 0 ? 'Borç' : x.net < 0 ? 'Alacak' : 'Sıfır'} Bakiye">${mvNet(x.net)}</td>`;
            case 'dvz': return `<td class="para">${x.borcD || x.alacakD ? para(x.borcD || x.alacakD) + '&nbsp;' + esc(x.pb) : '—'}</td>`;

            default: { const b = MB.get(mvAnahtar(x)) || []; return `<td class="sol wrap serbest">${b.length ? b.map(f => chip(f.tur, f.tur === 'Mükerrer' ? 'kirmizi' : 'sari')).join(' ') + `<small>${esc(b.map(f => f.kural).join(' · '))}</small>` : '—'}</td>`; }
        }
    };
    const mvSuz = bulgusuz => {
        const kel = kucuk(MF.ara).split(/\s+/).filter(Boolean);
        const l = M.satirlar.filter(x => {
            if (MF.tip.length && !MF.tip.includes(x.islemTipi || 'Boş')) return false;
            if (MF.kaynak.length && !MF.kaynak.includes(x.manuel ? 'Manuel' : 'Modul')) return false;
            if (MM && MF.msonuc.length && !MF.msonuc.includes((MM.get(mvAnahtar(x)) || {}).sonuc)) return false;
            if (!bulgusuz && MF.bulgu && MB && !MB.has(mvAnahtar(x))) return false;
            if (!kel.length) return true;
            const m = kucuk([tarih(x.tarih), x.yevNo, x.hesapKodu, x.hesapAdi, x.tur, x.kaynak, x.ref, x.aciklama, x.cekNo, x.kimden, x.kullanici, x.islemTipi, para(x.borc), para(x.alacak), x.borc, x.alacak, x.pb, x.iptal ? 'iptal' : ''].join(' '));
            return kel.every(k => m.includes(k));
        });
        let yb = 0; l.slice().sort((a, b) => String(a.tarih).localeCompare(String(b.tarih)) || a._i - b._i).forEach(x => { yb = Math.round((yb + x.borc - x.alacak) * 100) / 100; x.net = yb; });
        const k = MF.kol, y = MF.yon, sayi = SAYI.includes(k), mm = x => (MM && MM.get(mvAnahtar(x))) || {}, dg = (x) => k === 'dvz' ? x.borcD + x.alacakD : k === 'mk' ? String(MK_SIRA.indexOf(mm(x).sonuc || '')) : k === 'msebep' ? mm(x).sebep || '' : x[k];
        return l.slice().sort((a, b) => ((sayi ? (dg(a) - dg(b)) : String(dg(a) ?? '').localeCompare(String(dg(b) ?? ''), 'tr', { numeric: true })) * y) || String(a.tarih).localeCompare(String(b.tarih)));
    };
    function muavinCiz() {
        const nb = MB ? mvSuz(true).filter(x => MB.has(mvAnahtar(x))).length : 0;   // bulgulu satır sayısı: arama ve işlem tipi süzgecine uyanlar (Yalnız Bulgular'a basınca görünecek adet)
        const kol = mvKolonlar(), l = mvSuz(), tb = l.reduce((s, x) => s + x.borc, 0), ta = l.reduce((s, x) => s + x.alacak, 0), net = tb - ta;
        const secili = l.filter(x => MF.sec.has(x._i)), sb = secili.reduce((s, x) => s + x.borc, 0), sa = secili.reduce((s, x) => s + x.alacak, 0), snet = sb - sa;
        $('#mziMvBas').innerHTML = `<tr>${kol.map(([k, ad]) => k === 'sec' ? `<th style="width:30px"><input type="checkbox" id="mziMvTum" title="Görünen Satırların Hepsini Seç" ${l.length && secili.length === l.length ? 'checked' : ''}></th>` : `<th class="sira${SAYI.includes(k) ? ' para' : ''}" data-k="${k}" title="Sıralamak için tıklayın">${ad}${MF.kol === k ? `<span class="ok">${MF.yon > 0 ? '▲' : '▼'}</span>` : ''}</th>`).join('')}</tr>`;
        $('#mziMvGovde').innerHTML = l.length ? l.map(x => `<tr class="${x.iptal ? 'iptal' : ''}${MB && MB.has(mvAnahtar(x)) ? ' bulgulu' : ''}">${kol.map(([k]) => mvHucre(x, k)).join('')}</tr>`).join('') : `<tr><td colspan="${kol.length}" class="mzi-bos">Kayıt Bulunamadı</td></tr>`;
        const bi = kol.findIndex(([k]) => k === 'borc'), son = kol.length - bi - 3, bos = son > 0 ? `<td colspan="${son}"></td>` : '';
        $('#mziMvAlt').innerHTML = `<tr class="secim${secili.length ? ' dolu' : ''}"><td colspan="${bi}" class="para">Seçili · ${secili.length} Satır</td><td class="para">${secili.length ? tl(sb) : '—'}</td><td class="para">${secili.length ? tl(sa) : '—'}</td><td class="para">${secili.length ? mvNet(snet) : '—'}</td>${bos}</tr>`
            + `<tr><td colspan="${bi}" class="para">Toplam · ${l.length} Satır${l.length !== M.satirlar.length ? ' · ' + M.satirlar.length + ' Satırdan Süzüldü' : ''}</td><td class="para">${tl(tb)}</td><td class="para">${tl(ta)}</td><td class="para" title="${yon(net)}">${mvNet(net)}</td>${bos}</tr>`;
        const tum = $('#mziMvTum'); if (tum) tum.indeterminate = secili.length > 0 && secili.length < l.length;
        $$('#mziMvTip button').forEach(b => b.classList.toggle('secili', MF.tip.includes(b.dataset.t)));
        const mn = M.satirlar.filter(x => x.manuel).length; $$('#mziMvKaynak button').forEach(b => { b.classList.toggle('secili', MF.kaynak.includes(b.dataset.k)); b.textContent = b.dataset.k === 'Manuel' ? `Manuel Kayıt (${mn})` : `Modül Kaydı (${M.satirlar.length - mn})`; });
        // Manuel Kayıt Kontrolü: düğme yalnız Manuel Kayıt süzgeci seçiliyken (ya da kontrol çalışmışken) görünür; sonuç çipleri arama + işlem tipi + kaynak süzgecine uyan satırları sayar
        $('#mziMvManuel').hidden = !(MF.kaynak.includes('Manuel') || MM);
        const ms = $('#mziMvMSonuc'); ms.hidden = !MM;
        if (MM) { const eski = MF.msonuc; MF.msonuc = []; const tl_ = mvSuz(true).map(x => MM.get(mvAnahtar(x))).filter(Boolean); MF.msonuc = eski; ms.innerHTML = MK_SIRA.slice(0, 3).map(s => { const n = tl_.filter(m => m.sonuc === s).length; return `<button type="button" class="mzi-chip ${n ? MK_RENK[s] : ''}${MF.msonuc.includes(s) ? ' secili' : ''}" data-s="${s}" title="Yalnız ${s} sonuçlu manuel kayıtları göster">${s} ${n}</button>`; }).join(' ') + ` <span class="text-muted" title="${tl_.length} manuel kayıt incelendi; sonuçlar kural tabanlıdır">Kural Tabanlı</span>`; }
        const gor = $('#mziMvGor'); gor.hidden = !MB; $$('button', gor).forEach(b => { const bu = b.dataset.b === '1'; b.classList.toggle('secili', bu === MF.bulgu); if (bu) { b.textContent = `Yalnız Bulgular (${nb})`; b.disabled = !nb && !MF.bulgu; } });
        const ac0 = M.acilisTip || [], tipAyni = MF.tip.length === ac0.length && MF.tip.every(t => ac0.includes(t));
        $('#mziMvTemizle').hidden = !(MB || MM || MF.ara || MF.bulgu || MF.kaynak.length || !tipAyni || MF.kol !== 'tarih' || MF.yon !== 1);
        // Bulgu sütunu eklenince tablo yatay taşıyorsa (dövizli / çok alt hesaplı muavin, dar ekran) bulgu Açıklama hücresinin altına alınır — yatay kaydırma çıkmaz, bilgi eksilmez
        const kap = $('.mzi-mv-kaydir'); if (MB && !MF.bulguIc && kap.scrollWidth > kap.clientWidth + 1) { MF.bulguIc = true; muavinCiz(); } else if (MM && !MF.mkIc && kap.scrollWidth > kap.clientWidth + 1) { MF.mkIc = true; muavinCiz(); }
        if (!$('#mziMvGf').hidden) mvGfOzet();
    }
    // Temizle: arama, işlem tipi, sıralama, Yalnız Bulgular ve kontrol sonucu kalkar; muavin ilk açıldığı hâle döner (seçim kutuları durur)
    function mvTemizle() {
        if (!M) return; MB = null; MM = null; MF.mkIc = false; MF.msonuc = []; MF.bulguIc = false; MF.ara = ''; MF.bulgu = false; MF.kaynak = []; MF.tip = (M.acilisTip || []).slice(); MF.kol = 'tarih'; MF.yon = 1; $('#mziMvAra').value = ''; $('#mziMvSonuc').innerHTML = ''; muavinCiz();
    }
    // on: görevden açılış ({ tip, ara, sec }) — muavin gönderildiği görünümle açılır (işlem tipi çipleri, arama, seçili satırlar); Temizle bu görünüme döner
    async function muavinAc(kod, goster, on) {
        const el = $('#muavinModal'); M = null; MB = null; MM = null; MF.mkIc = false; MF.msonuc = []; MF.bulguIc = false; MF.ara = ''; MF.kaynak = []; MF.tip = goster ? [] : MZ_TIP.slice(); MF.bulgu = false; MF.kol = 'tarih'; MF.yon = 1; MF.sec.clear(); $('#mziMvGf').hidden = true;
        $('#mziMvPill').textContent = kod; $('#mziMvOzet').innerHTML = ''; $('#mziMvSonuc').innerHTML = ''; $('#mziMvAra').value = ''; $('#mziMvGor').hidden = true; $('#mziMvTemizle').hidden = true; $('#mziMvBas').innerHTML = ''; $('#mziMvAlt').innerHTML = ''; $('#mziMvGovde').innerHTML = '<tr><td class="mzi-bos">Yükleniyor…</td></tr>';
        if (goster) ac(el);
        const d = await getJ('Muavin', { hesapKodu: kod }).catch(() => null);
        if (!d || !d.success) { $('#mziMvGovde').innerHTML = `<tr><td class="mzi-bos">${esc((d && d.message) || 'Muavin alınamadı.')}</td></tr>`; return; }
        M = d; d.satirlar.forEach((x, i) => { x._i = i; }); let bulunmayan = 0;
        if (on) { MF.tip = on.tip.slice(); MF.ara = on.ara; $('#mziMvAra').value = on.ara; const s = new Set(on.sec); d.satirlar.forEach(x => { if (s.has(mvSecAnahtar(x))) { MF.sec.add(x._i); s.delete(mvSecAnahtar(x)); } }); bulunmayan = s.size; }
        d.acilisTip = MF.tip.slice(); const net = d.mizanBorc - d.mizanAlacak, uyum = Math.abs(d.toplamBorc - d.mizanBorc) < 0.005 && Math.abs(d.toplamAlacak - d.mizanAlacak) < 0.005;
        $('#mziMvPill').textContent = `${d.hesapKodu} · ${d.hesapAdi}`;
        $('#mziMvOzet').innerHTML = [['Mizan Borç', tl(d.mizanBorc)], ['Mizan Alacak', tl(d.mizanAlacak)], [yon(net), tl(Math.abs(net))], ['Fiş Satırı', d.satirlar.length], ['Alt Hesap', d.altHesap]].map(([a, v]) => `<div class="mzi-kutu"><span>${a}</span><b>${v}</b></div>`).join('')
            + (uyum ? chip('Muavin = Mizan', 'yesil') : chip('Muavin ≠ Mizan', 'kirmizi', `Muavin toplamı: ${para(d.toplamBorc)} / ${para(d.toplamAlacak)}`)) + (d.turetilen ? ' ' + chip('Satırlar Türetilmiş', 'sari', 'Muhasebe sistemi (SAP) bu kopyaya bağlı değil; cari olmayan hesapların fiş satırları mizan tutarından türetilir.') : '')
            + (on && on.gorev ? ' ' + chip('Görevle Gönderilen Görünüm', 'mavi', 'İşlem tipi, arama ve seçili satırlar gönderildiği gibi açıldı') + (bulunmayan ? ' ' + chip(bulunmayan + ' Seçili Satır Bulunamadı', 'sari', 'Gönderimden sonra silinmiş ya da değişmiş fişler') : '') : '');
        if (on && on.kaynak && on.kaynak.length) MF.kaynak = on.kaynak.slice();
        if (on && on.mk) { MF.msonuc = on.mk.filter(s => MK_SIRA.includes(s)); await mvManuelKontrol(); return; }   /* görevle gönderilen görünümde Manuel Kayıt Kontrolü de açık gelir */
        muavinCiz();
    }
    async function mvKontrol() {
        if (!M) return; $('#mziMvSonuc').textContent = 'Kontrol ediliyor…';
        const d = await getJ('Kontrol', { hesapKodu: M.hesapKodu }).catch(() => null); if (!d || !d.success) { $('#mziMvSonuc').textContent = 'Kontrol çalıştırılamadı.'; return; }
        MB = new Map(); d.bulgular.forEach(f => f.satirlar.forEach(s => { const a = f.hesapKodu + '|' + s.yevNo; if (!MB.has(a)) MB.set(a, []); MB.get(a).push(f); }));
        const ters = d.bulgular.filter(f => f.tur === 'Ters Bakiye');
        $('#mziMvSonuc').innerHTML = `${chip('Mükerrer ' + d.mukerrer, d.mukerrer ? 'kirmizi' : 'yesil')} ${chip('Belirsiz ' + d.belirsiz, d.belirsiz ? 'sari' : 'yesil')} ${chip('Manuel Kayıt ' + (d.manuel || 0), d.manuel ? 'sari' : 'yesil', 'Modülden gelmesi gereken hesapta elle atılmış yevmiye')} ${chip('Ters Bakiye ' + d.tersBakiye, d.tersBakiye ? 'sari' : 'yesil', ters.map(f => f.hesapKodu + ' · ' + f.kural).join(' | '))} <span class="text-muted">${d.incelenen} Satır İncelendi · Kural Tabanlı</span>`;
        MF.bulgu = MB.size > 0; muavinCiz();
    }
    async function mvManuelKontrol() {
        if (!M) return; const ms = $('#mziMvMSonuc'); ms.hidden = false; ms.textContent = 'Manuel kayıtlar inceleniyor…';
        const d = await getJ('ManuelKontrol', { hesapKodu: M.hesapKodu }).catch(() => null); if (!d || !d.success) { ms.textContent = 'Manuel Kayıt Kontrolü Çalıştırılamadı'; return; }
        MM = new Map(d.satirlar.map(s => [s.hesapKodu + '|' + s.yevNo, s])); MF.mkIc = false; MF.msonuc = MF.msonuc.filter(s => MK_SIRA.includes(s)); if (!MF.kaynak.includes('Manuel')) MF.kaynak = ['Manuel'];
        muavinCiz();
    }
    $('#mziMvAra').addEventListener('input', e => { MF.ara = e.target.value; clearTimeout(muavinCiz.t); muavinCiz.t = setTimeout(() => { if (M) muavinCiz(); }, 150); });
    $('#mziMvKaynak').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !M) return; const t = b.dataset.k, i = MF.kaynak.indexOf(t); if (i >= 0) MF.kaynak.splice(i, 1); else MF.kaynak.push(t); muavinCiz(); });
    $('#mziMvTip').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !M) return; const t = b.dataset.t, i = MF.tip.indexOf(t); if (i >= 0) MF.tip.splice(i, 1); else MF.tip.push(t); muavinCiz(); });
    $('#mziMvBas').addEventListener('click', e => { const th = e.target.closest('th'); if (!th || !M || !th.dataset.k) return; const k = th.dataset.k; if (MF.kol === k) MF.yon = -MF.yon; else { MF.kol = k; MF.yon = 1; } muavinCiz(); });
    $('#mziMvBas').addEventListener('change', e => { if (e.target.id !== 'mziMvTum' || !M) return; const l = mvSuz(); if (e.target.checked) l.forEach(x => MF.sec.add(x._i)); else l.forEach(x => MF.sec.delete(x._i)); muavinCiz(); });
    $('#mziMvGovde').addEventListener('change', e => { if (!e.target.classList.contains('mzi-mv-sec') || !M) return; const i = +e.target.dataset.i; if (e.target.checked) MF.sec.add(i); else MF.sec.delete(i); muavinCiz(); });
    $('#mziMvGor').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !M || b.disabled) return; MF.bulgu = b.dataset.b === '1'; muavinCiz(); });
    $('#mziMvTemizle').addEventListener('click', mvTemizle);
    $('#mziMvKontrol').addEventListener('click', mvKontrol);
    $('#mziMvManuel').addEventListener('click', mvManuelKontrol);
    $('#mziMvMSonuc').addEventListener('click', e => { const b = e.target.closest('button[data-s]'); if (!b || !M || !MM) return; const t = b.dataset.s, i = MF.msonuc.indexOf(t); if (i >= 0) MF.msonuc.splice(i, 1); else MF.msonuc.push(t); muavinCiz(); });
    $('#mziMvExcel').addEventListener('click', () => { if (M) excel(`Muavin_${M.hesapKodu}`, '#mziMvTablo', 'Muavin', `Muavin Detayı · ${M.hesapKodu} ${M.hesapAdi}`); });

    // ---------------- MUAVİN · İLGİLİ KİŞİYE GÖNDER (8 Ara 2026) ----------------
    // Kullanıcı: "Ay Sonu Mizan Bakiye Onayı · Muhasebe veya mutabakat gönderirken Muavin Detayı formunda da gönderebilsin şirket içinden ilgili kişiye, o da Görev Durumu raporunda aynı formatta açılsın".
    //   Gönderim Görev Merkezi'nde görev açar (/GorevMerkezi/Islem · olustur). Görevin bağlantısı muavini AYNI GÖRÜNÜMLE açar: hesap · işlem tipi çipleri · arama · seçili satırlar
    //   (/Rapor28?muavin=…&mtip=…&mara=…&msec=…; dosyanın sonundaki açılış okur). Bağlantı 1500 karakteri aşarsa seçili satırlar bağlantıya yazılmaz (adet ve toplamları görev açıklamasında kalır).
    let GV = null, gfTerminElle = false;
    const mvSecAnahtar = x => M && M.altHesap > 1 ? x.hesapKodu + '~' + x.yevNo : String(x.yevNo);
    const mvTipAd = () => MF.tip.length ? MF.tip.map(t => t === 'Boş' ? 'İşlem Tipi Boş' : t).join(' + ') : 'Hepsi';
    function mvBaglanti() {
        const q = []; if (DB) q.push('db=' + encodeURIComponent(DB)); q.push('muavin=' + encodeURIComponent(M.hesapKodu), 'mtip=' + encodeURIComponent(MF.tip.length ? MF.tip.join(',') : 'hepsi'));
        if (MF.ara.trim()) q.push('mara=' + encodeURIComponent(MF.ara.trim()));
        if (MF.kaynak.length) q.push('mkay=' + MF.kaynak.join(',')); if (MM) q.push('mmk=' + (MF.msonuc.length ? encodeURIComponent(MF.msonuc.join(',')) : '1'));
        const taban = '/Rapor28?' + q.join('&'), sec = M.satirlar.filter(x => MF.sec.has(x._i)).map(mvSecAnahtar); if (!sec.length) return { url: taban, sigdi: true };
        const tam = taban + '&msec=' + encodeURIComponent(sec.join(',')); return tam.length <= 1500 ? { url: tam, sigdi: true } : { url: taban, sigdi: false };
    }
    const mvOzetMetin = () => {
        const l = mvSuz(), sec = M.satirlar.filter(x => MF.sec.has(x._i)), top = (a, k) => a.reduce((s, x) => s + x[k], 0), net = a => { const v = top(a, 'borc') - top(a, 'alacak'); return `${para(Math.abs(v))} ₺ ${v > 0 ? 'B' : v < 0 ? 'A' : ''}`.trim(); };
        const mk = MM ? l.map(x => MM.get(mvAnahtar(x))).filter(Boolean) : [], kay = MF.kaynak.length === 1 ? ` · Kayıt Kaynağı ${MF.kaynak[0] === 'Manuel' ? 'Manuel Kayıt' : 'Modül Kaydı'}` : '';
        const mkYazi = mk.length ? ` · Manuel Kayıt Kontrolü: ${MK_SIRA.slice(0, 3).map(s => s + ' ' + mk.filter(m => m.sonuc === s).length).join(' · ')}` : '';
        return `${M.hesapKodu} ${M.hesapAdi} · İşlem Tipi ${mvTipAd()}${kay}${mkYazi}${MF.ara.trim() ? ` · Arama "${MF.ara.trim()}"` : ''} · ${l.length} Satır · Borç ${para(top(l, 'borc'))} ₺ · Alacak ${para(top(l, 'alacak'))} ₺ · Net ${net(l)}`
            + (sec.length ? ` · Seçili ${sec.length} Satır · Borç ${para(top(sec, 'borc'))} ₺ · Alacak ${para(top(sec, 'alacak'))} ₺ · Net ${net(sec)}` : '');
    };
    function mvGfOzet() { if (!M) return; const b = mvBaglanti(); $('#mziMvGfOzet').innerHTML = `<b>Gönderilecek Görünüm</b> · ${esc(mvOzetMetin()).replace(/ ₺/g, '&nbsp;₺')}${b.sigdi ? '' : ' <span class="text-danger">· Seçili Satır Sayısı Bağlantıya Sığmıyor; Seçim Yalnız Açıklamaya Yazılır</span>'}`; }
    const gfTermin = () => { if (gfTerminElle || !GV) return; const t = new Date(GV.bugun + 'T00:00:00'); t.setDate(t.getDate() + ((GV.terminGun || {})[$('#mziMvGfOncelik').value] ?? 3)); $('#mziMvGfTermin').value = t.toLocaleDateString('sv-SE'); };
    const gfSonuc = (ok, m, ek) => { const e = $('#mziMvGfSonuc'); e.className = 'mzi-mv-gfs ' + (ok ? 'ok' : 'hata'); e.innerHTML = esc(m || '') + (ek || ''); };
    $('#mziMvGonder').addEventListener('click', async () => {
        if (!M) return; const f = $('#mziMvGf'); if (!f.hidden) { f.hidden = true; return; }
        if (!GV) { GV = await fetch('/GorevMerkezi/Veri').then(r => r.json()).catch(() => null); if (!GV || !GV.success) { GV = null; mesaj(false, 'Görev Merkezi verisi alınamadı.'); $('#mziMvSonuc').textContent = 'Görev Merkezi Verisi Alınamadı'; return; } }
        $('#mziMvGfTur').innerHTML = GV.turler.map(t => `<option ${t === 'İnceleme' ? 'selected' : ''}>${esc(t)}</option>`).join('');
        $('#mziMvGfKisi').innerHTML = '<option value="">İlgili Kişi Ya Da Birim Seçin</option><optgroup label="Birimler">' + GV.birimler.map(b => `<option>${esc(b)}</option>`).join('') + '</optgroup><optgroup label="Kişiler">' + GV.kisiler.map(k => `<option value="${esc(k.ad)}">${esc(k.ad)}${k.birim ? ' · ' + esc(k.birim) : ''}${k.ad === GV.kullanici ? ' · Ben' : ''}</option>`).join('') + '</optgroup>';
        $('#mziMvGfOncelik').innerHTML = GV.oncelikler.map(o => `<option ${o === 'Normal' ? 'selected' : ''}>${esc(o)}</option>`).join('');
        gfTerminElle = false; $('#mziMvGfTermin').min = GV.bugun; gfTermin(); $('#mziMvGfNot').value = ''; gfSonuc(true, ''); f.hidden = false; mvGfOzet();
    });
    $('#mziMvGfOncelik').addEventListener('change', gfTermin);
    $('#mziMvGfTermin').addEventListener('change', () => { gfTerminElle = true; });
    $('#mziMvGfVazgec').addEventListener('click', () => { $('#mziMvGf').hidden = true; });
    $('#mziMvGfGonder').addEventListener('click', async () => {
        if (!M) return; const tur = $('#mziMvGfTur').value, kisi = $('#mziMvGfKisi').value, not = $('#mziMvGfNot').value.trim();
        if (!kisi) { gfSonuc(false, 'İlgili Kişiyi Ya Da Birimi Seçin'); return; } if (!not && tur !== 'Bildirim') { gfSonuc(false, 'Ne İstendiğini Not Olarak Yazın'); return; }
        const b = mvBaglanti(), dgm = $('#mziMvGfGonder'); dgm.disabled = true;
        const d = await fetch('/GorevMerkezi/Islem', { method: 'POST', headers: { 'Content-Type': 'application/json', 'RequestVerificationToken': csrf }, body: JSON.stringify({ Islem: 'olustur', Tur: tur, Sirket: SIRKET, Modul: 'Finansal Mizan Raporu · Muavin Detayı', Url: b.url, Baslik: `${M.hesapKodu} ${M.hesapAdi} · Muavin Detayı`, Aciklama: (not ? not + ' — ' : '') + mvOzetMetin(), Atanan: kisi, Oncelik: $('#mziMvGfOncelik').value, Termin: $('#mziMvGfTermin').value }) }).then(r => r.json()).catch(() => ({ success: false, message: 'Sunucuya ulaşılamadı.' }));
        dgm.disabled = false; if (!d.success) { gfSonuc(false, d.message); return; }
        $('#mziMvGfNot').value = ''; gfSonuc(true, d.message, ' <a href="/GorevMerkezi?sekme=acan" class="mzi-link" id="mziMvGfAc">Görev Merkezi\'nde Aç</a>');
        try { if (window.top.gorevRozetYenile) window.top.gorevRozetYenile(); } catch (e) { /* kabuk dışı */ }
    });
    $('#mziMvGf').addEventListener('click', e => { const a = e.target.closest('#mziMvGfAc'); if (!a) return; try { if (window.top.portalSekmeYonlendir) { e.preventDefault(); window.top.portalSekmeYonlendir('Görev, Bildirim ve Talep Yönetim Merkezi', '/GorevMerkezi?sekme=acan'); } } catch (x) { /* kabuk dışı: bağlantı aynı pencerede açılır */ } });

    // ---------------- YEVMİYE FİŞİ ----------------
    async function fisAc(hesapKodu, yevNo) {
        const d = await getJ('Fis', { hesapKodu, yevNo }).catch(() => null); if (!d || !d.success) { mesaj(false, (d && d.message) || 'Yevmiye fişi alınamadı.'); return; }
        $('#mziFsPill').textContent = `İşlem ${d.yevNo}`;
        $('#mziFsBaslik').innerHTML = [['Yevmiye No', esc(d.yevNo)], ['Kayıt Tarihi', tarih(d.tarih)], ['Vade', d.vade ? tarih(d.vade) : '—'], ['Tür', esc(d.tur)], ['Ref', esc(d.ref || '—')], ['Şirket', esc(d.sirket)], ['Oluşturan', esc(d.kullanici)], ['Oluşturma', zaman(d.olusturma)], ['Durum', d.durum === 'Kayıtlı' ? chip('Kayıtlı', 'yesil') : chip(d.durum, 'kirmizi')], ['Kaynak', d.kaynak ? `<a class="mzi-link" href="${esc(d.kaynak.url)}" target="_blank">${esc(d.kaynak.ad)}</a>` : '—']].map(([a, v]) => `<div class="mzi-kutu"><span>${a}</span><b style="white-space:normal">${v}</b></div>`).join('');
        $('#mziFsAciklama').textContent = d.aciklama || '—';
        $('#mziFsAlan').innerHTML = [['İşlem Tipi', rx(d.islemTipi)], ['Çek No', esc(d.cekNo || '—')], ['Kimden / Banka', esc(d.kimden || '—')], ['Cari Kodu', esc(d.cariKodu || '—')], ['Para Birimi', esc(d.pb) + (d.pb !== 'TL' && d.dovizTutar ? ' · ' + para(d.dovizTutar) : '')]].map(([a, v]) => `<div class="mzi-kutu"><span>${a}</span><b>${v}</b></div>`).join('');
        $('#mziFsNot').innerHTML = (d.mukerrerEk ? chip('Mükerrer Fiş Şüphesi', 'kirmizi', 'Aynı belge başka bir fişte de kayıtlı.') + ' ' : '') + (d.turetilen ? chip('Fiş Satırları Türetilmiş', 'sari', 'Muhasebe sistemi (SAP) bu kopyaya bağlı değil.') : chip('Karşı Hesap Satırları Türetilmiş', 'sari', 'Cari satırı muhasebe hesap ekstresinden gelir; karşı hesaplar belge tipinden türetilir.'));
        $('#mziFsSatir').innerHTML = d.satirlar.map(s => `<tr class="${s.secili ? 'secili' : ''}"><td>${esc(s.hesapKodu)}</td><td class="sol">${esc(s.hesapAdi)}</td><td class="sol wrap">${esc(s.aciklama || '—')}</td><td class="para">${s.borc ? tl(s.borc) : '—'}</td><td class="para">${s.alacak ? tl(s.alacak) : '—'}</td></tr>`).join('');
        $('#mziFsAlt').innerHTML = `<tr><td colspan="3" class="para">Toplam · ${d.satirlar.length} Satır${Math.abs(d.toplamBorc - d.toplamAlacak) < 0.005 ? ' · Dengeli' : ' · Dengesiz'}</td><td class="para">${tl(d.toplamBorc)}</td><td class="para">${tl(d.toplamAlacak)}</td></tr>`;
        $('#mziFsGunluk').innerHTML = d.gunluk.map(g => `<tr><td>${zaman(g.zaman)}</td><td class="sol">${esc(g.kullanici)}</td><td>${esc(g.islem)}</td><td class="sol wrap">${esc(g.aciklama)}</td></tr>`).join('');
        ac($('#mziFis'));
    }

    // ---------------- AKILLI KONTROL (pencere: bütün mizan ya da bir hesap) ----------------
    let K = null; const KF = { tur: [], ara: '' };
    function kontrolCiz() {
        const kel = kucuk(KF.ara).split(/\s+/).filter(Boolean);
        const l = K.bulgular.filter(f => (!KF.tur.length || KF.tur.includes(f.tur)) && (!kel.length || kel.every(k => kucuk([f.tur, f.kural, f.hesapKodu, f.hesapAdi, para(f.tutar), f.satirlar.map(s => [s.yevNo, s.ref, s.aciklama, s.kimden].join(' ')).join(' ')].join(' ')).includes(k))));
        $('#mziKtTur').innerHTML = [['Mükerrer', K.mukerrer, 'kirmizi'], ['Belirsiz', K.belirsiz, 'sari'], ['Manuel Kayıt', K.manuel || 0, 'sari'], ['Ters Bakiye', K.tersBakiye, 'sari']].map(([t, n, c]) => `<button type="button" class="mzi-chip ${n ? c : 'yesil'} ${KF.tur.includes(t) ? 'secili' : ''}" data-t="${t}">${t} ${n}</button>`).join(' ') + ` <span class="text-muted" style="font-size:.72rem">${K.incelenen} Satır İncelendi · Kural Tabanlı Kontrol</span>`;
        $('#mziKtGovde').innerHTML = l.length ? l.map(f => { const s = f.satirlar[0]; return `<tr><td>${chip(f.tur, f.tur === 'Mükerrer' ? 'kirmizi' : 'sari')}</td><td class="sol"><a href="#" class="mzi-link mzi-mv-ac" data-h="${esc(f.hesapKodu)}" title="Muavin detayını aç">${esc(f.hesapKodu)}</a><small>${esc(f.hesapAdi)}</small></td><td class="sol wrap">${esc(f.kural)}</td><td>${f.satirlar.map(x => `<a href="#" class="mzi-link mzi-fis-ac" data-h="${esc(f.hesapKodu)}" data-y="${esc(x.yevNo)}">${esc(x.yevNo)}</a>`).join('<br>') || '—'}</td><td>${s ? tarih(s.tarih) : '—'}</td><td class="sol wrap">${s ? esc(s.ref || '—') + `<small>${esc(s.aciklama || 'Açıklama Yok')}</small>` : '—'}</td><td class="para">${tl(f.tutar)}</td></tr>`; }).join('') : `<tr><td colspan="7" class="mzi-bos">${K.bulgular.length ? 'Süzgece Uyan Bulgu Yok' : 'Bulgu Yok · Kayıtlar Temiz'}</td></tr>`;
        $('#mziKtAlt').innerHTML = `<tr><td colspan="6" class="para">Toplam · ${l.length} Bulgu</td><td class="para">${tl(l.reduce((t, f) => t + f.tutar, 0))}</td></tr>`;
    }
    async function kontrolAc(kod) {
        K = null; KF.tur = []; KF.ara = ''; $('#mziKtAra').value = ''; $('#mziKtPill').textContent = kod ? kod : 'Bütün Mizan'; $('#mziKtTur').innerHTML = ''; $('#mziKtAlt').innerHTML = ''; $('#mziKtGovde').innerHTML = '<tr><td colspan="7" class="mzi-bos">Kontrol ediliyor…</td></tr>'; ac($('#mziKontrol'));
        const d = await getJ('Kontrol', { hesapKodu: kod || '' }).catch(() => null); if (!d || !d.success) { $('#mziKtGovde').innerHTML = '<tr><td colspan="7" class="mzi-bos">Kontrol çalıştırılamadı.</td></tr>'; return; }
        K = d; kontrolCiz();
    }
    $('#mziKtTur').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !K) return; const t = b.dataset.t, i = KF.tur.indexOf(t); if (i >= 0) KF.tur.splice(i, 1); else KF.tur.push(t); kontrolCiz(); });
    $('#mziKtAra').addEventListener('input', e => { KF.ara = e.target.value; if (K) kontrolCiz(); });
    $('#mziKtExcel').addEventListener('click', () => { if (K) excel('Mizan_Kontrol', '#mziKtTablo', 'Kontrol', `Mükerrer · Belirsiz · Ters Bakiye Kontrolü · ${K.hesapKodu || 'Bütün Mizan'}`); });

    // ---------------- geçmiş penceresi (onay · mutabakat) ----------------
    function gecmisAc(baslik, liste) {
        $('#mziGcPill').textContent = baslik; const ilk = liste[0];
        const sure = (a, b) => { const dk = Math.max(0, Math.round((new Date(String(b).replace(' ', 'T')) - new Date(String(a).replace(' ', 'T'))) / 60000)); return dk < 60 ? dk + ' dk' : dk < 1440 ? Math.floor(dk / 60) + ' sa ' + (dk % 60) + ' dk' : Math.floor(dk / 1440) + ' gün ' + Math.floor(dk % 1440 / 60) + ' sa'; };
        $('#mziGcGovde').innerHTML = liste.length ? liste.map((g, i) => `<tr><td>${zaman(g.zaman)}</td><td class="sol">${esc(g.kullanici)}</td><td>${chip(g.islem, /Onaylandı|Mutabık$|Gönderildi/.test(g.islem) ? 'yesil' : /Değil|Düzeltme İstendi|Gönderilemedi/.test(g.islem) ? 'kirmizi' : '')}</td><td class="sol wrap">${esc(g.aciklama || '—')}</td><td>${i ? sure(ilk.zaman, g.zaman) + ' Sonra' : '—'}</td></tr>`).join('') : '<tr><td colspan="5" class="mzi-bos">Kayıt Yok</td></tr>';
        ac($('#mziGecmis'));
    }
    const kisiSec = sec => (V.kisiler || []).map(k => `<option value="${esc(k.ad)}" ${k.ad === sec ? 'selected' : ''}>${esc(k.ad)}${k.bolum ? ' · ' + esc(k.bolum) : ''}${k.eposta ? '' : ' · E-Posta Yok'}</option>`).join('');

    // ---------------- sekmeler · veri ----------------
    function sekmeAc(p) {
        $$('.mzi-sekme').forEach(b => b.classList.toggle('aktif', b.dataset.p === p)); $$('.mzi-panel').forEach(x => x.classList.toggle('aktif', x.dataset.p === p)); $('.mzi-donem-kap').hidden = p === 'mizan';
        const u = new URL(location.href); if (p === 'mizan') u.searchParams.delete('sekme'); else u.searchParams.set('sekme', p); history.replaceState(null, '', u);
        if (p !== 'mizan' && !V) yukle();
    }
    async function yukle() {
        const d = await getJ('Veri', { donem }).catch(() => null); if (!d || !d.success) { mesaj(false, 'Veri alınamadı.'); return false; }
        V = d; donem = d.donem; $('#mziDonem').innerHTML = d.donemler.map(x => `<option value="${x.donem}" ${x.donem === donem ? 'selected' : ''}>${esc(x.ad)}</option>`).join('');
        onayCiz(); mutCiz(); bagliCiz(); return true;
    }
    $('.mzi-sekmeler').addEventListener('click', e => { const b = e.target.closest('.mzi-sekme'); if (b) sekmeAc(b.dataset.p); });
    $('#mziDonem').addEventListener('change', e => { donem = e.target.value; onaySec.clear(); MS.sec.clear(); yukle(); });

    // ---------------- AY SONU ONAYI ----------------
    // 7 Ara 2026 (kullanıcı: "ilgili sorumlulara onaya gönderilebilsin, durum süreç akışı dinamik olsun"; "muhasebe onayından önce ilgili departmanlara gönderilebilsin, örnek kasayı finansa onaya gitsin"; "x ve r + y = R"):
    //   hesap önce ilgili departman(lar)a onaya gönderilir (departman zorunlu, kişi isteğe bağlı; adım sayısı serbest; hesabın son akışı öneri olarak gelir); departmanlar bitince Muhasebe Onayında bekler, son onayı muhasebe verir.
    //   Durum sütunu akışı adım adım gösterir (onaylayan · sıradaki · bekleyen · iade · en sonda Muhasebe); üstteki aşama şeridi sayıları verir ve tabloyu süzer. Bakiye R (= R + Y) ve X ayrı sütunlarda.
    const onaySec = new Set(), OF = new Set();
    const ASAMA = [['bekliyor', 'Onay Bekliyor', ''], ['departman', 'Departman Onayında', 'sari'], ['muhasebe', 'Muhasebe Onayında', 'mavi'], ['onayli', 'Onaylandı', 'yesil']], ASAMA_EK = [['bende', 'Bende Bekleyen', 'mavi'], ['duzeltme', 'Düzeltme Bekliyor', 'kirmizi'], ['degisti', 'Onaydan Sonra Değişti', 'sari']];
    const asama = x => x.durum === 'Onaylandı' ? 'onayli' : x.durum === 'Departman Onayında' ? 'departman' : x.durum === 'Muhasebe Onayında' ? 'muhasebe' : x.durum === 'Düzeltme Bekliyor' ? 'duzeltme' : x.durum === 'Onaydan Sonra Değişti' ? 'degisti' : 'bekliyor';
    const asamaUyar = (x, k) => k === 'bende' ? x.bende : asama(x) === k;
    const akista = x => x.durum === 'Departman Onayında' || x.durum === 'Muhasebe Onayında';
    // gönderilebilir: departmana gönderilebilen hesap · seçilebilir: toplu işlem için işaretlenebilen (departman onayı beklenen ve onaylı hesap işaretlenmez)
    const gonderilebilir = x => x.durum !== 'Onaylandı' && !akista(x), secilebilir = x => x.durum !== 'Onaylandı' && x.durum !== 'Departman Onayında';
    const adimAd = a => esc(a.departman) + (a.kisi ? `<em>${esc(a.kisi)}</em>` : ''), adimDuz = (d, k) => d + (k ? ' · ' + k : '');
    // 8 Ara 2026 (kullanıcı: "Durum · Onay Akışı çok karışık olmuş, daha düzgün bir aşama süreç bilgisi koy"): durum hücresi üç sade parça — durum rozeti · aşama çizgisi · tek satır bilgi.
    //   Aşama çizgisi: her departman bir düğüm, en sonda Muhasebe; düğümün altında yalnız departman adı (kişi, zaman, not ipucunda). Yeşil ✓ = onayladı · sarı = sırada · kırmızı ↩ = iade etti · gri = sırasını bekliyor;
    //   gönderilmemiş hesapta önerilen akış kesik çizgili. Gönderen ve gönderim zamanı rozetin ipucunda ve Geçmiş'te.
    // 8 Ara 2026 (kullanıcı: "iki adım olacaksa gönderildi / gönderilmedi de olsun, en az 3 adım; adım ikonları sabit olsun; birinde 1 ikon diğerinde 4 olmasın; gerçekleştiyse çok açık yeşil, duruma göre açık sarı"):
    //   her satırda AYNI üç düğüm aynı yerde — 1 Gönderim (Gönderildi / Gönderilmedi) › 2 Departman (birden çok departman tek düğümde "Finans 1 / 2"; adım adım dökümü ipucunda ve Geçmiş'te) › 3 Muhasebe.
    //   Açık yeşil ✓ = gerçekleşti · açık sarı = sırada · açık kırmızı = iade / düzeltme · gri = henüz · kesik çizgili = atlandı (departmana gönderilmeden doğrudan muhasebe onayı).
    const asamaCizgi = x => {
        const as = x.adimlar, n = as.length, d = x.durum, on = d === 'Onaylandı', degisti = d === 'Onaydan Sonra Değişti', kapali = on || degisti;
        const dugum = (c, ik, ad, t) => `<span class="mzi-dg ${c}" title="${esc(t)}"><i>${ik}</i><em>${esc(ad)}</em></span>`;
        const g1 = n ? dugum('yesil', '✓', 'Gönderildi', `Departman Onayına Gönderildi · ${x.gonderen} · ${zaman(x.gonderim)}`) : kapali ? dugum('pas', '–', 'Gönderilmedi', 'Departmana Gönderilmeden Doğrudan Muhasebe Onayı Verildi') : dugum('', '1', 'Gönderilmedi', 'Departman Onayına Henüz Gönderilmedi');
        let g2;
        if (n) {
            const iade = as.find(a => a.durum === 'İade Edildi'), tamam = as.filter(a => a.durum === 'Onaylandı').length, sira = as.find(a => a.durum !== 'Onaylandı') || as[n - 1], bu = iade || sira;
            const ad = bu.departman + (n > 1 ? ` ${iade ? iade.sira : tamam === n ? n : sira.sira} / ${n}` : '');
            const dok = as.map(a => `${a.sira} · ${adimDuz(a.departman, a.kisi)} · ${a.durum === 'Bekliyor' ? (d === 'Departman Onayında' && a.sira === x.sira ? 'Sırada · ' + x.bekleyenGun + ' Gündür Bekliyor' : 'Sırasını Bekliyor') : a.durum + ' · ' + zaman(a.zaman) + (a.islemci ? ' · ' + a.islemci + (a.kisi && a.islemci !== a.kisi ? ' (Adına)' : '') : '') + (a.not ? ' · ' + a.not : '')}`).join('  |  ');
            g2 = iade ? dugum('kirmizi', '↩', ad, dok) : tamam === n ? dugum('yesil', '✓', ad, dok) : dugum('sari', '2', ad, dok);
        } else {
            const o = gonderilebilir(x) ? x.oneri : [];
            g2 = o.length ? dugum('', '2', o[0].departman + (o.length > 1 ? ` +${o.length - 1}` : ''), 'Önerilen Akış · ' + o.map(a => adimDuz(a.departman, a.kisi)).join(' › '))
                : kapali ? dugum('pas', '–', 'Departman', 'Departman Onayı Alınmadı') : dugum('', '2', 'Departman', 'Departman Önerisi Yok · Departmana Gönder İle Seçilir');
        }
        const g3 = on ? dugum('yesil', '✓', 'Muhasebe', `Muhasebe Onayladı · ${x.kullanici} · ${zaman(x.zaman)}`) : degisti ? dugum('sari', '!', 'Muhasebe', 'Onaydan Sonra Bakiye Değişti · Yeniden Onay Gerekir')
            : d === 'Muhasebe Onayında' ? dugum('sari', '3', 'Muhasebe', `Muhasebe Onayı Bekleniyor · ${x.bekleyenGun} Gündür`) : d === 'Düzeltme Bekliyor' && !as.some(a => a.durum === 'İade Edildi') ? dugum('kirmizi', '!', 'Muhasebe', `Düzeltme İstendi · ${x.atanan || ''}`) : dugum('', '3', 'Muhasebe', 'Son Onay Muhasebede');
        return `<span class="mzi-cizgi uc">${g1}${g2}${g3}</span>`;
    };
    const onayDurum = x => {
        const d = x.durum, renk = d === 'Onaylandı' ? 'yesil' : d === 'Departman Onayında' || d === 'Onaydan Sonra Değişti' ? 'sari' : d === 'Muhasebe Onayında' ? 'mavi' : d === 'Düzeltme Bekliyor' ? 'kirmizi' : '';
        const ad = d === 'Departman Onayında' ? `Departman Onayında · ${x.sira} / ${x.adimlar.length}` : d, ipucu = [x.not, x.gonderen ? `Gönderen ${x.gonderen} · ${zaman(x.gonderim)}` : ''].filter(Boolean).join(' · ');
        const bilgi = d === 'Onaylandı' ? `${esc(x.kullanici)} · ${zaman(x.zaman)}` : d === 'Departman Onayında' ? `Sırada ${esc(adimDuz(x.siradakiDepartman, x.siradaki))} · ${x.bekleyenGun} Gündür` : d === 'Muhasebe Onayında' ? `Departman Onayları Tamam · ${x.bekleyenGun} Gündür Muhasebede`
            : d === 'Düzeltme Bekliyor' ? `${esc(x.atanan)} · ${x.acikGun} Gündür Açık` : d === 'Onaydan Sonra Değişti' ? `Onaylanan ${para(x.onayBakiye)} ₺ · ${esc(x.kullanici)}` : '';
        return `<div class="mzi-on-ust">${chip(ad, renk, ipucu)}${x.bende ? chip('Sizde', 'mavi', 'Sıradaki onay sizde') : ''}</div>${asamaCizgi(x)}${bilgi ? `<small>${bilgi}</small>` : ''}${x.gonderimDegisti ? `<small class="text-danger">Bakiye Gönderimden Sonra Değişti · Gönderilen ${para(x.gonderimBakiye)} ₺</small>` : ''}`;
    };
    // sıradaki departman adımında kişi yazılıysa e-posta taslağı (gerçek gönderim yok; adresi kayıtlıysa bağlantı çıkar)
    const onPosta = x => {
        const k = (V.kisiler || []).find(p => p.ad === x.siradaki); if (!k || !k.eposta) return '';
        const konu = `${SIRKET} · ${V.donemAd} Mizan Onayı · ${x.kod} ${x.ad}`, govde = `Sayın ${x.siradaki},\n\n${V.donemAd} dönemi ${x.kod} ${x.ad} hesabının mizan bakiyesi (${para(Math.abs(x.bakiye))} ₺ ${yon(x.bakiye)}) ${x.siradakiDepartman} onayınızı bekliyor.\n\n${location.origin}/Rapor28?sekme=onay\n\n${x.gonderen}`;
        return ` <a class="mzi-dgm btn" href="mailto:${encodeURIComponent(k.eposta)}?subject=${encodeURIComponent(konu)}&body=${encodeURIComponent(govde)}" title="Sıradaki kişiye e-posta taslağını aç"><i class="fas fa-envelope me-1"></i>E-Posta Aç</a>`;
    };
    const rxHucre = v => Math.abs(v) >= 0.005 ? `${tl(Math.abs(v))}<small>${yon(v)}</small>` : '—';
    function onayCiz() {
        // 8 Ara 2026 (kullanıcı: "aylara tıkladığımda dinamik bilgiler içermeli"): bakiyeler seçili ayın SONU itibarıyladır (kapanmış ayda sonraki fişler düşülür); başlıkta dönem, satırda o ayın hareketi (ipucu)
        const acik = V.donemSonu >= new Date().toLocaleDateString('sv-SE'); $('#mziOnDonem').textContent = `${V.donemAd} · ${acik ? 'Bugün İtibarıyla · Ay Kapanmadı' : tarih(V.donemSonu) + ' İtibarıyla'}`;
        const o = V.onay, tum = o.satirlar, l = OF.size ? tum.filter(x => [...OF].some(k => asamaUyar(x, k))) : tum; let tb = 0, ta = 0, bb = 0, ab = 0, rb = 0, ra = 0, xb = 0, xa = 0;
        // dönem takibi: son 12 ay numaralı kutular (ay no); yeşil = tamamı onaylı · sarı = kısmen · kırmızı = kapanmış ay onaylanmadı · gri = dönem açık; seçili ayın durumu yanında yazar
        const tkDurum = t => t.onayli === t.toplam ? ['yesil', 'Onaylandı', 'Ay Sonundan ' + t.gecikme + ' Gün Sonra'] : t.onayli ? ['sari', t.onayli + ' / ' + t.toplam + ' Onaylandı', t.kapandi ? t.gecikme + ' Gündür Bekliyor' : 'Ay Kapanmadı'] : t.kapandi ? ['kirmizi', 'Onaylanmadı', t.gecikme + ' Gündür Bekliyor'] : ['', 'Dönem Açık', 'Ay Kapanmadı'];
        const tk = o.takip, sc = tk.find(t => t.donem === V.donem), kap = tk.filter(t => t.kapandi), dz = t => (t.onayda ? ' · ' + t.onayda + ' Onay Akışında' : '') + (t.duzeltme ? ' · ' + t.duzeltme + ' Düzeltme' : '');
        $('#mziTakip').innerHTML = tk.map((t, i) => { const d = tkDurum(t), ay = +t.donem.slice(5); return `${i && ay === 1 ? `<small>${t.donem.slice(0, 4)}</small>` : ''}<button type="button" data-d="${t.donem}" class="${d[0]}${t.donem === V.donem ? ' secili' : ''}" title="${esc(t.ad + ' · ' + d[1] + ' · ' + d[2] + dz(t))}">${ay}</button>`; }).join('');
        $('#mziTakipOzet').innerHTML = (sc ? `<b>${esc(sc.ad)}</b>${chip(tkDurum(sc)[1], tkDurum(sc)[0])}<span>${esc(sc.onayli + ' / ' + sc.toplam + ' Hesap Onaylı · ' + tkDurum(sc)[2] + dz(sc) + (sc.sonOnay ? ' · Son Onay ' + zaman(sc.sonOnay) : ''))}</span>` : '') + `<span>· ${kap.filter(t => t.onayli === t.toplam).length} / ${kap.length} Ay Onaylandı</span>`;
        // aşama şeridi: Onay Bekliyor › Departman Onayında › Muhasebe Onayında › Onaylandı ana akışı + istisnalar; sayılar her işlemden sonra yenilenir, tıklanan aşamalar tabloyu süzer (çoklu seçim)
        const say = k => tum.filter(x => asamaUyar(x, k)).length, hap = ([k, ad, c]) => `<button type="button" class="mzi-asama ${say(k) ? c : ''}${OF.has(k) ? ' secili' : ''}" data-k="${k}" title="${ad} · Süzmek İçin Tıklayın"><b>${say(k)}</b>${ad}</button>`;
        $('#mziOnSurec').innerHTML = ASAMA.map(hap).join('<i class="fas fa-angle-right"></i>') + '<span class="ayrac"></span>' + ASAMA_EK.map(hap).join('') + (OF.size ? '<button type="button" class="mzi-asama temizle" data-k=""><i class="fas fa-filter-circle-xmark"></i>Temizle</button>' : '');
        $('#mziOnGovde').innerHTML = l.length ? l.map(x => {
            tb += x.borc; ta += x.alacak; if (x.bakiye > 0) bb += x.bakiye; else ab -= x.bakiye; if (x.bakiyeR > 0) rb += x.bakiyeR; else ra -= x.bakiyeR; if (x.bakiyeX > 0) xb += x.bakiyeX; else xa -= x.bakiyeX;
            const on = x.durum === 'Onaylandı', mv = v => `<a href="#" class="mzi-link mzi-mv-ac" data-h="${esc(x.kod)}" title="Muavin detayını aç">${tl(v)}</a>`, m = x.mutabakat, sec = secilebilir(x), vekil = !!x.siradaki && !x.bende;
            let is;
            if (on) is = '<button type="button" class="mzi-dgm mzi-on-geri">Geri Al</button>';
            else if (x.durum === 'Departman Onayında') is = `<button type="button" class="mzi-dgm yesil mzi-on-adim" data-k="Onay" title="${vekil ? 'Sıradaki onay ' + esc(adimDuz(x.siradakiDepartman, x.siradaki)) + ' üzerinde; onun adına onay için not istenir' : esc(x.siradakiDepartman) + ' departmanı adına onayla'}"><i class="fas fa-check me-1"></i>${vekil ? 'Adına Onayla' : esc(x.siradakiDepartman) + ' Onayı'}</button> <button type="button" class="mzi-dgm kirmizi mzi-on-adim" data-k="İade" title="Gönderene iade et; hesap Düzeltme Bekliyor olur">İade Et</button>${onPosta(x)} <button type="button" class="mzi-dgm mzi-on-geri" title="Onay akışını geri çek">Geri Çek</button>`;
            else if (x.durum === 'Muhasebe Onayında') is = `<button type="button" class="mzi-dgm yesil mzi-on-onay" ${x.gonderimDegisti ? 'disabled title="Bakiye departman onayından sonra değişti; akışı geri çekip yeniden gönderin"' : 'title="Departman onayları tamam; muhasebe son onayı"'}><i class="fas fa-check-double me-1"></i>Muhasebe Onayı</button> <button type="button" class="mzi-dgm kirmizi mzi-on-dz">Düzeltme İste</button> <button type="button" class="mzi-dgm mzi-on-geri" title="Onay akışını geri çek">Geri Çek</button>`;
            else is = `<button type="button" class="mzi-dgm koyu mzi-on-gonder" title="Muhasebe onayından önce ilgili departmana onaya gönder"><i class="fas fa-paper-plane me-1"></i>${x.durum === 'Düzeltme Bekliyor' ? 'Yeniden Gönder' : 'Departmana Gönder'}</button> <button type="button" class="mzi-dgm yesil mzi-on-onay" title="Departmana göndermeden doğrudan muhasebe onayı"><i class="fas fa-check me-1"></i>Onayla</button> ` + (x.durum === 'Düzeltme Bekliyor' ? '<button type="button" class="mzi-dgm mzi-on-geri">İsteği Kapat</button>' : '<button type="button" class="mzi-dgm kirmizi mzi-on-dz">Düzeltme İste</button>');
            return `<tr data-kod="${esc(x.kod)}"><td><input type="checkbox" class="mzi-on-sec" ${sec ? '' : 'disabled'} ${onaySec.has(x.kod) && sec ? 'checked' : ''} title="Departmana gönderilecek / onaylanacak hesap"></td><td class="sol nw"><b>${esc(x.kod)}</b> ${esc(x.ad)}${x.departman ? `<small>${esc(x.departman)}</small>` : ''}</td><td class="para" title="${esc(V.donemAd)} Hareketi · Borç ${para(x.donemBorc)} ₺ · Alacak ${para(x.donemAlacak)} ₺ · ${x.donemFis} Fiş">${tl(x.borc)}<small>Borç</small>${tl(x.alacak)}<small>Alacak</small></td><td class="para">${rxHucre(x.bakiyeR)}</td><td class="para">${rxHucre(x.bakiyeX)}</td>`
                + `<td class="para">${x.bakiye ? mv(Math.abs(x.bakiye)) : '—'}<small>${yon(x.bakiye)}</small>${Math.abs(x.bakiyeBos) >= 0.005 ? `<small class="text-danger" title="İşlem tipi yazılmamış fişlerin bakiyesi (toplama dahil; R ve X sütunlarında yok)">İşlem Tipi Boş ${para(x.bakiyeBos)} ₺</small>` : ''}</td>`
                + `<td>${x.bulgu ? `<a href="#" class="mzi-link mzi-kt-ac" data-h="${esc(x.kod)}" title="Mükerrer · belirsiz · ters bakiye bulgularını aç">${x.bulgu} Bulgu</a>` : chip('Temiz', 'yesil')}<div class="mzi-on-mut">${m.toplam ? `${m.mutabik} / ${m.toplam} Mutabık${m.degil ? ' ' + chip(m.degil + ' Mutabık Değil', 'kirmizi') : ''}${m.bekleyen ? `<small>${m.bekleyen} Yanıt Bekliyor</small>` : ''}` : ''}</div></td><td class="mzi-on-durum">${onayDurum(x)}</td>`
                + `<td class="islem">${is}${x.gecmis.length ? ` <button type="button" class="mzi-dgm mzi-on-gc">Geçmiş (${x.gecmis.length})</button>` : ''}</td></tr>`;
        }).join('') : '<tr><td colspan="9" class="mzi-bos">Seçilen Aşamada Hesap Yok</td></tr>';
        const n = l.filter(x => x.durum === 'Onaylandı').length, nd = l.filter(akista).length, ikili = (b, a) => `${tl(b)}<small>Borç Bakiye</small>${tl(a)}<small>Alacak Bakiye</small>`;
        $('#mziOnAlt').innerHTML = `<tr><td colspan="2" class="sol nw">Toplam · ${l.length} Hesap · ${n} Onaylandı${nd ? ' · ' + nd + ' Onay Akışında' : ''}${l.length !== tum.length ? `<small>${tum.length} Hesaptan Süzüldü</small>` : ''}</td><td class="para">${tl(tb)}<small>Borç</small>${tl(ta)}<small>Alacak</small></td><td class="para">${ikili(rb, ra)}</td><td class="para">${ikili(xb, xa)}</td><td class="para">${ikili(bb, ab)}</td><td>${l.reduce((t, x) => t + x.bulgu, 0)} Bulgu</td><td colspan="2"></td></tr>`;
        onaySecim();
    }
    const onaySecim = () => {
        const sec = V ? V.onay.satirlar.filter(x => onaySec.has(x.kod)) : [], g = sec.filter(gonderilebilir).length;
        $('#mziOnSecili').disabled = !sec.length; $('#mziOnGonder').disabled = !g;
        $('#mziOnSecili').innerHTML = `<i class="fas fa-check-double me-1"></i>Seçilenleri Onayla${sec.length ? ' (' + sec.length + ')' : ''}`; $('#mziOnGonder').innerHTML = `<i class="fas fa-paper-plane me-1"></i>Departmana Gönder${g ? ' (' + g + ')' : ''}`;
    };
    async function islem(uc, govde, sonra) { const d = await post(uc, govde); mesaj(d.success, d.message); if (d.success) { await yukle(); if (sonra) sonra(d); } return d; }
    $('#mziTakip').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; donem = b.dataset.d; onaySec.clear(); MS.sec.clear(); yukle(); });
    $('#mziOnSurec').addEventListener('click', e => { const b = e.target.closest('.mzi-asama'); if (!b || !V) return; const k = b.dataset.k; if (!k) OF.clear(); else if (OF.has(k)) OF.delete(k); else OF.add(k); onayCiz(); });
    $('#mziOnTum').addEventListener('change', e => { onaySec.clear(); if (e.target.checked) (OF.size ? V.onay.satirlar.filter(x => [...OF].some(k => asamaUyar(x, k))) : V.onay.satirlar).filter(secilebilir).forEach(x => onaySec.add(x.kod)); onayCiz(); });
    $('#mziOnSecili').addEventListener('click', () => islem('Onayla', { Kodlar: Array.from(onaySec), Not: $('#mziOnNot').value }, () => { onaySec.clear(); $('#mziOnNot').value = ''; $('#mziOnTum').checked = false; onaySecim(); }));
    $('#mziOnGonder').addEventListener('click', () => akisAc(Array.from(onaySec)));
    let DZ = '';
    $('#mziOnGovde').addEventListener('change', e => { if (!e.target.classList.contains('mzi-on-sec')) return; const k = e.target.closest('tr').dataset.kod; if (e.target.checked) onaySec.add(k); else onaySec.delete(k); onaySecim(); });
    $('#mziOnGovde').addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return; const kod = b.closest('tr').dataset.kod, x = V.onay.satirlar.find(s => s.kod === kod);
        if (b.classList.contains('mzi-on-onay')) islem('Onayla', { Kodlar: [kod], Not: $('#mziOnNot').value }, () => { onaySec.delete(kod); onaySecim(); });
        else if (b.classList.contains('mzi-on-gonder')) akisAc([kod]);
        else if (b.classList.contains('mzi-on-adim')) {
            const karar = b.dataset.k; let not = $('#mziOnNot').value;
            if (karar === 'İade') { not = prompt(`${kod} ${x.ad}: iade gerekçesi (gönderen ${x.gonderen} üzerine düşer)`, ''); if (not === null) return; if (!not.trim()) { mesaj(false, 'İade gerekçesini yazın.'); return; } }
            else if (x.siradaki && !x.bende) { not = prompt(`${kod} ${x.ad}: sıradaki onay ${adimDuz(x.siradakiDepartman, x.siradaki)} üzerinde. Onun adına onay notu (zorunlu)`, not || ''); if (not === null) return; if (!not.trim()) { mesaj(false, 'Başkası adına onay için not yazın.'); return; } }
            islem('OnayAdim', { Kod: kod, Karar: karar, Not: not }, () => { $('#mziOnNot').value = ''; });
        }
        else if (b.classList.contains('mzi-on-geri')) { if (confirm(`${kod} ${x.ad}: ${x.durum === 'Düzeltme Bekliyor' ? 'düzeltme isteği kapatılsın mı?' : akista(x) ? 'onay akışı geri çekilsin mi?' : 'onay geri alınsın mı?'}`)) islem('OnayGeriAl', { Kod: kod, Not: '' }); }
        else if (b.classList.contains('mzi-on-dz')) { DZ = kod; $('#mziDzPill').textContent = `${kod} · ${x.ad} · ${V.donemAd}`; $('#mziDzKisi').innerHTML = '<option value="">İlgili Kişi Seçin</option><option>Muhasebe</option><option>Finans</option>' + kisiSec(''); $('#mziDzNot').value = ''; $('#mziDzSonuc').textContent = ''; ac($('#mziDzModal')); }
        else if (b.classList.contains('mzi-on-gc')) gecmisAc(`${kod} · ${x.ad} · ${V.donemAd}`, x.gecmis);
    });
    $('#mziDzKaydet').addEventListener('click', async () => { const d = await post('OnayDuzeltme', { Kod: DZ, Atanan: $('#mziDzKisi').value, Not: $('#mziDzNot').value }); if (!d.success) { $('#mziDzSonuc').textContent = d.message; return; } bootstrap.Modal.getOrCreateInstance($('#mziDzModal')).hide(); mesaj(true, d.message); yukle(); });

    // ---- Departman Onayına Gönder penceresi: hesap başına onay akışı (sırayla departmanlar, kişi isteğe bağlı; adım ekle · çıkar; en sonda hep Muhasebe), Ortak Akış bütün hesaplara uygulanır
    // 8 Ara 2026 (kullanıcı: "Toplu Mutabakat Gönderim ekranındaki gibi detaylı ve dinamik olsun; talep türü, gönderilecek belgeler, açıklama, öncelik ve tamamlanma tarihi seçilebilsin"):
    //   1 · Ne Gönderilecek (talep türü · belgeler · öncelik · tamamlanma tarihi · açıklama) + Ön İzleme (açılacak görev ya da seçilen belge) + 2 · Kime Gönderilecek (departman ve sorumlu kişi akışı).
    //   Belgeler hesap bazında sunucuda üretilir (MizanIslem/OnayBelge); görevde bağlantı olarak durur ve aynı içerikle açılır.
    let AK = null; const akM = $('#mziAkModal'), AK_EN_COK = 6, AK_GUN = { 'Acil': 0, 'Yüksek': 1, 'Normal': 3, 'Düşük': 7 };
    const akGun = n => { const t = new Date(); t.setDate(t.getDate() + n); return t.toLocaleDateString('sv-SE'); };
    function akGorev(r) {
        const a = r.adimlar[0] || {}, kime = a.kisi || a.departman || 'Departman Seçilmedi', kutu = (ad, v) => `<div class="mzi-kutu"><span>${ad}</span><b>${v}</b></div>`, not = $('#mziAkNot').value.trim();
        const akis = r.adimlar.map((x, i) => `<span class="mzi-adim"><i>${i + 1}</i>${esc(x.departman || 'Departman Seçilmedi')}${x.kisi ? `<em>${esc(x.kisi)}</em>` : ''}</span>`).join('<b>›</b>') + `<b>›</b><span class="mzi-adim son"><i>${r.adimlar.length + 1}</i>Muhasebe</span>`;
        return `<div class="mzi-mg-db"><b>Görev</b> · ${esc(kime)} · Görev Ve Talep Yönetim Merkezi</div><div class="mzi-ozet mzi-ak-gorev">${kutu('Talep Türü', esc(AK.tur))}${kutu('Konu', `${esc(r.kod)} ${esc(r.ad)} · ${esc(V.donemAd)} Mizan Bakiye Onayı`)}${kutu('İlgili Şirket', esc(V.sirket))}${kutu('Görevin Atandığı Kişi', esc(kime))}`
            + `${kutu('Öncelik', chip(AK.oncelik, AK.oncelik === 'Acil' ? 'kirmizi' : AK.oncelik === 'Yüksek' ? 'sari' : ''))}${kutu('Tamamlanma Tarihi', tarih(AK.termin))}${kutu('Bakiye', `${tl(Math.abs(r.bakiye))} · ${yon(r.bakiye)}`)}</div>`
            + `<div class="mzi-bolum">Onay Akışı</div><div class="mzi-akis mzi-ak-sol">${akis}</div><div class="mzi-bolum">Gönderilecek Belgeler</div><div class="mzi-mg-dugmeler">${[...AK.belgeler].map(b => `<button type="button" class="mzi-dgm mzi-ak-bonz" data-b="${b}" title="${b} · Ön İzle"><i class="fas ${MG_BELGE[b] || 'fa-file'} me-1"></i>${b}</button>`).join('') || '<span class="mzi-soluk">Belge Seçilmedi</span>'}</div>`
            + (not ? `<div class="mzi-bolum">Açıklama</div><pre class="mzi-mg-metin">${esc(not)}</pre>` : '');
    }
    async function akOnz() {
        if (!AK) return; const kap = $('#mziAkOnz'); if (!AK.l.some(r => r.kod === AK.onz.kod)) AK.onz.kod = AK.l[0].kod;
        $('#mziAkOnzKod').innerHTML = AK.l.map(r => `<option value="${esc(r.kod)}" ${r.kod === AK.onz.kod ? 'selected' : ''}>${esc(r.kod)} · ${esc(r.ad)}</option>`).join('');
        const r = AK.l.find(x => x.kod === AK.onz.kod), b = AK.onz.belge, sira = ++AK.onzSira; $('#mziAkOnzGorev').classList.toggle('koyu', !b); $('#mziAkOnzExcel').hidden = $('#mziAkOnzPdf').hidden = !b;
        if (!b) { AK.onzVeri = null; kap.innerHTML = akGorev(r); return; }
        kap.innerHTML = '<div class="mzi-bos">Hazırlanıyor…</div>'; const d = await getJ('OnayBelge', { donem, kod: r.kod, belge: b }).catch(() => null); if (!AK || sira !== AK.onzSira) return;
        if (!d || !d.success) { AK.onzVeri = null; kap.innerHTML = `<div class="mzi-bos">${esc((d && d.message) || 'Belge hazırlanamadı.')}</div>`; return; }
        AK.onzVeri = d; kap.innerHTML = belgeHtml(d, {}, 'mziAkOnzTablo');
    }
    const depSec = v => { const l = (V.onay.departmanlar || []).slice(); if (v && !l.includes(v)) l.push(v); return '<option value="">Departman Seçin</option>' + l.map(d => `<option value="${esc(d)}" ${d === v ? 'selected' : ''}>${esc(d)}</option>`).join(''); };
    const akDuzen = as => as.map((a, i) => `<span class="mzi-ak-adim"><i>${i + 1}</i><select class="mzi-ak-dep" data-i="${i}" title="Onaylayacak Departman">${depSec(a.departman)}</select><select class="mzi-ak-kisi" data-i="${i}" title="Departmanda Onaylayacak Kişi (İsteğe Bağlı)"><option value="">Kişi · İsteğe Bağlı</option>${kisiSec(a.kisi)}</select><button type="button" class="mzi-ak-sil" data-i="${i}" title="Adımı Çıkar">×</button></span>`).join('<b>›</b>')
        + `<b>›</b><span class="mzi-adim son" title="Son Onay Muhasebede"><i>${as.length + 1}</i>Muhasebe</span>` + (as.length < AK_EN_COK ? ' <button type="button" class="mzi-dgm mzi-ak-ekle" title="Akışa Departman Ekle"><i class="fas fa-plus me-1"></i>Departman Ekle</button>' : '');
    const akEksik = as => !as.length || as.some(a => !a.departman) ? 'Departman Seçin' : new Set(as.map(a => a.departman)).size !== as.length ? 'Aynı Departman İki Kez' : '';
    function akCiz() {
        const hazir = AK.l.filter(r => !akEksik(r.adimlar)).length, adim = AK.l.reduce((t, r) => t + r.adimlar.length, 0), net = AK.l.reduce((t, r) => t + r.bakiye, 0);
        $('#mziAkPill').textContent = `${V.donemAd} · ${AK.l.length} Hesap`; $('#mziAkOrtak').innerHTML = akDuzen(AK.ortak); $('#mziAkUygula').disabled = !!akEksik(AK.ortak);
        $('#mziAkGovde').innerHTML = AK.l.map(r => { const e = akEksik(r.adimlar); return `<tr data-kod="${esc(r.kod)}"><td class="sol nw"><b>${esc(r.kod)}</b> ${esc(r.ad)}</td><td class="para">${tl(Math.abs(r.bakiye))}<small>${yon(r.bakiye)}</small>${kir(r.bakiyeR, r.bakiyeX, r.bakiyeBos)}</td><td class="sol"><span class="mzi-ak-h">${akDuzen(r.adimlar)}</span></td><td>${e ? chip(e, 'kirmizi') : chip('Hazır', 'yesil')}<small>${r.adimlar.length} Departman</small></td><td><button type="button" class="mzi-dgm mzi-ak-cikar" title="Listeden Çıkar"><i class="fas fa-xmark"></i></button></td></tr>`; }).join('');
        $('#mziAkAlt').innerHTML = `<tr><td class="sol">Toplam · ${AK.l.length} Hesap</td><td class="para">${tl(Math.abs(net))}<small>Net · ${yon(net)}</small></td><td class="sol">${adim} Departman Adımı · Ardından Muhasebe Onayı</td><td>${hazir} Hazır</td><td></td></tr>`;
        $('#mziAkOzet').innerHTML = `<b>${AK.l.length}</b> Hesap · <b>${adim}</b> Departman Adımı ${chip(hazir + ' Hazır', hazir === AK.l.length ? 'yesil' : 'kirmizi')}`;
        const g = $('#mziAkGonder'); g.disabled = hazir !== AK.l.length; g.innerHTML = `<i class="fas fa-paper-plane me-1"></i>Departmana Gönder (${AK.l.length})`;
        const dgm = (l, secili, k) => l.map(t => `<button type="button" class="mzi-dgm${secili === t ? ' koyu' : ''}" data-${k}="${esc(t)}">${esc(t)}</button>`).join('');
        $('#mziAkTur').innerHTML = dgm(V.onay.talepTurleri || ['Departman Onayı'], AK.tur, 'tur'); $('#mziAkOncelik').innerHTML = dgm(V.onay.oncelikler || ['Normal'], AK.oncelik, 'onc');
        $('#mziAkBelge').innerHTML = (V.onay.belgeler || []).map(b => `<div class="mzi-mg-bk${AK.belgeler.has(b) ? ' secili' : ''}"><label><input type="checkbox" value="${b}" ${AK.belgeler.has(b) ? 'checked' : ''}><i class="fas ${MG_BELGE[b] || 'fa-file'}"></i><b>${b}</b></label><button type="button" class="mzi-dgm mzi-ak-bonz" data-b="${b}" title="${b} · Ön İzle"><i class="fas fa-eye"></i></button></div>`).join('');
        const te = $('#mziAkTermin'), kalan = Math.round((new Date(AK.termin + 'T12:00:00') - new Date(akGun(0) + 'T12:00:00')) / 864e5); te.min = akGun(0); if (te.value !== AK.termin) te.value = AK.termin;
        $('#mziAkTerminAd').textContent = !AK.termin ? '' : kalan <= 0 ? 'Bugün' : `${kalan} Gün Sonra`;
        $('#mziAkOzet').innerHTML += ` · <b>${esc(AK.tur)}</b> · Öncelik <b>${esc(AK.oncelik)}</b> · Tamamlanma <b>${tarih(AK.termin)}</b> · <b>${AK.belgeler.size}</b> Belge`;
        if (!AK.onz.belge || !AK.l.some(r => r.kod === AK.onz.kod)) akOnz();
    }
    function akisAc(kodlar) {
        const l = V.onay.satirlar.filter(x => kodlar.includes(x.kod) && gonderilebilir(x)); if (!l.length) { mesaj(false, 'Departmana gönderilecek hesapları seçin.'); return; }
        AK = { l: l.map(x => ({ kod: x.kod, ad: x.ad, bakiye: x.bakiye, bakiyeR: x.bakiyeR, bakiyeX: x.bakiyeX, bakiyeBos: x.bakiyeBos, adimlar: x.oneri.length ? x.oneri.map(a => ({ departman: a.departman, kisi: a.kisi })) : [{ departman: '', kisi: '' }] })), ortak: [{ departman: '', kisi: '' }],
            tur: 'Departman Onayı', oncelik: 'Normal', termin: akGun(AK_GUN.Normal), terminElle: false, belgeler: new Set(), onz: { kod: l[0].kod, belge: '' }, onzSira: 0, onzVeri: null };
        $('#mziAkNot').value = ''; $('#mziAkSonuc').textContent = ''; akCiz(); ac(akM);
    }
    const akListe = el => { const tr = el.closest('tr'); return tr ? AK.l.find(r => r.kod === tr.dataset.kod).adimlar : AK.ortak; };
    akM.addEventListener('change', e => {
        if (!AK) return; const t = e.target, dep = t.classList.contains('mzi-ak-dep');
        if (t.closest('#mziAkBelge')) { if (t.checked) AK.belgeler.add(t.value); else { AK.belgeler.delete(t.value); if (AK.onz.belge === t.value) AK.onz.belge = ''; } akCiz(); return; }
        if (t.id === 'mziAkTermin') { if (t.value) { AK.termin = t.value; AK.terminElle = true; } akCiz(); return; }
        if (t.id === 'mziAkOnzKod') { AK.onz.kod = t.value; akOnz(); return; }
        if (!dep && !t.classList.contains('mzi-ak-kisi')) return; akListe(t)[+t.dataset.i][dep ? 'departman' : 'kisi'] = t.value; akCiz();
    });
    akM.addEventListener('input', e => { if (AK && e.target.id === 'mziAkNot' && !AK.onz.belge) { clearTimeout(akOnz.t); akOnz.t = setTimeout(akOnz, 300); } });
    akM.addEventListener('click', e => {
        if (!AK) return; const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.tur) { AK.tur = b.dataset.tur; akCiz(); }
        else if (b.dataset.onc) { AK.oncelik = b.dataset.onc; if (!AK.terminElle) AK.termin = akGun(AK_GUN[AK.oncelik] ?? 3); akCiz(); }
        else if (b.classList.contains('mzi-ak-bonz')) { AK.onz.belge = b.dataset.b; akOnz(); }
        else if (b.id === 'mziAkOnzGorev') { AK.onz.belge = ''; akOnz(); }
        else if (b.id === 'mziAkOnzExcel' || b.id === 'mziAkOnzPdf') { const d = AK.onzVeri; if (d && $('#mziAkOnzTablo') && window.TabloExcel) TabloExcel[b.id === 'mziAkOnzPdf' ? 'pdf' : 'indir'](`Mizan_${d.kod}_${d.belge.replace(/\s+/g, '_')}`, [{ tablo: '#mziAkOnzTablo', ad: d.belge, baslik: `${d.belge} · ${d.hesap}`, altBaslik: `${d.sirket} · ${d.aralik}` }]); }
        else if (b.classList.contains('mzi-ak-ekle')) { akListe(b).push({ departman: '', kisi: '' }); akCiz(); }
        else if (b.classList.contains('mzi-ak-sil')) { const as = akListe(b); if (as.length > 1) as.splice(+b.dataset.i, 1); else as[0] = { departman: '', kisi: '' }; akCiz(); }
        else if (b.classList.contains('mzi-ak-cikar')) { const kod = b.closest('tr').dataset.kod; AK.l = AK.l.filter(r => r.kod !== kod); if (!AK.l.length) { bootstrap.Modal.getOrCreateInstance(akM).hide(); return; } akCiz(); }
        else if (b.id === 'mziAkUygula') { AK.l.forEach(r => { r.adimlar = AK.ortak.map(a => ({ departman: a.departman, kisi: a.kisi })); }); akCiz(); }
    });
    $('#mziAkGonder').addEventListener('click', async () => {
        if (!AK) return; const d = await post('OnayGonder', { Akislar: AK.l.map(r => ({ Kod: r.kod, Adimlar: r.adimlar.map(a => ({ Departman: a.departman, Kisi: a.kisi })) })), Not: $('#mziAkNot').value, Talep: { Tur: AK.tur, Oncelik: AK.oncelik, Termin: AK.termin, Belgeler: [...AK.belgeler] } });
        if (!d.success) { $('#mziAkSonuc').textContent = d.message; return; }
        bootstrap.Modal.getOrCreateInstance(akM).hide(); mesaj(true, d.message); onaySec.clear(); $('#mziOnTum').checked = false; yukle();
    });

    // ---------------- MUTABAKAT ----------------
    // 7 Ara 2026 (kullanıcı: "Mutabakat sekmesi bu şekilde filtrelenebilir gelsin, işlem tipi de önemli; bu şekilde detaylı olsun, toplu gönderilebilsin"):
    // ortak süzgeç çubuğu (SuzgecCubuk: çoklu seçim, sabit süzgeçler + Tüm Süzgeçler) ve İşlem Tipi (R / X) süzgeci — tek tip seçilince bakiyeler o tipten hesaplanır;
    // ayrıntılı toplu gönderim penceresi (Tahsilat › Toplu Müşteri İletişimi düzeni): kanal, ekler, dönem, bildirilecek bakiye, ek not, önizleme, alıcı listesi.
    // 8 Ara 2026 (kullanıcı: "Mutabakat sekmesini de aynı şekilde aylık takip edilebilir bir yapıda düzenleyelim; bu rakamlara tıkladığımızda o ayın detayını görelim; hangi müşteri veya tedarikçi ile hangi aylarda
    //   mutabakat yapıldığını tek ekran üzerinden takip edebilelim; gönderimleri, gelen yanıtları ve mutabakat detaylarını görüntüleyebilelim; Mutabık · Mutabık Değil · Yanıt Bekleniyor · Gönderilmedi süzülebilsin;
    //   karşı tarafın açıklaması ayrı not alanında, mutabık değilse bildirdiği bakiye ve fark gösterilsin; geçmiş aylar arşivlensin; Kasa, Bankalar gibi Ay Sonu Onayı hesapları burada yazmasın"):
    //   üstte son 12 ayın kutuları (tıklanan ayın kayıtları gelir) · durum şeridi (dört durum, sayılar, süzgeç) · iki görünüm: Aylık Detay (seçili ayın gönderim / yanıt / fark bilgisi) ve 12 Aylık Takip (cari × ay tablosu)
    //   · Mutabakat Detayı penceresi (cari × ay: gönderim, mesaj, yanıt, karşı taraf bakiyesi, fark, işlem geçmişi; aylar arasında gezilir) · Yanıt İşle penceresi (yanıtı muhasebe elle işlerken).
    const MS = { sec: new Set(), sifir: false, gor: 'ay' };
    const MT_OZET = [['Gönderilmedi', ''], ['Yanıt Bekleniyor', 'sari'], ['Mutabık', 'yesil'], ['Mutabık Değil', 'kirmizi']], AY_KISA = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
    // dört durumlu özet: Gönderildi = Yanıt Bekleniyor; kayıt yok · Hazırlandı (bağlantı açılmadı) · Gönderilemedi = Gönderilmedi
    const mtOzet = k => !k ? 'Gönderilmedi' : k.durum === 'Mutabık' || k.durum === 'Mutabık Değil' ? k.durum : k.durum === 'Gönderildi' ? 'Yanıt Bekleniyor' : 'Gönderilmedi';
    const mtAlt = k => !k ? '' : k.durum === 'Hazırlandı' ? 'Hazırlandı · Bağlantı Açılmadı' : k.durum === 'Gönderilemedi' ? 'Gönderilemedi' + (k.not ? ' · ' + k.not : '') : '';
    const mtDurum = x => mtOzet(x.kayit);
    const mtRenk = d => d === 'Mutabık' ? 'yesil' : d === 'Mutabık Değil' || d === 'Gönderilemedi' ? 'kirmizi' : d === 'Gönderildi' || d === 'Yanıt Bekleniyor' ? 'sari' : d === 'Hazırlandı' ? 'mavi' : '';
    const mtKart = x => x.kart || {}, dpt = x => x.tip === 'Departman';
    // süzgeçler: v(x) satırın o alandaki değer(ler)i; biri seçime uyarsa satır geçer. Seçenekler kademelidir (diğer seçimlere uyan satırlardaki değerler + kayıt sayısı).
    const MT_SUZ = [
        { k: 'tip', ad: 'Cari Tipi', v: x => [x.tip] }, { k: 'rx', ad: 'İşlem Tipi', v: x => [x.hareketR ? 'R' : '', x.hareketX ? 'X' : ''] }, { k: 'durum', ad: 'Mutabakat', v: x => [mtDurum(x)] },
        { k: 'temsilci', ad: 'Temsilci', v: x => (x.ilgili || []).map(i => i.ad) }, { k: 'ulke', ad: 'Ülke', v: x => [mtKart(x).ulke] },
        { k: 'sirket', ad: 'Şirket', v: x => [x.sirket] }, { k: 'sinif', ad: 'Cari Sınıfı', v: x => [mtKart(x).sinif] }, { k: 'iliski', ad: 'İlişki Durumu', v: x => [mtKart(x).iliski] }, { k: 'rol', ad: 'Cari Rolü', v: x => [mtKart(x).rol] },
        { k: 'kdurum', ad: 'Kart Durumu', v: x => [mtKart(x).durum] }, { k: 'vadeSarti', ad: 'Vade Şartı', v: x => [mtKart(x).vadeSarti] }, { k: 'bolge', ad: 'Bölge', v: x => [mtKart(x).bolge] },
        { k: 'uyum', ad: 'Mizan ↔ Cari', v: x => [x.tanimsiz ? 'Hesap Tanımsız' : Math.abs(x.fark) < 0.005 ? 'Uyumlu' : 'Farklı'] }, { k: 'yanit', ad: 'Yanıt Kaynağı', v: x => [x.kayit && x.kayit.yanitKaynak ? (x.kayit.yanitKaynak === 'Bağlantı' ? 'Bağlantıdan' : 'Elle İşlendi') : ''] },
        { k: 'yon', ad: 'Bakiye Yönü', v: x => [yon(x.bakiye)] }, { k: 'bagli', ad: 'Bağlı Cari', v: x => [x.es ? 'Var' : 'Yok'] },
        { k: 'eposta', ad: 'E-Posta', v: x => [x.kimeEposta ? 'Var' : 'Yok'] }, { k: 'cep', ad: 'WhatsApp', v: x => [x.kimeCep ? 'Var' : 'Yok'] }];
    const MT_HIZLI = ['tip', 'rx', 'durum', 'temsilci'];
    const MT_PANEL = [{ ad: 'Cari Kart', alanlar: ['ulke', 'bolge', 'sirket', 'sinif', 'iliski', 'rol', 'kdurum'] }, { ad: 'Hesap', alanlar: ['vadeSarti', 'uyum', 'yon', 'bagli', 'yanit'] }, { ad: 'İletişim', alanlar: ['eposta', 'cep'] }];
    const MF2 = { ara: '' }; MT_SUZ.forEach(s => { MF2[s.k] = []; });
    const mtUyar = (x, haric) => MT_SUZ.every(s => s.k === haric || !MF2[s.k].length || s.v(x).some(v => MF2[s.k].includes(v)));
    const mtSecenek = k => { const s = MT_SUZ.find(a => a.k === k), m = new Map(); (V ? V.mutabakat.satirlar : []).filter(x => mtUyar(x, k)).forEach(x => s.v(x).filter(Boolean).forEach(v => m.set(v, (m.get(v) || 0) + 1))); return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'tr')).map(([v, n]) => ({ v, n })); };
    let mtSz = null;
    if (window.SuzgecCubuk) mtSz = window.SuzgecCubuk.kur({ kap: $('#mziMtSuzgec'), alanlar: MT_SUZ, hizli: MT_HIZLI, gruplar: MT_PANEL, secenekler: mtSecenek, F: MF2, ek: $('#mziMtEk'), araYer: 'Cari, Kod, Kişi, Tutar, Not Ara…', degisti: () => { if (V) mutCiz(); } });
    else { $('#mziMtSuzgec').appendChild($('#mziMtEk')); $('#mziMtEk').hidden = false; }
    // İşlem Tipi süzgecinde tek tip seçiliyse (yalnız R ya da yalnız X) bakiyeler o tipin bakiyesidir; ikisi birden ya da hiçbiri seçiliyse toplam
    const mtTek = () => MF2.rx.length === 1 ? MF2.rx[0] : '';
    const mtBk = x => { const t = mtTek(); return t === 'R' ? (x.bakiyeR || 0) : t === 'X' ? (x.bakiyeX || 0) : x.bakiye; };
    const mtCb = x => { const t = mtTek(); return t === 'R' ? (x.cariR || 0) : t === 'X' ? (x.cariX || 0) : x.cariBakiye; };
    // görünür satır: bakiyesi olan ya da kaydı bulunan (12 Aylık Takip'te herhangi bir ayda kaydı olan); 0 ₺ anahtarı hepsini açar
    const mtGorunur = x => MS.sifir || Math.abs(mtBk(x)) >= 0.005 || !!x.kayit || (MS.gor === 'yil' && x.aylar.some(a => a.id));
    const mtAra = x => { const kel = kucuk(MF2.ara).split(/\s+/).filter(Boolean), k = x.kayit || {}; return !kel.length || kel.every(s => kucuk([x.kod, x.ad, x.tip, x.hesapKodu, x.sirket, x.kime, x.kimeEposta, x.kimeCep, (x.ilgili || []).map(i => i.ad).join(' '), mtDurum(x), para(x.bakiye), mtKart(x).ulke, k.yanitAciklama, k.yanitKisi, k.durum].join(' ')).includes(s)); };
    const mtSuz = () => V.mutabakat.satirlar.filter(x => mtGorunur(x) && mtUyar(x) && mtAra(x));
    const mtBag = k => (k.mailLink ? `<a class="mzi-dgm btn mzi-mt-mail" data-id="${k.id}" href="${esc(k.mailLink)}" target="_blank" title="E-posta taslağını aç; açılınca Gönderildi olarak işaretlenir"><i class="fas fa-envelope me-1"></i>E-Posta Aç</a>` : '') + (k.waLink ? ` <a class="mzi-dgm btn mzi-mt-mail" data-id="${k.id}" href="${esc(k.waLink)}" target="_blank" title="WhatsApp'ı hazır mesajla aç; açılınca Gönderildi olarak işaretlenir"><i class="fab fa-whatsapp me-1"></i>WhatsApp Aç</a>` : '');
    const kir = (r, x, bos) => `<small class="mzi-kir">${rx('R')} ${para(r)} ₺</small><small class="mzi-kir">${rx('X')} ${para(x)} ₺</small>${Math.abs(bos || 0) >= 0.005 ? `<small class="mzi-kir text-danger" title="İşlem tipi yazılmamış fişlerin bakiyesi">${rx('')} ${para(bos)} ₺</small>` : ''}`;
    const mtCari = x => `<b class="nw">${esc(x.ad)}</b> ${chip(x.tip, '')}<small>${esc(x.kod)}${x.hesapKodu ? ' · ' + esc(x.hesapKodu) : ''}${x.tanimsiz ? ' · Hesap Tanımsız' : ''} · ${esc(x.sirket)}${x.es ? ' · Bağlı: ' + esc(x.es) : ''}</small>`;
    const mtBkH = (x, bk) => x.hesapKodu ? `<a href="#" class="mzi-link mzi-mv-ac" data-h="${esc(x.hesapKodu)}" title="Muavin detayını aç">${tl(Math.abs(bk))}</a>` : tl(Math.abs(bk));
    // ay kutuları: kırmızı = mutabık olmayan var · sarı = yanıt bekleyen var · yeşil = yanıtların hepsi mutabık · gri = gönderim yok
    const mtAyRenk = t => t.degil ? 'kirmizi' : t.bekleyen ? 'sari' : t.mutabik ? 'yesil' : '';
    const mtAyOzet = t => `${t.mutabik} Mutabık · ${t.degil} Mutabık Değil · ${t.bekleyen} Yanıt Bekleniyor · ${t.gonderilmedi} Gönderilmedi`;
    function mtUstCiz() {
        const tk = V.mutabakat.takip, sc = tk.find(t => t.donem === V.donem), taban = V.mutabakat.satirlar.filter(x => mtGorunur(x) && mtUyar(x, 'durum') && mtAra(x));
        $('#mziMtTakip').innerHTML = tk.map((t, i) => { const ay = +t.donem.slice(5); return `${i && ay === 1 ? `<small>${t.donem.slice(0, 4)}</small>` : ''}<button type="button" data-d="${t.donem}" class="${mtAyRenk(t)}${t.donem === V.donem ? ' secili' : ''}" title="${esc(t.ad + ' · ' + mtAyOzet(t))}">${ay}</button>`; }).join('');
        $('#mziMtTakipOzet').innerHTML = sc ? `<b>${esc(sc.ad)}</b>${chip(sc.mutabik + ' Mutabık', sc.mutabik ? 'yesil' : '')}${chip(sc.degil + ' Mutabık Değil', sc.degil ? 'kirmizi' : '')}${chip(sc.bekleyen + ' Yanıt Bekleniyor', sc.bekleyen ? 'sari' : '')}<span>${sc.gonderilmedi} Gönderilmedi</span>` : '';
        $('#mziMtSurec').innerHTML = `<span class="mzi-pill" style="margin-left:0">${esc(V.donemAd)} · ${tarih(V.donemSonu)} İtibarıyla</span>`
            + MT_OZET.map(([ad, c]) => { const n = taban.filter(x => mtDurum(x) === ad).length; return `<button type="button" class="mzi-asama ${n ? c : ''}${MF2.durum.includes(ad) ? ' secili' : ''}" data-k="${ad}" title="${ad} · Süzmek İçin Tıklayın"><b>${n}</b>${ad}</button>`; }).join('')
            + (MF2.durum.length ? '<button type="button" class="mzi-asama temizle" data-k=""><i class="fas fa-filter-circle-xmark"></i>Temizle</button>' : '')
            + `<span class="mzi-gorunum">${[['ay', 'Aylık Detay', 'fa-list'], ['yil', '12 Aylık Takip', 'fa-table-cells']].map(([g, ad, ik]) => `<button type="button" class="mzi-dgm${MS.gor === g ? ' koyu' : ''}" data-g="${g}"><i class="fas ${ik} me-1"></i>${ad}</button>`).join('')}</span>`;
    }
    // Aylık Detay: seçili ayın kaydı — gönderim (kanal, alıcı, zaman), yanıt (zaman, yanıtlayan, kaynak), karşı tarafın bakiyesi · fark ve açıklaması ayrı sütunlarda
    function mutAyCiz(l) {
        const tek = mtTek(), ds = {}; let tb = 0, tc = 0, tf = 0, ts = 0, tr = 0, tx = 0, tbos = 0, kf = 0, kn = 0;
        $('#mziMtBas').innerHTML = '<tr><th style="width:30px"><input type="checkbox" id="mziMtTum" title="Görünenlerin Hepsini Seç" /></th><th>Cari / Hesap</th><th class="para">Mizan · Cari Bakiyesi</th><th>Kime · İlgili Kişi</th><th>Durum · Gönderim</th><th class="para">Karşı Taraf Bakiyesi · Fark</th><th>Karşı Taraf Notu</th><th>İşlem</th></tr>';
        $('#mziMtGovde').innerHTML = l.length ? l.map(x => {
            const k = x.kayit, d = mtDurum(x), bk = mtBk(x), cb = mtCb(x), fark = Math.round((bk - cb) * 100) / 100, alt = mtAlt(k); tb += bk; tr += x.bakiyeR || 0; tx += x.bakiyeX || 0; tbos += x.bakiyeBos || 0; tc += cb; tf += fark; if (MS.sec.has(x.kod)) ts += bk; ds[d] = (ds[d] || 0) + 1;
            const gonder = ad => `<button type="button" class="mzi-dgm koyu mzi-mt-gonder"><i class="fas fa-paper-plane me-1"></i>${ad}</button>`;
            let is;
            if (!k || k.durum === 'Gönderilemedi') is = gonder(k ? 'Yeniden Gönder' : 'Gönder');
            else if (k.durum === 'Hazırlandı') is = mtBag(k) + ' <button type="button" class="mzi-dgm mzi-mt-durum" data-d="Gönderildi" title="Bağlantıyı açmadan gönderdiyseniz elle işaretleyin">Gönderildi</button>';
            else if (k.durum === 'Gönderildi') is = '<button type="button" class="mzi-dgm koyu mzi-mt-yanit" title="Karşı taraf bağlantıdan yanıtlamadıysa yanıtı elle işleyin"><i class="fas fa-reply me-1"></i>Yanıt İşle</button> ' + mtBag(k);
            else is = gonder('Yeniden Gönder') + ' <button type="button" class="mzi-dgm mzi-mt-yanit">Yanıtı Düzelt</button>';
            if (x.aylar.some(a => a.id)) is += ' <button type="button" class="mzi-dgm mzi-mt-detay" title="Gönderimler, yanıtlar, mesaj ve işlem geçmişi · bütün aylar"><i class="fas fa-clock-rotate-left me-1"></i>Detay</button>';
            const durum = chip(d, mtRenk(d), k ? k.not : '') + (alt ? `<small class="${k.durum === 'Gönderilemedi' ? 'text-danger' : ''}">${esc(alt)}</small>` : '')
                + (k ? `<small>${esc(k.kanal)}${k.aralik ? ' · ' + esc(k.aralik) : ''}${k.bakiyeTip && k.bakiyeTip !== 'T' ? ' · ' + (k.bakiyeTip === 'A' ? 'R Ve X Ayrı' : k.bakiyeTip + ' Bakiyesi') : ''}</small><small>${k.gonderimZamani ? 'Gönderim ' + zaman(k.gonderimZamani) : 'Hazırlık ' + zaman(k.zaman)} · ${esc(k.gonderen)}</small>`
                    + (k.yanitZamani ? `<small>Yanıt ${zaman(k.yanitZamani)}${k.yanitKisi ? ' · ' + esc(k.yanitKisi) : ''}${k.yanitKaynak ? ' · ' + (k.yanitKaynak === 'Bağlantı' ? 'Bağlantıdan' : 'Elle İşlendi') : ''}</small>` : k.durum === 'Gönderildi' ? `<small>${k.bekleyenGun} Gündür Yanıt Bekleniyor</small>` : '')
                    + (k.belgeler ? `<small>Ekler: ${esc(k.belgeler)}</small>` : '') : '') + (x.sonMutabakat ? `<small>Son Mutabakat ${tarih(x.sonMutabakat)}</small>` : '');
            let karsi = '—';
            if (k && k.karsiBakiye != null) { kf += k.fark; kn++; karsi = `${tl(Math.abs(k.karsiBakiye))}<small>${yon(k.karsiBakiye)}</small><small class="${Math.abs(k.fark) >= 0.005 ? 'text-danger' : ''}">Fark ${para(k.fark)} ₺</small><small>Bildirilen ${para(Math.abs(k.bakiye))} ₺</small>`; }
            else if (d === 'Mutabık') karsi = `${tl(Math.abs(k.bakiye))}<small>Bildirilen Bakiye Teyit Edildi</small>`; else if (d === 'Mutabık Değil') karsi = `—<small>Bakiye Bildirilmedi</small><small>Bildirilen ${para(Math.abs(k.bakiye))} ₺</small>`;
            return `<tr data-kod="${esc(x.kod)}"><td><input type="checkbox" class="mzi-mt-sec" ${MS.sec.has(x.kod) ? 'checked' : ''}></td><td class="sol">${mtCari(x)}</td>`
                + `<td class="para">${mtBkH(x, bk)}<small>${tek ? tek + ' Bakiyesi · ' : ''}${yon(bk)}</small>${kir(x.bakiyeR, x.bakiyeX, x.bakiyeBos)}<small class="mzi-cb">Cari ${para(Math.abs(cb))} ₺</small>${Math.abs(fark) < 0.005 ? '<small>Mizanla Uyumlu</small>' : `<small class="text-danger">Mizan ≠ Cari · Fark ${para(fark)} ₺</small>`}</td>`
                + `<td class="sol"><span class="nw">${esc(x.kime || '—')}</span><small>${esc(x.kimeEposta || 'E-Posta Yok')}</small><small class="nw"><i class="fab fa-whatsapp"></i> ${esc(x.kimeCep || 'Cep Yok')}</small>${x.ilgili.map(i => `<small class="mzi-ilg"><b>${esc(i.ad)}</b> · ${esc(i.rol)}${i.eposta ? '' : ' · E-Posta Yok'}</small>`).join('')}</td>`
                + `<td class="mzi-mt-durumh">${durum}</td><td class="para">${karsi}</td><td class="sol wrap mzi-mt-not">${k && k.yanitAciklama ? esc(k.yanitAciklama) : '—'}</td><td class="islem">${is}</td></tr>`;
        }).join('') : '<tr><td colspan="8" class="mzi-bos">Süzgece Uyan Kayıt Yok</td></tr>';
        const dsY = MT_OZET.map(([d]) => d).filter(d => ds[d]).map(d => `${d} ${ds[d]}`).join(' · ');
        $('#mziMtAlt').innerHTML = `<tr><td colspan="2" class="sol">Toplam · ${l.length} Satır${MS.sec.size ? ' · ' + MS.sec.size + ' Seçili · ' + para(ts) + ' ₺' : ''}<small>${dsY}</small></td><td class="para">${tl(tb)}${tek ? `<small>${tek} Bakiyesi</small>` : ''}${kir(tr, tx, tbos)}<small class="mzi-cb">Cari ${para(tc)} ₺</small><small>Fark ${para(tf)} ₺</small></td><td colspan="2"></td><td class="para">${kn ? `${tl(kf)}<small>Fark Toplamı · ${kn} Cari</small>` : '—'}</td><td colspan="2"></td></tr>`;
        const gor = l.filter(x => MS.sec.has(x.kod)).length; $('#mziMtTum').checked = l.length > 0 && gor === l.length; $('#mziMtTum').indeterminate = gor > 0 && gor < l.length;
    }
    // 12 Aylık Takip: cari × ay — ✓ mutabık · ✕ mutabık değil · kum saati yanıt bekleniyor · kağıt uçak hazırlandı (bağlantı açılmadı) · boş gönderim yok; hücre → Mutabakat Detayı, ay başlığı → o ayın Aylık Detay'ı
    const mtAyIkon = a => a.durum === 'Mutabık' ? ['yesil', 'fa-check'] : a.durum === 'Mutabık Değil' ? ['kirmizi', 'fa-xmark'] : a.durum === 'Gönderildi' ? ['sari', 'fa-hourglass-half'] : a.durum === 'Hazırlandı' ? ['mavi', 'fa-paper-plane'] : a.durum === 'Gönderilemedi' ? ['gri', 'fa-triangle-exclamation'] : ['bos', ''];
    function mutYilCiz(l) {
        const tk = V.mutabakat.takip, tek = mtTek(), say = tk.map(() => [0, 0, 0]); let tb = 0, tm = 0, td = 0, tbk = 0;
        $('#mziMtBas').innerHTML = `<tr><th>Cari / Hesap</th><th class="para">Mizan Bakiyesi</th>${tk.map(t => `<th class="mzi-ayb${t.donem === V.donem ? ' secili' : ''}" data-d="${t.donem}" title="${esc(t.ad)} · Ayın Detayını Aç">${AY_KISA[+t.donem.slice(5) - 1]}<small>${t.donem.slice(0, 4)}</small></th>`).join('')}<th>Özet · 12 Ay</th></tr>`;
        $('#mziMtGovde').innerHTML = l.length ? l.map(x => {
            const bk = mtBk(x); let m = 0, dg = 0, b = 0; tb += bk;
            const hucre = x.aylar.map((a, i) => { const [c, ik] = mtAyIkon(a); if (a.ozet === 'Mutabık') { m++; say[i][0]++; } else if (a.ozet === 'Mutabık Değil') { dg++; say[i][1]++; } else if (a.ozet === 'Yanıt Bekleniyor') { b++; say[i][2]++; }
                return `<td class="mzi-ayh${a.donem === V.donem ? ' secili' : ''}"><button type="button" class="mzi-ay ${c}" data-d="${a.donem}" title="${esc(tk[i].ad + ' · ' + (a.durum ? (a.ozet === 'Gönderilmedi' ? a.durum : a.ozet) : 'Gönderim Yok') + ' · Detay İçin Tıklayın')}">${ik ? `<i class="fas ${ik}"></i>` : ''}</button></td>`; }).join('');
            tm += m; td += dg; tbk += b;
            return `<tr data-kod="${esc(x.kod)}"><td class="sol">${mtCari(x)}</td><td class="para">${mtBkH(x, bk)}<small>${tek ? tek + ' Bakiyesi · ' : ''}${yon(bk)}</small></td>${hucre}<td>${m + dg + b ? `<b>${m}</b> / ${m + dg + b} Mutabık${dg ? `<small class="text-danger">${dg} Mutabık Değil</small>` : ''}${b ? `<small>${b} Yanıt Bekleniyor</small>` : ''}` : '<span class="mzi-soluk">Gönderim Yok</span>'}</td></tr>`;
        }).join('') : `<tr><td colspan="${tk.length + 3}" class="mzi-bos">Süzgece Uyan Kayıt Yok</td></tr>`;
        $('#mziMtAlt').innerHTML = `<tr><td class="sol">Toplam · ${l.length} Cari</td><td class="para">${tl(tb)}</td>${say.map(s => `<td class="mzi-ayt" title="Mutabık · Mutabık Değil · Yanıt Bekleniyor">${s[0] + s[1] + s[2] ? `<b class="y">${s[0]}</b><b class="k">${s[1]}</b><b class="s">${s[2]}</b>` : '—'}</td>`).join('')}<td><b>${tm}</b> Mutabık<small>${td} Mutabık Değil · ${tbk} Yanıt Bekleniyor</small></td></tr>`;
    }
    function mutCiz() {
        const l = mtSuz(); mtUstCiz(); if (MS.gor === 'yil') mutYilCiz(l); else mutAyCiz(l);
        $('#mziMtGonder').disabled = !MS.sec.size; $('#mziMtGonder').innerHTML = `<i class="fas fa-paper-plane me-1"></i>Gönder${MS.sec.size ? ' (' + MS.sec.size + ')' : ''}`; $('#mziMtSifir').classList.toggle('secili', MS.sifir);
        $('#mziMtTablo').classList.toggle('yil', MS.gor === 'yil');
    }
    const mtAyaGit = d => { donem = d; MS.gor = 'ay'; MS.sec.clear(); onaySec.clear(); yukle(); };
    $('#mziMtSifir').addEventListener('click', () => { MS.sifir = !MS.sifir; mutCiz(); });
    $('#mziMtTakip').addEventListener('click', e => { const b = e.target.closest('button'); if (b) mtAyaGit(b.dataset.d); });
    $('#mziMtSurec').addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b || !V) return;
        if (b.dataset.g) { MS.gor = b.dataset.g; mutCiz(); return; }
        const k = b.dataset.k, l = !k ? [] : MF2.durum.includes(k) ? MF2.durum.filter(v => v !== k) : MF2.durum.concat(k);
        if (mtSz) mtSz.ayarla('durum', l); else { MF2.durum = l; mutCiz(); }
    });
    $('#mziMtBas').addEventListener('change', e => { if (e.target.id !== 'mziMtTum') return; const l = mtSuz(); if (e.target.checked) l.forEach(x => MS.sec.add(x.kod)); else l.forEach(x => MS.sec.delete(x.kod)); mutCiz(); });
    $('#mziMtBas').addEventListener('click', e => { const th = e.target.closest('.mzi-ayb'); if (th) mtAyaGit(th.dataset.d); });
    $('#mziMtGonder').addEventListener('click', () => mutGonderAc(Array.from(MS.sec)));
    $('#mziMtGovde').addEventListener('change', e => { if (!e.target.classList.contains('mzi-mt-sec')) return; const k = e.target.closest('tr').dataset.kod; if (e.target.checked) MS.sec.add(k); else MS.sec.delete(k); mutCiz(); });
    $('#mziMtGovde').addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return; const kod = b.closest('tr').dataset.kod, x = V.mutabakat.satirlar.find(s => s.kod === kod);
        if (b.classList.contains('mzi-mt-gonder')) mutGonderAc([kod]);
        else if (b.classList.contains('mzi-ay')) detayAc(kod, b.dataset.d);
        else if (b.classList.contains('mzi-mt-detay')) detayAc(kod, V.donem);
        else if (b.classList.contains('mzi-mt-yanit')) yanitAc(x.kayit, x.ad);
        else if (b.classList.contains('mzi-mt-durum')) islem('MutabakatDurum', { Id: x.kayit.id, Durum: b.dataset.d, Not: '' });
    });

    // ---- Mutabakat Detayı: cari × ay — gönderim (kanal, alıcı, mesaj), yanıt (karşı tarafın açıklaması, bakiyesi, fark), işlem geçmişi; üstteki ay kutularıyla aylar arasında gezilir (son 12 ay + kaydı olan eski aylar)
    let MD = null; const mdM = $('#mziMdModal');
    async function detayAc(kod, d) {
        const a = await getJ('MutabakatArsiv', { kod }).catch(() => null); if (!a || !a.success) { mesaj(false, (a && a.message) || 'Mutabakat arşivi alınamadı.'); return; }
        MD = { a, donem: a.aylar.some(x => x.donem === d) ? d : V.donem }; detayCiz(); if (!mdM.classList.contains('show')) ac(mdM);
    }
    function detayCiz() {
        const a = MD.a, ay = a.aylar.find(x => x.donem === MD.donem) || { ad: '', kayitlar: [] }, r = ay.kayitlar[0], k = r && r.kayit, kutu = (b, v) => `<div class="mzi-kutu"><span>${b}</span><b style="white-space:normal">${v}</b></div>`;
        $('#mziMdPill').textContent = `${a.kod} · ${a.ad} · ${a.tip}`;
        $('#mziMdAylar').innerHTML = a.aylar.map((x, i) => { const kk = x.kayitlar[0] && x.kayitlar[0].kayit, oz = mtOzet(kk), mo = +x.donem.slice(5); return `${i === 0 || mo === 1 ? `<small>${x.donem.slice(0, 4)}</small>` : ''}<button type="button" data-d="${x.donem}" class="${kk ? mtRenk(oz === 'Gönderilmedi' ? kk.durum : oz) : ''}${x.donem === MD.donem ? ' secili' : ''}" title="${esc(x.ad + ' · ' + (kk ? (oz === 'Gönderilmedi' ? kk.durum : oz) : 'Gönderim Yok'))}">${mo}</button>`; }).join('');
        $('#mziMdAyOzet').innerHTML = `<b>${esc(ay.ad)}</b>${k ? chip(mtOzet(k), mtRenk(mtOzet(k))) : chip('Gönderim Yok', '')}<span>· ${a.toplamKayit} Gönderim Kaydı · Bütün Aylar</span>`;
        const gonderDgm = ad => `<button type="button" class="mzi-dgm koyu" id="mziMdGonder"><i class="fas fa-paper-plane me-1"></i>${ad}</button>`;
        if (!k) { $('#mziMdGovde').innerHTML = `<div class="mzi-bos">${esc(ay.ad)} İçin Gönderim Yok</div>`; $('#mziMdIslem').innerHTML = gonderDgm('Bu Ay İçin Gönder'); return; }
        const oz = mtOzet(k), alt = mtAlt(k), yanitli = !!k.yanitZamani, gc = ay.kayitlar.flatMap(q => q.kayit.gecmis.map(g => Object.assign({ no: q.kayit.id }, g))).sort((p, q) => String(p.zaman).localeCompare(String(q.zaman))), bag = r.jeton ? `${location.origin}/MizanIslem/MutabakatYanit?k=${r.jeton}` : '';
        $('#mziMdGovde').innerHTML = `<div class="mzi-bolum" style="margin-top:0">Gönderim</div><div class="mzi-fis-izgara">`
            + kutu('Durum', chip(oz, mtRenk(oz)) + (alt ? ` <small class="${k.durum === 'Gönderilemedi' ? 'text-danger' : ''}">${esc(alt)}</small>` : '')) + kutu('Kanal', esc(k.kanal)) + kutu('Kime', `${esc(k.kime || '—')}${k.kimeEposta ? ' · ' + esc(k.kimeEposta) : ''}${k.kimeCep ? ' · ' + esc(k.kimeCep) : ''}`)
            + kutu('Bilgi · İlgili Kişi', esc(k.ilgili || '—')) + kutu('Dönem', esc(k.aralik || ay.ad)) + kutu('Ekler', esc(k.belgeler || '—')) + kutu('Hazırlayan', `${esc(k.gonderen)} · ${zaman(k.zaman)}${k.tekrar ? ' · ' + (k.tekrar + 1) + '. Gönderim' : ''}`)
            + kutu('Gönderim Zamanı', k.gonderimZamani ? zaman(k.gonderimZamani) : 'Bağlantı Açılmadı') + kutu('Bildirilen Bakiye', `${tl(Math.abs(k.bakiye))} ${yon(k.bakiye)}${k.bakiyeTip && k.bakiyeTip !== 'T' ? ' · ' + (k.bakiyeTip === 'A' ? 'R Ve X Ayrı' : k.bakiyeTip) : ''}`) + '</div>'
            + `<div class="mzi-bolum">Yanıt</div><div class="mzi-fis-izgara">` + kutu('Yanıt', yanitli ? chip(k.durum, mtRenk(k.durum)) : k.durum === 'Gönderildi' ? `${k.bekleyenGun} Gündür Yanıt Bekleniyor` : 'Yanıt Yok') + kutu('Yanıt Zamanı', yanitli ? zaman(k.yanitZamani) : '—')
            + kutu('Yanıtlayan', yanitli ? `${esc(k.yanitKisi || '—')}${k.yanitKaynak ? ' · ' + (k.yanitKaynak === 'Bağlantı' ? 'Bağlantıdan' : 'Elle İşlendi') : ''}` : '—')
            + kutu('Karşı Taraf Bakiyesi', k.karsiBakiye != null ? `${tl(Math.abs(k.karsiBakiye))} ${yon(k.karsiBakiye)}` : k.durum === 'Mutabık' ? 'Bildirilen Bakiye Teyit Edildi' : '—') + kutu('Bakiye Farkı', k.fark != null ? `<span class="${Math.abs(k.fark) >= 0.005 ? 'text-danger' : ''}">${tl(k.fark)}</span>` : '—') + '</div>'
            + `<div class="mzi-kutu mb-2"><span>Karşı Taraf Açıklaması</span><b style="white-space:pre-wrap;font-weight:500">${esc(k.yanitAciklama || '—')}</b></div>`
            + (bag ? `<div class="mzi-kutu mb-2"><span>Yanıt Bağlantısı · Karşı Taraf Bu Sayfadan Mutabıkız / Mutabık Değiliz Seçer</span><div class="mzi-md-bag"><input type="text" readonly value="${esc(bag)}" id="mziMdBag" /><button type="button" class="mzi-dgm" id="mziMdKopya"><i class="fas fa-copy me-1"></i>Kopyala</button><a class="mzi-dgm btn" href="${esc(bag)}" target="_blank" rel="noopener"><i class="fas fa-arrow-up-right-from-square me-1"></i>Sayfayı Aç</a></div></div>` : '')
            + `<div class="mzi-bolum">Gönderilen Mesaj</div><div class="mzi-mg-db"><b>${esc(r.konu || 'Konu Yok')}</b></div><pre class="mzi-mg-metin">${esc(r.metin || '—')}</pre>`
            + `<div class="mzi-bolum">İşlem Geçmişi</div><table class="mzi-tablo" id="mziMdTablo" data-dinamik="kapali"><thead><tr><th>Zaman</th><th>Kullanıcı</th><th>İşlem</th><th>Açıklama</th></tr></thead><tbody>`
            + gc.map(g => `<tr><td class="nw">${zaman(g.zaman)}</td><td class="sol">${esc(g.kullanici || '—')}</td><td>${chip(g.islem, /Mutabık$|Gönderildi/.test(g.islem) ? 'yesil' : /Değil|Gönderilemedi/.test(g.islem) ? 'kirmizi' : '')}</td><td class="sol wrap">${esc(g.aciklama || '—')}</td></tr>`).join('')
            + `</tbody><tfoot><tr><td colspan="4" class="sol">Toplam · ${gc.length} İşlem · ${ay.kayitlar.length} Gönderim Kaydı</td></tr></tfoot></table>`;
        $('#mziMdIslem').innerHTML = (yanitli ? '' : mtBag(k) + ' ') + (k.durum === 'Gönderilemedi' ? '' : `<button type="button" class="mzi-dgm${yanitli ? '' : ' koyu'}" id="mziMdYanit"><i class="fas fa-reply me-1"></i>${yanitli ? 'Yanıtı Düzelt' : 'Yanıt İşle'}</button> `) + (yanitli || k.durum === 'Gönderilemedi' ? gonderDgm('Yeniden Gönder') : '');
    }
    mdM.addEventListener('click', async e => {
        if (!MD) return; const b = e.target.closest('button'); if (!b) return;
        if (b.closest('#mziMdAylar')) { MD.donem = b.dataset.d; detayCiz(); }
        else if (b.id === 'mziMdKopya') { const i = $('#mziMdBag'); i.select(); try { await navigator.clipboard.writeText(i.value); } catch (_) { document.execCommand('copy'); } b.innerHTML = '<i class="fas fa-check me-1"></i>Kopyalandı'; }
        else if (b.id === 'mziMdYanit') { const ay = MD.a.aylar.find(x => x.donem === MD.donem); yanitAc(ay.kayitlar[0].kayit, MD.a.ad); }
        else if (b.id === 'mziMdGonder') { const kod = MD.a.kod, d = MD.donem; bootstrap.Modal.getOrCreateInstance(mdM).hide(); if (d !== V.donem) { donem = d; MS.sec.clear(); onaySec.clear(); await yukle(); } mutGonderAc([kod]); }
    });
    const detayYenile = () => { if (MD && mdM.classList.contains('show')) detayAc(MD.a.kod, MD.donem); };

    // ---- Yanıt İşle: karşı taraf yanıt bağlantısını kullanmadıysa (telefon, e-posta, kaşeli form) muhasebe yanıtı elle işler — sonuç, karşı tarafın bildirdiği bakiye (fark kendiliğinden), yanıtlayan, açıklama
    let YN = null; const ynM = $('#mziYnModal');
    function yanitCiz() {
        $$('#mziYnSecim button').forEach(b => b.classList.toggle('secili', b.dataset.s === YN.sonuc)); $('#mziYnFarkSatir').hidden = YN.sonuc !== 'd';
        const v = parseFloat($('#mziYnKarsi').value), kb = isNaN(v) ? null : ($('#mziYnYon').value === 'A' ? -v : v), f = kb == null ? null : Math.round((YN.bakiye - kb) * 100) / 100;
        $('#mziYnFark').innerHTML = f == null ? '—' : `<span class="${Math.abs(f) >= 0.005 ? 'text-danger' : ''}">${tl(f)}</span>`;
    }
    function yanitAc(k, ad) {
        YN = { id: k.id, bakiye: k.bakiye, sonuc: k.durum === 'Mutabık Değil' ? 'd' : k.durum === 'Mutabık' ? 'm' : '' };
        $('#mziYnPill').textContent = `${ad} · ${k.donemAd}`; $('#mziYnBildirilen').innerHTML = `${tl(Math.abs(k.bakiye))} ${yon(k.bakiye)}`;
        $('#mziYnKarsi').value = k.karsiBakiye != null ? Math.abs(k.karsiBakiye).toFixed(2) : ''; $('#mziYnYon').value = (k.karsiBakiye != null ? k.karsiBakiye : k.bakiye) < 0 ? 'A' : 'B';
        $('#mziYnKisi').value = k.yanitKisi || k.kime || ''; $('#mziYnNot').value = k.yanitAciklama || ''; $('#mziYnSonuc').textContent = ''; yanitCiz(); ac(ynM);
    }
    $('#mziYnSecim').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !YN) return; YN.sonuc = b.dataset.s; yanitCiz(); });
    ynM.addEventListener('input', e => { if (YN && (e.target.id === 'mziYnKarsi' || e.target.id === 'mziYnYon')) yanitCiz(); });
    $('#mziYnKaydet').addEventListener('click', async () => {
        if (!YN) return; if (!YN.sonuc) { $('#mziYnSonuc').textContent = 'Mutabık ya da Mutabık Değil seçin.'; return; }
        const v = parseFloat($('#mziYnKarsi').value), red = YN.sonuc === 'd', kb = !red || isNaN(v) ? null : ($('#mziYnYon').value === 'A' ? -v : v);
        const d = await post('MutabakatDurum', { Id: YN.id, Durum: red ? 'Mutabık Değil' : 'Mutabık', Not: $('#mziYnNot').value, KarsiBakiye: kb, YanitKisi: $('#mziYnKisi').value });
        if (!d.success) { $('#mziYnSonuc').textContent = d.message; return; }
        bootstrap.Modal.getOrCreateInstance(ynM).hide(); mesaj(true, d.message); await yukle(); detayYenile();
    });

    // ---- toplu gönderim penceresi: 1 · Ne Gönderilecek (kanal, belge, dönem, bakiye, bilgi, ek not, mesaj) · Önizleme · 2 · Kime Gönderilecek
    const MG_DONEM = [['aylik', 'Aylık'], ['son3', 'Son 3 Aylık Dönem'], ['son6', 'Son 6 Aylık Dönem'], ['yillik', 'Yıllık'], ['ozel', 'Özel Tarih Aralığı'], ['guncel', 'Güncel Bakiye']];
    // 7 Ara 2026 (kullanıcı: "işlem tipi ayrı seçilsin; belge türleri buna istinaden ayrı seçilsin; X ve R ortak mı belgede gönderilsin yoksa ayrı ayrı mı, seçilebilir olsun"):
    //   İşlem Tipi (R · X; R = R + Y) ve Belge Düzeni (ortak = R + X tek belgede · ayrı = R ve X için ayrı belge) ayrı seçilir; belge türleri yalnız Bildirim · Talep · Ekstre. mgTip: R | X | T (ortak) | A (ayrı)
    // 8 Ara 2026 (kullanıcı: "Belge seçeneklerine Muavin Detayı seçeneğini de ekleyelim"): dördüncü belge
    const MG_BELGE = { 'Cari Bakiye Bildirimi': 'fa-file-circle-check', 'Cari Mutabakat Talebi': 'fa-scale-balanced', 'Cari Ekstre': 'fa-file-lines', 'Muavin Detayı': 'fa-table-list' };
    const MG_DUZEN = [['ortak', 'R Ve X Ortak · Tek Belge'], ['ayri', 'R Ve X Ayrı Ayrı Belge']];
    const mgTip = () => MG.tipler.size === 1 ? [...MG.tipler][0] : MG.duzen === 'ayri' ? 'A' : 'T';
    const mgTipAd = () => ({ R: 'R', X: 'X', T: 'R + X · Ortak', A: 'R Ve X · Ayrı Ayrı' })[mgTip()];
    const mgBk = h => { const tp = mgTip(); return tp === 'A' ? `<span class="nw">${rx('R')} ${tl(Math.abs(h.r))}</span><small>${yon(h.r)}</small><span class="nw">${rx('X')} ${tl(Math.abs(h.x))}</span><small>${yon(h.x)}</small>` : `${tl(Math.abs(h.bildirilecek))}<small>${tp === 'T' ? 'R + X' : tp} · ${yon(h.bildirilecek)}</small>`; };
    let MG = null, mgZ = null, mgSira = 0;
    const mgGonderim = () => ({ DonemTur: MG.donemTur, Bas: MG.bas, Bit: MG.bit, BakiyeTip: mgTip() === 'A' ? 'T' : mgTip(), IslemTipleri: [...MG.tipler], BelgeDuzeni: MG.duzen, Belgeler: [...MG.belgeler], Kanallar: [...MG.kanallar], Mesaj: MG.mesajElle ? $('#mziMgMesaj').value : '', EkNot: $('#mziMgNot').value, EkIlgili: $('#mziMgEk').value, Kalemler: MG.l.map(x => ({ Kod: x.kod, Kime: MG.kime[x.kod] || '' })) });
    const mgSonucYaz = (ok, m) => { const e = $('#mziMgSonuc'); e.textContent = m || ''; e.className = ok ? 'text-success' : 'text-danger'; };
    // ön hazırlık (kayıt yazmaz): alıcı, kanal uygunluğu, dönem hareketi, bildirilecek bakiye, mesaj
    async function mgHazirlik() {
        if (!MG) return; const sira = ++mgSira, d = await post('MutabakatHazirlik', { Gonderim: mgGonderim() }); if (!MG || sira !== mgSira) return;
        if (!d.success) { mgSonucYaz(false, d.message); return; }
        MG.hz = d; mgCiz(); mgOnz();
    }
    const mgTazele = () => { clearTimeout(mgZ); mgZ = setTimeout(mgHazirlik, 450); };
    const mgKayit = kod => MG.sonuc && (MG.sonuc.find(r => r.kod === kod) || {}).kayit;
    function mgCiz() {
        const hz = MG.hz, S = hz ? hz.satirlar : [], bitti = !!MG.sonuc, kap = bitti ? 'disabled' : '', say = k => S.reduce((t, x) => t + (x[k] || 0), 0);
        $('#mziMgPill').textContent = `${V.donemAd} · ${MG.l.length} Satır`;
        $$('#mziMgKanal input').forEach(i => { i.checked = MG.kanallar.has(i.value); i.disabled = bitti; });
        const tp = mgTip(), ayriNot = tp === 'A' ? 'R · X' : '', adet = { 'Cari Bakiye Bildirimi': ayriNot, 'Cari Mutabakat Talebi': ayriNot, 'Cari Ekstre': ayriNot, 'Muavin Detayı': ayriNot };
        $('#mziMgBelge').innerHTML = Object.keys(MG_BELGE).map(b => `<div class="mzi-mg-bk${MG.belgeler.has(b) ? ' secili' : ''}"><label><input type="checkbox" value="${b}" ${MG.belgeler.has(b) ? 'checked' : ''} ${kap}><i class="fas ${MG_BELGE[b]}"></i><b>${b}</b></label>${adet[b] ? `<small>${adet[b]}</small>` : ''}<button type="button" class="mzi-dgm mzi-mg-bonz" data-b="${b}" title="${b} · Önizle"><i class="fas fa-eye"></i></button></div>`).join('');
        $('#mziMgDonem').innerHTML = MG_DONEM.map(([k, ad]) => `<button type="button" class="mzi-dgm${MG.donemTur === k ? ' koyu' : ''}" data-d="${k}" ${kap}>${ad}</button>`).join('') + (MG.donemTur === 'ozel' ? `<input type="date" id="mziMgBas" value="${esc(MG.bas)}" ${kap}><input type="date" id="mziMgBit" value="${esc(MG.bit)}" ${kap}>` : '') + `<span class="mzi-mg-aralik">${hz ? esc(hz.aralik.ad) : ''}</span>`;
        $('#mziMgBakiye').innerHTML = ['R', 'X'].map(k => `<button type="button" class="mzi-dgm mzi-mg-tip ${k.toLowerCase()}${MG.tipler.has(k) ? ' secili' : ''}" data-t="${k}" ${kap} title="${k === 'R' ? 'R İşlemleri (R + Y)' : 'X İşlemleri'}"><i class="fas ${MG.tipler.has(k) ? 'fa-square-check' : 'fa-square'}"></i>${k}</button>`).join('')
            + `<span class="mzi-mg-duzen" title="İki işlem tipi seçiliyken: belgeler ortak mı, ayrı ayrı mı">${MG_DUZEN.map(([k, ad]) => `<button type="button" class="mzi-dgm${MG.duzen === k && MG.tipler.size === 2 ? ' koyu' : ''}" data-z="${k}" ${bitti || MG.tipler.size < 2 ? 'disabled' : ''}>${ad}</button>`).join('')}</span>` + (hz ? `<span class="mzi-mg-rxt">${rx('R')} <b>${para(hz.toplam.r)} ₺</b> ${rx('X')} <b>${para(hz.toplam.x)} ₺</b> <span class="mzi-rx t">T</span> <b>${para(hz.toplam.t)} ₺</b></span>` : '');
        $('#mziMgEk').disabled = $('#mziMgNot').disabled = $('#mziMgMesaj').disabled = bitti;
        const eW = MG.kanallar.has('WhatsApp'), eE = MG.kanallar.has('E-posta');
        $('#mziMgGovde').innerHTML = S.length ? S.map(h => {
            const x = MG.l.find(r => r.kod === h.kod) || {}, dep = h.tip === 'Departman', k = mgKayit(h.kod), kisiler = x.kisiler || [], tek = kisiler.find(p => p.ad === h.alici.ad);
            const alici = k ? `<span class="nw">${esc(k.kime || '—')}</span>` : dep ? `<select class="mzi-mg-kime"><option value="">Kişi Seçin</option>${kisiSec(h.alici.ad)}</select>` : kisiler.length > 1 ? `<select class="mzi-mg-kime">${kisiler.map(p => `<option value="${esc(p.ad)}" ${p.ad === h.alici.ad ? 'selected' : ''}>${esc(p.ad)}${p.unvan ? ' · ' + esc(p.unvan) : ''}</option>`).join('')}</select>` : `<span class="nw">${esc(h.alici.ad || '—')}</span>${tek && tek.unvan ? `<small>${esc(tek.unvan)}</small>` : ''}`;
            const wa = h.alici.cep ? `<span class="nw${eW ? '' : ' mzi-soluk'}">${esc(h.alici.cep)}</span>` : `<span class="nw ${eW ? 'text-danger' : 'mzi-soluk'}">Cep Yok</span>`;
            const ep = h.alici.eposta ? `<span class="${eE ? '' : 'mzi-soluk'}">${esc(h.alici.eposta)}</span>` : dep && h.alici.ad ? '<span class="mzi-soluk">Adres Posta Programında</span>' : `<span class="nw ${eE ? 'text-danger' : 'mzi-soluk'}">E-Posta Yok</span>`;
            const durum = k ? chip(k.durum, mtRenk(k.durum), k.not) + `<small>${esc(k.kanal)}</small>` : chip(h.durum, h.durum === 'Hazır' ? 'yesil' : 'kirmizi', h.neden) + (h.neden ? `<small>${esc(h.neden)}</small>` : '');
            const is = k ? (mtBag(k) || '—') : `<button type="button" class="mzi-dgm mzi-mg-sonz"><i class="fas fa-eye me-1"></i>Önizle</button> <button type="button" class="mzi-dgm mzi-mg-sil" title="Listeden Çıkar"><i class="fas fa-xmark"></i></button>`;
            return `<tr data-kod="${esc(h.kod)}" class="${MG.onz.kod === h.kod ? 'onz' : ''}"><td class="sol"><b class="nw">${esc(h.ad)}</b> ${chip(h.tip, dep ? 'mavi' : '')}<small>${esc(h.kod)}${dep ? ' · ' + esc(h.departman) : h.hesapKodu ? ' · ' + esc(h.hesapKodu) : ''} · ${esc(h.sirket)}</small></td><td class="sol">${alici}</td><td>${wa}</td><td>${ep}</td><td class="sol">${esc(h.ilgili || '—')}</td>`
                + `<td><b>${h.hareket}</b><small class="nw">R ${h.hareketR} · X ${h.hareketX}</small></td><td class="para">${mgBk(h)}</td><td>${chip(h.sonDurum || 'Gönderilmedi', mtRenk(h.sonDurum))}${h.sonMutabakat ? `<small>Son ${tarih(h.sonMutabakat)}</small>` : ''}</td><td>${durum}</td><td class="islem">${is}</td></tr>`;
        }).join('') : `<tr><td colspan="10" class="mzi-bos">${hz ? 'Satır Yok' : 'Hazırlanıyor…'}</td></tr>`;
        const hazir = S.filter(h => h.durum === 'Hazır').length;
        $('#mziMgAlt').innerHTML = S.length ? `<tr><td colspan="5" class="sol">Toplam · ${S.length} Satır · ${hazir} Hazır</td><td><b>${say('hareket')}</b><small class="nw">R ${say('hareketR')} · X ${say('hareketX')}</small></td><td class="para">${mgTip() === 'A' ? `<span class="nw">${rx('R')} ${tl(say('r'))}</span><br><span class="nw">${rx('X')} ${tl(say('x'))}</span>` : tl(say('bildirilecek'))}</td><td colspan="3"></td></tr>` : '';
        $('#mziMgSay').textContent = `${S.length} Satır`;
        $('#mziMgOzet').innerHTML = `<b>${S.length}</b> Satır · İşlem Tipi <b>${mgTipAd()}</b> · <b>${MG.belgeler.size * (mgTip() === 'A' ? 2 : 1)}</b> Belge · Dönem <b>${hz ? esc(hz.aralik.ad) : ''}</b> · Kanal <b>${[...MG.kanallar].join(' + ') || '—'}</b> ${chip(hazir + ' Hazır', hazir ? 'yesil' : 'kirmizi')}`;
        const g = $('#mziMgHazirla'); g.disabled = bitti || !hazir; g.innerHTML = `<i class="fas fa-paper-plane me-1"></i>Gönder (${hazir})`;
    }
    // ek belge önizleme: ekstre (devir + hareketler + yürüyen bakiye), bakiye bildirimi, mutabakat talebi — Excel / PDF ekrandaki tablodan
    // tid: tablonun kimliği (Excel / PDF ekrandaki tablodan alınır) — mutabakat ön izlemesi, departman onayı ön izlemesi ve belge penceresi ayrı kimlik kullanır
    function belgeHtml(d, h, tid) {
        // g: belgenin işlem tipi — '' = ortak (R + X birlikte), 'R' / 'X' = yalnız o işlem tipi (tek tip seçimi ya da ayrı düzen); ayrı belgede öbür işlem tipinin rakamı YER ALMAZ
        tid = tid || 'mziMgOnzTablo'; const g = d.gorunum || '', bas = `<div class="mzi-mg-db"><b>${esc(d.belgeAd || d.belge)}</b> · ${esc(d.hesap)} · ${esc(d.aralik)}</div>`;
        if (d.tur === 'ekstre' || d.tur === 'muavin') {
            // Muavin Detayı: ekstrenin fiş ayrıntılı hâli — alt hesap, çek no · vade ve fişi oluşturan sütunlarıyla
            // (ön izleme kutusu dar: muavinde tarih + fiş no, tür · ref + çek no · vade ve açıklama + oluşturan aynı hücrede alt alta — bilgi eksilmez, yatay kaydırma olmaz)
            const mv = d.tur === 'muavin', n = 5;
            const fis = x => x.yevNo && d.hesapKodu ? `<a href="#" class="mzi-link mzi-fis-ac" data-h="${esc(x.hesapKodu || d.hesapKodu)}" data-y="${esc(x.yevNo)}" title="Yevmiye fişini aç">${esc(x.yevNo)}</a>` : esc(x.yevNo || '—');
            return bas + `<table class="mzi-tablo${mv ? ' mzi-mv-belge' : ''}" id="${tid}" data-dinamik="kapali"><thead><tr>${mv ? '<th>Tarih · Yev. No</th><th>Hesap</th>' : '<th>Tarih</th><th>Yev. No</th>'}${mv ? '<th>Tür · Ref<br>Çek No · Vade</th><th>Açıklama<br>Oluşturan</th>' : '<th>Tür · Ref</th><th>Açıklama</th>'}<th>İşlem<br>Tipi</th><th class="para">Borç (₺)</th><th class="para">Alacak (₺)</th><th class="para">Bakiye (₺)</th></tr></thead><tbody><tr class="devir"><td colspan="${n}" class="sol">Devir</td><td class="para">—</td><td class="para">—</td><td class="para">${tl(d.devir)}</td></tr>`
                + d.satirlar.map(x => `<tr>${mv ? `<td class="nw">${tarih(x.tarih)}<small>${fis(x)}</small></td>` : `<td class="nw">${tarih(x.tarih)}</td><td class="nw">${fis(x)}</td>`}${mv ? `<td class="sol">${esc(x.hesapKodu || '—')}<small>${esc(x.hesapAdi || '')}</small></td>` : ''}<td>${esc(x.tur)}<small class="nw">${esc(x.ref || '—')}</small>${mv && (x.cekNo || x.vade) ? `<small>${[x.cekNo ? 'Çek ' + esc(x.cekNo) : '', x.vade ? 'Vade ' + tarih(x.vade) : ''].filter(Boolean).join(' · ')}</small>` : ''}</td><td class="sol wrap">${esc(x.aciklama || '—')}${mv ? `<small>${esc(x.kullanici || '—')}</small>` : ''}</td><td>${rx(x.islemTipi)}</td><td class="para">${x.borc ? tl(x.borc) : '—'}</td><td class="para">${x.alacak ? tl(x.alacak) : '—'}</td><td class="para">${tl(x.bakiye)}</td></tr>`).join('')
                + `</tbody><tfoot><tr><td colspan="${n}" class="sol">Toplam · ${d.satirlar.length} Hareket · ${yon(d.kapanis)}</td><td class="para">${tl(d.toplamBorc)}</td><td class="para">${tl(d.toplamAlacak)}</td><td class="para">${tl(d.kapanis)}</td></tr></tfoot></table>`;
        }
        const o = d.ozet, kol = g ? [g] : ['R', 'X', 'Toplam'], deg = (r, x, t) => g === 'R' ? [r] : g === 'X' ? [x] : [r, x, t];
        const sat = (ad, r, x, t) => `<tr><td class="sol">${ad}</td>${deg(r, x, t).map(v => `<td class="para">${tl(v)}</td>`).join('')}</tr>`;
        const tablo = `<table class="mzi-tablo" id="${tid}" data-dinamik="kapali"><thead><tr><th>Kalem</th>${kol.map(k => `<th class="para">${k}</th>`).join('')}</tr></thead><tbody>${sat('Devir', o.devirR, o.devirX, o.devirT)}${sat('Dönem Hareketi (Net)', o.r - o.devirR, o.x - o.devirX, o.t - o.devirT)}${sat('Dönem Sonu Bakiyesi', o.r, o.x, o.t)}`
            + `${!g && Math.abs(o.bos) >= 0.005 ? `<tr><td class="sol">İşlem Tipi Yazılmamış Fişler (Toplama Dahil)</td><td class="para">—</td><td class="para">—</td><td class="para">${tl(o.bos)}</td></tr>` : ''}</tbody><tfoot><tr><td class="sol">Bildirilen · ${esc(d.bakiyeTuru)} · ${yon(d.bildirilecek)}</td><td colspan="${kol.length}" class="para">${tl(Math.abs(d.bildirilecek))}</td></tr></tfoot></table>`;
        // talep metni: ortak / tek tip belgede gönderim mesajı; ayrı düzende belgenin kendi işlem tipine göre kısa bildirim (mesajda iki bakiye birlikte yazdığı için belgeye konmaz)
        const cumle = `${d.sirket} kayıtlarına göre ${tarih(d.bit)} tarihi itibarıyla ${d.hesap} hesabı ${para(Math.abs(d.bildirilecek))} ₺ ${d.bildirilecek > 0 ? 'BORÇ' : d.bildirilecek < 0 ? 'ALACAK' : 'SIFIR'} bakiye vermektedir (${d.bakiyeTuru}).\n\nKayıtlarınızla karşılaştırıp mutabık olup olmadığınızı bildirmenizi rica ederiz.`;
        const alt = d.tur === 'talep' ? '<div class="mzi-mg-yanit"><span>☐ Mutabıkız</span><span>☐ Mutabık Değiliz · Fark: ……………… ₺</span><span>Kaşe · İmza · Tarih</span></div>'
            : g ? `<div class="mzi-mg-yanit"><span>${g === 'R' ? o.hareketR : o.hareketX} Hareket · ${g}</span></div>` : `<div class="mzi-mg-yanit"><span>${o.hareket} Hareket · R ${o.hareketR} · X ${o.hareketX}</span><span>Dönem Borç ${para(o.donemBorc)} ₺</span><span>Dönem Alacak ${para(o.donemAlacak)} ₺</span></div>`;
        return bas + (d.tur === 'talep' ? `<pre class="mzi-mg-metin">${esc(d.bakiyeTip === 'A' ? cumle : h.mesaj)}</pre>` : '') + tablo + alt;
    }
    async function mgOnz() {
        const kap = $('#mziMgOnz'), hz = MG && MG.hz; if (!hz || !hz.satirlar.length) { kap.innerHTML = '<div class="mzi-bos">Önizlenecek Satır Yok</div>'; return; }
        if (!hz.satirlar.some(r => r.kod === MG.onz.kod)) MG.onz.kod = hz.satirlar[0].kod;
        $('#mziMgOnzKod').innerHTML = hz.satirlar.map(r => `<option value="${esc(r.kod)}" ${r.kod === MG.onz.kod ? 'selected' : ''}>${esc(r.kod)} · ${esc(r.ad)}</option>`).join('');
        const h = hz.satirlar.find(r => r.kod === MG.onz.kod), b = MG.onz.belge; $('#mziMgOnzMesaj').classList.toggle('koyu', !b); $('#mziMgOnzExcel').hidden = $('#mziMgOnzPdf').hidden = !b;
        $$('#mziMgGovde tr').forEach(t => t.classList.toggle('onz', t.dataset.kod === MG.onz.kod));
        if (!b) { MG.onzVeri = null; kap.innerHTML = `<div class="mzi-mg-db"><b>Mesaj</b> · ${esc(h.alici.ad || 'Alıcı Seçilmedi')}${h.alici.eposta ? ' · ' + esc(h.alici.eposta) : ''}${h.alici.cep ? ' · ' + esc(h.alici.cep) : ''}</div><pre class="mzi-mg-metin">${esc(h.mesaj)}</pre>`; return; }
        const sira = ++MG.onzSira, ayri = mgTip() === 'A', d = await post('MutabakatBelge', { Kod: h.kod, Kime: MG.kime[h.kod] || '', Belge: b, Gorunum: ayri ? MG.onz.gor : '', Gonderim: mgGonderim() }); if (!MG || sira !== MG.onzSira) return;
        if (!d.success) { MG.onzVeri = null; kap.innerHTML = `<div class="mzi-bos">${esc(d.message || 'Belge hazırlanamadı.')}</div>`; return; }
        // ayrı düzen: R ve X belgeleri ayrı; hangisinin önizlendiği üstteki düğmelerden seçilir
        MG.onzVeri = d; kap.innerHTML = (ayri ? `<div class="mzi-mg-gor">${['R', 'X'].map(g => `<button type="button" class="mzi-dgm mzi-mg-gorb${MG.onz.gor === g ? ' koyu' : ''}" data-g="${g}">${g} Belgesi</button>`).join('')}</div>` : '') + belgeHtml(d, h);
    }
    function mutGonderAc(kodlar) {
        const l = V.mutabakat.satirlar.filter(x => kodlar.includes(x.kod)); if (!l.length) { mesaj(false, 'Mutabakat gönderilecek satırları seçin.'); return; }
        MG = { l, kime: {}, donemTur: V.donemSonu < new Date().toLocaleDateString('sv-SE') ? 'aylik' : 'guncel', bas: V.donem + '-01', bit: V.donemSonu, tipler: new Set(mtTek() ? [mtTek()] : ['R', 'X']), duzen: 'ortak', belgeler: new Set(), kanallar: new Set(['E-posta']), mesajElle: false, hz: null, sonuc: null, onz: { kod: l[0].kod, belge: '', gor: 'R' }, onzSira: 0, onzVeri: null };
        $('#mziMgMesaj').value = V.mutabakat.sablon; $('#mziMgNot').value = ''; $('#mziMgEk').innerHTML = '<option value="">Ek Bilgi Kişisi Yok</option>' + kisiSec(''); mgSonucYaz(true, ''); $('#mziMgOnz').innerHTML = ''; $('#mziMgOnzKod').innerHTML = '';
        mgCiz(); ac($('#mziMutModal')); mgHazirlik();
    }
    const mgM = $('#mziMutModal');
    mgM.addEventListener('change', e => {
        if (!MG || MG.sonuc) return; const t = e.target;
        if (t.closest('#mziMgKanal')) { if (t.checked) MG.kanallar.add(t.value); else MG.kanallar.delete(t.value); mgHazirlik(); }
        else if (t.closest('#mziMgBelge')) { if (t.checked) MG.belgeler.add(t.value); else MG.belgeler.delete(t.value); mgHazirlik(); }
        else if (t.id === 'mziMgBas' || t.id === 'mziMgBit') { MG[t.id === 'mziMgBas' ? 'bas' : 'bit'] = t.value; if (MG.bas && MG.bit) mgHazirlik(); }
        else if (t.id === 'mziMgEk') mgHazirlik();
        else if (t.classList.contains('mzi-mg-kime')) { MG.kime[t.closest('tr').dataset.kod] = t.value; mgHazirlik(); }
    });
    mgM.addEventListener('change', e => { if (MG && e.target.id === 'mziMgOnzKod') { MG.onz.kod = e.target.value; mgOnz(); } });
    mgM.addEventListener('input', e => { if (!MG || MG.sonuc) return; if (e.target.id === 'mziMgMesaj') { MG.mesajElle = true; mgTazele(); } else if (e.target.id === 'mziMgNot') mgTazele(); });
    mgM.addEventListener('click', e => {
        if (!MG) return; const b = e.target.closest('button'); if (!b) return;
        if (b.classList.contains('mzi-mg-bonz')) { MG.onz.belge = b.dataset.b; mgOnz(); }
        else if (b.id === 'mziMgOnzMesaj') { MG.onz.belge = ''; mgOnz(); }
        else if (b.classList.contains('mzi-mg-gorb')) { MG.onz.gor = b.dataset.g; mgOnz(); }
        else if (b.id === 'mziMgOnzExcel' || b.id === 'mziMgOnzPdf') { const d = MG.onzVeri; if (d && $('#mziMgOnzTablo') && window.TabloExcel) TabloExcel[b.id === 'mziMgOnzPdf' ? 'pdf' : 'indir'](`Mutabakat_${d.kod}_${(d.belgeAd || d.belge).replace(/[\s·+]+/g, '_')}`, [{ tablo: '#mziMgOnzTablo', ad: d.belge + (d.gorunum ? ' ' + d.gorunum : ''), baslik: `${d.belgeAd || d.belge} · ${d.ad}`, altBaslik: `${d.hesap} · ${d.aralik}` }]); }
        else if (b.classList.contains('mzi-mg-sonz')) { MG.onz.kod = b.closest('tr').dataset.kod; mgOnz(); }
        else if (MG.sonuc) return;
        else if (b.closest('#mziMgDonem') && b.dataset.d) { MG.donemTur = b.dataset.d; mgCiz(); mgHazirlik(); }
        else if (b.closest('#mziMgBakiye') && b.dataset.t) { const t = b.dataset.t; if (!MG.tipler.has(t)) MG.tipler.add(t); else if (MG.tipler.size > 1) MG.tipler.delete(t); mgCiz(); mgHazirlik(); }   // en az bir işlem tipi seçili kalır
        else if (b.closest('#mziMgBakiye') && b.dataset.z) { MG.duzen = b.dataset.z; mgCiz(); mgHazirlik(); }
        else if (b.classList.contains('mzi-mg-sil')) { const kod = b.closest('tr').dataset.kod; MG.l = MG.l.filter(x => x.kod !== kod); delete MG.kime[kod]; if (!MG.l.length) { bootstrap.Modal.getOrCreateInstance(mgM).hide(); return; } mgHazirlik(); }
    });
    // gönder: yalnız Hazır satırlar kayda geçer; her satırda E-Posta Aç / WhatsApp Aç bağlantısı çıkar (gerçek gönderim yok)
    $('#mziMgHazirla').addEventListener('click', async () => {
        if (!MG || MG.sonuc || !MG.hz) return; const hazir = MG.hz.satirlar.filter(h => h.durum === 'Hazır').map(h => h.kod), g = mgGonderim(); g.Kalemler = g.Kalemler.filter(k => hazir.includes(k.Kod)); if (!g.Kalemler.length) return;
        const d = await post('MutabakatHazirla', { Gonderim: g }); mgSonucYaz(d.success, d.message);
        if (d.sonuclar && d.sonuclar.length) { MG.sonuc = d.sonuclar; MS.sec.clear(); await yukle(); mgCiz(); }
    });
    // e-posta / WhatsApp bağlantısı açılınca gönderim "Gönderildi" olur (Tahsilat kalıbı)
    document.addEventListener('click', async e => {
        const a = e.target.closest('.mzi-mt-mail'); if (!a) return; const d = await post('MutabakatDurum', { Id: +a.dataset.id, Durum: 'Gönderildi' }); if (!d.success) return;
        mesaj(true, d.message); await yukle(); detayYenile(); if (MG && MG.sonuc && mgM.classList.contains('show')) { MG.sonuc = MG.sonuc.map(r => ({ kod: r.kod, kayit: (V.mutabakat.satirlar.find(s => s.kod === r.kod) || {}).kayit || r.kayit })); mgCiz(); }
    });

    // ---------------- BAĞLI CARİLER ----------------
    function bagliCiz() {
        const b = V.bagli; let ta = 0, tb = 0, tm = 0;
        const kart = k => `<b>${esc(k.ad)}</b><small>${esc(k.kod)} · ${esc(k.hesapKodu || 'Hesap Tanımsız')} · ${esc(k.sirket)}</small>`, mv = (k, v) => k.hesapKodu ? `<a href="#" class="mzi-link mzi-mv-ac" data-h="${esc(k.hesapKodu)}" title="Muavin detayını aç">${tl(v)}</a>` : tl(v), mc = d => d ? chip(d, mtRenk(d)) : chip('Gönderilmedi', '');
        $('#mziBgGovde').innerHTML = b.ciftler.length ? b.ciftler.map((c, i) => {
            ta += c.alacak; tb += c.borc; tm += c.mahsup; const kn = c.kontrol;
            return `<tr data-i="${i}"><td class="sol">${kart(c.musteri)}</td><td class="sol">${kart(c.tedarikci)}</td><td>${c.vknAyni ? chip('Aynı', 'yesil') : chip('Farklı', 'kirmizi', c.musteri.vkn + ' ≠ ' + c.tedarikci.vkn)}<small>${esc(c.musteri.vkn || '—')}</small></td><td class="para">${mv(c.musteri, c.alacak)}</td><td class="para">${mv(c.tedarikci, c.borc)}</td><td class="para">${tl(Math.abs(c.net))}<small>${c.net > 0 ? 'Net Alacaklıyız' : c.net < 0 ? 'Net Borçluyuz' : 'Kapalı'}</small></td><td class="para">${c.mahsup ? tl(c.mahsup) : '—'}</td>`
                + `<td>${mc(c.musteri.mutabakat)}<small>Müşteri</small>${mc(c.tedarikci.mutabakat)}<small>Tedarikçi</small></td><td>${kn ? (kn.degisti ? chip('Kontrolden Sonra Değişti', 'sari', `Kontroldeki tutarlar: ${para(kn.alacak)} / ${para(kn.borc)}`) : chip('Kontrol Edildi', 'yesil', kn.not)) + `<small>${esc(kn.kullanici)} · ${zaman(kn.zaman)}</small>${kn.not ? `<small>${esc(kn.not)}</small>` : ''}` : chip('Kontrol Bekliyor', '')}</td>`
                + `<td class="islem"><button type="button" class="mzi-dgm yesil mzi-bg-kontrol"><i class="fas fa-check me-1"></i>Kontrol Edildi</button> <button type="button" class="mzi-dgm mzi-bg-mut"><i class="fas fa-paper-plane me-1"></i>Mutabakat Gönder</button></td></tr>`;
        }).join('') : '<tr><td colspan="10" class="mzi-bos">Bağlı Cari Yok</td></tr>';
        $('#mziBgAlt').innerHTML = `<tr><td colspan="3" class="sol">Toplam · ${b.ciftler.length} Bağlı Cari</td><td class="para">${tl(ta)}</td><td class="para">${tl(tb)}</td><td class="para">${tl(Math.abs(ta - tb))}</td><td class="para">${tl(tm)}</td><td colspan="3"></td></tr>`;
        $('#mziBgAday').innerHTML = b.adaylar.length ? b.adaylar.map((a, i) => `<tr data-i="${i}"><td class="sol">${kart(a.musteri)}</td><td class="sol">${kart(a.tedarikci)}</td><td>${chip(a.neden, 'sari')}</td><td class="para">${tl(a.alacak)}</td><td class="para">${tl(a.borc)}</td><td><button type="button" class="mzi-dgm koyu mzi-bg-aday"><i class="fas fa-link me-1"></i>Bağla</button></td></tr>`).join('') : '<tr><td colspan="6" class="mzi-bos">Vergi Numarası ya da Adı Aynı Olan Bağsız Kart Yok</td></tr>';
        const sec = (l, bos) => `<option value="">${bos}</option>` + l.map(k => `<option value="${esc(k.kod)}">${esc(k.kod)} · ${esc(k.ad)}${k.vkn ? ' · ' + esc(k.vkn) : ''}</option>`).join('');
        $('#mziBgM').innerHTML = sec(b.musteriler, 'Müşteri Kartı Seçin'); $('#mziBgT').innerHTML = sec(b.tedarikciler, 'Tedarikçi Kartı Seçin');
    }
    const bagla = (m, t) => { if (!m || !t) { mesaj(false, 'Bir müşteri ve bir tedarikçi kartı seçin.'); return; } if (confirm(`${m} ↔ ${t} kartları birbirine bağlansın mı? İki kartın rolü Çift Rol olur.`)) islem('BagliBagla', { MusteriKodu: m, TedarikciKodu: t }); };
    $('#mziBgBagla').addEventListener('click', () => bagla($('#mziBgM').value, $('#mziBgT').value));
    $('#mziBgAday').addEventListener('click', e => { const b = e.target.closest('.mzi-bg-aday'); if (!b) return; const a = V.bagli.adaylar[+b.closest('tr').dataset.i]; bagla(a.musteri.kod, a.tedarikci.kod); });
    $('#mziBgGovde').addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return; const c = V.bagli.ciftler[+b.closest('tr').dataset.i];
        if (b.classList.contains('mzi-bg-kontrol')) { const not = prompt(`${c.musteri.ad}: kontrol notu (isteğe bağlı)`, ''); if (not === null) return; islem('BagliKontrol', { MusteriKodu: c.musteri.kod, TedarikciKodu: c.tedarikci.kod, Not: not }); }
        else if (b.classList.contains('mzi-bg-mut')) { sekmeAc('mutabakat'); mutGonderAc([c.musteri.kod, c.tedarikci.kod]); }
    });

    // ---------------- ortak tıklamalar ----------------
    document.addEventListener('click', e => {
        const a = e.target.closest('.mzi-fis-ac, .mzi-mv-ac, .mzi-kt-ac, .btn-detail, .mzi-excel'); if (!a) return;
        if (a.classList.contains('btn-detail')) { muavinAc(a.dataset.hesapkodu, false); return; }   // pencereyi data-bs-toggle açar
        e.preventDefault();
        if (a.classList.contains('mzi-fis-ac')) fisAc(a.dataset.h, a.dataset.y);
        else if (a.classList.contains('mzi-mv-ac')) muavinAc(a.dataset.h, true);
        else if (a.classList.contains('mzi-kt-ac')) kontrolAc(a.dataset.h || '');
        else excel(a.dataset.dosya, a.dataset.tablo, a.dataset.ad, a.dataset.baslik, a.dataset.pdf === '1');
    });

    // ---------------- hesap belgesi penceresi (8 Ara 2026) ----------------
    // Departman onayına eklenen belge (Cari Bakiye Bildirimi · Cari Mutabakat Talebi · Cari Ekstre · Muavin Detayı) görevdeki bağlantıdan bu pencerede açılır; alttaki düğmeler aynı hesabın öbür belgelerine geçer.
    let BL = null; const blM = $('#mziBlModal');
    async function belgeAc(kod, belge) {
        BL = null; $('#mziBlBaslik').textContent = belge; $('#mziBlPill').textContent = kod; $('#mziBlDiger').innerHTML = ''; $('#mziBlGovde').innerHTML = '<div class="mzi-bos">Hazırlanıyor…</div>'; if (!blM.classList.contains('show')) ac(blM);
        const d = await getJ('OnayBelge', { donem, kod, belge }).catch(() => null);
        if (!d || !d.success) { $('#mziBlGovde').innerHTML = `<div class="mzi-bos">${esc((d && d.message) || 'Belge hazırlanamadı.')}</div>`; return; }
        BL = d; $('#mziBlPill').textContent = `${d.hesap} · ${d.sirket} · ${d.aralik}`; $('#mziBlGovde').innerHTML = belgeHtml(d, {}, 'mziBlTablo');
        $('#mziBlDiger').innerHTML = Object.keys(MG_BELGE).map(b => `<button type="button" class="mzi-dgm mzi-bl-diger${b === belge ? ' koyu' : ''}" data-b="${b}"><i class="fas ${MG_BELGE[b]} me-1"></i>${b}</button>`).join(' ');
    }
    blM.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b || !BL) return;
        if (b.classList.contains('mzi-bl-diger')) belgeAc(BL.kod, b.dataset.b);
        else if ((b.id === 'mziBlExcel' || b.id === 'mziBlPdf') && $('#mziBlTablo') && window.TabloExcel) TabloExcel[b.id === 'mziBlPdf' ? 'pdf' : 'indir'](`Mizan_${BL.kod}_${BL.belge.replace(/\s+/g, '_')}`, [{ tablo: '#mziBlTablo', ad: BL.belge, baslik: `${BL.belge} · ${BL.hesap}`, altBaslik: `${BL.sirket} · ${BL.aralik}` }]);
    });

    // görev bağlantısı: ?donem=yyyy-MM (onay dönemi) · ?hesap=KOD&belge=AD (hesap belgesi penceresi)
    const qp = new URLSearchParams(location.search), ilk = qp.get('sekme'); if (/^\d{4}-\d{2}$/.test(qp.get('donem') || '')) donem = qp.get('donem');
    if (['onay', 'mutabakat', 'bagli'].includes(ilk)) sekmeAc(ilk);
    if (qp.get('hesap') && qp.get('belge')) belgeAc(qp.get('hesap'), qp.get('belge'));
    // görev bağlantısı: /Rapor28?muavin=KOD[&mtip=R,Y|hepsi][&mara=arama][&msec=yevNo,…] → Muavin Detayı gönderildiği görünümle açılır
    const mk = qp.get('muavin');
    if (mk) { const tp = qp.get('mtip'); muavinAc(mk, true, { tip: !tp || tp === 'hepsi' ? [] : tp.split(',').filter(t => ['R', 'Y', 'X', 'Boş'].includes(t)), ara: qp.get('mara') || '', sec: (qp.get('msec') || '').split(',').filter(Boolean), gorev: qp.has('mtip'),
        kaynak: (qp.get('mkay') || '').split(',').filter(k => k === 'Manuel' || k === 'Modul'), mk: qp.has('mmk') ? (qp.get('mmk') || '').split(',').filter(s => s && s !== '1') : null }); }   /* mkay: kayıt kaynağı süzgeci · mmk: Manuel Kayıt Kontrolü açık (1) ya da seçili sonuçlar */
})();
