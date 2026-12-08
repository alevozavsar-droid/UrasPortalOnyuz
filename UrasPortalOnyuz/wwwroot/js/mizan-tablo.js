// ============================================================
// FİNANSAL MİZAN RAPORU · TABLO (7 Ara 2026, yeni tasarım) — /Rapor28 Mizan sekmesi (Views/Rapor28/Index.cshtml, #mizanTable).
//   Satırlar sunucudan kırılım sırasıyla gelir: alt hesaplar önce, toplam (üst hesap) satırı altta. Her satır: data-kod · data-ust · data-sv (0-4) · data-durum · data-bolum (dövizli mizanda döviz).
//   Seviye sekmeleri (Kebir · Ara Hesap · Tümü) · arama · durum çipleri (çoklu) · "Tabloda Süz" sütun süzgeçleri · grubu aç / kapat · başlığa tıklayınca kırılımı bozmadan sıralama.
//   Süzgeç etkinken eşleşen satırlarla birlikte üst hesapları da görünür (bağlam kaybolmasın).
// ============================================================
(function () {
    'use strict';
    const tablo = document.getElementById('mizanTable'); if (!tablo) return;
    const govde = tablo.tBodies[0], kap = tablo.closest('.mzn-kaydir'), $ = s => document.querySelector(s), $$ = s => Array.from(document.querySelectorAll(s));
    const kucuk = s => String(s ?? '').toLocaleLowerCase('tr-TR');
    const sayi = s => parseFloat(String(s).replace(/\./g, '').replace(',', '.')) || 0;
    const ayrac = r => r.classList.contains('separator-row');
    let satirlar = Array.from(govde.rows).filter(r => !ayrac(r));
    const anahtar = r => (r.dataset.bolum || '') + '|' + r.dataset.kod, ustAnahtar = r => (r.dataset.bolum || '') + '|' + (r.dataset.ust || '');
    const harita = new Map(); satirlar.forEach(r => harita.set(anahtar(r), r));
    const ust = r => r.dataset.ust ? harita.get(ustAnahtar(r)) : null;
    const D = { seviye: 9, ara: '', durum: new Set(), kapali: new Set(), kol: {}, sira: null };

    // sütun süzgeci: sayısal sütunda > < = ile karşılaştırma (ör. ">1000000"), yoksa metin içinde arama
    const basliklar = Array.from(tablo.tHead.rows[0].cells);
    const kolUyar = (r, i, v) => {
        const metin = r.cells[i] ? r.cells[i].textContent.trim() : '', m = /^\s*(>=|<=|>|<|=)\s*(-?[\d.,]+)\s*$/.exec(v);
        if (m && basliklar[i].dataset.type === 'numeric') { const a = sayi(metin), b = sayi(m[2]); return m[1] === '>' ? a > b : m[1] === '<' ? a < b : m[1] === '>=' ? a >= b : m[1] === '<=' ? a <= b : Math.abs(a - b) < 0.005; }
        return kucuk(metin).includes(kucuk(v.trim()));
    };
    function uygula() {
        const kel = kucuk(D.ara).split(/\s+/).filter(Boolean), kol = Object.entries(D.kol).filter(([, v]) => v && v.trim()), suzVar = kel.length > 0 || D.durum.size > 0 || kol.length > 0;
        const gor = new Set(); let es = 0;
        if (suzVar) satirlar.forEach(r => {
            if (D.durum.size && !D.durum.has(r.dataset.durum)) return;
            if (kel.length) { const m = kucuk(r.dataset.kod + ' ' + r.cells[1].textContent); if (!kel.every(k => m.includes(k))) return; }
            if (!kol.every(([i, v]) => kolUyar(r, +i, v))) return;
            if (+r.dataset.sv > D.seviye) return;
            es++; let x = r; while (x && !gor.has(x)) { gor.add(x); x = ust(x); }
        });
        let gorunen = 0;
        satirlar.forEach(r => {
            let ac = +r.dataset.sv <= D.seviye && (!suzVar || gor.has(r));
            if (ac && !suzVar) { let x = ust(r); while (x) { if (D.kapali.has(anahtar(x))) { ac = false; break; } x = ust(x); } }   // süzgeç etkinken kapalı gruplar da açılır
            r.hidden = !ac; if (ac) gorunen++; r.classList.toggle('kapali', !suzVar && D.kapali.has(anahtar(r)));
        });
        // dövizli mizan: içinde görünen satır kalmayan bölümün başlığı da gizlenir
        Array.from(govde.rows).filter(ayrac).forEach(a => { a.hidden = !satirlar.some(r => !r.hidden && r.dataset.bolum === a.dataset.bolum); });
        const say = $('#mznSay'); if (say) say.textContent = `${(suzVar ? es : gorunen).toLocaleString('tr-TR')} / ${satirlar.length.toLocaleString('tr-TR')} Hesap`;
        $$('.mzn-cip').forEach(b => b.classList.toggle('secili', D.durum.has(b.dataset.d)));
        $$('#mznSeviye button').forEach(b => b.classList.toggle('secili', +b.dataset.s === D.seviye));
    }
    // durum çiplerindeki sayılar (bütün satırlar)
    $$('.mzn-cip').forEach(b => { const n = satirlar.filter(r => r.dataset.durum === b.dataset.d).length; b.querySelector('b').textContent = n.toLocaleString('tr-TR'); b.disabled = !n; });

    // sıralama: kardeş hesaplar kendi aralarında sıralanır, toplam satırı yine altta kalır (kırılım bozulmaz)
    function sirala(i, th) {
        if (D.sira && D.sira.i === i) D.sira.yon = -D.sira.yon; else D.sira = { i, yon: 1 };
        const numerik = th.dataset.type === 'numeric', dugum = new Map(); satirlar.forEach(r => dugum.set(anahtar(r), { r, c: [] }));
        const bolumler = []; let b = { a: null, kok: [] }; bolumler.push(b);
        Array.from(govde.rows).forEach(r => {
            if (ayrac(r)) { b = { a: r, kok: [] }; bolumler.push(b); return; }
            const u = r.dataset.ust ? dugum.get(ustAnahtar(r)) : null; (u ? u.c : b.kok).push(dugum.get(anahtar(r)));
        });
        const deger = n => { const t = n.r.cells[i].textContent.trim(); return numerik ? sayi(t) : t; };
        const kars = (x, y) => { const a = deger(x), c = deger(y); return (numerik ? a - c : String(a).localeCompare(String(c), 'tr', { numeric: true })) * D.sira.yon; };
        const yeni = [], yaz = l => { l.sort(kars); l.forEach(n => { yaz(n.c); yeni.push(n.r); }); };
        const parca = document.createDocumentFragment();
        bolumler.forEach(x => { if (x.a) parca.appendChild(x.a); const bas = yeni.length; yaz(x.kok); yeni.slice(bas).forEach(r => parca.appendChild(r)); });
        govde.appendChild(parca); satirlar = yeni;
        basliklar.forEach(h => { const ik = h.querySelector('.sort-icon'); if (ik) ik.className = 'fas sort-icon ' + (h === th ? (D.sira.yon > 0 ? 'fa-sort-up etkin' : 'fa-sort-down etkin') : 'fa-sort'); });
    }
    tablo.tHead.addEventListener('click', e => { const th = e.target.closest('th.sortable'); if (!th || e.target.closest('input')) return; sirala(th.cellIndex, th); });

    // grubu aç / kapat: ok işaretine ya da grup satırının hesap koduna tıklanır
    govde.addEventListener('click', e => {
        const h = e.target.closest('td.kod'); if (!h) return; const r = h.parentElement; if (!r.classList.contains('grup')) return;
        const a = anahtar(r); if (D.kapali.has(a)) D.kapali.delete(a); else D.kapali.add(a); uygula();
    });

    const seviye = $('#mznSeviye'); if (seviye) seviye.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; D.seviye = +b.dataset.s; uygula(); });
    const ara = $('#mznAra'); let z = null; if (ara) ara.addEventListener('input', () => { D.ara = ara.value; clearTimeout(z); z = setTimeout(uygula, 140); });
    $$('.mzn-cip').forEach(b => b.addEventListener('click', () => { const d = b.dataset.d; if (D.durum.has(d)) D.durum.delete(d); else D.durum.add(d); uygula(); }));

    // "Tabloda Süz": başlığın altında sütun süzgeç satırı
    const suzAc = $('#mznSuzAc');
    if (suzAc) suzAc.addEventListener('click', () => {
        let tr = tablo.tHead.querySelector('tr.mzn-suz');
        if (tr) { tr.remove(); D.kol = {}; suzAc.classList.remove('secili'); uygula(); return; }
        tr = document.createElement('tr'); tr.className = 'mzn-suz';
        tr.innerHTML = basliklar.map((h, i) => h.classList.contains('sortable') ? `<th><input type="text" data-i="${i}" placeholder="${h.dataset.type === 'numeric' ? '> < = Ya Da Tutar' : 'Süz…'}" autocomplete="off"></th>` : '<th></th>').join('');
        tablo.tHead.appendChild(tr); suzAc.classList.add('secili');
        tr.addEventListener('input', e => { D.kol[e.target.dataset.i] = e.target.value; clearTimeout(z); z = setTimeout(uygula, 160); });
        const ilk = tr.querySelector('input'); if (ilk) ilk.focus();
    });

    // tablo ekranın kalanını doldurur; başlık ve genel toplam satırı yapışık kalır
    function boy() { if (!kap || !kap.offsetParent) return; kap.style.maxHeight = Math.max(280, window.innerHeight - kap.getBoundingClientRect().top - 12) + 'px'; }
    window.addEventListener('resize', boy); document.addEventListener('click', e => { if (e.target.closest('.mzi-sekme')) setTimeout(boy, 30); });
    uygula(); boy(); setTimeout(boy, 300);
})();
