// PERSONEL GÖREV DOSYASI (/PersonelGorevDosya) — 9 Ara 2026
// Kişi başına yüklenen Excel çalışma kitabı: sayfa = sekme. Sayfanın satırları sunucudan hücre hücre gelir (Data/GorevMerkeziDosya.cs); burada BÖLÜMLERE ayrılır:
//   boş satır bölümü kapatır · tek hücreli satır başlık / not olur · ilk satırı BÜYÜK HARFLİ olan bölüm başlıklı tablo, iki sütunlu başlıksız bölüm anahtar · değer tablosu.
// Sayfa adları ve içerik dosyadan gelir; koda içerik gömülmez.
(function () {
    'use strict';
    const $ = s => document.querySelector(s), kok = $('#pgd'); if (!kok) return;
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    const kucuk = s => String(s ?? '').toLocaleLowerCase('tr-TR'), buyuk = s => String(s ?? '').toLocaleUpperCase('tr-TR');
    const csrf = ($('input[name="__RequestVerificationToken"]') || {}).value || '';
    const mesaj = (ok, m) => { const e = $('#pgdMesaj'); e.className = ok ? 'ok' : 'hata'; e.textContent = m || ''; clearTimeout(mesaj.t); mesaj.t = setTimeout(() => { e.textContent = ''; }, 12000); };
    const tarih = z => z ? `${z.slice(8, 10)}.${z.slice(5, 7)}.${z.slice(0, 4)} ${z.slice(11, 16)}` : '';
    const q = new URLSearchParams(location.search);
    let V = null; const S = { kisi: q.get('kisi') || '', sayfa: q.get('sayfa') || '', ara: '', yalniz: true, yukleKisi: '', bolumler: [], grup: null }, F = { ara: '' }; let sz = null;
    const DURUM = d => d ? 'Dosya Yüklendi' : 'Dosya Yok';
    const ALAN = [{ k: 'cati', ad: 'Çatı Departman', v: x => [x.cati || '—'] }, { k: 'birim', ad: 'Bölüm', v: x => [x.birim || '—'] }, { k: 'gorev', ad: 'Görev', v: x => [x.gorev || '—'] }, { k: 'unvan', ad: 'Unvan', v: x => [x.unvan || '—'] }, { k: 'durum', ad: 'Dosya Durumu', v: x => [DURUM(x.dosya)] }];
    ALAN.forEach(a => { F[a.k] = []; });
    const uyar = (x, haric) => ALAN.every(a => a.k === haric || !F[a.k].length || a.v(x).some(v => F[a.k].includes(v))) && (!F.ara || kucuk(`${x.ad} ${x.cati} ${x.birim} ${x.gorev} ${x.unvan}`).includes(kucuk(F.ara)));
    const kisiBul = ad => V.kisiler.find(k => k.ad === ad), secili = () => { const k = kisiBul(S.kisi); return k && k.dosya ? k : null; };

    // ---------------- sayfa → bölümler ----------------
    const dolu = r => r.filter(c => c !== ''), harfli = s => /\p{L}/u.test(s), ustMu = s => harfli(s) && s === buyuk(s);
    const sayiMi = s => /^[\d.,%\s-]+$/.test(s) && /\d/.test(s);
    const GIZLI_SUTUN = ['CHATGPT', 'CHAT GPT'];
    function bolumle(satirlar) {
        const cikti = []; let b = [], tek = [];
        const tekKapat = () => { if (!tek.length) return; const ilk = tek[0]; if (ustMu(ilk) || (tek.length === 1 && ilk.length <= 90)) { cikti.push({ tip: 'baslik', metin: ilk }); if (tek.length > 1) cikti.push({ tip: 'not', satirlar: tek.slice(1) }); } else cikti.push({ tip: 'not', satirlar: tek.slice() }); tek = []; };
        const kapat = () => {
            if (!b.length) return; let n = Math.max(...b.map(r => r.length)); let r = b.map(x => { const y = x.slice(); while (y.length < n) y.push(''); return y; });
            // 9 Ara 2026 (kullanıcı: "ChatGPT sütununu kaldır"): başlığı GIZLI_SUTUN olan sütun ve onu açıklayan not satırı gösterilmez (yüklenen özgün dosyada durur)
            const sut = []; for (let c = 0; c < n; c++) if (r.some(x => x[c] !== '') && !GIZLI_SUTUN.includes(buyuk(r[0][c]).trim())) sut.push(c); r = r.map(x => sut.map(c => x[c])); n = sut.length;
            const ilk = dolu(r[0]), bas = r.length > 1 && ilk.length >= 2 && ilk.every(ustMu);
            cikti.push(bas ? { tip: 'tablo', bas: r[0], satirlar: r.slice(1), n } : { tip: n <= 2 ? 'kv' : 'tablo', bas: null, satirlar: r, n }); b = [];
        };
        satirlar.forEach((r, i) => {
            const d = dolu(r);
            if (!d.length) { kapat(); tekKapat(); return; }
            const sonraki = satirlar[i + 1] || [], sonrakiBas = dolu(sonraki).length >= 2 && dolu(sonraki).every(ustMu);
            if (d.length === 1 && GIZLI_SUTUN.some(g => buyuk(r[0]).startsWith(g + ':'))) return;
            if (d.length === 1 && r[0] !== '' && (!b.length || r[0].length > 60 || sonrakiBas)) { kapat(); tek.push(r[0]); return; }
            tekKapat(); b.push(r);
        });
        kapat(); tekKapat(); return cikti;
    }
    const hucre = (v, basAd) => {
        if (v === '') return '<td><span class="pgd-yok">—</span></td>';
        if (/^https?:\/\/\S+$/i.test(v)) return `<td><a class="pgd-bag" href="${esc(v)}" target="_blank" rel="noopener noreferrer">${esc(v.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''))}</a></td>`;
        const sinif = (basAd === 'NO' || basAd === 'SIRA') ? 'pgd-no' : v.length > 80 ? 'pgd-uzun' : '';
        return `<td${sinif ? ` class="${sinif}"` : ''}>${v === '✓' || v === '✔' ? '<span class="gm-it-var">✓</span>' : esc(v)}</td>`;
    };
    // 9 Ara 2026 — ORTAK DOSYA (Mali İşler: Ahmet · Berk · Melike aynı çalışma kitabı): KAYNAK RAPOR sütununda kişinin adı geçiyorsa yalnız onun satırları,
    // kişi adını taşıyan sorumluluk sütununda (✓) yalnız işaretli satırlar gösterilir. "Yalnız Kişinin Satırları" kutusu kapatılınca dosyanın tamamı görünür.
    // 9 Ara 2026 (kullanıcı: "Ahmet Özkan'a tıkladığımda Ahmet Özkan sütunu ve AI Finans Uzmanı sütunu gelmeli … numaralandırmalar dinamik olsun"): kişi açıkken
    // sorumluluk sütunlarından yalnız kişinin kendi sütunu ile AI rolünün sütunu kalır, diğer kişilerin sütunları gizlenir; No sütunu 1'den yeniden numaralanır.
    const ISARET = ['✓', '✔', '☑', 'X', 'EVET', '1', '+', 'VAR'], TIRE = ['', '—', '-', '–'], NO_BAS = ['NO', 'SIRA', 'SIRA NO'];
    const toplamMi = r => r.some(c => { const b = buyuk(c).trim(); return b.length <= 30 && /^(GENEL )?TOPLAM(\s|$)/.test(b); }), isaretli = v => ISARET.includes(buyuk(v).trim());   // 10 Ara 2026: "TOPLAM GÖREV" gibi kısa toplam etiketleri de toplam satırı
    const basUst = x => x.bas.map(b => buyuk(b).trim()), veriSat = x => x.satirlar.filter(r => !toplamMi(r));
    // sorumluluk (✓) sütunları: başlığı No olmayan, her hücresi işaret ya da tire olan sütunlar
    // 10 Ara 2026: başlığı personel adı ya da "AI …" olan, hiç işareti olmayan (tamamen boş) sütun da sorumluluk sütunudur (Satınalma: Eda Bozkurt, Vu Thi Thuy Ha sütunları boş)
    // 10 Ara 2026: dosyada ad büyük harfle noktasız I ile yazılabilir (BÜŞRA ALIŞARLI, VU THI) — karşılaştırmada İ / I katlanır
    const katla = s => buyuk(s).trim().replace(/İ/g, 'I');
    // 10 Ara 2026 (İdari İşler: rol sütunu başlığı "AI POZİSYONU"): rol adı sütunu başlıkları
    const ROL_BAS = ['AI ROLÜ', 'AI POZİSYONU'];
    const adSut = b => /^AI\s/.test(b) && !ROL_BAS.includes(b) || V.kisiler.some(k => katla(k.ad) === katla(b));
    const isaretSut = x => { const v = veriSat(x), B = basUst(x); return B.map((_, c) => c).filter(c => !NO_BAS.includes(B[c]) && (v.some(r => isaretli(r[c])) || adSut(B[c])) && v.every(r => isaretli(r[c]) || TIRE.includes(String(r[c]).trim()))); };
    const kisiSut = (x, adlar, is) => { const B = basUst(x), a = adlar.map(katla); return is.filter(c => a.includes(katla(B[c]))); };
    // kişinin AI rolü: "AI …" başlıklı sorumluluk sütunlarından, kişinin kendi görevlerinde en çok birlikte işaretlenen (eşitlikte ikisi de)
    // rol türü kişinin görevine göre öncelikli (Muhasebe dosyası: Yönetici → "AI MUHASEBE YÖNETİCİ", Uzman → "AI MUHASEBE UZMANI"); aynı türde birden çok rol varsa birlikte işaretlenme sayısı
    // 10 Ara 2026 (Satınalma: 3 AI rolü): rol = kişinin görev / unvan adıyla en çok kelimesi örtüşen AI sütunu (YÖNETİCİ ~ YÖNETİCİSİ ön ek eşleşmesi); eşitlikte birlikte işaretlenme sayısı
    const kelime = s => buyuk(s).split(/[^A-ZÇĞİÖŞÜ0-9]+/).filter(w => w && w !== 'AI');
    const benzer = (a, b) => a.startsWith(b) || b.startsWith(a);
    const rolPuan = (rol, gorev) => { const g = kelime(gorev); return kelime(rol).filter(w => g.some(x => benzer(w, x))).length; };
// 10 Ara 2026 (Kalite Kontrol: Olgun Küskü = Kalite Kontrol Uzmanı iki role de 3 kelimeyle uyuyordu): rol adında görevde olmayan her kelime 1 puan düşer → "AI KALİTE KONTROL UZMANI" "… KIDEMLİ UZMANI"nın önüne geçer
const rolFazla = (rol, gorev) => { const g = kelime(gorev); return kelime(rol).filter(w => !g.some(x => benzer(w, x))).length; };
    // dosyada kısaltılmış rol başlığı ("AI YÖNETİCİ", "AI KIDEMLİ UZMAN") rolün kendisine bağlanır: başlığın her kelimesi rol adında ön ek olarak geçmeli
    const rolBasUy = (bas, rol) => { const b = kelime(bas), r = kelime(rol); return b.length > 0 && b.every(w => r.some(x => benzer(w, x))); };
    function rolSut(x, ks, is) {
        const B = basUst(x), v = veriSat(x), rs = is.filter(c => /^AI\s/.test(B[c])), o = new Set();
        ks.forEach(p => {
            const k = V.kisiler.find(z => katla(z.ad) === katla(B[p])), pu = rs.map(c => k ? rolPuan(B[c], k.gorev) * 10 - rolFazla(B[c], k.gorev) + rolPuan(B[c], k.unvan) : 0), ep = Math.max(0, ...pu), aday = ep ? rs.filter((_, i) => pu[i] === ep) : rs;
            const say = aday.map(c => v.filter(r => isaretli(r[p]) && isaretli(r[c])).length), en = Math.max(0, ...say);
            aday.forEach((c, i) => { if (en ? say[i] === en : ep) o.add(c); });
        });
        return [...o];
    }
    function dosyaRoller(dosya, adlar) {
        const o = new Set();
        (dosya.sayfalar || []).forEach(s => bolumle(s.satirlar).forEach(x => { if (!x.bas) return; const is = isaretSut(x), ks = kisiSut(x, adlar, is); if (ks.length) rolSut(x, ks, is).forEach(c => o.add(basUst(x)[c])); }));
        return [...o];
    }
    // x.kisiler = görünümdeki kişiler, x.roller = onların AI rolleri (sayfaCiz yazar). KAYNAK RAPOR sütunlu sayfalarda kişinin ve rolünün satırları kalır.
    // 10 Ara 2026 (İhracat › Rol Ayrımı: "BERKAN ÖZKAN – INKNOVATORS · SEVGİ KAYA – URAS · AI İHRACAT MÜDÜRÜ" açıklama sütunları): başlığı başka bir personelin
    // adıyla başlayan sütun kişi görünümünde gizlenir (kendi sütunu ve AI rolü kalır); satırlar süzülmez
    function kisiSuz(x) {
        const f = kisiSuz0(x); if (!x.bas || !(x.kisiler || []).length) return f;
        const B = basUst(x), ben = x.kisiler.map(katla), basl = (b, a) => b === a || b.startsWith(a + ' '), sahip = b => V.kisiler.map(k => katla(k.ad)).find(a => basl(katla(b), a));
        const diger = B.map((_, c) => c).filter(c => { const a = sahip(B[c]); return a && !ben.includes(a); }), kendi = B.some(b => ben.some(a => basl(katla(b), a)));
        if (!diger.length || !kendi) return f;
        if (f) { diger.forEach(c => f.gizle.add(c)); return f; }
        return { satir: () => true, gizle: new Set(diger) };
    }
    function kisiSuz0(x) {
        if (!x.bas || !(x.kisiler || []).length) return null; const B = basUst(x), v = veriSat(x), is = isaretSut(x), ks = kisiSut(x, x.kisiler, is);
        if (ks.length) {
            // 10 Ara 2026 (kullanıcı: "kendisi + AI rolünün satırları"): kişinin ya da AI rolünün işaretli olduğu satırlar
            const rl = rolSut(x, ks, is), goster = new Set([...ks, ...rl]), gizle = new Set(is.filter(c => !goster.has(c))), satir = r => ks.some(c => isaretli(r[c])) || rl.some(c => isaretli(r[c]));
            return gizle.size || !v.every(satir) ? { satir, gizle } : null;
        }
        // yalnız AI rol sütunları olan sayfa (Muhasebe › Rol Ayrımı): kişinin rolünün sütunu kalır, öbür rol gizlenir; satır = kişinin rol hücresi dolu olanlar
        const rcs = B.map((_, c) => c).filter(c => /^AI\s/.test(B[c]) && !ROL_BAS.includes(B[c])), tam = rcs.filter(c => (x.roller || []).includes(B[c])), gos = tam.length ? tam : rcs.filter(c => (x.roller || []).some(r => rolBasUy(B[c], r)));   // önce tam ad (İç Piyasa: "AI SATIŞ UZMANI" ≠ "AI SATIŞ UZMANI – EMPRİME"), yoksa kısaltılmış başlık
        if (gos.length && gos.length < rcs.length) return { satir: r => gos.some(c => !TIRE.includes(String(r[c]).trim())), gizle: new Set(rcs.filter(c => !gos.includes(c))) };
        // KAYNAK RAPOR / AI ROLÜ sütunu: kişinin ve rolünün satırları; "Her İki AI Rolü" gibi ortak satırlar herkese
        // 10 Ara 2026 (Depo ve Sevkiyat › Rol Ayrımı alt tablosu "PERSONEL · ÜNVAN · GÖREV …"): kişi görünümünde yalnız kişinin satırı
        const kc = B.findIndex(b => b === 'KAYNAK RAPOR' || ROL_BAS.includes(b) || b === 'PERSONEL'); if (kc < 0) return null; const izin = new Set([...x.kisiler.map(katla), ...(x.roller || []).map(katla)]), satir = r => { const d = katla(r[kc]); return izin.has(d) || /^HER\s/.test(d) || d.split(/\s+\/\s+/).some(p => izin.has(p)); }, sahip = r => !TIRE.includes(String(r[kc]).trim());   // sahibi yazılı toplam satırı (rol toplamı) yalnız sahibine
        // birden çok kaynağın satırı birlikte görünüyorsa (grup görünümü) süzme sayılır: No sütunu kaynak başına 1'den başlamaz, baştan sona numaralanır
        const tum = x.satirlar.filter(r => r.some(c => !TIRE.includes(String(c).trim())));   // toplam satırları dahil (yalnız toplamdan oluşan kontrol tablosu da süzülsün)
        // 10 Ara 2026 (Satınalma › Performans): sağdaki ikinci "AI ROLÜ · AĞIRLIK TOPLAMI" yan tablosu bütün rollerin toplamıdır — kişi görünümünde gizlenir (ağırlık toplamı alt satırda)
        const yan = ROL_BAS.includes(B[kc]) ? B.findIndex((b, c) => c > kc && ROL_BAS.includes(b)) : -1, gizle = new Set(yan > kc ? B.map((_, c) => c).filter(c => c >= yan) : []);
        return tum.some(satir) && (!tum.every(satir) || new Set(v.map(r => buyuk(r[kc]).trim())).size > 1) ? { satir, sahip, gizle } : null;
    }
    // süzülmüş görünüm (ekran ve Excel aynı): sira = No sütununun yeri; süzme yoksa −1 ve dosyadaki numara korunur
    function gorunum(x, ara) {
        const f = S.yalniz ? kisiSuz(x) : null, uy = r => !ara || kucuk(r.join(' ')).includes(ara);
        if (!f) return { bas: x.bas, satirlar: x.satirlar.filter(uy), n: x.n, sira: -1 };
        const sut = x.bas.map((_, c) => c).filter(c => !f.gizle.has(c)), B = basUst(x), sira = sut.findIndex(c => NO_BAS.includes(B[c])); let n = 0;
        // 10 Ara 2026: satır süzüldüyse dosyanın tümünü sayan TOPLAM satırı (İdari İşler "TOPLAM GÖREV 26") gösterilmez; alt toplam süzülmüş satırlardan hesaplanır
        const veri = x.satirlar.filter(r => !toplamMi(r)), suzuldu = veri.filter(r => f.satir(r)).length < veri.length;
        return { bas: sut.map(c => x.bas[c]), n: sut.length, sira, satirlar: x.satirlar.filter(r => f.satir(r) && !(toplamMi(r) && suzuldu && !f.sahip) || (toplamMi(r) && (f.sahip ? !f.sahip(r) : !suzuldu))).map(r => sut.map(c => r[c])).filter(uy).map(r => { if (sira >= 0 && !toplamMi(r)) r[sira] = String(++n); return r; }) };
    }
    // 9 Ara 2026 (kullanıcı: "Toplam satır gibi alt toplamlar da yazsın, tik sayısı kadar"): dosyada kendi TOPLAM satırı olmayan tabloda alt satır sütun sütun yazılır —
    // ✓ sütununda işaret sayısı, SAYI / ADET / TUTAR / AĞIRLIK başlıklı sayı sütununda toplam, değerleri yinelenen sütunda farklı değer sayısı ("11 Grup"); ilk hücre(ler) "Toplam · N Satır".
    const TOPLA = ['SAYI', 'ADET', 'TUTAR', 'AĞIRLIK'], ETIKET = [['GRUBU', 'Grup'], ['GRUP', 'Grup'], ['PERİYOT', 'Periyot'], ['DURUMU', 'Durum'], ['DURUM', 'Durum'], ['KATEGORİSİ', 'Kategori'], ['KAYNAK RAPOR', 'Kaynak'], ['AI ROLÜ', 'Rol'], ['AI POZİSYONU', 'Rol'], ['HEDEF', 'Hedef'], ['TÜRÜ', 'Tür'], ['KAPSAM', 'Kapsam']];
    const sayiAl = s => parseFloat(String(s).replace(/\./g, '').replace(',', '.').replace('%', ''));
    function altDizi(g, veri) {
        const B = (g.bas || []).map(b => buyuk(b).trim()), h = new Array(g.n).fill('');
        for (let c = 0; c < g.n; c++) {
            if (NO_BAS.includes(B[c] || '')) continue; const d = veri.map(r => String(r[c] ?? '').trim()), dl = d.filter(v => !TIRE.includes(v)); if (!dl.length) continue;
            if (dl.every(isaretli)) { h[c] = String(dl.length); continue; }
            if (TOPLA.some(k => (B[c] || '').includes(k)) && dl.every(sayiMi)) { const t = Math.round(dl.reduce((a, v) => a + sayiAl(v), 0) * 100) / 100, yz = dl.every(v => v.includes('%')); h[c] = yz ? (dl[0].startsWith('%') ? '%' + t.toLocaleString('tr-TR') : t.toLocaleString('tr-TR') + '%') : t.toLocaleString('tr-TR'); continue; }
            const f = new Set(dl.map(kucuk)).size; if (f <= dl.length * 0.75 && dl.every(v => v.length <= 60 && !/^https?:/i.test(v))) h[c] = `${f} ${(ETIKET.find(e => (B[c] || '').endsWith(e[0])) || [0, 'Çeşit'])[1]}`;
        }
        // 9 Ara 2026 (kullanıcı: "toplam satır bilgisi saçma yerlerde, düzgün yerleştir"): "Toplam · N Satır" HER tabloda sol alt köşede, ilk sütunun altında ve sola yaslı durur
        // (birleştirilmiş geniş hücrenin ortasında değil); ilk sütun dar No sütunuysa yandaki sütunla birleşir. Diğer alt toplamlar kendi sütunlarının altında kalır.
        const bas = g.n > 1 && NO_BAS.includes(B[0] || '') ? 2 : 1, yazi = ['Toplam · ' + veri.length + ' Satır', ...h.slice(0, bas).filter(Boolean)].join(' · ');
        return { bas, h: [yazi, ...new Array(bas - 1).fill(''), ...h.slice(bas)] };
    }
    function bolumHtml(x, i, ust) {
        const bas0 = ust ? `<div class="pgd-bas">${esc(ust)}</div>` : '';
        if (x.tip === 'baslik') return `<h6>${esc(x.metin)}</h6>`;
        if (x.tip === 'not') return `<div class="pgd-not">${bas0}${x.satirlar.map(s => `<p>${esc(s)}</p>`).join('')}</div>`;
        const g = gorunum(x, kucuk(S.ara)), l = g.satirlar, genislik = g.n <= 2 ? 'dar' : g.n <= 4 ? 'orta' : '';
        if (x.tip === 'kv') return `<section class="${genislik}">${bas0}<table class="mzi-tablo gm-cizgili pgd-kv" id="pgdT${i}" data-dinamik="kapali"><tbody>${l.map(r => `<tr${toplamMi(r) ? ' class="pgd-toplam"' : ''}>${r.map(c => hucre(c)).join('')}</tr>`).join('') || '<tr><td class="mzi-bos">Kayıt Yok</td></tr>'}</tbody></table></section>`;
        // yalnız toplam satırlarından oluşan küçük kontrol tablosu (Muhasebe › Performans Ağırlıkları: rol başına "Toplam 100%") gövdede gösterilir, "Kayıt Yok" yazılmaz
        let veri = l.filter(r => !toplamMi(r)), top = l.filter(toplamMi); if (!veri.length && top.length) { veri = top; top = []; }
        const bas = g.bas || [], alt = altDizi(g, veri);
        return `<section class="${genislik}">${bas0}<table class="mzi-tablo gm-cizgili" id="pgdT${i}" data-dinamik="kapali"${g.sira >= 0 ? ` data-sira="${g.sira}"` : ''}>${g.bas ? `<thead><tr>${bas.map(b => `<th>${esc(b)}</th>`).join('')}</tr></thead>` : ''}<tbody>${veri.map(r => `<tr>${r.map((c, k) => hucre(c, buyuk(bas[k] || ''))).join('')}</tr>`).join('') || `<tr><td colspan="${g.n}" class="mzi-bos">Kayıt Yok</td></tr>`}</tbody>`
            + `<tfoot>${top.length ? top.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('') : `<tr><td class="pgd-top-ilk"${alt.bas > 1 ? ` colspan="${alt.bas}"` : ''}>${esc(alt.h[0])}</td>${alt.h.slice(alt.bas).map(v => `<td>${esc(v)}</td>`).join('')}</tr>`}</tfoot></table></section>`;
    }

    // başlık kendinden sonraki bölümün içine yazılır (ayrı satır olursa tablolar yan yana dizilemiyor, sayfanın yarısı boş kalıyordu)
    const govdeHtml = () => S.bolumler.map((x, i) => { const o = S.bolumler[i - 1], s = S.bolumler[i + 1]; if (x.tip === 'baslik') return s && s.tip !== 'baslik' ? '' : bolumHtml(x, i); return bolumHtml(x, i, o && o.tip === 'baslik' ? o.metin : ''); }).join('');

    // ---------------- çizim ----------------
    function sekmeCiz() {
        const k = secili(), sayfalar = [...new Set(bloklar().flatMap(b => b.dosya.sayfalar.map(s => s.ad)))];
        if (k && !sayfalar.includes(S.sayfa) && S.sayfa) S.sayfa = '';
        $('#pgdSekmeler').innerHTML = `<button type="button" class="mzi-sekme${S.sayfa ? '' : ' aktif'}" data-s=""><i class="fas fa-users me-1"></i>Personel Listesi</button>`
            + (k ? `<span class="pgd-kim"><i class="fas fa-angle-right me-2"></i>${esc(gorunumAd())}</span>` + sayfalar.map(s => `<button type="button" class="mzi-sekme${S.sayfa === s ? ' aktif' : ''}" data-s="${esc(s)}">${esc(s)}</button>`).join('') : '');
        const sec = $('#pgdKisi'), dosyali = V.kisiler.filter(x => x.dosya);
        sec.innerHTML = `<option value="">${dosyali.length ? 'Personel Seçin' : 'Yüklenmiş Dosya Yok'}</option>` + dosyali.map(x => `<option value="${esc(x.ad)}"${k && !S.grup && k.ad === x.ad ? ' selected' : ''}>${esc(x.ad)}</option>`).join('');
        $('#pgdIndir').hidden = !k;
    }
    // ortak dosyada "Görev Tanımı" sayısı kişinin kendi işaretli satırlarıdır (dosyanın toplamı değil)
    function kisiGorev(ad, d) {
        for (const s of d.sayfalar || []) for (const x of bolumle(s.satirlar)) {
            if (!x.bas) continue; const b = x.bas.map(c => buyuk(c).trim()); if (!b.includes('GÖREV TANIMI')) continue;
            // 10 Ara 2026: sayı = açılan sayfadaki satır sayısı (kişinin ya da AI rolünün işaretli olduğu görevler); ad I / İ katlanarak bulunur
            const pc = b.findIndex(c => katla(c) === katla(ad)); if (pc < 0) return d.gorevSayisi;
            const is = isaretSut(x), rl = rolSut(x, [pc], is); return veriSat(x).filter(r => isaretli(r[pc]) || rl.some(c => isaretli(r[c]))).length;
        }
        return d.gorevSayisi;
    }
    // 10 Ara 2026 (kullanıcı): sütunlar No · Adı - Soyadı · Unvan · Bölüm · Görev · Çatı Departman · Sorumlu Olduğu Şirketler · Bağlı Yönetici · Vekil Personel · Dosya Durumu · Görev Tanımı · Sayfa · İşlem.
    // İşlem: her satırda aynı sırada, aynı boyutta Aç · Detay · Yenile (dosya yoksa Aç / Detay pasif; ayrı Yükle düğmesi yok, ilk yükleme de Yenile ile). Yükleyen / Yükleme Tarihi Detay penceresinde.
    // Şirketler · yönetici · vekil: Görev Merkezi › Sorumluluk Kartı.
    const sirketHucre = x => { const l = x.sirketler || []; if (!l.length) return '<span class="pgd-yok">—</span>'; return l.length <= 3 ? esc(l.join(', ')) : `<span class="pgd-sirket" title="${esc(l.join(', '))}">${l.length} Şirket</span>`; };
    const bosYaz = v => v ? esc(v) : '<span class="pgd-yok">—</span>';
    function listeCiz() {
        const l = V.kisiler.filter(x => uyar(x)), y = V.yonetici, bas = ['No', 'Adı - Soyadı', 'Unvan', 'Bölüm', 'Görev', 'Çatı Departman', 'Sorumlu Olduğu Şirketler', 'Bağlı Yönetici', 'Vekil Personel', 'Dosya Durumu', 'Görev Tanımı', 'Sayfa', 'İşlem'];
        const dosyali = l.filter(x => x.dosya);
        // Çatı Departman · Bölüm · Görev hücresi: o gruptaki dosyası olan personel birlikte açılır (Görev Merkezi'ndeki gibi); grupta dosya yoksa düz yazı
        const bag = (a, v) => v && V.kisiler.some(k => k[a] === v && k.dosya) ? `<span class="mzi-link pgd-grup" data-a="${a}" data-v="${esc(v)}" title="${GRUP_AD[a]}: ${esc(v)}">${esc(v)}</span>` : esc(v || '—');
        const dug = (s, ad, ikon, acik, ipucu) => `<button type="button" class="mzi-dgm pgd-is ${s}"${acik ? '' : ' disabled'} title="${ipucu}"><i class="fas ${ikon} me-1"></i>${ad}</button>`;
        $('#pgdGovde').innerHTML = `<section><table class="mzi-tablo gm-cizgili" id="pgdListe" data-dinamik="kapali"><thead><tr>${bas.map(b => `<th>${b}</th>`).join('')}</tr></thead><tbody>`
            + (l.map((x, i) => { const d = x.dosya; return `<tr data-kisi="${esc(x.ad)}"${d ? ' class="pgd-ac"' : ''}><td class="pgd-no">${i + 1}</td><td>${d ? `<b class="mzi-link">${esc(x.ad)}</b>` : `<b>${esc(x.ad)}</b>`}</td><td>${esc(x.unvan || '—')}</td><td>${bag('birim', x.birim)}</td><td>${bag('gorev', x.gorev)}</td><td>${bag('cati', x.cati)}</td>`
                + `<td>${sirketHucre(x)}</td><td>${bosYaz(x.bagliYonetici)}</td><td>${bosYaz(x.vekil)}</td>`
                + `<td><span class="mzi-chip ${d ? 'yesil' : ''}">${DURUM(d)}</span></td><td>${d ? kisiGorev(x.ad, d) : '<span class="pgd-yok">—</span>'}</td><td>${d ? d.sayfaSayisi : '<span class="pgd-yok">—</span>'}</td>`
                + `<td class="pgd-islem">${dug('pgd-dosya-ac', 'Aç', 'fa-folder-open', !!d, d ? 'Görev tanımı dosyasını aç' : 'Yüklenmiş dosya yok')}${dug('pgd-detay', 'Detay', 'fa-circle-info', !!d, d ? 'Yükleyen, tarih, dosya adı, sayfa, sürüm geçmişi' : 'Yüklenmiş dosya yok')}${dug('pgd-satir-yukle', 'Yenile', 'fa-rotate', y, y ? (d ? 'Dosyayı güncelle (yeni sürüm)' : 'İlk görev tanımı dosyasını yükle') : 'Dosyayı yalnız yönetici yükler')}</td></tr>`; }).join('') || `<tr><td colspan="${bas.length}" class="mzi-bos">Kayıt Yok</td></tr>`)
            + `</tbody><tfoot><tr><td colspan="2">Toplam · ${l.length} Personel</td><td colspan="7"></td><td>${dosyali.length} Dosya</td><td>${dosyali.reduce((t, x) => t + kisiGorev(x.ad, x.dosya), 0)}</td><td>${dosyali.reduce((t, x) => t + x.dosya.sayfaSayisi, 0)}</td><td></td></tr></tfoot></table></section>`;
    }
    // Detay penceresi: yükleyen · ilk yükleme · son güncelleme · dosya adı · boyut · sürüm · sayfalar · görev sayısı · aynı dosyayı kullananlar · sorumluluk kartı · sürüm geçmişi
    const boyutYaz = b => !b ? '—' : b < 1024 * 1024 ? `${(b / 1024).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} KB` : `${(b / 1048576).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} MB`;
    function detayAc(ad) {
        const k = kisiBul(ad); if (!k || !k.dosya) return; const d = k.dosya, ortak = V.kisiler.filter(z => z.ad !== k.ad && z.dosya && z.dosya.dosyaAdi === d.dosyaAdi).map(z => z.ad);
        const sat = (a, v) => `<tr><td>${a}</td><td>${v}</td></tr>`;
        $('#pgdDetayBaslik').textContent = `${k.ad} · Görev Tanımı Dosyası`;
        $('#pgdDetayGovde').innerHTML = `<table class="mzi-tablo pgd-kv" data-dinamik="kapali"><tbody>`
            + sat('Personel', `<b>${esc(k.ad)}</b>`) + sat('Unvan · Bölüm · Görev', esc([k.unvan, k.birim, k.gorev].filter(Boolean).join(' · ') || '—')) + sat('Çatı Departman', bosYaz(k.cati))
            + sat('Dosya Adı', esc(d.dosyaAdi)) + sat('Dosya Boyutu', boyutYaz(d.boyut)) + sat('Sürüm', d.surum)
            + sat('İlk Yükleyen', bosYaz(d.ilkYukleyen)) + sat('İlk Yükleme Tarihi', d.ilkZaman ? tarih(d.ilkZaman) : '<span class="pgd-yok">Kayıt Yok (sürüm geçmişi 10.12.2026 öncesi tutulmuyordu)</span>')
            + sat('Son Yükleyen', esc(d.yukleyen)) + sat('Son Güncelleme Tarihi', tarih(d.zaman))
            + sat('Sayfa Sayısı', d.sayfaSayisi) + sat('Sayfalar', esc(d.sayfalar.map(s => s.ad).join(' · '))) + sat('Görev Tanımı (Kişinin)', kisiGorev(k.ad, d)) + sat('Dosyadaki Görev Satırı', d.gorevSayisi)
            + sat('Aynı Dosyayı Kullanan', ortak.length ? esc(ortak.join(', ')) : '<span class="pgd-yok">—</span>')
            + sat('Sorumlu Olduğu Şirketler', k.sirketler && k.sirketler.length ? esc(k.sirketler.join(', ')) : '<span class="pgd-yok">—</span>') + ((k.destekSirketler || []).length ? sat('Destek Verdiği Şirketler', esc(k.destekSirketler.join(', '))) : '')
            + sat('Bağlı Yönetici', bosYaz(k.bagliYonetici)) + sat('Vekil Personel', bosYaz(k.vekil))
            + `</tbody></table><div class="pgd-bas mt-2">Sürüm Geçmişi</div><table class="mzi-tablo gm-cizgili" data-dinamik="kapali"><thead><tr><th>Sürüm</th><th>Dosya Adı</th><th>Yükleyen</th><th>Tarih</th><th>Sayfa</th><th>Görev Satırı</th></tr></thead><tbody>`
            + (d.gecmis || []).map(g => `<tr><td>${g.surum}</td><td>${esc(g.dosyaAdi)}</td><td>${esc(g.yukleyen)}</td><td>${tarih(g.zaman)}</td><td>${g.sayfaSayisi}</td><td>${g.gorevSayisi}</td></tr>`).join('') + '</tbody></table>';
        const m = $('#pgdDetay'); m.dataset.kisi = k.ad; $('#pgdDetayYenile').disabled = !V.yonetici;
        bootstrap.Modal.getOrCreateInstance(m).show();
    }
    const yenileBaslat = ad => { if (!V.yonetici) { mesaj(false, 'Görev dosyasını yalnız yönetici yükler.'); return; } S.yukleKisi = ad; $('#pgdDosya').click(); };
    // görünümdeki dosyalar: tek kişi → kendi dosyası; grup → dosyası olan üyeler, AYNI dosyayı paylaşanlar tek blokta (ortak dosya bir kez çizilir, sütunları birlikte gelir)
    const GRUP_AD = { cati: 'Çatı Departman', birim: 'Bölüm', gorev: 'Görev' };
    function bloklar() {
        const k = secili(); if (!k) return []; const m = new Map();
        (S.grup ? S.grup.kisiler : [k.ad]).forEach(a => { const z = kisiBul(a); if (!z || !z.dosya) return; const i = z.dosya.imza || (z.dosya.imza = JSON.stringify(z.dosya.sayfalar)); if (!m.has(i)) m.set(i, { dosya: z.dosya, kisiler: [] }); m.get(i).kisiler.push(a); });
        return [...m.values()];
    }
    const gorunumAd = () => S.grup ? `${GRUP_AD[S.grup.alan]}: ${S.grup.deger} · ${S.grup.kisiler.length} Kişi` : S.kisi;
    function sayfaCiz() {
        const tum = bloklar(), bl = tum.filter(b => b.dosya.sayfalar.some(s => s.ad === S.sayfa)); if (!bl.length) { S.sayfa = ''; ciz(); return; }
        S.bolumler = bl.flatMap(b => { const roller = dosyaRoller(b.dosya, b.kisiler), l = bolumle(b.dosya.sayfalar.find(s => s.ad === S.sayfa).satirlar).map(x => Object.assign(x, { kisiler: b.kisiler, roller })); return tum.length > 1 ? [{ tip: 'baslik', metin: b.kisiler.join(' · ') }, ...l] : l; });
        $('#pgdGovde').innerHTML = govdeHtml() || '<div class="mzi-bos">Sayfa Boş</div>';
    }
    function suzgecCiz() {
        const kap = $('#pgdSuzgec'); if (sz && sz.kapat) sz.kapat(); sz = null;
        if (S.sayfa) { kap.innerHTML = `<input type="search" class="form-control form-control-sm" id="pgdAra" placeholder="Sayfada Ara…" value="${esc(S.ara)}" style="max-width:320px" />${S.bolumler.some(kisiSuz) ? `<label class="pgd-kutu"><input type="checkbox" id="pgdYalniz"${S.yalniz ? ' checked' : ''} />Yalnız ${esc(S.grup ? 'Seçili Personel' : S.kisi)} Satırları</label>` : ''}`; return; }
        kap.innerHTML = '';
        const secenek = a => { const al = ALAN.find(z => z.k === a), m = new Map(); V.kisiler.filter(x => uyar(x, a)).forEach(x => al.v(x).forEach(v => m.set(v, (m.get(v) || 0) + 1))); return [...m.entries()].sort((p, r) => p[0].localeCompare(r[0], 'tr')).map(([v, n]) => ({ v, n })); };
        if (window.SuzgecCubuk) sz = window.SuzgecCubuk.kur({ kap, alanlar: ALAN, hizli: ALAN.map(a => a.k), gruplar: [], secenekler: secenek, F, araYer: 'Personel, Bölüm, Görev Ara…', degisti: () => listeCiz() });
    }
    function ciz() { sekmeCiz(); if (S.sayfa && secili()) { sayfaCiz(); suzgecCiz(); } else { S.sayfa = ''; S.grup = null; suzgecCiz(); listeCiz(); } }
    const kisiAc = ad => { const k = kisiBul(ad); if (!k || !k.dosya) return; S.grup = null; S.kisi = ad; S.sayfa = (k.dosya.sayfalar[0] || {}).ad || ''; S.ara = ''; ciz(); };
    function grupAc(alan, deger) {
        const l = V.kisiler.filter(k => k[alan] === deger && k.dosya).map(k => k.ad); if (!l.length) return; if (l.length === 1) { kisiAc(l[0]); return; }
        S.grup = { alan, deger, kisiler: l }; S.kisi = l[0]; S.sayfa = (kisiBul(l[0]).dosya.sayfalar[0] || {}).ad || ''; S.ara = ''; ciz();
    }

    async function yukle() {
        const d = await fetch('/PersonelGorevDosya/Veri', { headers: { 'X-Requested-With': 'XMLHttpRequest' } }).then(r => r.json()).catch(() => null);
        if (!d || !d.success) { mesaj(false, 'Veri alınamadı.'); return false; } V = d; return true;
    }

    // ---------------- olaylar ----------------
    $('#pgdSekmeler').addEventListener('click', e => { const b = e.target.closest('.mzi-sekme'); if (!b) return; S.sayfa = b.dataset.s; S.ara = ''; ciz(); });
    $('#pgdSuzgec').addEventListener('change', e => { if (e.target.id !== 'pgdYalniz') return; S.yalniz = e.target.checked; $('#pgdGovde').innerHTML = govdeHtml(); });
    $('#pgdKisi').addEventListener('change', e => { if (e.target.value) kisiAc(e.target.value); else { S.kisi = ''; S.sayfa = ''; ciz(); } });
    $('#pgdSuzgec').addEventListener('input', e => { if (e.target.id !== 'pgdAra') return; S.ara = e.target.value; if (S.sayfa && secili()) $('#pgdGovde').innerHTML = govdeHtml(); });
    $('#pgdGovde').addEventListener('click', e => {
        const t = e.target, tr = t.closest('tr[data-kisi]');
        const is = t.closest('.pgd-is'); if (tr && is) { if (is.disabled) return; if (is.classList.contains('pgd-satir-yukle')) yenileBaslat(tr.dataset.kisi); else if (is.classList.contains('pgd-detay')) detayAc(tr.dataset.kisi); else kisiAc(tr.dataset.kisi); return; }
        const gr = t.closest('.pgd-grup'); if (gr) { grupAc(gr.dataset.a, gr.dataset.v); return; }
        if (tr && tr.classList.contains('pgd-ac')) { kisiAc(tr.dataset.kisi); return; }
        const th = t.closest('thead th'); if (!th) return;
        // başlığa tıklayınca sıralama (toplam satırları altta kalır; kişiye süzülü tabloda No sütunu sıraya göre yeniden numaralanır, süzülmemiş tabloda dosyadaki numara korunur)
        const tb = th.closest('table').tBodies[0], i = th.cellIndex, sat = Array.from(tb.rows).filter(r => r.cells.length > 1); if (sat.length < 2) return;
        const yon = th.dataset.yon === 'a' ? 'z' : 'a'; th.parentNode.querySelectorAll('th').forEach(x => { delete x.dataset.yon; const o = x.querySelector('.ok'); if (o) o.remove(); });
        th.dataset.yon = yon; th.insertAdjacentHTML('beforeend', `<span class="ok">${yon === 'a' ? '▲' : '▼'}</span>`);
        const deg = r => (r.cells[i] ? r.cells[i].textContent.trim() : ''), say = s => parseFloat(s.replace(/\./g, '').replace(',', '.').replace('%', ''));
        sat.sort((a, b) => { const x = deg(a), z = deg(b), n = sayiMi(x) && sayiMi(z) ? say(x) - say(z) : x.localeCompare(z, 'tr'); return yon === 'a' ? n : -n; }).forEach(r => tb.appendChild(r));
        const tbl = th.closest('table'), sc = tbl.id === 'pgdListe' ? 0 : tbl.dataset.sira === undefined ? -1 : +tbl.dataset.sira;
        if (sc >= 0 && (sc !== i || tbl.id === 'pgdListe')) sat.forEach((r, n) => { r.cells[sc].textContent = n + 1; });
    });
    // Detay penceresi düğmeleri (10 Ara 2026)
    $('#pgdDetayIndir').addEventListener('click', () => { const a = $('#pgdDetay').dataset.kisi; if (a) location.href = '/PersonelGorevDosya/Indir?kisi=' + encodeURIComponent(a); });
    $('#pgdDetayAc').addEventListener('click', () => { const a = $('#pgdDetay').dataset.kisi; bootstrap.Modal.getOrCreateInstance($('#pgdDetay')).hide(); if (a) kisiAc(a); });
    $('#pgdDetayYenile').addEventListener('click', () => { const a = $('#pgdDetay').dataset.kisi; bootstrap.Modal.getOrCreateInstance($('#pgdDetay')).hide(); if (a) yenileBaslat(a); });
    $('#pgdDosya').addEventListener('change', async e => {
        const f = e.target.files[0]; e.target.value = ''; if (!f) return;
        if (!/\.xlsx$/i.test(f.name)) { mesaj(false, 'Yalnız .xlsx dosyası yüklenir.'); return; }
        const fd = new FormData(); fd.append('kisi', S.yukleKisi || ''); fd.append('dosya', f); mesaj(true, 'Yükleniyor…');
        const r = await fetch('/PersonelGorevDosya/Yukle', { method: 'POST', headers: { 'RequestVerificationToken': csrf }, body: fd }).then(z => z.json()).catch(() => ({ success: false, message: 'Dosya gönderilemedi.' }));
        mesaj(r.success, r.message); if (!r.success || !(await yukle())) return;
        const son = V.kisiler.filter(x => x.dosya).sort((a, b) => b.dosya.zaman.localeCompare(a.dosya.zaman))[0];
        if (S.yukleKisi && kisiBul(S.yukleKisi) && kisiBul(S.yukleKisi).dosya) kisiAc(S.yukleKisi); else if (son) kisiAc(son.ad); else ciz();
    });
    $('#pgdIndir').addEventListener('click', () => { const k = secili(); if (k) location.href = '/PersonelGorevDosya/Indir?kisi=' + encodeURIComponent(k.ad); });
    $('#pgdExcel').addEventListener('click', () => {
        if (!window.TabloExcel) { mesaj(false, 'Excel bileşeni yüklenemedi.'); return; }
        const k = secili();
        if (!S.sayfa || !k) { TabloExcel.indir('Personel_Gorev_Dosyasi', [{ tablo: '#pgdListe', ad: 'Personel Listesi', baslik: 'Personel Görev Dosyası', altBaslik: V.kullanici }]); return; }
        const sayfalar = []; let n = 0, baslik = '';
        S.bolumler.forEach(x => {
            if (x.tip === 'baslik') { baslik = x.metin; return; }
            n++; const ad = (S.sayfa + (S.bolumler.filter(z => z.tip !== 'baslik').length > 1 ? ' ' + n : '')).slice(0, 28), ust = `${gorunumAd()} · ${S.sayfa}` + (baslik ? ' · ' + baslik : '');
            if (x.tip === 'not') sayfalar.push({ ad, baslik: ust, basliklar: ['Not'], satirlar: x.satirlar.map(s => [s]) });
            else { const g = gorunum(x, ''), tp = g.satirlar.some(toplamMi); sayfalar.push({ ad, baslik: ust, basliklar: g.bas || (x.n <= 2 ? ['Alan', 'Değer'].slice(0, x.n) : x.satirlar[0].map((_, c) => 'Sütun ' + (c + 1))), satirlar: g.bas && !tp ? [...g.satirlar, altDizi(g, g.satirlar).h] : g.satirlar }); }
            baslik = '';
        });
        TabloExcel.indir('Personel_Gorev_Dosyasi_' + (S.grup ? S.grup.deger : k.ad).replace(/\s+/g, '_'), sayfalar);
    });

    yukle().then(ok => { if (!ok) return; const k = secili(); if (k && !S.sayfa) S.sayfa = (k.dosya.sayfalar[0] || {}).ad || ''; if (!k) { S.sayfa = ''; if (!V.yonetici && V.kisiler.length === 1 && V.kisiler[0].dosya) { S.kisi = V.kisiler[0].ad; S.sayfa = (V.kisiler[0].dosya.sayfalar[0] || {}).ad || ''; } } ciz(); });
})();
