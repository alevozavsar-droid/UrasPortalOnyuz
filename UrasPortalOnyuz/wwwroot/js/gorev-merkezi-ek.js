// ============================================================
// GÖREV, BİLDİRİM VE TALEP YÖNETİM MERKEZİ · EK SEKMELER — 8 Ara 2026 kapsamlı yapı. Çekirdek (window.GM): gorev-merkezi.js; bu dosya GM.sekmeler'e kaydolur.
// Sekmeler: Yönetim Özeti · Aylık Takvim (gün / hafta / ay / yıl) · Toplantı Yönetimi · Sabit Ve Periyodik Görevler (Görev Kütüphanesi · Son 12 Ay Takibi · Beyanname Takibi ·
//           Ay Sonu Kapanışı · Tatil Günleri) · Personel Görev Tanımları (sorumluluk kartı · pozisyon şablonları) · Personel / Departman Performans Analizi (karne · ağırlıklar).
// Dönem: görevin termin ayı (termini yoksa talep ayı). Geçmiş dönem üretilmez: kaydı olmayan ay "·" (Kayıt Yok), dönemi gelmeyen ay "—" görünür.
// Sunucu işlemleri: /GorevMerkezi/EkIslem (Data/GorevMerkeziEk.cs) — sabitKaydet · sabitKapsam · tanimKaydet · sablonKaydet · sablonSil · agirlikKaydet · tatilKaydet · toplanti…
// ============================================================
(function () {
    'use strict';
    const GM = window.GM; if (!GM) return;
    const { $, $$, esc, metin, tarih, zaman, kucuk, kisalt, chip, kutu, mesaj, ekPost, sure, yuzde, tl, AYLAR, ayAd, donemAd, gunEkle, gunFark, OLCUT, durumAd, durumRenk, sonucRenk, puanRenk, puanYaz, olc } = GM;
    const V = () => GM.V, yon = () => !!GM.V.yonetici;
    const iki = n => String(n).padStart(2, '0');
    const ayKay = (ay, n) => { const d = new Date(+ay.slice(0, 4), +ay.slice(5, 7) - 1 + n, 1); return `${d.getFullYear()}-${iki(d.getMonth() + 1)}`; };
    const simdi = () => new Date().toLocaleString('sv-SE').slice(0, 16);
    const isler = () => V().gorevler.filter(g => g.durum !== 'İptal' && g.tur !== 'Toplantı');
    const gAy = g => (g.termin || g.tarih || '').slice(0, 7);
    const GUN = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
    const haftaGun = s => (new Date(s + 'T12:00:00').getDay() + 6) % 7;
    const secenek = (l, secili, bos) => GM.secenekler(l, secili, bos);
    const td = (v, ic, sinif) => `<td${sinif ? ` class="${sinif}"` : ''} data-v="${v == null ? '' : v}">${ic}</td>`;

    // ---------------- ortak: dönem seçimi · sıralama · dışa aktarım · panel ----------------
    const DONEM = [['tumu', 'Tüm Dönemler'], ['buAy', 'Bu Ay'], ['gecenAy', 'Geçen Ay'], ['buYil', 'Bu Yıl'], ['son12', 'Son 12 Ay']];
    const donemAdi = k => (DONEM.find(d => d[0] === k) || DONEM[0])[1];
    function donemFn(k) { const b = V().bugun.slice(0, 7), o = ayKay(b, -1), a = ayKay(b, -11); return k === 'buAy' ? g => gAy(g) === b : k === 'gecenAy' ? g => gAy(g) === o : k === 'buYil' ? g => gAy(g).slice(0, 4) === b.slice(0, 4) : k === 'son12' ? g => gAy(g) >= a && gAy(g) <= b : () => true; }
    const donemDgm = (secili, oz) => DONEM.map(([k, a]) => `<button type="button" class="mzi-asama${k === secili ? ' secili' : ''}" data-${oz}="${k}">${a}</button>`).join('');
    const dgmler = (l, secili, oz) => l.map(([k, a]) => `<button type="button" class="mzi-asama${k === secili ? ' secili' : ''}" data-${oz}="${k}">${a}</button>`).join('');
    // başlığa tıklayınca sıralama (gm-sirali tablolar): 1. tık artan · 2. tık azalan · 3. tık ilk sıra
    const sirDeger = h => {
        if (!h) return ''; if (h.dataset.v != null) { const n = Number(h.dataset.v); return h.dataset.v !== '' && isFinite(n) ? n : kucuk(h.dataset.v); }
        const t = h.textContent.trim(), m = /^(\d{2})\.(\d{2})\.(\d{4})/.exec(t); if (m) return `${m[3]}-${m[2]}-${m[1]}`;
        const s = /^%?\s*-?\d[\d.]*(,\d+)?/.exec(t); if (s) { const n = Number(s[0].replace(/[%\s.]/g, '').replace(',', '.')); if (isFinite(n)) return n; }
        return kucuk(t);
    };
    document.addEventListener('click', e => {
        const th = e.target.closest('table.gm-sirali > thead th'); if (!th || th.dataset.sirasiz != null) return;
        const tablo = th.closest('table'), tb = tablo.tBodies[0], i = th.cellIndex, satirlar = Array.from(tb.rows).filter(r => r.cells.length > 1); if (satirlar.length < 2) return;
        satirlar.forEach((r, n) => { if (r.dataset.n == null) r.dataset.n = n; });
        const yn = tablo.dataset.sk === String(i) ? (tablo.dataset.sy === '1' ? -1 : 0) : 1; tablo.dataset.sk = yn ? String(i) : ''; tablo.dataset.sy = String(yn);
        $$('thead .ok', tablo).forEach(o => o.remove()); if (yn) th.insertAdjacentHTML('beforeend', `<span class="ok">${yn > 0 ? '▲' : '▼'}</span>`);
        const kars = (a, b) => typeof a === 'number' && typeof b === 'number' ? a - b : typeof a === 'number' ? -1 : typeof b === 'number' ? 1 : String(a).localeCompare(String(b), 'tr');
        satirlar.sort((a, b) => (yn ? kars(sirDeger(a.cells[i]), sirDeger(b.cells[i])) * yn : 0) || a.dataset.n - b.dataset.n);
        satirlar.forEach(r => tb.appendChild(r));
    });
    const cikti = (sel, ad) => `<span class="mzi-gorunum"><button type="button" class="mzi-dgm" data-xl="${sel}" data-ad="${esc(ad)}"><i class="fas fa-file-excel me-1"></i>Excel</button><button type="button" class="mzi-dgm" data-pdf="${sel}" data-ad="${esc(ad)}"><i class="fas fa-file-pdf me-1"></i>PDF</button></span>`;
    const dosyaAd = s => String(s).replace(/ı/g, 'i').replace(/İ/g, 'I').replace(/ş/g, 's').replace(/Ş/g, 'S').replace(/ğ/g, 'g').replace(/Ğ/g, 'G').replace(/ü/g, 'u').replace(/Ü/g, 'U').replace(/ö/g, 'o').replace(/Ö/g, 'O').replace(/ç/g, 'c').replace(/Ç/g, 'C').replace(/[^A-Za-z0-9]+/g, '_');
    document.addEventListener('click', e => {
        const b = e.target.closest('[data-xl],[data-pdf]'); if (!b) return; const sel = b.dataset.xl || b.dataset.pdf;
        if (!window.TabloExcel || !$(sel)) { mesaj(false, 'Dışa aktarılacak tablo yok.'); return; }
        TabloExcel[b.dataset.pdf ? 'pdf' : 'indir']('Gorev_Merkezi_' + dosyaAd(b.dataset.ad), [{ tablo: sel, ad: b.dataset.ad.slice(0, 28), baslik: 'Görev, Bildirim ve Talep Yönetim Merkezi · ' + b.dataset.ad, altBaslik: V().kullanici }]);
    });
    // panel: üst şerit + gövde; arama kutusuna yazılırken yalnız gövde yenilenir (odak kaybolmaz)
    function panelCiz(kap, serit, govde) {
        const e = document.activeElement, yaziyor = e && kap.contains(e) && e.matches('input[type="text"]') && $('.gm-pg', kap);
        if (!yaziyor) kap.innerHTML = `<div class="mzi-kart"><div class="mzi-surec gm-secim">${serit}</div><div class="gm-pg"></div></div>`;
        $('.gm-pg', kap).innerHTML = govde;
    }
    const tablo = (id, bas, govde, alt, sinif) => `<section class="gm-kaydir"><table class="mzi-tablo gm-cizgili gm-sar ${sinif == null ? 'gm-sirali' : sinif}" id="${id}" data-dinamik="kapali"><thead><tr>${bas.map(b => `<th>${b}</th>`).join('')}</tr></thead><tbody>${govde || `<tr><td colspan="${bas.length}" class="mzi-bos">Kayıt Yok</td></tr>`}</tbody><tfoot><tr>${alt}</tr></tfoot></table></section>`;
    const hatirlatmaAc = h => { if (!h) return; if (h.id.startsWith('TP-')) toplantiAc(+h.id.slice(3)); else GM.dtAc(h.id); };

    // ============================================================ YÖNETİM ÖZETİ
    const OZ = { dn: 'tumu', kr: 'sirket', fn: () => true }; let OZK = [];
    const KR = [['sirket', 'Şirket'], ['departman', 'Departman'], ['personel', 'Personel'], ['donem', 'Dönem']];
    const krAnahtar = { sirket: g => g.sirket || 'Şirket Seçilmedi', departman: g => g.departman || 'Departman Yok', personel: g => GM.sorumlu(g) || 'Atanmamış', donem: g => gAy(g) };
    function ozetCiz() {
        const v = V(), b = v.bugun, fn = donemFn(OZ.dn), l = isler().filter(fn), o = olc(l), pazar = gunEkle(b, 6 - haftaGun(b)); OZ.fn = fn;
        const tp = (v.ek.toplantilar || []).filter(t => t.durum === 'Planlandı' && t.tarih.slice(0, 10) >= b).sort((x, y) => x.tarih.localeCompare(y.tarih));
        const bugunFn = g => g.acik && g.termin === b, haftaFn = g => g.acik && !!g.termin && g.termin >= b && g.termin <= pazar, yasalFn = g => g.acik && !!g.yasalSon && gunFark(g.yasalSon, b) <= 30, say = f => l.filter(f).length;
        OZK = [
            ['Toplam Görev', o.n, `${o.acik} Açık · ${o.tamam} Tamamlandı`, '#334155', () => true],
            ['Sabit Görevler', o.sabitN, `${say(g => g.sinif === 'Sabit' && g.acik)} Açık`, '#334155', g => g.sinif === 'Sabit'],
            ['Ek Görevler', o.ekN, `${say(g => g.sinif !== 'Sabit' && g.acik)} Açık`, '#334155', g => g.sinif !== 'Sabit'],
            ['Açık Görevler', o.acik, `${say(g => g.durum === 'Bekliyor')} Bekliyor`, '#2563eb', g => g.acik],
            ['Bugün Tamamlanması Gerekenler', say(bugunFn), tarih(b), '#eab308', bugunFn],
            ['Bu Hafta Tamamlanması Gerekenler', say(haftaFn), `${tarih(b)} – ${tarih(pazar)}`, '#eab308', haftaFn],
            ['Geciken Görevler', o.gecAcik, `${o.gecTamam} Geç Tamamlandı`, '#dc2626', g => g.gecikti],
            ['Onay Bekleyenler', o.onayBek, `${say(g => g.durum === 'Onay Bekliyor' && g.onayBende)} Sizin Onayınızda`, '#eab308', g => g.durum === 'Onay Bekliyor'],
            ['Revize Bekleyenler', o.revizeBek, `${o.revizeli} Görev Revize Gördü`, '#dc2626', g => g.durum === 'Revize İstendi'],
            ['Tamamlanan Görevler', o.tamam, `Zamanında ${yuzde(o.zamaninda)}`, '#16a34a', g => g.durum === 'Tamamlandı'],
            ['Yaklaşan Toplantılar', tp.length, tp.length ? zaman(tp[0].tarih) : 'Planlı Toplantı Yok', '#9333ea', 'toplanti'],
            ['Yaklaşan Yasal Yükümlülükler', say(yasalFn), `${say(g => g.acik && g.yasalGecikti)} Süresi Geçti`, '#dc2626', yasalFn],
            ['Genel Tamamlanma Oranı', yuzde(o.tamamOran), `${o.tamam} / ${o.n} Görev`, '#16a34a', g => g.durum === 'Tamamlandı'],
            ['Genel Performans Puanı', o.puan == null ? '—' : o.puan.toLocaleString('tr-TR'), o.yasalGec ? `${o.yasalGec} Yasal Gecikme` : 'Yasal Gecikme Yok', '#334155', 'performans']];
        const m = new Map(); l.forEach(g => { const k = krAnahtar[OZ.kr](g); if (!m.has(k)) m.set(k, []); m.get(k).push(g); });
        const sat = Array.from(m.entries()).map(([k, gl]) => ({ k, ad: OZ.kr === 'donem' ? ayAd(k) : k, o: olc(gl, OZ.kr === 'personel' ? GM.agirlikBul(k) : null) })).sort((x, y) => OZ.kr === 'donem' ? y.k.localeCompare(x.k) : y.o.n - x.o.n || x.ad.localeCompare(y.ad, 'tr'));
        const hucreler = x => `<td>${x.n}</td><td>${x.sabitN}</td><td>${x.ekN}</td><td>${x.acik}</td><td${x.gecAcik ? ' class="gm-kirmizi"' : ''}>${x.gecAcik}</td><td>${x.onayBek}</td><td>${x.revizeBek}</td><td>${x.tamam}</td>${td(x.tamamOran, yuzde(x.tamamOran))}${td(x.zamaninda, yuzde(x.zamaninda))}<td${x.yasalGec ? ' class="gm-kirmizi"' : ''}>${x.yasalGec}</td>${td(x.puan, x.puan == null ? '—' : `<span class="gm-puan ${puanRenk(x.puan)}">${x.puan.toLocaleString('tr-TR')}</span>`)}`;
        const krAd = (KR.find(x => x[0] === OZ.kr) || KR[0])[1], hat = v.ek.hatirlatmalar || [];
        $('#gmOzet').innerHTML = `<div class="mzi-kart"><div class="mzi-surec gm-secim"><span class="gm-etiket">Dönem</span>${donemDgm(OZ.dn, 'ozdn')}<span class="ayrac"></span><span class="gm-etiket">Karşılaştırma</span>${dgmler(KR, OZ.kr, 'ozkr')}${cikti('#gmOzTablo', 'Yönetim Özeti')}</div></div>
            <div class="gm-kpi">${OZK.map((k, i) => `<div data-kpi="${i}" style="--k:${k[3]}" title="${esc(k[0])} · Listeyi Aç"><div class="l">${k[0]}</div><div class="v">${k[1]}</div><div class="s">${k[2]}</div></div>`).join('')}</div>
            <div class="gm-iki"><div class="mzi-kart">${tablo('gmOzTablo', [krAd, 'Toplam Görev', 'Sabit', 'Ek', 'Açık', 'Geciken', 'Onay Bekleyen', 'Revize Bekleyen', 'Tamamlanan', 'Tamamlanma Oranı', 'Zamanında Tamamlama', 'Yasal Gecikme', 'Performans Puanı'],
                sat.map(s => `<tr class="gm-tikla" data-kr="${esc(s.k)}" title="Görevleri Aç"><td class="sol"><b>${esc(s.ad)}</b></td>${hucreler(s.o)}</tr>`).join(''), `<td class="sol">Toplam · ${sat.length} ${krAd}</td>${hucreler(o)}`)}</div>
            <div class="mzi-kart"><div class="mzi-kart-b">Hatırlatmalar<span class="gm-soluk">${hat.length} Kayıt</span></div><div class="gm-hat">${hat.length ? hat.map((h, i) => `<a href="#" data-h="${i}"><span>${chip(h.tur, h.renk)}</span><em>${metin(h.metin)}</em>${h.tarih ? `<small>${tarih(h.tarih)}</small>` : ''}</a>`).join('') : '<div class="mzi-bos">Hatırlatma Yok</div>'}</div></div></div>`;
    }
    const ozetListe = (ad, kosul) => { const fn = OZ.fn; GM.listeAc('tumu', { ozel: { ad: ad + (OZ.dn === 'tumu' ? '' : ' · ' + donemAdi(OZ.dn)), fn: g => g.durum !== 'İptal' && g.tur !== 'Toplantı' && fn(g) && kosul(g) } }); };
    $('#gmOzet').addEventListener('click', e => {
        const t = e.target, dn = t.closest('[data-ozdn]'), kr = t.closest('[data-ozkr]'), kpi = t.closest('[data-kpi]'), tr = t.closest('tr[data-kr]'), h = t.closest('a[data-h]');
        if (dn) { OZ.dn = dn.dataset.ozdn; ozetCiz(); } else if (kr) { OZ.kr = kr.dataset.ozkr; ozetCiz(); }
        else if (kpi) { const k = OZK[+kpi.dataset.kpi]; if (typeof k[4] === 'string') GM.sekmeAc(k[4]); else ozetListe(k[0], k[4]); }
        else if (tr) { const k = tr.dataset.kr, a = krAnahtar[OZ.kr]; ozetListe(`${(KR.find(x => x[0] === OZ.kr) || KR[0])[1]} · ${OZ.kr === 'donem' ? ayAd(k) : k}`, g => a(g) === k); }
        else if (h) { e.preventDefault(); hatirlatmaAc(V().ek.hatirlatmalar[+h.dataset.h]); }
    });

    // ============================================================ PERSONEL / DEPARTMAN PERFORMANS ANALİZİ
    const PF = { dn: 'tumu', sirket: '' };
    const olcutHucre = (o, k) => o.d[k] == null ? td('', '<span class="gm-soluk" title="Değerlendirilecek Görev Yok · Puana Katılmaz">—</span>') : td(o.d[k], `<span title="${o.pay[k][0]} / ${o.pay[k][1]} Görev">${yuzde(o.d[k])}</span>`);
    const perfListe = () => { const fn = donemFn(PF.dn); return isler().filter(g => fn(g) && (!PF.sirket || g.sirket === PF.sirket)); };
    function perfCiz() {
        const v = V(), dep = GM.sekme === 'departman', l = perfListe(), o = olc(l), anahtar = dep ? g => g.departman || 'Departman Yok' : g => GM.sorumlu(g) || 'Atanmamış';
        const m = new Map(); l.forEach(g => { const k = anahtar(g); if (!m.has(k)) m.set(k, []); m.get(k).push(g); });
        const sat = Array.from(m.entries()).map(([k, gl]) => ({ k, gl, o: olc(gl, dep ? null : GM.agirlikBul(k)) })).sort((x, y) => (y.o.puan == null ? -1 : y.o.puan) - (x.o.puan == null ? -1 : x.o.puan) || y.o.n - x.o.n);
        const altAd = k => { if (dep) return ''; const ks = v.kisiler.find(x => x.ad === k), p = GM.pozisyon(k); return ks ? [ks.birim, p].filter(Boolean).join(' · ') : v.birimler.includes(k) ? 'Birim · Üstlenilmedi' : ''; };
        const hucreler = x => `<td>${x.n}<small>${x.sabitN} Sabit · ${x.ekN} Ek</small></td><td>${x.tamam}<small>${x.acik} Açık</small></td><td${x.geciken ? ' class="gm-kirmizi"' : ''}>${x.geciken}<small${x.yasalGec ? ' class="gm-kirmizi"' : ''}>${x.yasalGec} Yasal</small></td>${td(x.zamaninda, yuzde(x.zamaninda))}${td(x.revize, yuzde(x.revize))}${td(x.yanit, `${sure(x.yanit)}<small>${sure(x.is)}</small>`)}${td(x.bekleme, x.bekleme ? sure(x.bekleme) : '—')}${OLCUT.map(([k]) => olcutHucre(x, k)).join('')}${td(x.puan, x.puan == null ? '—' : `<span class="gm-puan ${puanRenk(x.puan)}">${x.puan.toLocaleString('tr-TR')}</span>`)}`;
        const bas = [dep ? 'Departman' : 'Personel', 'Görev', 'Tamamlanan', 'Geciken', 'Zamanında Tamamlama', 'Revize Oranı', 'İlk Yanıt · İşlem Süresi', 'Bekleme · Sorumluluk Dışı', 'Yasal Süre', 'Şirket İçi Termin', 'Sabit Görev', 'Doğruluk', 'Belge', 'Ek Görev', 'Performans Puanı', 'İşlem'];
        const kisiSay = gl => new Set(gl.map(g => GM.sorumlu(g)).filter(Boolean)).size;
        $('#gmPerf').innerHTML = `<div class="mzi-kart"><div class="mzi-surec gm-secim"><span class="gm-etiket">Dönem</span>${donemDgm(PF.dn, 'pfdn')}<span class="ayrac"></span><select id="gmPfSirket">${secenek(v.sirketler, PF.sirket, 'Tüm Şirketler')}</select>${yon() ? '<button type="button" class="mzi-dgm" id="gmPfAgirlik"><i class="fas fa-scale-balanced me-1"></i>Puan Ağırlıkları</button>' : ''}${cikti('#gmPfTablo', dep ? 'Departman Performans Analizi' : 'Personel Performans Analizi')}</div>
            <div class="mzi-ozet gm-pf-ozet">${kutu('Görev', o.n)}${kutu('Tamamlanan', o.tamam)}${kutu('Geciken', o.geciken)}${kutu('Yasal Gecikme', o.yasalGec ? `<span class="gm-kirmizi">${o.yasalGec}</span>` : '0')}${kutu('Zamanında Tamamlama', yuzde(o.zamaninda))}${kutu('Revize Oranı', yuzde(o.revize))}${kutu('Ort. İlk Yanıt', sure(o.yanit))}${kutu('Ort. İşlem Süresi', sure(o.is))}${kutu('Genel Puan', puanYaz(o))}</div>
            ${tablo('gmPfTablo', bas, sat.map(s => `<tr data-k="${esc(s.k)}"><td class="sol"><b class="mzi-link gm-pf-git" title="Görevleri Aç">${esc(s.k)}</b>${dep ? `<small>${kisiSay(s.gl)} Personel</small>` : altAd(s.k) ? `<small>${esc(altAd(s.k))}</small>` : ''}</td>${hucreler(s.o)}<td class="islem">${dep ? '<button type="button" class="mzi-dgm gm-pf-git">Görevler</button>' : '<button type="button" class="mzi-dgm gm-pf-karne">Karne</button>'}</td></tr>`).join(''),
                `<td class="sol">Toplam · ${sat.length} ${dep ? 'Departman' : 'Kişi'}${dep ? `<small>${kisiSay(l)} Personel</small>` : ''}</td>${hucreler(o)}<td></td>`)}</div>`;
    }
    $('#gmPerf').addEventListener('click', e => {
        const t = e.target, dn = t.closest('[data-pfdn]'), tr = t.closest('tr[data-k]');
        if (dn) { PF.dn = dn.dataset.pfdn; perfCiz(); return; } if (t.closest('#gmPfAgirlik')) { agirlikAc(); return; } if (!tr) return;
        const k = tr.dataset.k, fn = donemFn(PF.dn), dep = GM.sekme === 'departman', sr = PF.sirket;
        if (t.closest('.gm-pf-karne')) karneAc(k);
        else if (t.closest('.gm-pf-git')) GM.listeAc('tumu', { ozel: { ad: `${dep ? 'Departman' : 'Personel'} · ${k}${PF.dn === 'tumu' ? '' : ' · ' + donemAdi(PF.dn)}${sr ? ' · ' + sr : ''}`, fn: g => g.durum !== 'İptal' && g.tur !== 'Toplantı' && fn(g) && (!sr || g.sirket === sr) && (dep ? (g.departman || 'Departman Yok') : (GM.sorumlu(g) || 'Atanmamış')) === k } });
    });
    $('#gmPerf').addEventListener('change', e => { if (e.target.id === 'gmPfSirket') { PF.sirket = e.target.value; perfCiz(); } });
    // ---- performans karnesi: ölçüt dökümü · son 12 ay puan eğilimi · geciken görevler
    function karneAc(ad) {
        const v = V(), b = v.bugun.slice(0, 7), tum = isler().filter(g => (GM.sorumlu(g) || 'Atanmamış') === ad), fn = donemFn(PF.dn), l = tum.filter(g => fn(g) && (!PF.sirket || g.sirket === PF.sirket)), a = GM.agirlikBul(ad), o = olc(l, a);
        const tn = (v.ek.tanimlar || []).find(t => t.personel === ad) || {}, ks = v.kisiler.find(x => x.ad === ad) || {}, sayilan = OLCUT.filter(([k]) => o.d[k] != null && a[k]), at = sayilan.reduce((t, [k]) => t + a[k], 0);
        const aylar = Array.from({ length: 12 }, (_, i) => ayKay(b, i - 11)), egilim = aylar.map(ay => olc(tum.filter(g => gAy(g) === ay), a));
        const gec = l.filter(g => g.gecikti || g.gecTamam || g.yasalGecikti).sort((x, y) => (y.gecikmeSaat || 0) - (x.gecikmeSaat || 0));
        GM.pencere({
            genislik: 1120, baslik: `<i class="fas fa-id-badge me-1"></i>Performans Karnesi · ${esc(ad)} <span class="mzi-pill">${donemAdi(PF.dn)}${PF.sirket ? ' · ' + esc(PF.sirket) : ''}</span>`,
            govde: `<div class="mzi-ozet">${kutu('Birim', esc(ks.birim || '—'))}${kutu('Pozisyon', esc(tn.pozisyon || '—'))}${kutu('Bağlı Yönetici', esc(tn.yonetici || '—'))}${kutu('Görev', `${o.n} · ${o.sabitN} Sabit · ${o.ekN} Ek`)}${kutu('Tamamlanan', o.tamam)}${kutu('Açık', o.acik)}${kutu('Geciken', o.geciken)}${kutu('Yasal Gecikme', o.yasalGec ? `<span class="gm-kirmizi">${o.yasalGec}</span>` : '0')}${kutu('Zamanında Tamamlama', yuzde(o.zamaninda))}${kutu('Revize Oranı', yuzde(o.revize))}${kutu('Ort. İlk Yanıt', sure(o.yanit))}${kutu('Ort. İşlem Süresi', sure(o.is))}${kutu('Bekleme · Sorumluluk Dışı', o.bekleme ? sure(o.bekleme) : '—')}${kutu('Performans Puanı', puanYaz(o))}</div>
                <div class="mzi-bolum">Ölçüt Dökümü</div>
                ${tablo('gmKrTablo', ['Ölçüt', 'Ağırlık', 'Uygun Görev', 'Değerlendirilen Görev', 'Oran', 'Puana Katkı'], OLCUT.map(([k, ad2]) => { const n = o.pay[k][1]; return `<tr><td class="sol">${ad2}</td>${td(a[k] || 0, '%' + (a[k] || 0))}<td>${n ? o.pay[k][0] : '—'}</td><td>${n || '—'}</td>${td(o.d[k], n ? yuzde(o.d[k]) : chip('Değerlendirilmedi', ''))}${td(n && at ? a[k] * o.d[k] / at * 100 : '', n && at && a[k] ? (Math.round(a[k] * o.d[k] / at * 1000) / 10).toLocaleString('tr-TR') : '—')}</tr>`; }).join(''),
                    `<td class="sol">Toplam · ${sayilan.length} / ${OLCUT.length} Ölçüt Değerlendirildi</td><td>%${at}</td><td></td><td></td><td></td><td>${o.puan == null ? '—' : o.puan.toLocaleString('tr-TR')}</td>`)}
                <div class="mzi-bolum">Son 12 Ay Puan Eğilimi</div>
                <div class="gm-trend">${egilim.map(x => `<div title="${x.n} Görev">${x.puan == null ? '' : `<b>${Math.round(x.puan)}</b><i class="${puanRenk(x.puan)}" style="height:${Math.max(2, Math.round(x.puan * .64))}px"></i>`}</div>`).join('')}</div><div class="gm-trend-ad">${aylar.map(ay => `<span>${AYLAR[+ay.slice(5) - 1].slice(0, 3)} ${ay.slice(2, 4)}</span>`).join('')}</div>
                <div class="mzi-bolum">Geciken · Geç Tamamlanan · Yasal Süresi Geçen Görevler</div>
                ${tablo('gmKrGec', ['Talep No', 'Konu', 'Şirket', 'Termin', 'Yasal Son Tarih', 'Durum', 'Gecikme Süresi'], gec.map(g => `<tr class="gm-tikla" data-kg="${esc(g.id)}"><td><b class="mzi-link">${esc(g.no)}</b></td><td class="sol">${esc(kisalt(g.baslik, 90))}</td><td>${esc(g.sirket || '—')}</td><td>${tarih(g.termin)}</td><td${g.yasalGecikti ? ' class="gm-kirmizi"' : ''}>${tarih(g.yasalSon)}</td><td>${chip(durumAd(g.durum), durumRenk(g.durum))}</td>${td(g.gecikmeSaat || 0, g.gecikmeSaat ? sure(g.gecikmeSaat) : '—')}</tr>`).join(''),
                    `<td class="sol">Toplam · ${gec.length} Görev</td><td></td><td></td><td></td><td>${gec.filter(g => g.yasalGecikti).length} Yasal Gecikme</td><td></td><td>${sure(gec.reduce((t, g) => t + (g.gecikmeSaat || 0), 0) || null)}</td>`)}`,
            dgm: `<button type="button" class="mzi-dgm" data-xl="#gmKrTablo" data-ad="Performans Karnesi ${esc(ad)}"><i class="fas fa-file-excel me-1"></i>Excel</button><button type="button" class="mzi-dgm" data-pdf="#gmKrTablo" data-ad="Performans Karnesi ${esc(ad)}"><i class="fas fa-file-pdf me-1"></i>PDF</button>`,
            tikla: e => { const tr = e.target.closest('tr[data-kg]'); if (tr) GM.dtAc(tr.dataset.kg); }
        });
    }
    // ---- puan ağırlıkları: Genel + pozisyona göre (boş bırakılan pozisyon Genel ağırlıkları kullanır); her satırın toplamı %100
    function agirlikAc() {
        const v = V(), a = v.ek.agirliklar || {}, poz = Array.from(new Set(['Genel'].concat(Object.keys(a), (v.ek.sablonlar || []).map(s => s.pozisyon), (v.ek.tanimlar || []).map(t => t.pozisyon)).filter(Boolean)));
        const toplam = tr => $$('input', tr).reduce((t, i) => t + (parseInt(i.value, 10) || 0), 0), yaz = tr => { const n = toplam(tr), h = $('.top', tr); h.textContent = n ? '%' + n : 'Genel'; h.className = 'top' + (n && n !== 100 ? ' gm-kirmizi' : ''); };
        GM.pencere({
            genislik: 1040, baslik: '<i class="fas fa-scale-balanced me-1"></i>Performans Puan Ağırlıkları',
            govde: `<table class="mzi-tablo gm-pn-tablo gm-cizgili gm-sar" id="gmAgTablo" data-dinamik="kapali"><thead><tr><th>Pozisyon</th>${OLCUT.map(o => `<th>${o[1]}</th>`).join('')}<th>Toplam</th></tr></thead>
                <tbody>${poz.map(p => `<tr data-p="${esc(p)}"><td class="sol"><b>${esc(p)}</b></td>${OLCUT.map(([k]) => `<td><input type="number" min="0" max="100" data-k="${k}" value="${a[p] ? a[p][k] || 0 : ''}" class="sag" /></td>`).join('')}<td class="top"></td></tr>`).join('')}</tbody>
                <tfoot><tr><td class="sol">Toplam · ${poz.length} Satır</td><td colspan="${OLCUT.length}">Her Satırın Toplamı %100 · Boş Satır Genel Ağırlıkları Kullanır</td><td></td></tr></tfoot></table>`,
            dgm: '<button type="button" class="mzi-dgm koyu" data-ag="kaydet"><i class="fas fa-floppy-disk me-1"></i>Ağırlıkları Kaydet</button>',
            giris: e => { const tr = e.target.closest('tr[data-p]'); if (tr) yaz(tr); },
            tikla: async e => {
                if (!e.target.closest('[data-ag]')) return; const g = {}; $$('#gmAgTablo tbody tr').forEach(tr => { const s = {}; $$('input', tr).forEach(i => { s[i.dataset.k] = parseInt(i.value, 10) || 0; }); g[tr.dataset.p] = s; });
                const d = await ekPost({ Islem: 'agirlikKaydet', Agirliklar: g }); GM.pencereSonuc(d.message, d.success); if (d.success) { mesaj(true, d.message); await GM.yukle(true); }
            }
        });
        $$('#gmAgTablo tbody tr').forEach(yaz);
    }

    // ============================================================ TAKVİM (gün · hafta · ay · yıl)
    // Renkler: Tamamlandı yeşil · Devam Ediyor mavi · Onay Bekliyor sarı · Gecikti kırmızı · Planlandı gri · Toplantı mor. Görev planlanan termin gününde durur;
    // başka gün tamamlandıysa gerçekleşen tamamlanma gününde de "✓" ile görünür. Süzgeç çubuğu ve durum şeridi takvimi de süzer.
    const TK = { g: 'ay', t: '' }; let TKL = [];
    const tatilMi = gun => { const tt = V().ek.tatiller || []; return haftaGun(gun) > 4 || tt.includes(gun) || tt.includes(gun.slice(5)); };
    const tkRenk = g => g.durum === 'Tamamlandı' ? 'yesil' : g.gecikti ? 'kirmizi' : g.durum === 'Onay Bekliyor' ? 'sari' : ['İşleme Alındı', 'Devam Ediyor', 'Bilgi / Belge Bekleniyor', 'Revize İstendi'].includes(g.durum) ? 'mavi' : '';
    const TK_RENK = [['yesil', 'Tamamlandı'], ['mavi', 'Devam Ediyor'], ['sari', 'Onay Bekliyor'], ['kirmizi', 'Gecikti'], ['', 'Planlandı'], ['mor', 'Toplantı']];
    function tkOgeler(l) {
        const m = new Map(), ekle = (gun, o) => { if (!m.has(gun)) m.set(gun, []); m.get(gun).push(o); }, tp = new Set(), tum = V().ek.toplantilar || [];
        l.forEach(g => {
            if (g.durum === 'İptal') return;
            if (g.tur === 'Toplantı') { if (!g.toplantiId || tp.has(g.toplantiId)) return; tp.add(g.toplantiId); const t = tum.find(x => x.id === g.toplantiId); if (t) ekle(t.tarih.slice(0, 10), { tp: t.id, t, renk: 'mor', sira: '0' + t.tarih.slice(11, 16), ad: `${t.tarih.slice(11, 16)} ${t.konu}`, ipucu: `Toplantı · ${t.konu} · ${zaman(t.tarih)} · ${t.katilimcilar.length} Katılımcı · ${t.durum}` }); return; }
            const gun = g.termin || g.tarih.slice(0, 10), tm = g.tamamlanma ? g.tamamlanma.slice(0, 10) : '', ipucu = `${g.no} · ${g.baslik} · ${durumAd(g.durum)}${g.gecikti ? ' · Gecikti' : ''} · ${g.atanan} · Planlanan Termin ${tarih(g.termin)}${tm ? ' · Gerçekleşen Tamamlanma ' + tarih(tm) : ''}`;
            ekle(gun, { id: g.id, g, renk: tkRenk(g), sira: '1' + g.no, ad: g.baslik, ipucu });
            if (tm && tm !== gun) ekle(tm, { id: g.id, g, renk: 'yesil', sira: '2' + g.no, ad: '✓ ' + g.baslik, ipucu, gercek: true });
        });
        m.forEach(og => og.sort((a, b) => a.sira.localeCompare(b.sira))); return m;
    }
    const tkOge = o => `<button type="button" class="gm-tk-oge ${o.renk}" ${o.tp ? `data-tp="${o.tp}"` : `data-gid="${esc(o.id)}"`} title="${esc(o.ipucu)}">${esc(o.ad)}</button>`;
    function takvimCiz(l) {
        const v = V(), b = v.bugun; if (!TK.t) TK.t = b; TKL = l; const m = tkOgeler(l), ay = TK.t.slice(0, 7), pzt = gunEkle(TK.t, -haftaGun(TK.t));
        const gunHtml = (gun, sinir, dis) => {
            const og = m.get(gun) || [], goster = sinir ? og.slice(0, sinir) : og;
            return `<div class="gm-tk-gun${dis ? ' dis' : ''}${gun === b ? ' bugun' : ''}${tatilMi(gun) ? ' tatil' : ''}" data-gun="${gun}"><span class="n" title="Günü Aç">${+gun.slice(8)}</span>${gun >= b ? '<span class="ekle"><button type="button" data-tk-yeni="gorev" title="Bu Güne Görev Aç">+ Görev</button><button type="button" data-tk-yeni="toplanti" title="Bu Güne Toplantı Aç">+ Toplantı</button></span>' : ''}${goster.map(tkOge).join('')}${og.length > goster.length ? `<span class="gm-tk-fazla">+${og.length - goster.length} Kayıt Daha</span>` : ''}</div>`;
        };
        const basliklar = GUN.map(g => `<div class="g">${g}</div>`).join(''); let ad, govde;
        if (TK.g === 'yil') {
            ad = TK.t.slice(0, 4);
            govde = `<div class="gm-tk-yil">${AYLAR.map((a, i) => { const k = `${ad}-${iki(i + 1)}`, say = {}; let top = 0; m.forEach((og, gun) => { if (gun.slice(0, 7) === k) og.forEach(o => { if (!o.gercek) { say[o.renk] = (say[o.renk] || 0) + 1; top++; } }); });
                return `<div data-tkay="${k}"${k === b.slice(0, 7) ? ' class="bu"' : ''} title="Ayı Aç"><b>${a}</b> <span class="gm-soluk">${top} Kayıt</span><div class="say">${TK_RENK.filter(r => say[r[0]]).map(r => `<span title="${r[1]}"><i class="gm-nokta gm-r-${r[0] || 'gri'}"></i>${say[r[0]]}</span>`).join('') || '<span class="gm-soluk">—</span>'}</div></div>`; }).join('')}</div>`;
        }
        else if (TK.g === 'gun') {
            ad = `${tarih(TK.t)} · ${GUN[haftaGun(TK.t)]}`; const og = m.get(TK.t) || [];
            govde = tablo('gmTkTablo', ['Saat · Tür', 'Talep No', 'Konu', 'Şirket', 'Atanan · Katılımcı', 'Planlanan Termin', 'Gerçekleşen Tamamlanma', 'Durum'], og.map(o => o.tp
                ? `<tr class="gm-tikla" data-tp="${o.tp}"><td>${o.t.tarih.slice(11, 16)}<small>Toplantı</small></td><td>TPL-${String(o.tp).padStart(4, '0')}</td><td class="sol">${esc(o.t.konu)}</td><td>${esc(o.t.sirket || '—')}</td><td>${o.t.katilimcilar.length} Katılımcı</td><td>${zaman(o.t.tarih)}</td><td>—</td><td>${chip(o.t.durum, o.t.durum === 'Yapıldı' ? 'yesil' : 'mor')}</td></tr>`
                : `<tr class="gm-tikla" data-gid="${esc(o.id)}"><td>${esc(o.g.tur)}${o.gercek ? '<small>Gerçekleşen</small>' : ''}</td><td><b class="mzi-link">${esc(o.g.no)}</b></td><td class="sol">${esc(o.g.baslik)}</td><td>${esc(o.g.sirket || '—')}</td><td>${esc(o.g.atanan || '—')}</td><td${o.g.gecikti ? ' class="gm-kirmizi"' : ''}>${tarih(o.g.termin)}</td><td>${zaman(o.g.tamamlanma)}</td><td>${chip(durumAd(o.g.durum), durumRenk(o.g.durum))}${o.g.gecikti ? ' ' + chip('Gecikti', 'kirmizi') : ''}</td></tr>`).join(''),
                `<td class="sol">Toplam · ${og.length} Kayıt</td><td></td><td></td><td></td><td></td><td>${og.filter(o => o.g && o.g.gecikti).length} Geciken</td><td>${og.filter(o => o.g && o.g.durum === 'Tamamlandı' && !o.gercek).length} Tamamlandı</td><td>${og.filter(o => o.tp).length} Toplantı</td>`);
        }
        else if (TK.g === 'hafta') { ad = `${tarih(pzt)} – ${tarih(gunEkle(pzt, 6))}`; govde = `<div class="gm-tk-ay gm-tk-hafta">${basliklar}${Array.from({ length: 7 }, (_, i) => gunHtml(gunEkle(pzt, i), 0, false)).join('')}</div>`; }
        else {
            ad = ayAd(ay); const ilk = ay + '-01', bas = gunEkle(ilk, -haftaGun(ilk)); let h = '';
            for (let i = 0; i < 42; i++) { const gun = gunEkle(bas, i); if (i % 7 === 0 && i >= 28 && gun.slice(0, 7) !== ay) break; h += gunHtml(gun, 4, gun.slice(0, 7) !== ay); }
            govde = `<div class="gm-tk-ay">${basliklar}${h}</div>`;
        }
        $('#gmTakvim').innerHTML = `<div class="gm-tk-bas"><button type="button" class="mzi-dgm" data-tk="geri" title="Önceki"><i class="fas fa-chevron-left"></i></button><b class="ad">${ad}</b><button type="button" class="mzi-dgm" data-tk="ileri" title="Sonraki"><i class="fas fa-chevron-right"></i></button><button type="button" class="mzi-dgm" data-tk="bugun">Bugün</button>
            <span class="gm-secim">${dgmler([['gun', 'Gün'], ['hafta', 'Hafta'], ['ay', 'Ay'], ['yil', 'Yıl']], TK.g, 'tkg')}</span><span class="gm-tk-lejant">${TK_RENK.map(r => `<span><i class="gm-r-${r[0] || 'gri'}"></i>${r[1]}</span>`).join('')}</span></div>${govde}`;
    }
    $('#gmTakvim').addEventListener('click', e => {
        const t = e.target, y = t.closest('[data-tk]'), g = t.closest('[data-tkg]'), gun = t.closest('[data-gun]'), yeni = t.closest('[data-tk-yeni]'), ay = t.closest('[data-tkay]'), gid = t.closest('[data-gid]'), tp = t.closest('[data-tp]');
        if (yeni && gun) { if (yeni.dataset.tkYeni === 'toplanti') toplantiAc(0, gun.dataset.gun); else GM.yeniAc({ termin: gun.dataset.gun, tur: 'Görev' }); return; }
        if (gid) { GM.dtAc(gid.dataset.gid); return; } if (tp) { toplantiAc(+tp.dataset.tp); return; }
        if (y) { const k = y.dataset.tk, yn = k === 'geri' ? -1 : 1; TK.t = k === 'bugun' ? V().bugun : TK.g === 'gun' ? gunEkle(TK.t, yn) : TK.g === 'hafta' ? gunEkle(TK.t, 7 * yn) : ayKay(TK.t.slice(0, 7), TK.g === 'yil' ? 12 * yn : yn) + '-01'; }
        else if (g) TK.g = g.dataset.tkg;
        else if (ay) { TK.g = 'ay'; TK.t = ay.dataset.tkay + '-01'; }
        else if (gun && (t.closest('.n') || t.closest('.gm-tk-fazla'))) { TK.g = 'gun'; TK.t = gun.dataset.gun; }
        else return;
        takvimCiz(TKL);
    });

    // ============================================================ TOPLANTI YÖNETİMİ
    const TP = { g: 'yaklasan', ara: '' };
    const tpDurum = t => chip(t.durum === 'İptal' ? 'İptal Edildi' : t.durum, t.durum === 'Yapıldı' ? 'yesil' : t.durum === 'İptal' ? 'kirmizi' : 'mor') + (t.gecti ? ' ' + chip('Kapatılmadı', 'sari', 'Toplantı Saati Geçti · Katılım Ve Kararlar Girilmedi') : '');
    function tpGovde() {
        const v = V(), ara = kucuk(TP.ara), tum = v.ek.toplantilar || [], gorev = id => v.gorevler.find(g => g.id === id);
        if (TP.g === 'karar') {
            const l = []; tum.forEach(t => t.kararlar.forEach(k => l.push({ t, k, g: k.gorevId ? gorev(k.gorevId) : null })));
            const s = l.filter(x => !ara || kucuk(`${x.t.konu} ${x.k.metin} ${x.k.sorumlu} ${x.k.gorevNo}`).includes(ara)).sort((a, b) => b.t.tarih.localeCompare(a.t.tarih));
            return tablo('gmTpTablo', ['Toplantı', 'Toplantı Tarihi', 'Karar', 'Sorumlu', 'Termin', 'Görev', 'Görev Durumu', 'Tamamlanma'], s.map(x => `<tr data-tid="${x.t.id}"><td class="sol"><b class="mzi-link gm-tp-ac">${esc(x.t.konu)}</b></td><td>${zaman(x.t.tarih)}</td><td class="sol wrap">${metin(x.k.metin)}</td><td>${esc(x.k.sorumlu || '—')}</td><td${x.g && x.g.gecikti ? ' class="gm-kirmizi"' : ''}>${tarih(x.k.termin)}</td><td>${x.k.gorevId ? `<b class="mzi-link" data-kg="${esc(x.k.gorevId)}">${esc(x.k.gorevNo)}</b>` : '—'}</td><td>${x.g ? chip(durumAd(x.g.durum), durumRenk(x.g.durum)) + (x.g.gecikti ? ' ' + chip('Gecikti', 'kirmizi') : '') : x.k.gorevId ? '—' : chip('Görev Açılmadı', '')}</td><td>${x.g ? zaman(x.g.tamamlanma) : '—'}</td></tr>`).join(''),
                `<td class="sol">Toplam · ${s.length} Karar</td><td>${new Set(s.map(x => x.t.id)).size} Toplantı</td><td></td><td>${new Set(s.map(x => x.k.sorumlu).filter(Boolean)).size} Sorumlu</td><td>${s.filter(x => x.g && x.g.gecikti).length} Geciken</td><td>${s.filter(x => x.k.gorevId).length} Görev</td><td>${s.filter(x => x.g && x.g.acik).length} Açık</td><td>${s.filter(x => x.g && x.g.durum === 'Tamamlandı').length} Tamamlandı</td>`);
        }
        const yak = TP.g === 'yaklasan', l = tum.filter(t => (yak ? t.durum === 'Planlandı' : t.durum !== 'Planlandı') && (!ara || kucuk(`${t.konu} ${t.sirket} ${t.departman} ${t.olusturan} ${t.yer} ${t.gundem} ${t.katilimcilar.map(k => k.ad).join(' ')} ${t.kararlar.map(k => k.metin).join(' ')}`).includes(ara))).sort((a, b) => yak ? a.tarih.localeCompare(b.tarih) : b.tarih.localeCompare(a.tarih));
        const ys = (t, y) => t.katilimcilar.filter(k => k.yanit === y).length, ben = t => t.katilimcilar.find(k => k.ad === v.kullanici);
        return tablo('gmTpTablo', ['Tarih · Saat', 'Konu', 'Şirket · Departman', 'Düzenleyen', 'Katılımcılar', 'Süre', 'Yer', 'Tekrar', 'Durum', 'Kararlar', 'Belgeler', 'İşlem'], l.map(t => `<tr data-tid="${t.id}"${t.durum === 'İptal' ? ' class="gm-pasif"' : ''}>${td(t.tarih, zaman(t.tarih), 'nw')}<td class="sol"><b class="mzi-link gm-tp-ac">${esc(t.konu)}</b></td><td>${esc(t.sirket || '—')}<small>${esc(t.departman || '—')}</small></td><td>${esc(t.olusturan)}</td>
            ${td(t.katilimcilar.length, `${t.katilimcilar.length} Kişi<small>${t.durum === 'Yapıldı' ? `${t.katilimcilar.filter(k => k.katildi).length} Katıldı` : `${ys(t, 'Katılacak')} Katılacak · ${ys(t, 'Katılamayacak')} Katılamayacak · ${ys(t, 'Bekliyor')} Bekliyor`}</small>`)}${td(t.sureDk, `${t.sureDk} Dk${t.gercekSureDk ? `<small>Gerçekleşen ${t.gercekSureDk} Dk</small>` : ''}`)}<td>${esc(t.yer || '—')}</td><td>${t.tekrar === 'Yok' ? '—' : esc(t.tekrar)}</td><td>${tpDurum(t)}</td>
            ${td(t.kararlar.length, `${t.kararlar.length}${t.kararlar.length ? `<small>${t.kararlar.filter(k => k.gorevId).length} Görev</small>` : ''}`)}<td>${t.belgeler.filter(x => !x.eski).length || '—'}</td><td class="islem">${t.yetki.yanit && ben(t) && ben(t).yanit === 'Bekliyor' ? '<button type="button" class="mzi-dgm koyu gm-tp-ac">Yanıtla</button>' : '<button type="button" class="mzi-dgm gm-tp-ac">Aç</button>'}</td></tr>`).join(''),
            `<td class="sol">Toplam · ${l.length} Toplantı</td><td></td><td>${new Set(l.map(t => t.sirket).filter(Boolean)).size} Şirket</td><td></td><td>${l.reduce((n, t) => n + t.katilimcilar.length, 0)} Davet</td><td>${l.reduce((n, t) => n + (t.gercekSureDk || t.sureDk), 0)} Dk</td><td></td><td>${l.filter(t => t.tekrar !== 'Yok').length} Yinelenen</td><td>${l.filter(t => t.gecti).length} Kapatılmadı</td><td>${l.reduce((n, t) => n + t.kararlar.length, 0)} Karar</td><td>${l.reduce((n, t) => n + t.belgeler.filter(x => !x.eski).length, 0)} Belge</td><td></td>`);
    }
    function toplantiCiz() {
        panelCiz($('#gmToplanti'), `<span class="gm-etiket">Görünüm</span>${dgmler([['yaklasan', 'Planlanan Toplantılar'], ['gecmis', 'Geçmiş Toplantılar · Arşiv'], ['karar', 'Karar Takibi']], TP.g, 'tpg')}<span class="ayrac"></span><input type="text" id="gmTpAra" placeholder="Konu, Katılımcı, Karar Ara…" value="${esc(TP.ara)}" /><button type="button" class="mzi-dgm koyu" id="gmTpEkle"><i class="fas fa-plus me-1"></i>Yeni Toplantı</button>${cikti('#gmTpTablo', 'Toplantı Yönetimi')}`, tpGovde());
    }
    $('#gmToplanti').addEventListener('click', e => {
        const t = e.target, g = t.closest('[data-tpg]'), kg = t.closest('[data-kg]'), tr = t.closest('tr[data-tid]');
        if (g) { TP.g = g.dataset.tpg; toplantiCiz(); } else if (t.closest('#gmTpEkle')) toplantiAc(0); else if (kg) GM.dtAc(kg.dataset.kg); else if (tr && t.closest('.gm-tp-ac')) toplantiAc(+tr.dataset.tid);
    });
    $('#gmToplanti').addEventListener('input', e => { if (e.target.id === 'gmTpAra') { TP.ara = e.target.value; toplantiCiz(); } });
    // ---- toplantı penceresi: bilgiler · katılımcı yanıtları · katılım · kararlar (sorumlu + termin verilince göreve dönüşür) · belgeler · geçmiş
    let TA = null;
    function toplantiAc(id, gun) {
        const v = V(), t = id ? (v.ek.toplantilar || []).find(x => x.id === id) : null; if (id && !t) { mesaj(false, 'Toplantı bulunamadı ya da görme yetkiniz yok.'); return; }
        TA = { id: id || 0, kat: new Set(t ? t.katilimcilar.map(k => k.ad) : [v.kullanici]), f: t ? { konu: t.konu, gun: t.tarih.slice(0, 10), saat: t.tarih.slice(11, 16), sureDk: t.sureDk, yer: t.yer, sirket: t.sirket, departman: t.departman, tekrar: t.tekrar, gundem: t.gundem, raporlar: t.raporlar, notlar: t.notlar }
            : { konu: '', gun: gun || gunEkle(v.bugun, 1), saat: '10:00', sureDk: 60, yer: '', sirket: '', departman: '', tekrar: 'Yok', gundem: '', raporlar: '', notlar: '' } };
        taCiz();
    }
    const taBul = () => TA && TA.id ? (V().ek.toplantilar || []).find(x => x.id === TA.id) : null;
    function taTopla() { const k = $('#gmPencere'); $$('[data-tf]', k).forEach(i => { TA.f[i.dataset.tf] = i.value; }); if ($('[data-kat]', k)) TA.kat = new Set($$('[data-kat]', k).filter(i => i.checked).map(i => i.dataset.kat)); }
    function taCiz(m, ok) {
        const v = V(), t = taBul(); if (TA.id && !t) { GM.pencereKapat(); return; }
        const f = TA.f, duz = !t || t.yetki.duzenle, kap = duz ? '' : ' disabled', gecti = !!t && t.tarih <= simdi() && t.durum !== 'İptal', kapat = duz && gecti, eskiNot = $('#gmTaNot') ? $('#gmTaNot').value : '';
        const form = `<div class="gm-form dort"><label class="iki">Toplantı Konusu<input type="text" data-tf="konu" maxlength="200" value="${esc(f.konu)}"${kap} /></label><label>Tarih<input type="date" data-tf="gun" value="${esc(f.gun)}"${kap} /></label><label>Saat<input type="time" data-tf="saat" value="${esc(f.saat)}"${kap} /></label>
            <label>Planlanan Süre (Dk)<input type="number" data-tf="sureDk" min="5" max="600" step="5" value="${esc(f.sureDk)}"${kap} /></label><label>Toplantı Yeri / Bağlantısı<input type="text" data-tf="yer" maxlength="120" value="${esc(f.yer)}"${kap} /></label><label>İlgili Şirket<select data-tf="sirket"${kap}>${secenek(v.sirketler, f.sirket, 'Şirket Seçilmedi')}</select></label><label>İlgili Departman<select data-tf="departman"${kap}>${secenek(v.birimler, f.departman, 'Departman Seçilmedi')}</select></label>
            <label>Tekrar<select data-tf="tekrar"${kap}>${secenek(v.ek.tekrarlar || ['Yok'], f.tekrar)}</select></label><label class="uc">Görüşülecek Raporlar<input type="text" data-tf="raporlar" maxlength="1500" value="${esc(f.raporlar)}"${kap} /></label>
            <label class="dort">Gündem<textarea data-tf="gundem" rows="3" maxlength="2000"${kap}>${esc(f.gundem)}</textarea></label>${t ? `<label class="dort">Toplantı Notları<textarea data-tf="notlar" rows="3" maxlength="4000"${kap}>${esc(f.notlar)}</textarea></label>` : ''}
            ${duz ? `<div class="gm-lbl">Katılımcılar<span class="gm-secenekler">${v.kisiler.map(k => `<label><input type="checkbox" data-kat="${esc(k.ad)}"${TA.kat.has(k.ad) ? ' checked' : ''} />${esc(k.ad)}${k.birim ? ' · ' + esc(k.birim) : ''}</label>`).join('')}</span></div>` : ''}</div>`;
        let ek = '';
        if (t) {
            const ys = y => t.katilimcilar.filter(k => k.yanit === y).length, gorev = id => v.gorevler.find(g => g.id === id);
            ek = `<div class="mzi-bolum">Katılımcılar · Davet Yanıtı Ve Katılım</div>
                <table class="mzi-tablo gm-pn-tablo gm-cizgili" data-dinamik="kapali"><thead><tr><th>Katılımcı</th><th>Davet Yanıtı</th><th>Yanıt Notu</th><th>Katılım</th></tr></thead>
                <tbody>${t.katilimcilar.map(k => `<tr><td class="sol">${esc(k.ad)}</td><td>${chip(k.yanit, k.yanit === 'Katılacak' ? 'yesil' : k.yanit === 'Katılamayacak' ? 'kirmizi' : '')}</td><td class="sol wrap">${esc(k.yanitNot || '—')}</td><td>${kapat ? `<input type="checkbox" data-katildi="${esc(k.ad)}"${(k.katildi == null ? k.yanit !== 'Katılamayacak' : k.katildi) ? ' checked' : ''} title="Toplantıya Katıldı" />` : k.katildi == null ? '—' : chip(k.katildi ? 'Katıldı' : 'Katılmadı', k.katildi ? 'yesil' : 'kirmizi')}</td></tr>`).join('')}</tbody>
                <tfoot><tr><td class="sol">Toplam · ${t.katilimcilar.length} Katılımcı</td><td>${ys('Katılacak')} Katılacak · ${ys('Katılamayacak')} Katılamayacak · ${ys('Bekliyor')} Bekliyor</td><td></td><td>${t.durum === 'Yapıldı' ? `${t.katilimcilar.filter(k => k.katildi).length} Katıldı` : kapat ? `<input type="number" id="gmTaGercek" min="0" max="900" placeholder="Gerçekleşen Süre (Dk)" value="${t.gercekSureDk || ''}" title="Gerçekleşen Süre (Dk)" />` : '—'}</td></tr></tfoot></table>
                <div class="mzi-bolum">Kararlar</div>
                <table class="mzi-tablo gm-pn-tablo gm-cizgili" data-dinamik="kapali"><thead><tr><th>Karar</th><th>Sorumlu</th><th>Termin</th><th>Görev</th><th>Görev Durumu</th></tr></thead>
                <tbody>${t.kararlar.map(k => { const g = k.gorevId ? gorev(k.gorevId) : null; return `<tr><td class="sol wrap">${metin(k.metin)}</td><td>${esc(k.sorumlu || '—')}</td><td>${tarih(k.termin)}</td><td>${k.gorevId ? `<b class="mzi-link" data-kg="${esc(k.gorevId)}">${esc(k.gorevNo)}</b>` : '—'}</td><td>${g ? chip(durumAd(g.durum), durumRenk(g.durum)) + (g.gecikti ? ' ' + chip('Gecikti', 'kirmizi') : '') : '—'}</td></tr>`; }).join('') || '<tr><td colspan="5" class="mzi-bos">Karar Yok</td></tr>'}
                ${duz ? `<tr><td><input type="text" id="gmTaKarar" maxlength="500" placeholder="Alınan Karar" /></td><td><select id="gmTaKrSorumlu">${GM.atananSecenek('', 'Sorumlu Yok · Yalnız Karar')}</select></td><td><input type="date" id="gmTaKrTermin" min="${v.bugun}" /></td><td colspan="2"><button type="button" class="mzi-dgm koyu" data-ta="karar"><i class="fas fa-plus me-1"></i>Karar Ekle · Göreve Dönüştür</button></td></tr>` : ''}</tbody>
                <tfoot><tr><td class="sol">Toplam · ${t.kararlar.length} Karar</td><td></td><td></td><td>${t.kararlar.filter(k => k.gorevId).length} Görev</td><td>${t.kararlar.filter(k => { const g = k.gorevId ? gorev(k.gorevId) : null; return g && g.durum === 'Tamamlandı'; }).length} Tamamlandı</td></tr></tfoot></table>
                ${GM.belgeBolum('TP-' + t.id, t.belgeler, { belge: t.yetki.belge, belgeOnay: false }, [])}
                <div class="mzi-bolum">İşlem Geçmişi</div>
                <table class="mzi-tablo gm-gecmis" data-dinamik="kapali"><thead><tr><th>Tarih · Saat</th><th>Kullanıcı</th><th>İşlem</th><th>Açıklama · Not</th></tr></thead><tbody>${t.gecmis.map(o => `<tr><td class="nw">${zaman(o.zaman)}</td><td class="nw">${esc(o.kullanici || '—')}</td><td class="nw">${esc(o.islem)}</td><td class="wrap">${metin(o.aciklama) || '—'}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="4">Toplam · ${t.gecmis.length} İşlem</td></tr></tfoot></table>
                ${t.yetki.yanit || (duz && t.durum === 'Planlandı') ? '<div class="mzi-bolum">Not · Katılamama Ya Da İptal Nedeni</div><input type="text" id="gmTaNot" class="gm-pn-not" maxlength="1000" placeholder="Katılamama Nedeni · İptal Nedeni" />' : ''}`;
        }
        const d = [];
        if (t && t.yetki.yanit) d.push('<button type="button" class="mzi-dgm yesil" data-ta="yanit" data-y="Katılacak">Katılacağım</button><button type="button" class="mzi-dgm kirmizi" data-ta="yanit" data-y="Katılamayacak">Katılamayacağım</button>');
        if (t && duz && t.durum === 'Planlandı') d.push('<button type="button" class="mzi-dgm kirmizi" data-ta="iptal">Toplantıyı İptal Et</button>');
        if (kapat) d.push(`<button type="button" class="mzi-dgm" data-ta="sonuc">${t.durum === 'Yapıldı' ? 'Katılımı Güncelle' : 'Toplantıyı Kapat · Katılımı Kaydet'}</button>`);
        if (duz) d.push(`<button type="button" class="mzi-dgm koyu" data-ta="kaydet"><i class="fas fa-floppy-disk me-1"></i>${t ? 'Kaydet' : 'Toplantıyı Aç'}</button>`);
        GM.pencere({
            genislik: 1100, baslik: t ? `<i class="fas fa-people-group me-1"></i>TPL-${String(t.id).padStart(4, '0')} · ${esc(kisalt(t.konu, 80))} <span class="mzi-pill">${zaman(t.tarih)}</span>${tpDurum(t)}` : '<i class="fas fa-people-group me-1"></i>Yeni Toplantı',
            govde: (t ? `<div class="mzi-ozet">${kutu('Düzenleyen', esc(t.olusturan))}${kutu('Tarih Ve Saat', zaman(t.tarih))}${kutu('Süre', `${t.sureDk} Dk${t.gercekSureDk ? ` · Gerçekleşen ${t.gercekSureDk} Dk` : ''}`)}${kutu('Tekrar', t.tekrar === 'Yok' ? 'Tek Sefer' : esc(t.tekrar))}${kutu('Katılımcı', t.katilimcilar.length)}${kutu('Karar', t.kararlar.length)}</div>` : '') + form + ek,
            dgm: d.join(''), tikla: taTikla
        });
        if (eskiNot && $('#gmTaNot') && !ok) $('#gmTaNot').value = eskiNot; if (m) GM.pencereSonuc(m, ok);
    }
    async function taYenile(m, ok, yalniz) { if (yalniz) { GM.pencereSonuc(m, ok); return; } if (ok) mesaj(true, m); await GM.yukle(true); if (TA) taCiz(m, ok); }
    async function taTikla(e) {
        const t = taBul(), pn = $('#gmPencere'), not = () => ($('#gmTaNot') ? $('#gmTaNot').value.trim() : '');
        if (t && GM.belgeOlay(e, pn, id => t.belgeler.find(x => x.id === id), taYenile, not)) return;
        const kg = e.target.closest('[data-kg]'); if (kg) { GM.dtAc(kg.dataset.kg); return; }
        const b = e.target.closest('[data-ta]'); if (!b) return; const is = b.dataset.ta; taTopla(); const f = TA.f; let govde;
        if (is === 'kaydet') govde = { Islem: 'toplantiKaydet', Toplanti: { Id: TA.id, Konu: f.konu.trim(), Tarih: `${f.gun || '1900-01-01'}T${f.saat || '00:00'}:00`, SureDk: parseInt(f.sureDk, 10) || 60, Yer: f.yer.trim(), Sirket: f.sirket, Departman: f.departman, Tekrar: f.tekrar, Gundem: f.gundem.trim(), Raporlar: f.raporlar.trim(), Notlar: (f.notlar || '').trim(), Katilimcilar: Array.from(TA.kat).map(a => ({ Ad: a })) } };
        else if (is === 'yanit') govde = { Islem: 'toplantiYanit', Id: TA.id, Yanit: b.dataset.y, Not: not() };
        else if (is === 'iptal') govde = { Islem: 'toplantiIptal', Id: TA.id, Not: not() };
        else if (is === 'sonuc') { const k = {}; $$('[data-katildi]', pn).forEach(i => { k[i.dataset.katildi] = i.checked; }); govde = { Islem: 'toplantiSonuc', Id: TA.id, Katilim: k, GercekSureDk: parseInt(($('#gmTaGercek') || {}).value, 10) || 0, Notlar: (f.notlar || '').trim() }; }
        else if (is === 'karar') govde = { Islem: 'toplantiKarar', Id: TA.id, Karar: { Metin: $('#gmTaKarar').value.trim(), Sorumlu: $('#gmTaKrSorumlu').value, Termin: $('#gmTaKrTermin').value } };
        else return;
        b.disabled = true; const d = await ekPost(govde); b.disabled = false;
        if (!d.success) { GM.pencereSonuc(d.message, false); return; }
        if (is === 'kaydet' && !TA.id) { TA = null; GM.pencereKapat(); mesaj(true, d.message); await GM.yukle(true); return; }
        taYenile(d.message, true);
    }

    // ============================================================ SABİT VE PERİYODİK GÖREVLER
    const SB = { g: 'kutuphane', sirket: '', dep: '', ara: '', yil: 'son12', ay: '', toplu: '' }; let TT = null;
    const ofsetAd = n => n === 0 ? 'Dönem Ayı' : n === 1 ? 'İzleyen Ay' : `${n} Ay Sonra`, gunAd = n => n ? `${n}. Gün` : 'Ay Sonu';
    const terminYazi = s => s.periyot === 'Günlük' ? `Her İş Günü${s.icSaat ? ' · ' + s.icSaat : ''}` : s.periyot === 'Haftalık' ? `Her ${GUN[Math.min(7, Math.max(1, s.icGun)) - 1]}` : s.periyot === 'Yıllık' ? `${AYLAR[Math.max(1, s.ay) - 1]} · ${gunAd(s.icGun)}` : `${ofsetAd(s.ofset)} · ${gunAd(s.icGun)}`;
    const yasalYazi = s => !s.yasalOfset ? '—' : s.periyot === 'Yıllık' ? `${AYLAR[Math.max(1, s.ay) - 1]} · ${gunAd(s.yasalGun)}` : `${ofsetAd(s.yasalOfset)} · ${gunAd(s.yasalGun)}`;
    const sbListe = () => { const ara = kucuk(SB.ara); return (V().ek.sabitler || []).filter(s => (!SB.dep || s.departman === SB.dep) && (!SB.sirket || s.kapsam.some(k => k.aktif && k.sirket === SB.sirket)) && (!ara || kucuk(`${s.grup} ${s.ad} ${s.tip} ${s.periyot} ${s.periyotNot} ${s.zorunluBelgeler.join(' ')}`).includes(ara))); };
    // görevin ızgarada düştüğü ay: aylık → dönemin kendisi · günlük → günün ayı · üç aylık → çeyreğin son ayı · haftalık / yıllık → termin ayı
    const sabitAy = (g, s) => { const d = g.donem || ''; return s.periyot === 'Aylık' ? d : s.periyot === 'Günlük' ? d.slice(0, 7) : s.periyot === 'Üç Aylık' ? `${d.slice(0, 4)}-${iki(+d.slice(6) * 3)}` : (g.termin || g.tarih).slice(0, 7); };
    const NOKTA = [['yesil', 'Tamamlandı'], ['kirmizi', 'Gecikti'], ['sari', 'Bekliyor'], ['mavi', 'Onay Bekliyor'], ['gri', 'Yükümlülük Yok'], ['turuncu', 'Geç Tamamlandı'], ['mor', 'Revize İstendi']];
    const noktaAd = r => (NOKTA.find(x => x[0] === r) || ['', ''])[1];
    const sabitDurum = g => (g.form || {}).beyanDurum === 'Yükümlülük Yok' ? 'gri' : g.durum === 'Tamamlandı' ? (g.gecTamam ? 'turuncu' : 'yesil') : g.durum === 'Revize İstendi' ? 'mor' : g.gecikti || g.durum === 'Reddedildi' ? 'kirmizi' : g.durum === 'Onay Bekliyor' ? 'mavi' : 'sari';
    function izHucre(l, ay, b) {
        if (!l.length) return ay > b ? '<span class="yok" title="Dönemi Gelmedi">—</span>' : '<span class="yok" title="Kayıt Yok">·</span>';
        const ids = l.map(g => g.id).join(',');
        if (l.length === 1) { const r = sabitDurum(l[0]); return `<i class="gm-nokta gm-r-${r}" data-ids="${ids}" title="${noktaAd(r)} · ${esc(l[0].no)}${l[0].termin ? ' · Termin ' + tarih(l[0].termin) : ''}"></i>`; }
        const tm = l.filter(g => g.durum === 'Tamamlandı').length, gc = l.filter(g => g.gecikti).length;
        return `<b class="say${gc ? ' gm-kirmizi' : ''}" data-ids="${ids}" title="${tm} Tamamlandı · ${l.length} Görev${gc ? ' · ' + gc + ' Geciken' : ''}">${tm}/${l.length}</b>`;
    }
    const sbAylar = () => { const b = V().bugun.slice(0, 7); return SB.yil === 'son12' ? Array.from({ length: 12 }, (_, i) => ayKay(b, i - 11)) : Array.from({ length: 12 }, (_, i) => `${SB.yil}-${iki(i + 1)}`); };
    function sbIzgara() {
        const v = V(), b = v.bugun.slice(0, 7), aylar = sbAylar(), sat = []; sbListe().filter(s => s.aktif).forEach(s => s.kapsam.filter(k => k.aktif && (!SB.sirket || k.sirket === SB.sirket)).forEach(k => sat.push({ s, k })));
        const gl = v.gorevler.filter(g => g.sabitId && g.durum !== 'İptal'), alt = aylar.map(() => [0, 0]); let grup = null, gtm = 0, gtop = 0;
        const govde = sat.map(({ s, k }) => {
            const benim = gl.filter(g => g.sabitId === s.id && g.sirket === k.sirket); let tm = 0, top = 0;
            const huc = aylar.map((ay, i) => { const l = benim.filter(g => sabitAy(g, s) === ay), t = l.filter(g => g.durum === 'Tamamlandı').length; tm += t; top += l.length; alt[i][0] += t; alt[i][1] += l.length; return `<td class="ay">${izHucre(l, ay, b)}</td>`; }).join('');
            const bas = s.grup !== grup ? `<tr class="grup"><td colspan="${aylar.length + 4}">${esc(grup = s.grup)}</td></tr>` : ''; gtm += tm; gtop += top;
            return `${bas}<tr><td class="sol"><span class="mzi-link gm-sb-ac" data-sid="${s.id}">${esc(s.ad)}</span></td><td>${esc(k.sirket)}</td><td>${esc(s.periyot)}</td>${huc}<td>${top ? `${tm} / ${top}` : '—'}</td></tr>`;
        }).join('');
        return `<div class="mzi-surec"><span class="gm-tk-lejant" style="margin-left:0">${NOKTA.map(r => `<span><i class="gm-r-${r[0]}"></i>${r[1]}</span>`).join('')}<span>— Dönemi Gelmedi</span><span>· Kayıt Yok</span></span></div>`
            + tablo('gmSbTablo', ['Sabit Görev', 'Şirket', 'Periyot'].concat(aylar.map(ay => `${AYLAR[+ay.slice(5) - 1].slice(0, 3)} ${ay.slice(2, 4)}`), ['Tamamlanan']), govde,
                `<td class="sol">Toplam · ${sat.length} Görev Satırı</td><td>${new Set(sat.map(x => x.k.sirket)).size} Şirket</td><td></td>${alt.map(a => `<td class="ay">${a[1] ? `${a[0]}/${a[1]}` : '—'}</td>`).join('')}<td>${gtop ? `${gtm} / ${gtop}` : '—'}</td>`, 'gm-izgara').replace(/<th>([A-Za-zÇĞİÖŞÜçğıöşü]{3} \d{2})<\/th>/g, '<th class="ay">$1</th>');
    }
    function sbKutuphane() {
        const v = V(), l = sbListe(), acik = id => v.gorevler.filter(g => g.sabitId === id && g.acik).length;
        return tablo('gmSbTablo', ['Görev Grubu', 'Sabit Görev', 'Departman', 'Periyot', 'Şirket İçi Termin', 'Yasal Son Tarih', 'Kontrol Türü', 'Zorunlu Belgeler', 'Şirket Kapsamı', 'Sorumlu · Onaylayan', 'Açık Görev', 'Durum', 'İşlem'], l.map(s => {
            const kp = s.kapsam.filter(k => k.aktif), kisi = Array.from(new Set(kp.map(k => `${k.sorumlu || s.departman}${k.onaylayan ? ' → ' + k.onaylayan : ''}`)));
            return `<tr data-sid="${s.id}"${s.aktif ? '' : ' class="gm-pasif"'}><td>${esc(s.grup)}</td><td class="sol"><b class="mzi-link gm-sb-ac">${esc(s.ad)}</b></td><td>${esc(s.departman)}</td><td>${esc(s.periyot)}${s.periyotNot ? `<small>${esc(s.periyotNot)}</small>` : ''}</td><td>${terminYazi(s)}</td><td>${yasalYazi(s)}</td><td>${esc(s.tip)}</td><td class="wrap">${s.zorunluBelgeler.map(esc).join(' · ') || '—'}</td>
                ${td(kp.length, kp.length ? `${kp.length} / ${v.sirketler.length} Şirket<small>${kp.map(k => esc(k.sirket)).join(' · ')}</small>` : chip('Kapsamda Şirket Yok', ''), 'wrap')}<td class="wrap">${kisi.map(esc).join('<br>') || '—'}</td><td>${acik(s.id) || '—'}</td><td>${chip(s.aktif ? 'Aktif' : 'Pasif', s.aktif ? 'yesil' : '')}</td><td class="islem"><button type="button" class="mzi-dgm gm-sb-ac">${yon() ? 'Düzenle · Kapsam' : 'Aç'}</button></td></tr>`;
        }).join(''), `<td class="sol">Toplam · ${l.length} Sabit Görev</td><td>${new Set(l.map(s => s.grup)).size} Grup</td><td></td><td></td><td></td><td>${l.filter(s => s.yasalOfset).length} Yasal Süreli</td><td></td><td></td><td>${l.filter(s => s.kapsam.some(k => k.aktif)).length} Kapsamda</td><td></td><td>${v.gorevler.filter(g => g.sabitId && g.acik && l.some(s => s.id === g.sabitId)).length}</td><td>${l.filter(s => s.aktif).length} Aktif</td><td></td>`);
    }
    const BEYAN_TIP = ['Beyanname', 'Vergi Ödemesi', 'SGK'];
    function sbBeyan() {
        const v = V(), ara = kucuk(SB.ara), aylar = sbAylar();
        const l = v.gorevler.filter(g => { const s = GM.sabitBul(g); return s && BEYAN_TIP.includes(s.tip) && g.durum !== 'İptal' && (!SB.sirket || g.sirket === SB.sirket) && (!SB.dep || s.departman === SB.dep) && aylar.includes(sabitAy(g, s)) && (!ara || kucuk(`${g.baslik} ${g.sirket} ${g.atanan} ${(g.form || {}).tahakkukNo || ''}`).includes(ara)); }).sort((a, b) => (b.yasalSon || b.termin || '').localeCompare(a.yasalSon || a.termin || '') || a.sirket.localeCompare(b.sirket, 'tr'));
        const od = g => (g.odemeler || []).reduce((t, o) => t + (Number(o.tutar) || 0), 0), th = g => Number((g.form || {}).tahakkukTutar) || 0, kalan = g => { const f = g.form || {}; return f.odemeDurum === 'Ödeme Yok' || f.beyanDurum === 'Yükümlülük Yok' ? 0 : Math.max(0, th(g) - od(g)); };
        const bd = g => { const s = GM.sabitBul(g), d = (g.form || {}).beyanDurum; return s.tip !== 'Beyanname' ? '—' : chip(d || 'Hazırlanmadı', d === 'Verildi' || d === 'Düzeltme Beyannamesi Verildi' ? 'yesil' : d === 'Verilmedi' ? 'kirmizi' : d === 'Kontrol Bekliyor' ? 'sari' : d === 'Hazırlanıyor' ? 'mavi' : ''); };
        const odd = g => { const d = (g.form || {}).odemeDurum; return d ? chip(d, d === 'Ödendi' ? 'yesil' : d === 'Kısmi Ödendi' ? 'sari' : d === 'Ödenmedi' ? 'kirmizi' : '') : '—'; };
        return tablo('gmSbTablo', ['Şirket', 'Beyanname · Yükümlülük', 'Dönem', 'Yasal Son Tarih', 'Şirket İçi Termin', 'Beyanname Durumu', 'Verilme Tarihi', 'Tahakkuk No', 'Tahakkuk Tutarı', 'Ödeme Durumu', 'Ödenen', 'Kalan', 'Yönetici Onayı', 'Görev Durumu', 'Sorumlu'], l.map(g => { const f = g.form || {}, s = GM.sabitBul(g);
            return `<tr class="gm-tikla" data-gid="${esc(g.id)}"><td>${esc(g.sirket)}</td><td class="sol"><b class="mzi-link">${esc(s.ad)}</b><small>${esc(g.no)}</small></td>${td(g.donem, esc(donemAd(g.donem)))}<td${g.yasalGecikti ? ' class="gm-kirmizi"' : ''}>${tarih(g.yasalSon)}</td><td${g.gecikti ? ' class="gm-kirmizi"' : ''}>${tarih(g.termin)}</td><td>${bd(g)}</td><td>${tarih(f.verilmeTarihi)}</td><td>${esc(f.tahakkukNo || '—')}</td>${td(th(g), th(g) ? tl(th(g)) : '—', 'para')}<td>${odd(g)}</td>${td(od(g), od(g) ? tl(od(g)) : '—', 'para')}${td(kalan(g), kalan(g) ? `<span class="gm-kirmizi">${tl(kalan(g))}</span>` : '—', 'para')}<td>${esc(g.onayDurumu)}</td><td>${chip(durumAd(g.durum), durumRenk(g.durum))}${g.gecikti ? ' ' + chip('Gecikti', 'kirmizi') : ''}</td><td>${esc(g.atanan || '—')}</td></tr>`; }).join(''),
            `<td class="sol">Toplam · ${l.length} Yükümlülük</td><td>${new Set(l.map(g => g.sirket)).size} Şirket</td><td></td><td>${l.filter(g => g.yasalGecikti).length} Yasal Gecikme</td><td>${l.filter(g => g.gecikti).length} Geciken</td><td>${l.filter(g => ['Verildi', 'Düzeltme Beyannamesi Verildi'].includes((g.form || {}).beyanDurum)).length} Verildi</td><td></td><td></td><td class="para">${tl(l.reduce((t, g) => t + th(g), 0))}</td><td>${l.filter(g => (g.form || {}).odemeDurum === 'Ödendi').length} Ödendi</td><td class="para">${tl(l.reduce((t, g) => t + od(g), 0))}</td><td class="para">${tl(l.reduce((t, g) => t + kalan(g), 0))}</td><td>${l.filter(g => g.onayDurumu === 'Onaylandı').length} Onaylandı</td><td>${l.filter(g => g.durum === 'Tamamlandı').length} Tamamlandı</td><td></td>`);
    }
    // ay sonu kapanışı: şirket × ay × departman için bağlı sabit görevler (sunucudaki denetimle aynı kapsam)
    const kapanisBagli = (sirket, ay, dep, haric) => V().gorevler.filter(x => { const s = GM.sabitBul(x); return s && x.id !== haric && x.sirket === sirket && x.durum !== 'İptal' && (x.donem === ay || (ay.length === 7 && String(x.donem || '').startsWith(ay + '-'))) && s.departman === dep && s.tip !== 'Ay Sonu Kapanışı'; });
    const kapanisSatir = x => { const s = GM.sabitBul(x), z = GM.zorunlu(x), yuklu = z.filter(b => x.belgeler.some(y => !y.eski && y.dosya && y.etiket === b)).length;
        return `<tr class="gm-tikla" data-kg="${esc(x.id)}"><td class="sol"><b class="mzi-link">${esc(s.ad)}</b><small>${esc(x.no)}</small></td><td>${esc(s.tip)}</td><td>${esc(x.atanan || '—')}</td><td${x.gecikti ? ' class="gm-kirmizi"' : ''}>${tarih(x.termin)}</td><td>${chip(durumAd(x.durum), durumRenk(x.durum))}${x.gecikti ? ' ' + chip('Gecikti', 'kirmizi') : ''}</td>${td(z.length ? yuklu / z.length : '', z.length ? `<span${yuklu < z.length ? ' class="gm-kirmizi"' : ''}>${yuklu} / ${z.length}</span>` : '—')}<td>${esc(x.onayDurumu)}</td><td>${zaman(x.tamamlanma)}</td></tr>`; };
    const KAPANIS_BAS = ['Kontrol', 'Kontrol Türü', 'Sorumlu', 'Termin', 'Durum', 'Zorunlu Belge', 'Onay Durumu', 'Tamamlanma'];
    const kapanisAlt = l => `<td class="sol">Toplam · ${l.length} Kontrol</td><td></td><td>${new Set(l.map(x => x.atanan)).size} Sorumlu</td><td>${l.filter(x => x.gecikti).length} Geciken</td><td>${l.filter(x => x.acik).length} Açık</td><td></td><td>${l.filter(x => x.durum === 'Onay Bekliyor').length} Onay Bekliyor</td><td>${l.filter(x => x.durum === 'Tamamlandı').length} Tamamlandı</td>`;
    // görev penceresinde (Ay Sonu Kapanışı görevi) bağlı kontrol listesi
    function kapanisOzet(g) {
        const s = GM.sabitBul(g); if (!s) return ''; const l = kapanisBagli(g.sirket, g.donem, s.departman, g.id), tm = l.filter(x => x.durum === 'Tamamlandı').length;
        return `<div class="mzi-bolum">Ay Sonu Kapanış Kontrol Listesi · ${tm} / ${l.length} Tamamlandı${l.length - tm ? ` · <span class="gm-kirmizi">${l.length - tm} Kontrol Açık · Kapanış Tamamlanamaz</span>` : ''}</div>${tablo('gmKpDt', KAPANIS_BAS, l.map(kapanisSatir).join(''), kapanisAlt(l))}`;
    }
    function sbKapanis() {
        const v = V(), dep = SB.dep || 'Muhasebe', kp = v.gorevler.filter(g => { const s = GM.sabitBul(g); return s && s.tip === 'Ay Sonu Kapanışı' && g.durum !== 'İptal'; });
        if (!SB.ay) SB.ay = (kp.map(g => g.donem).filter(d => d && d.length === 7).sort().pop()) || ayKay(v.bugun.slice(0, 7), -1);
        const sirket = SB.sirket || (kp.find(g => g.donem === SB.ay) || kp[0] || {}).sirket || v.sirketler[0], l = kapanisBagli(sirket, SB.ay, dep, ''), g = kp.find(x => x.sirket === sirket && x.donem === SB.ay && GM.sabitBul(x).departman === dep), tm = l.filter(x => x.durum === 'Tamamlandı').length;
        return `<div class="mzi-ozet gm-pf-ozet">${kutu('Şirket', esc(sirket))}${kutu('Dönem', ayAd(SB.ay))}${kutu('Departman', esc(dep))}${kutu('Kapanış Görevi', g ? `<span class="mzi-link" data-kg="${esc(g.id)}">${esc(g.no)}</span> · ${chip(durumAd(g.durum), durumRenk(g.durum))}` : 'Açılmadı')}${kutu('Tamamlanan Kontrol', `${tm} / ${l.length}`)}${kutu('Açık Kontrol', l.length - tm ? `<span class="gm-kirmizi">${l.length - tm}</span>` : '0')}${kutu('Geciken', l.filter(x => x.gecikti).length)}${kutu('Yetkili İstisnası', g && (g.form || {}).istisna ? esc(kisalt(g.form.istisna, 60)) : 'Yok')}</div>`
            + tablo('gmSbTablo', KAPANIS_BAS, l.map(kapanisSatir).join(''), kapanisAlt(l));
    }
    function sbTatil() {
        const v = V(); if (!TT) TT = (v.ek.tatiller || []).slice(); const l = TT.slice().sort((a, b) => a.length - b.length || a.localeCompare(b));
        return tablo('gmSbTablo', ['Tatil Günü', 'Tür', 'İşlem'], l.map(t => `<tr data-tt="${esc(t)}"><td>${t.length === 5 ? `${t.slice(3)} ${AYLAR[+t.slice(0, 2) - 1]}` : tarih(t)}</td><td>${t.length === 5 ? 'Her Yıl' : 'Tek Sefer'}</td><td class="islem">${yon() ? '<button type="button" class="mzi-dgm gm-tt-sil" title="Tatil Gününü Kaldır"><i class="fas fa-trash"></i></button>' : ''}</td></tr>`).join('')
            + (yon() ? `<tr><td><input type="date" id="gmTtGun" class="gm-pn-not" style="width:170px" /></td><td><select id="gmTtTur" class="gm-pn-not" style="width:140px"><option value="tek">Tek Sefer</option><option value="yil">Her Yıl</option></select></td><td class="islem"><button type="button" class="mzi-dgm" id="gmTtEkle"><i class="fas fa-plus me-1"></i>Ekle</button> <button type="button" class="mzi-dgm koyu" id="gmTtKaydet"><i class="fas fa-floppy-disk me-1"></i>Tatil Günlerini Kaydet</button></td></tr>` : ''),
            `<td class="sol">Toplam · ${l.length} Tatil Günü</td><td>${l.filter(t => t.length === 5).length} Her Yıl · ${l.filter(t => t.length !== 5).length} Tek Sefer</td><td></td>`, '');
    }
    const SB_GOR = [['kutuphane', 'Görev Kütüphanesi'], ['izgara', 'Sabit Görev Takibi · Son 12 Ay'], ['beyan', 'Beyanname Takibi'], ['kapanis', 'Ay Sonu Kapanışı'], ['tatil', 'Tatil Günleri']];
    function sabitCiz() {
        const v = V(), yil = +v.bugun.slice(0, 4), govde = SB.g === 'izgara' ? sbIzgara() : SB.g === 'beyan' ? sbBeyan() : SB.g === 'kapanis' ? sbKapanis() : SB.g === 'tatil' ? sbTatil() : sbKutuphane();
        const ekSecim = SB.g === 'izgara' || SB.g === 'beyan' ? `<span class="ayrac"></span>${dgmler([['son12', 'Son 12 Ay'], [String(yil), String(yil)], [String(yil - 1), String(yil - 1)]], SB.yil, 'sbyil')}` : SB.g === 'kapanis' ? `<input type="month" id="gmSbAy" value="${esc(SB.ay)}" title="Kapanış Dönemi" />` : '';
        panelCiz($('#gmSabit'), `${dgmler(SB_GOR, SB.g, 'sbg')}<span class="ayrac"></span>${SB.g === 'tatil' ? '' : `<select id="gmSbSirket">${secenek(v.sirketler, SB.sirket, SB.g === 'kapanis' ? 'Şirket Seçin' : 'Tüm Şirketler')}</select><select id="gmSbDep">${secenek(v.birimler, SB.dep, SB.g === 'kapanis' ? 'Muhasebe' : 'Tüm Departmanlar')}</select>`}${SB.g === 'kapanis' || SB.g === 'tatil' ? '' : `<input type="text" id="gmSbAra" placeholder="Görev, Grup, Belge Ara…" value="${esc(SB.ara)}" />`}${ekSecim}${yon() && SB.g === 'kutuphane' ? `<button type="button" class="mzi-dgm koyu" id="gmSbYeni"><i class="fas fa-plus me-1"></i>Yeni Sabit Görev</button><span class="ayrac"></span><span class="gm-etiket">Toplu Kapsam</span><select id="gmSbTopluSr">${secenek(v.sirketler, SB.toplu, 'Şirket Seçin')}</select><button type="button" class="mzi-dgm" id="gmSbTopluAl" title="Listede Görünen Aktif Sabit Görevleri Seçilen Şirket İçin Kapsama Alır">Görünenleri Kapsama Al</button><button type="button" class="mzi-dgm" id="gmSbTopluCik" title="Listede Görünen Sabit Görevleri Seçilen Şirket İçin Kapsamdan Çıkarır · Açık Görevleri İptal Edilir">Görünenleri Kapsamdan Çıkar</button>` : ''}${cikti('#gmSbTablo', (SB_GOR.find(x => x[0] === SB.g) || SB_GOR[0])[1])}`, govde);
    }
    $('#gmSabit').addEventListener('click', async e => {
        const t = e.target, g = t.closest('[data-sbg]'), y = t.closest('[data-sbyil]'), ids = t.closest('[data-ids]'), kg = t.closest('[data-kg]'), gid = t.closest('tr[data-gid]'), sb = t.closest('.gm-sb-ac');
        if (g) { SB.g = g.dataset.sbg; if (SB.g === 'tatil') TT = null; sabitCiz(); }
        else if (y) { SB.yil = y.dataset.sbyil; sabitCiz(); }
        else if (t.closest('#gmSbYeni')) sabitAc(0);
        else if (t.closest('#gmSbTopluAl') || t.closest('#gmSbTopluCik')) {
            // toplu kapsam: şirketin kayıtlı sorumlusu / onaylayanı korunur; kapsamdan çıkarılan şirketin açık görevlerini sunucu iptal eder
            const al = !!t.closest('#gmSbTopluAl'), sr = SB.toplu; if (!sr) { mesaj(false, 'Toplu kapsam için şirket seçin.'); return; }
            const l = sbListe().filter(s => al ? s.aktif && !s.kapsam.some(k => k.aktif && k.sirket === sr) : s.kapsam.some(k => k.aktif && k.sirket === sr));
            if (!l.length) { mesaj(false, al ? `Görünen aktif sabit görevlerin hepsi ${sr} için zaten kapsamda.` : `Görünen sabit görevlerde ${sr} kapsamda değil.`); return; }
            if (!confirm(`${l.length} sabit görev ${sr} için ${al ? 'kapsama alınsın mı? Dönemi gelen görevler açılır.' : 'kapsamdan çıkarılsın mı? Açık görevleri iptal edilir.'}`)) return;
            let ok = 0, hata = ''; mesaj(true, `${l.length} sabit görev güncelleniyor…`);
            for (const s of l) { const k = s.kapsam.find(x => x.sirket === sr) || {}, d = await ekPost({ Islem: 'sabitKapsam', Id: s.id, Sirket: sr, Aktif: al, Sorumlu: k.sorumlu || '', Onaylayan: k.onaylayan || '' }); if (d.success) ok++; else hata = d.message; }
            mesaj(!hata, `${sr}: ${ok} / ${l.length} sabit görev ${al ? 'kapsama alındı' : 'kapsamdan çıkarıldı'}.${hata ? ' ' + hata : ''}`); await GM.yukle(true);
        }
        else if (sb) sabitAc(+(sb.dataset.sid || sb.closest('tr').dataset.sid));
        else if (ids) { const l = ids.dataset.ids.split(','); if (l.length === 1) GM.dtAc(l[0]); else { const s = new Set(l), ad = ids.closest('tr').cells[0].textContent.trim(); GM.listeAc('tumu', { ozel: { ad: `Sabit Görev · ${ad}`, fn: x => s.has(x.id) } }); } }
        else if (kg) GM.dtAc(kg.dataset.kg); else if (gid) GM.dtAc(gid.dataset.gid);
        else if (t.closest('.gm-tt-sil')) { const k = t.closest('tr').dataset.tt; TT = TT.filter(x => x !== k); sabitCiz(); }
        else if (t.closest('#gmTtEkle')) { const gun = $('#gmTtGun').value; if (!gun) { mesaj(false, 'Tatil gününü seçin.'); return; } const k = $('#gmTtTur').value === 'yil' ? gun.slice(5) : gun; if (!TT.includes(k)) TT.push(k); sabitCiz(); }
        else if (t.closest('#gmTtKaydet')) { const d = await ekPost({ Islem: 'tatilKaydet', Tatiller: TT }); mesaj(d.success, d.message); if (d.success) { TT = null; await GM.yukle(true); } }
    });
    $('#gmSabit').addEventListener('change', e => { const t = e.target; if (t.id === 'gmSbTopluSr') { SB.toplu = t.value; return; } if (t.id === 'gmSbSirket') SB.sirket = t.value; else if (t.id === 'gmSbDep') SB.dep = t.value; else if (t.id === 'gmSbAy') SB.ay = t.value; else return; sabitCiz(); });
    $('#gmSabit').addEventListener('input', e => { if (e.target.id === 'gmSbAra') { SB.ara = e.target.value; sabitCiz(); } });
    // ---- sabit görev tanımı + şirket kapsamı (şirket tabi değilse görev açılmaz; sorumlu boşsa görev departmana düşer)
    let SF = null;
    function sabitAc(id) {
        const v = V(), s = id ? (v.ek.sabitler || []).find(x => x.id === id) : null; if (id && !s) return;
        SF = s ? { id: s.id, grup: s.grup, ad: s.ad, departman: s.departman, periyot: s.periyot, periyotNot: s.periyotNot, tip: s.tip, oncelik: s.oncelik, ofset: s.ofset, icGun: s.icGun, icSaat: s.icSaat, ay: s.ay || 1, yasalOfset: s.yasalOfset, yasalGun: s.yasalGun, zorunlu: s.zorunluBelgeler.join(', '), url: s.url, kriter: s.kriter, agirlik: s.agirlik, hatirlatma: s.hatirlatma.join(', '), aktif: s.aktif ? '1' : '0' }
            : { id: 0, grup: '', ad: '', departman: v.birimler.includes('Muhasebe') ? 'Muhasebe' : v.birimler[0], periyot: 'Aylık', periyotNot: '', tip: 'Genel', oncelik: 'Normal', ofset: 1, icGun: 0, icSaat: '', ay: 1, yasalOfset: 0, yasalGun: 0, zorunlu: '', url: '', kriter: '', agirlik: 1, hatirlatma: '3, 1', aktif: '1' };
        sfCiz();
    }
    const sfTopla = () => $$('#gmPencere [data-sf]').forEach(i => { SF[i.dataset.sf] = i.value; });
    function sfCiz(m, ok) {
        const v = V(), s = SF.id ? (v.ek.sabitler || []).find(x => x.id === SF.id) : null, f = SF, y = yon(), kap = y ? '' : ' disabled', p = f.periyot;
        const sayi = (k, ad, min, max) => `<label>${ad}<input type="number" data-sf="${k}" min="${min}" max="${max}" value="${esc(f[k])}" class="sag"${kap} /></label>`;
        const sec = (k, ad, l) => `<label>${ad}<select data-sf="${k}"${kap}>${l.map(x => { const [d, a] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(d)}"${String(d) === String(f[k]) ? ' selected' : ''}>${esc(a)}</option>`; }).join('')}</select></label>`;
        const zaman2 = p === 'Günlük' ? `<label>Termin Saati<input type="time" data-sf="icSaat" value="${esc(f.icSaat)}"${kap} /></label>`
            : p === 'Haftalık' ? sec('icGun', 'Termin Günü', GUN.map((g, i) => [i + 1, g]))
            : p === 'Yıllık' ? sec('ay', 'Termin Ayı', AYLAR.map((a, i) => [i + 1, a])) + sayi('icGun', 'Termin Günü · 0 = Ay Sonu', 0, 31) + sec('yasalOfset', 'Yasal Son Tarih', [[0, 'Yok'], [1, 'Var · Termin Ayında']]) + sayi('yasalGun', 'Yasal Son Günü · 0 = Ay Sonu', 0, 31)
            : sayi('ofset', 'Termin · Dönemden Kaç Ay Sonra', 0, 12) + sayi('icGun', 'Termin Günü · 0 = Ay Sonu', 0, 31) + sayi('yasalOfset', 'Yasal Son · Kaç Ay Sonra · 0 = Yok', 0, 12) + sayi('yasalGun', 'Yasal Son Günü · 0 = Ay Sonu', 0, 31);
        const gruplar = Array.from(new Set((v.ek.sabitler || []).map(x => x.grup)));
        let kapsam = '';
        if (s) {
            const acik = sr => v.gorevler.filter(g => g.sabitId === s.id && g.sirket === sr && g.acik).length, kp = sr => s.kapsam.find(k => k.sirket === sr) || { aktif: false, sorumlu: '', onaylayan: '', baslangic: '' };
            kapsam = `<div class="mzi-bolum">Şirket Kapsamı · Sorumlu Ve Onaylayan</div><table class="mzi-tablo gm-pn-tablo gm-cizgili" id="gmSfKapsam" data-dinamik="kapali"><thead><tr><th>Şirket</th><th>Yükümlülük Var</th><th>Sorumlu Personel</th><th>Onaylayacak</th><th>Başlangıç</th><th>Açık Görev</th><th>İşlem</th></tr></thead>
                <tbody>${v.sirketler.map(sr => { const k = kp(sr); return `<tr data-sirket="${esc(sr)}"><td class="sol"><b>${esc(sr)}</b></td><td><input type="checkbox" class="kp-aktif"${k.aktif ? ' checked' : ''}${kap} /></td><td><select class="kp-sorumlu"${kap}>${GM.atananSecenek(k.sorumlu, s.departman + ' · Departman')}</select></td><td><select class="kp-onay"${kap}>${GM.atananSecenek(k.onaylayan, 'Onay Gerekmez')}</select></td><td>${tarih(k.baslangic)}</td><td>${acik(sr) || '—'}</td><td class="islem">${y ? '<button type="button" class="mzi-dgm kp-kaydet">Kaydet</button>' : ''}</td></tr>`; }).join('')}</tbody>
                <tfoot><tr><td class="sol">Toplam · ${v.sirketler.length} Şirket</td><td>${s.kapsam.filter(k => k.aktif).length} Şirket Kapsamda</td><td></td><td></td><td></td><td>${v.gorevler.filter(g => g.sabitId === s.id && g.acik).length}</td><td></td></tr></tfoot></table>`;
        }
        GM.pencere({
            genislik: 1100, baslik: s ? `<i class="fas fa-repeat me-1"></i>Sabit Görev · ${esc(s.ad)} <span class="mzi-pill">${esc(s.grup)} · ${esc(s.periyot)}</span>` : '<i class="fas fa-repeat me-1"></i>Yeni Sabit Görev',
            govde: `<div class="gm-form dort"><label>Görev Grubu<input type="text" data-sf="grup" list="gmSfGruplar" maxlength="60" value="${esc(f.grup)}"${kap} /><datalist id="gmSfGruplar">${gruplar.map(g => `<option value="${esc(g)}"></option>`).join('')}</datalist></label><label class="iki">Görev Tanımı<input type="text" data-sf="ad" maxlength="120" value="${esc(f.ad)}"${kap} /></label>${sec('departman', 'İlgili Departman', v.birimler)}
                ${sec('periyot', 'Görev Periyodu', v.ek.periyotlar || [])}<label>Periyot Notu<input type="text" data-sf="periyotNot" maxlength="60" value="${esc(f.periyotNot)}" placeholder="Yükümlülüğe Göre"${kap} /></label>${sec('tip', 'Kontrol Türü', v.ek.sabitTipler || [])}${sec('oncelik', 'Öncelik', v.oncelikler)}
                ${zaman2}${sayi('agirlik', 'Görev Ağırlığı · 1 – 10', 1, 10)}<label>Hatırlatma · Kaç Gün Önce<input type="text" data-sf="hatirlatma" value="${esc(f.hatirlatma)}" placeholder="7, 3, 1"${kap} /></label>${sec('aktif', 'Durum', [['1', 'Aktif'], ['0', 'Pasif']])}<label>Bağlantı<input type="text" data-sf="url" maxlength="300" value="${esc(f.url)}" placeholder="/Rapor…"${kap} /></label>
                <label class="dort">Zorunlu Belgeler<input type="text" data-sf="zorunlu" value="${esc(f.zorunlu)}" placeholder="Beyanname, Tahakkuk Fişi, Ödeme Dekontu"${kap} /></label><label class="dort">Tamamlanma Kriteri<textarea data-sf="kriter" rows="2" maxlength="500"${kap}>${esc(f.kriter)}</textarea></label></div>${kapsam}`,
            dgm: y ? `<button type="button" class="mzi-dgm koyu" data-sf-is="kaydet"><i class="fas fa-floppy-disk me-1"></i>${s ? 'Tanımı Kaydet' : 'Sabit Görevi Aç'}</button>` : '',
            degisti: e => { if (e.target.dataset.sf === 'periyot') { sfTopla(); sfCiz(); } },
            tikla: async e => {
                const kb = e.target.closest('.kp-kaydet'), b = e.target.closest('[data-sf-is]'); sfTopla(); let d;
                if (kb) { const tr = kb.closest('tr'); kb.disabled = true; d = await ekPost({ Islem: 'sabitKapsam', Id: SF.id, Sirket: tr.dataset.sirket, Aktif: $('.kp-aktif', tr).checked, Sorumlu: $('.kp-sorumlu', tr).value, Onaylayan: $('.kp-onay', tr).value }); }
                else if (b) {
                    const n = k => parseInt(SF[k], 10) || 0; b.disabled = true;
                    d = await ekPost({ Islem: 'sabitKaydet', Sabit: { Id: SF.id, Grup: SF.grup.trim(), Ad: SF.ad.trim(), Departman: SF.departman, Periyot: SF.periyot, PeriyotNot: SF.periyotNot.trim(), Tip: SF.tip, Oncelik: SF.oncelik, Ofset: n('ofset'), IcGun: n('icGun'), IcSaat: SF.periyot === 'Günlük' ? SF.icSaat : '', Ay: n('ay'), YasalOfset: n('yasalOfset'), YasalGun: n('yasalGun'), ZorunluBelgeler: SF.zorunlu.split(',').map(x => x.trim()).filter(Boolean), Url: SF.url.trim(), Kriter: SF.kriter.trim(), Agirlik: n('agirlik') || 1, Hatirlatma: SF.hatirlatma.split(',').map(x => parseInt(x, 10)).filter(x => x >= 0), Aktif: SF.aktif === '1' } });
                }
                else return;
                if (!d.success) { if (kb) kb.disabled = false; if (b) b.disabled = false; GM.pencereSonuc(d.message, false); return; }
                mesaj(true, d.message); await GM.yukle(true); if (!SF.id) { const yeni = (V().ek.sabitler || []).find(x => x.ad === SF.ad.trim() && x.departman === SF.departman); if (yeni) SF.id = yeni.id; } sfCiz(d.message, true);
            }
        });
        if (m) GM.pencereSonuc(m, ok);
    }

    // ============================================================ PERSONEL GÖREV TANIMLARI
    const TN = { g: 'personel', ara: '' };
    const tnBul = ad => (V().ek.tanimlar || []).find(t => t.personel === ad);
    const sabitRol = ad => { const l = []; (V().ek.sabitler || []).filter(s => s.aktif).forEach(s => s.kapsam.filter(k => k.aktif).forEach(k => { if (k.sorumlu === ad) l.push({ s, k, rol: 'Sorumlu' }); if (k.onaylayan === ad) l.push({ s, k, rol: 'Onaylayan' }); })); return l; };
    function tanimGovde() {
        const v = V(), ara = kucuk(TN.ara);
        if (TN.g === 'sablon') {
            const l = (v.ek.sablonlar || []).filter(s => !ara || kucuk(`${s.pozisyon} ${s.gorevTanimi} ${s.yetkiler} ${s.raporlar}`).includes(ara)).sort((a, b) => a.pozisyon.localeCompare(b.pozisyon, 'tr')), say = p => (v.ek.tanimlar || []).filter(t => t.pozisyon === p).length;
            return tablo('gmTnTablo', ['Pozisyon', 'Temel Görev Tanımı', 'Yetkiler', 'Sorumlu Olduğu Raporlar', 'Performans Kriterleri', 'Personel', 'İşlem'], l.map(s => `<tr data-poz="${esc(s.pozisyon)}"><td class="sol"><b class="mzi-link gm-sl-ac">${esc(s.pozisyon)}</b></td><td class="sol wrap">${metin(kisalt(s.gorevTanimi, 160)) || '—'}</td><td class="sol wrap">${metin(kisalt(s.yetkiler, 120)) || '—'}</td><td class="sol wrap">${metin(kisalt(s.raporlar, 120)) || '—'}</td><td class="sol wrap">${metin(kisalt(s.kriterler, 120)) || '—'}</td><td>${say(s.pozisyon) || '—'}</td><td class="islem"><button type="button" class="mzi-dgm gm-sl-ac">${yon() ? 'Düzenle' : 'Aç'}</button>${yon() ? ' <button type="button" class="mzi-dgm gm-sl-sil" title="Şablonu Sil"><i class="fas fa-trash"></i></button>' : ''}</td></tr>`).join(''),
                `<td class="sol">Toplam · ${l.length} Pozisyon Şablonu</td><td></td><td></td><td></td><td></td><td>${l.reduce((t, s) => t + say(s.pozisyon), 0)}</td><td></td>`);
        }
        const gl = isler(), kisiler = (yon() ? v.kisiler : v.kisiler.filter(k => k.ad === v.kullanici || tnBul(k.ad))).filter(k => { const t = tnBul(k.ad) || {}; return !ara || kucuk(`${k.ad} ${k.birim} ${t.pozisyon || ''} ${t.yonetici || ''} ${t.vekil || ''} ${(t.sirketler || []).join(' ')}`).includes(ara); });
        const izin = t => t.izinBas ? `${tarih(t.izinBas)}${t.izinBit ? ' – ' + tarih(t.izinBit) : ''}` : '—', izinde = t => !!t.izinBas && t.izinBas <= v.bugun && (!t.izinBit || t.izinBit >= v.bugun);
        return tablo('gmTnTablo', ['Personel', 'Birim', 'Pozisyon', 'Bağlı Olduğu Şirketler', 'Bağlı Yönetici', 'Vekil Personel', 'İzin', 'Sabit Görev', 'Açık Görev', 'Geciken', 'Görev Tanımı', 'İşlem'], kisiler.map(k => { const t = tnBul(k.ad) || {}, a = gl.filter(g => g.acik && g.atanan === k.ad);
            return `<tr data-kisi="${esc(k.ad)}"><td class="sol"><b class="mzi-link gm-tn-ac">${esc(k.ad)}</b></td><td>${esc(k.birim || '—')}</td><td>${esc(t.pozisyon || '—')}</td><td class="wrap">${(t.sirketler || []).map(esc).join(' · ') || '—'}</td><td>${esc(t.yonetici || '—')}</td><td>${esc(t.vekil || '—')}</td><td>${izin(t)}${izinde(t) ? `<small>${chip('İzinde · Görevler Vekile Gider', 'sari')}</small>` : ''}</td><td>${sabitRol(k.ad).filter(x => x.rol === 'Sorumlu').length || '—'}</td><td>${a.length || '—'}</td><td${a.some(g => g.gecikti) ? ' class="gm-kirmizi"' : ''}>${a.filter(g => g.gecikti).length || '—'}</td><td>${chip(t.personel ? 'Tanımlı' : 'Tanımlanmadı', t.personel ? 'yesil' : '')}</td><td class="islem"><button type="button" class="mzi-dgm gm-tn-ac">Sorumluluk Kartı</button></td></tr>`; }).join(''),
            `<td class="sol">Toplam · ${kisiler.length} Personel</td><td>${new Set(kisiler.map(k => k.birim).filter(Boolean)).size} Birim</td><td>${new Set(kisiler.map(k => (tnBul(k.ad) || {}).pozisyon).filter(Boolean)).size} Pozisyon</td><td></td><td></td><td>${kisiler.filter(k => (tnBul(k.ad) || {}).vekil).length} Vekilli</td><td>${kisiler.filter(k => izinde(tnBul(k.ad) || {})).length} İzinde</td><td>${kisiler.reduce((n, k) => n + sabitRol(k.ad).filter(x => x.rol === 'Sorumlu').length, 0)}</td><td>${gl.filter(g => g.acik && kisiler.some(k => k.ad === g.atanan)).length}</td><td>${gl.filter(g => g.gecikti && kisiler.some(k => k.ad === g.atanan)).length}</td><td>${kisiler.filter(k => tnBul(k.ad)).length} Tanımlı</td><td></td>`);
    }
    function tanimCiz() {
        panelCiz($('#gmTanim'), `<span class="gm-etiket">Görünüm</span>${dgmler([['personel', 'Personel Görev Tanımları'], ['sablon', 'Pozisyon Şablonları']], TN.g, 'tng')}<span class="ayrac"></span><input type="text" id="gmTnAra" placeholder="Personel, Pozisyon, Yönetici Ara…" value="${esc(TN.ara)}" />${yon() && TN.g === 'sablon' ? '<button type="button" class="mzi-dgm koyu" id="gmSlYeni"><i class="fas fa-plus me-1"></i>Yeni Pozisyon Şablonu</button>' : ''}${cikti('#gmTnTablo', TN.g === 'sablon' ? 'Pozisyon Şablonları' : 'Personel Görev Tanımları')}`, tanimGovde());
    }
    $('#gmTanim').addEventListener('click', async e => {
        const t = e.target, g = t.closest('[data-tng]'), kisi = t.closest('tr[data-kisi]'), poz = t.closest('tr[data-poz]');
        if (g) { TN.g = g.dataset.tng; tanimCiz(); } else if (t.closest('#gmSlYeni')) sablonAc('');
        else if (kisi && t.closest('.gm-tn-ac')) kartAc(kisi.dataset.kisi);
        else if (poz && t.closest('.gm-sl-sil')) { if (!confirm(`${poz.dataset.poz} şablonu silinsin mi?`)) return; const d = await ekPost({ Islem: 'sablonSil', Pozisyon: poz.dataset.poz }); mesaj(d.success, d.message); if (d.success) GM.yukle(true); }
        else if (poz && t.closest('.gm-sl-ac')) sablonAc(poz.dataset.poz);
    });
    $('#gmTanim').addEventListener('input', e => { if (e.target.id === 'gmTnAra') { TN.ara = e.target.value; tanimCiz(); } });
    // ---- sorumluluk kartı
    let TF = null;
    function kartAc(ad) {
        const t = tnBul(ad) || {}; TF = { personel: ad, pozisyon: t.pozisyon || '', yonetici: t.yonetici || '', vekil: t.vekil || '', izinBas: t.izinBas || '', izinBit: t.izinBit || '', gorevTanimi: t.gorevTanimi || '', yetkiler: t.yetkiler || '', raporlar: t.raporlar || '', kriterler: t.kriterler || '', sirketler: new Set(t.sirketler || []) };
        kartCiz();
    }
    function kartTopla() { const k = $('#gmPencere'); $$('[data-kf]', k).forEach(i => { TF[i.dataset.kf] = i.value; }); TF.sirketler = new Set($$('[data-ksr]', k).filter(i => i.checked).map(i => i.dataset.ksr)); }
    function kartCiz(m, ok) {
        const v = V(), f = TF, ad = f.personel, y = yon(), kap = y ? '' : ' disabled', ks = v.kisiler.find(x => x.ad === ad) || {}, rol = sabitRol(ad), a = isler().filter(g => g.atanan === ad), o = olc(isler().filter(g => (GM.sorumlu(g) || '') === ad), GM.agirlikBul(ad));
        GM.pencere({
            genislik: 1100, baslik: `<i class="fas fa-id-card me-1"></i>Sorumluluk Kartı · ${esc(ad)} <span class="mzi-pill">${esc(ks.birim || '—')}</span>`,
            govde: `<div class="mzi-ozet">${kutu('Sabit Görev Sorumluluğu', rol.filter(x => x.rol === 'Sorumlu').length)}${kutu('Onayladığı Sabit Görev', rol.filter(x => x.rol === 'Onaylayan').length)}${kutu('Açık Görev', a.filter(g => g.acik).length)}${kutu('Geciken Görev', a.filter(g => g.gecikti).length)}${kutu('Performans Puanı', puanYaz(o))}</div>
                <div class="gm-form dort"><label>Pozisyon<input type="text" data-kf="pozisyon" list="gmKfPoz" maxlength="80" value="${esc(f.pozisyon)}"${kap} /><datalist id="gmKfPoz">${(v.ek.sablonlar || []).map(s => `<option value="${esc(s.pozisyon)}"></option>`).join('')}</datalist></label>
                <label>Bağlı Olduğu Yönetici<select data-kf="yonetici"${kap}>${GM.kisiSecenek(f.yonetici, 'Yönetici Seçilmedi')}</select></label><label>Vekil Personel<select data-kf="vekil"${kap}>${GM.kisiSecenek(f.vekil, 'Vekil Seçilmedi')}</select></label><label>İzin Başlangıç · Bitiş<span style="display:flex;gap:4px"><input type="date" data-kf="izinBas" value="${esc(f.izinBas)}"${kap} /><input type="date" data-kf="izinBit" value="${esc(f.izinBit)}"${kap} /></span></label>
                <div class="gm-lbl">Bağlı Olduğu Şirketler<span class="gm-secenekler">${v.sirketler.map(s => `<label><input type="checkbox" data-ksr="${esc(s)}"${f.sirketler.has(s) ? ' checked' : ''}${kap} />${esc(s)}</label>`).join('')}</span></div>
                <label class="dort">Temel Görev Tanımı<textarea data-kf="gorevTanimi" rows="3" maxlength="2000"${kap}>${esc(f.gorevTanimi)}</textarea></label><label class="iki">Yetkiler<textarea data-kf="yetkiler" rows="3" maxlength="1000"${kap}>${esc(f.yetkiler)}</textarea></label><label class="iki">Sorumlu Olduğu Raporlar<textarea data-kf="raporlar" rows="3" maxlength="1000"${kap}>${esc(f.raporlar)}</textarea></label>
                <label class="dort">Performans Kriterleri<textarea data-kf="kriterler" rows="2" maxlength="1000"${kap}>${esc(f.kriterler)}</textarea></label></div>
                <div class="mzi-bolum">Sabit Görev Sorumlulukları</div>
                ${tablo('gmKtTablo', ['Sabit Görev', 'Görev Grubu', 'Şirket', 'Periyot', 'Şirket İçi Termin', 'Yasal Son Tarih', 'Rol'], rol.map(x => `<tr><td class="sol">${esc(x.s.ad)}</td><td>${esc(x.s.grup)}</td><td>${esc(x.k.sirket)}</td><td>${esc(x.s.periyot)}</td><td>${terminYazi(x.s)}</td><td>${yasalYazi(x.s)}</td><td>${chip(x.rol, x.rol === 'Sorumlu' ? 'mavi' : 'sari')}</td></tr>`).join(''), `<td class="sol">Toplam · ${rol.length} Sorumluluk</td><td>${new Set(rol.map(x => x.s.grup)).size} Grup</td><td>${new Set(rol.map(x => x.k.sirket)).size} Şirket</td><td></td><td></td><td>${rol.filter(x => x.s.yasalOfset).length} Yasal Süreli</td><td>${rol.filter(x => x.rol === 'Sorumlu').length} Sorumlu · ${rol.filter(x => x.rol === 'Onaylayan').length} Onaylayan</td>`)}`,
            dgm: `<button type="button" class="mzi-dgm" data-kt="gorevler">Görevleri Aç</button><button type="button" class="mzi-dgm" data-kt="karne">Performans Karnesi</button>${y ? '<button type="button" class="mzi-dgm" data-kt="sablon" title="Pozisyon Şablonundaki Metinleri Karta Yazar">Pozisyon Şablonunu Uygula</button><button type="button" class="mzi-dgm koyu" data-kt="kaydet"><i class="fas fa-floppy-disk me-1"></i>Kartı Kaydet</button>' : ''}`,
            tikla: async e => {
                const b = e.target.closest('[data-kt]'); if (!b) return; kartTopla(); const is = b.dataset.kt;
                if (is === 'karne') { karneAc(ad); return; } if (is === 'gorevler') { GM.pencereKapat(); GM.listeAc('tumu', { f: { atanan: [ad] } }); return; }
                if (is === 'sablon') { const s = (V().ek.sablonlar || []).find(x => x.pozisyon === TF.pozisyon.trim()); if (!s) { GM.pencereSonuc('Bu pozisyon için şablon yok.', false); return; } Object.assign(TF, { gorevTanimi: s.gorevTanimi, yetkiler: s.yetkiler, raporlar: s.raporlar, kriterler: s.kriterler }); kartCiz('Şablon karta yazıldı; kaydetmek için Kartı Kaydet.', true); return; }
                b.disabled = true; const d = await ekPost({ Islem: 'tanimKaydet', Tanim: { Personel: ad, Sirketler: Array.from(TF.sirketler), Pozisyon: TF.pozisyon.trim(), Yonetici: TF.yonetici, Vekil: TF.vekil, IzinBas: TF.izinBas, IzinBit: TF.izinBit, GorevTanimi: TF.gorevTanimi.trim(), Yetkiler: TF.yetkiler.trim(), Raporlar: TF.raporlar.trim(), Kriterler: TF.kriterler.trim() } }); b.disabled = false;
                if (!d.success) { GM.pencereSonuc(d.message, false); return; } mesaj(true, d.message); await GM.yukle(true); kartCiz(d.message, true);
            }
        });
        if (m) GM.pencereSonuc(m, ok);
    }
    function sablonAc(poz) {
        const s = (V().ek.sablonlar || []).find(x => x.pozisyon === poz) || { pozisyon: '', gorevTanimi: '', yetkiler: '', raporlar: '', kriterler: '' }, kap = yon() ? '' : ' disabled';
        GM.pencere({
            genislik: 1040, baslik: `<i class="fas fa-clipboard-list me-1"></i>Pozisyon Şablonu${poz ? ' · ' + esc(poz) : ''}`,
            govde: `<div class="gm-form dort"><label class="iki">Pozisyon<input type="text" id="gmSlPoz" maxlength="80" value="${esc(s.pozisyon)}"${poz ? ' disabled' : kap} /></label><label class="dort">Temel Görev Tanımı<textarea id="gmSlTanim" rows="4" maxlength="2000"${kap}>${esc(s.gorevTanimi)}</textarea></label>
                <label class="iki">Yetkiler<textarea id="gmSlYetki" rows="3" maxlength="1000"${kap}>${esc(s.yetkiler)}</textarea></label><label class="iki">Sorumlu Olduğu Raporlar<textarea id="gmSlRapor" rows="3" maxlength="1000"${kap}>${esc(s.raporlar)}</textarea></label><label class="dort">Performans Kriterleri<textarea id="gmSlKriter" rows="2" maxlength="1000"${kap}>${esc(s.kriterler)}</textarea></label></div>`,
            dgm: yon() ? '<button type="button" class="mzi-dgm koyu" data-sl="kaydet"><i class="fas fa-floppy-disk me-1"></i>Şablonu Kaydet</button>' : '',
            tikla: async e => {
                const b = e.target.closest('[data-sl]'); if (!b) return; b.disabled = true;
                const d = await ekPost({ Islem: 'sablonKaydet', Sablon: { Pozisyon: $('#gmSlPoz').value.trim(), GorevTanimi: $('#gmSlTanim').value.trim(), Yetkiler: $('#gmSlYetki').value.trim(), Raporlar: $('#gmSlRapor').value.trim(), Kriterler: $('#gmSlKriter').value.trim() } }); b.disabled = false;
                if (!d.success) { GM.pencereSonuc(d.message, false); return; } mesaj(true, d.message); GM.pencereKapat(); TN.g = 'sablon'; await GM.yukle(true);
            }
        });
    }

    GM.sekmeler.ozet = { ciz: ozetCiz }; GM.sekmeler.takvim = { ciz: takvimCiz }; GM.sekmeler.toplanti = { ciz: toplantiCiz }; GM.sekmeler.sabit = { ciz: sabitCiz }; GM.sekmeler.tanim = { ciz: tanimCiz };
    GM.sekmeler.performans = { ciz: perfCiz }; GM.sekmeler.departman = { ciz: perfCiz };
    GM.toplantiAc = toplantiAc; GM.kapanisOzet = kapanisOzet; GM.karneAc = karneAc;
})();
