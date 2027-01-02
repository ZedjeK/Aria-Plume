// Aria Plume — un petit modèle de langue français, local : il lit la phrase mot par mot et note, pour chaque mot, les
// formes qu'on a pu vouloir écrire (voir candidats.js). Aucun réseau, aucun texte gardé.
//
// Un transformeur de quelques millions de poids sur 8 bits, entraîné par tools/modele-fr/ sur des phrases françaises où
// des fautes ont été glissées. Le produit de matrices, qui prend presque tout le temps, passe par quelques instructions
// WebAssembly assemblées ici même (128 bits à la fois) ; sans elles, le même calcul se fait en JavaScript, plus
// lentement. Script classique : chargé par importScripts dans le worker français. Il dépose self.Reseau.
(function () {
    // (Dans le contexte isolé de Node, lire un objet global à chaque tour de boucle coûte cher : on les garde ici.)
    const { abs, round, exp, log, sqrt, cos: cosinus, sin: sinus, ceil, imul } = Math;
    const [F32, I8, I16, I32] = [Float32Array, Int8Array, Int16Array, Int32Array];

    const SIGNATURE = 0x41495241;       // « ARIA »
    const PAGE = 65536;
    const ZONE_VECTEUR = 0;             // le vecteur du produit, sur 16 bits
    const ZONE_SORTIE = 8192;           // le résultat, sur 32 bits
    const ZONE_ATTENTION = 1 << 17;     // questions, clés, valeurs, parts et mélange de l'attention
    const MOTS_MAX = 128;               // mots par morceau, début et fin compris
    const MEILLEURES = 8;               // colonnes rendues par mot

    // Trois fonctions WebAssembly, avec les instructions à 128 bits (16 octets à la fois) :
    //   p(x, w, sortie, n, lignes)          sortie[l] = somme des x[i] · w[l][i], x sur 16 bits, w sur 8, n multiple de 16
    //   s(q, k, sortie, lignes, n, pas)     sortie[l] = somme des q[i] · k[l][i], réels, n multiple de 4
    //   m(parts, v, sortie, lignes, n, pas) sortie[i] += somme des parts[l] · v[l][i]
    function assembler() {
        const leb = (n) => {
            const out = [];
            do {
                const reste = n >>> 7;
                out.push((n & 127) | (reste ? 128 : 0));
                n = reste;
            } while (n);
            return out;
        };
        const signe = (n) => {
            const out = [];
            for (;;) {
                const octet = n & 127;
                n >>= 7;
                if ((n === 0 && !(octet & 64)) || (n === -1 && octet & 64)) {
                    return [...out, octet];
                }
                out.push(octet | 128);
            }
        };
        const lire = (i) => [0x20, i];
        const ecrire = (i) => [0x21, i];
        const garder = (i) => [0x22, i];
        const constante = (n) => [0x41, ...signe(n)];
        const simd = (code, ...reste) => [0xfd, ...leb(code), ...reste];
        const [PLUS, FIN, BOUCLE, REPRENDRE] = [[0x6a], [0x0b], [0x03, 0x40], [0x0d, 0]];
        const [CHARGER, CHARGER_8, RANGER, ZERO, REPETER, EXTRAIRE, EXTRAIRE_REEL, SOMME, PRODUIT, SOMME_REELS, PRODUIT_REELS] = [0, 1, 11, 12, 19, 27, 31, 174, 186, 228, 230];
        const charger = (i) => [...lire(i), ...simd(CHARGER, 2, 0)];
        const avancer = (i, pas) => [...lire(i), ...constante(pas), ...PLUS, ...ecrire(i)];
        const vide = simd(ZERO, ...new Array(16).fill(0));
        // Répète tant que le compteur, diminué de « pas », n'est pas nul.
        const repeter = (compteur, pas, corps) => [...BOUCLE, ...corps, ...lire(compteur), ...constante(-pas), ...PLUS, ...garder(compteur), ...REPRENDRE, ...FIN];

        const produit = () => {
            const [X, W, SORTIE, N, LIGNES, RESTE, P, A, B] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
            const huit = (decalage, cumul) => [...lire(cumul), ...lire(P), ...simd(CHARGER, 1, ...leb(2 * decalage)), ...lire(W), ...simd(CHARGER_8, 0, ...leb(decalage)), ...simd(PRODUIT), ...simd(SOMME), ...ecrire(cumul)];
            const total = [0, 1, 2, 3].flatMap((voie) => [...lire(A), ...simd(EXTRAIRE, voie), ...(voie ? PLUS : [])]);
            return repeter(LIGNES, 1, [
                ...lire(X), ...ecrire(P), ...lire(N), ...ecrire(RESTE), ...vide, ...garder(A), ...ecrire(B),
                ...repeter(RESTE, 16, [...huit(0, A), ...huit(8, B), ...avancer(P, 32), ...avancer(W, 16)]),
                ...lire(A), ...lire(B), ...simd(SOMME), ...ecrire(A), ...lire(SORTIE), ...total, 0x36, 2, 0, ...avancer(SORTIE, 4),
            ]);
        };
        const scores = () => {
            const [Q, CLE, SORTIE, LIGNES, N, PAS, RESTE, P, R, A] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
            const total = [0, 1, 2, 3].flatMap((voie) => [...lire(A), ...simd(EXTRAIRE_REEL, voie), ...(voie ? [0x92] : [])]);
            return repeter(LIGNES, 1, [
                ...lire(Q), ...ecrire(P), ...lire(CLE), ...ecrire(R), ...lire(N), ...ecrire(RESTE), ...vide, ...ecrire(A),
                ...repeter(RESTE, 4, [...lire(A), ...charger(P), ...charger(R), ...simd(PRODUIT_REELS), ...simd(SOMME_REELS), ...ecrire(A), ...avancer(P, 16), ...avancer(R, 16)]),
                ...lire(SORTIE), ...total, 0x38, 2, 0, ...avancer(SORTIE, 4), ...lire(CLE), ...lire(PAS), ...PLUS, ...ecrire(CLE),
            ]);
        };
        const melange = () => {
            const [PARTS, VALEUR, SORTIE, LIGNES, N, PAS, RESTE, P, R, A] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
            return repeter(LIGNES, 1, [
                ...lire(VALEUR), ...ecrire(P), ...lire(SORTIE), ...ecrire(R), ...lire(N), ...ecrire(RESTE), ...lire(PARTS), 0x2a, 2, 0, ...simd(REPETER), ...ecrire(A),
                ...repeter(RESTE, 4, [...lire(R), ...charger(R), ...lire(A), ...charger(P), ...simd(PRODUIT_REELS), ...simd(SOMME_REELS), ...simd(RANGER, 2, 0), ...avancer(P, 16), ...avancer(R, 16)]),
                ...avancer(PARTS, 4), ...lire(VALEUR), ...lire(PAS), ...PLUS, ...ecrire(VALEUR),
            ]);
        };
        const section = (numero, contenu) => [numero, ...leb(contenu.length), ...contenu];
        const nom = (texte) => [texte.length, ...[...texte].map((c) => c.charCodeAt(0))];
        const fonction = (locaux, corps) => {
            const code = [...locaux, ...corps, ...FIN];
            return [...leb(code.length), ...code];
        };
        const [ENTIER, LARGE] = [0x7f, 0x7b];
        return Uint8Array.from([
            0, 0x61, 0x73, 0x6d, 1, 0, 0, 0,
            ...section(1, [2, 0x60, 5, ...new Array(5).fill(ENTIER), 0, 0x60, 6, ...new Array(6).fill(ENTIER), 0]),
            ...section(2, [1, ...nom("m"), ...nom("m"), 2, 0, 1]),
            ...section(3, [3, 0, 1, 1]),
            ...section(7, [3, ...nom("p"), 0, 0, ...nom("s"), 0, 1, ...nom("m"), 0, 2]),
            ...section(10, [3, ...fonction([2, 2, ENTIER, 2, LARGE], produit()), ...fonction([2, 3, ENTIER, 1, LARGE], scores()), ...fonction([2, 3, ENTIER, 1, LARGE], melange())]),
        ]);
    }

    // Somme de contrôle des poids, 4 octets à la fois (la même dans exporter.py) : un fichier abîmé ne sert pas.
    function sommeDe(donnees) {
        const mots = new I32(donnees.slice().buffer);
        let somme = 0;
        for (let i = 0; i < mots.length; i++) {
            somme = (imul(somme, 31) + mots[i]) | 0;
        }
        return somme;
    }

    /** fichier : le contenu de data/modele-fr.bin (ArrayBuffer), écrit par tools/modele-fr/exporter.py. */
    function create(fichier, { simd = true } = {}) {
        const octets = new Uint8Array(fichier);
        const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
        if (octets.length < 16 || vue.getUint32(0, true) !== SIGNATURE) {
            throw new Error("Modèle de langue illisible.");
        }
        const taille = vue.getUint32(4, true);
        const tete = JSON.parse(new TextDecoder().decode(octets.subarray(8, 8 + taille)));
        const donnees = octets.subarray(8 + taille);
        if (donnees.length !== tete.octets || sommeDe(donnees) !== tete.somme) {
            throw new Error("Modèle de langue abîmé.");
        }
        const { e: DE, d: D, couches: COUCHES, h: TETES, f: DF } = tete.cfg;
        const DT = D / TETES;
        const LIGNE = D * 4;                // octets d'un mot dans les tables de l'attention
        const [Q, K, V, PARTS, MELANGE] = [0, 1, 2, 3, 4].map((i) => ZONE_ATTENTION + i * MOTS_MAX * LIGNE);
        const ZONE_POIDS = ZONE_ATTENTION + 4 * MOTS_MAX * LIGNE + PAGE;

        const memoire = new WebAssembly.Memory({ initial: ceil((ZONE_POIDS + donnees.length) / PAGE) });
        const tampon = memoire.buffer;
        new Uint8Array(tampon).set(donnees, ZONE_POIDS);
        const poids8 = new I8(tampon);
        const vecteur16 = new I16(tampon, ZONE_VECTEUR, (ZONE_SORTIE - ZONE_VECTEUR) / 2);
        const sortie32 = new I32(tampon, ZONE_SORTIE, (ZONE_ATTENTION - ZONE_SORTIE) / 4);

        const reels = new F32(tampon);

        // Les mêmes calculs, sans les instructions à 128 bits.
        let calculs = {
            p(x, w, sortie, n, lignes) {
                for (let l = 0; l < lignes; l++) {
                    const debut = w + l * n;
                    let somme = 0;
                    for (let i = 0; i < n; i++) {
                        somme += vecteur16[i] * poids8[debut + i];
                    }
                    sortie32[l] = somme;
                }
            },
            s(q, k, sortie, lignes, n, pas) {
                for (let l = 0; l < lignes; l++) {
                    const [a, b] = [q / 4, (k + l * pas) / 4];
                    let somme = 0;
                    for (let i = 0; i < n; i++) {
                        somme += reels[a + i] * reels[b + i];
                    }
                    reels[sortie / 4 + l] = somme;
                }
            },
            m(parts, v, sortie, lignes, n, pas) {
                for (let l = 0; l < lignes; l++) {
                    const part = reels[parts / 4 + l];
                    const debut = (v + l * pas) / 4;
                    for (let i = 0; i < n; i++) {
                        reels[sortie / 4 + i] += part * reels[debut + i];
                    }
                }
            },
        };
        if (simd) {
            try {
                calculs = new WebAssembly.Instance(new WebAssembly.Module(assembler()), { m: { m: memoire } }).exports;
            } catch {
                // Navigateur sans WebAssembly à 128 bits : les calculs simples.
            }
        }
        const { p: produit, s: scores, m: melanger } = calculs;

        const reel = (nom) => {
            const [forme, place] = tete.reels[nom];
            return new F32(tampon, ZONE_POIDS + place, forme.reduce((a, b) => a * b, 1));
        };
        const matrice = (nom) => {
            const [lignes, n, place, echelles] = tete.matrices[nom];
            return { lignes, n, pas: n + ((16 - (n % 16)) % 16), place: ZONE_POIDS + place, echelles: new F32(tampon, ZONE_POIDS + echelles, lignes) };
        };
        const vocabulaire = (nom) => {
            const [place, longueur] = tete[nom];
            const mots = new TextDecoder().decode(donnees.subarray(place, place + longueur)).split("\n");
            return new Map(mots.map((mot, i) => [mot, i]).filter(([mot]) => mot));
        };

        /** cible[ou + l] = ligne l de la matrice · x + biais[l], x lu dans `source` à partir de `de`. */
        function appliquer(m, source, de, cible, ou, biais) {
            const { n, pas, lignes, echelles } = m;
            let max = 1e-9;
            for (let i = 0; i < n; i++) {
                const a = abs(source[de + i]);
                if (a > max) {
                    max = a;
                }
            }
            const q = 4095 / max;
            for (let i = 0; i < n; i++) {
                vecteur16[i] = round(source[de + i] * q);
            }
            for (let i = n; i < pas; i++) {
                vecteur16[i] = 0;
            }
            produit(ZONE_VECTEUR, m.place, ZONE_SORTIE, pas, lignes);
            const r = 1 / q;
            for (let l = 0; l < lignes; l++) {
                cible[ou + l] = sortie32[l] * echelles[l] * r + (biais ? biais[l] : 0);
            }
        }

        const { MAX } = self.Traits;
        // Un mot est la somme de sa forme, de ses lemmes, de ses étiquettes et de ses suites de trois lettres.
        const TRAITS = [[matrice("formes"), 1, (n) => n], [matrice("lemmes"), MAX.lemmes, (n) => n], [matrice("etiq"), MAX.etiquettes, sqrt], [matrice("tri"), MAX.trigrammes, sqrt]];
        function vecteurDe(type) {
            if (type.vecteur) {
                return type.vecteur;
            }
            const v = new F32(DE);
            let place = 0;
            for (const [m, nombre, partage] of TRAITS) {
                const presents = type.traits.subarray(place, place + nombre).filter((t) => t > 0);
                for (const t of presents) {
                    const echelle = m.echelles[t] / partage(presents.length);
                    const debut = m.place + t * m.pas;
                    for (let i = 0; i < DE; i++) {
                        v[i] += poids8[debut + i] * echelle;
                    }
                }
                place += nombre;
            }
            type.vecteur = v;
            return v;
        }

        const entree = matrice("entree.weight");
        const biaisEntree = reel("entree.bias");
        const casses = reel("casse.weight");
        const normeFin = reel("n.g");
        const couches = Array.from({ length: COUCHES }, (_, i) => ({
            g1: reel(`blocs.${i}.n1.g`), g2: reel(`blocs.${i}.n2.g`), qkv: matrice(`blocs.${i}.qkv.weight`), o: matrice(`blocs.${i}.o.weight`),
            a: matrice(`blocs.${i}.a.weight`), biaisA: reel(`blocs.${i}.a.bias`), b: matrice(`blocs.${i}.b.weight`),
        }));

        // Place du mot dans la phrase : une rotation par paire de nombres.
        const frequences = F32.from({ length: DT / 2 }, (_, i) => 1000 ** ((-2 * i) / DT));
        const rotations = [];
        const rotation = (t) => (rotations[t] ??= { cos: frequences.map((f) => cosinus(t * f)), sin: frequences.map((f) => sinus(t * f)) });

        function norme(x, de, gains, cible) {
            let somme = 0;
            for (let i = 0; i < D; i++) {
                somme += x[de + i] * x[de + i];
            }
            const r = 1 / sqrt(somme / D + 1e-6);
            for (let i = 0; i < D; i++) {
                cible[i] = x[de + i] * gains[i] * r;
            }
        }

        const tmp = new F32(D);
        const triple = new F32(3 * D);
        const large = new F32(DF);
        const [q, k, v, parts, melange] = [[Q, MOTS_MAX * D], [K, MOTS_MAX * D], [V, MOTS_MAX * D], [PARTS, MOTS_MAX], [MELANGE, D]].map(([place, n]) => new F32(tampon, place, n));

        function attention(couche, x, T) {
            for (let t = 0; t < T; t++) {
                norme(x, t * D, couche.g1, tmp);
                appliquer(couche.qkv, tmp, 0, triple, 0, null);
                const { cos, sin } = rotation(t);
                for (let tete1 = 0; tete1 < D; tete1 += DT) {
                    for (let i = 0; i < DT / 2; i++) {
                        const j = tete1 + 2 * i;
                        const u = t * D + j;
                        q[u] = triple[j] * cos[i] - triple[j + 1] * sin[i];
                        q[u + 1] = triple[j] * sin[i] + triple[j + 1] * cos[i];
                        k[u] = triple[D + j] * cos[i] - triple[D + j + 1] * sin[i];
                        k[u + 1] = triple[D + j] * sin[i] + triple[D + j + 1] * cos[i];
                    }
                }
                for (let i = 0; i < D; i++) {
                    v[t * D + i] = triple[2 * D + i];
                }
            }
            const echelle = 1 / sqrt(DT);
            for (let t = 0; t < T; t++) {
                melange.fill(0);
                for (let tete1 = 0; tete1 < D; tete1 += DT) {
                    scores(Q + t * LIGNE + tete1 * 4, K + tete1 * 4, PARTS, T, DT, LIGNE);
                    let max = -1e30;
                    for (let r = 0; r < T; r++) {
                        if (parts[r] > max) {
                            max = parts[r];
                        }
                    }
                    let total = 0;
                    for (let r = 0; r < T; r++) {
                        parts[r] = exp((parts[r] - max) * echelle);
                        total += parts[r];
                    }
                    for (let r = 0; r < T; r++) {
                        parts[r] /= total;
                    }
                    melanger(PARTS, V + tete1 * 4, MELANGE + tete1 * 4, T, DT, LIGNE);
                }
                appliquer(couche.o, melange, 0, tmp, 0, null);
                for (let i = 0; i < D; i++) {
                    x[t * D + i] += tmp[i];
                }
            }
        }

        function lire(types, casse) {
            const T = types.length;
            const x = new F32(T * D);
            for (let t = 0; t < T; t++) {
                appliquer(entree, vecteurDe(types[t]), 0, x, t * D, biaisEntree);
                for (let i = 0; i < D; i++) {
                    x[t * D + i] += casses[casse[t] * D + i];
                }
            }
            for (const couche of couches) {
                attention(couche, x, T);
                for (let t = 0; t < T; t++) {
                    norme(x, t * D, couche.g2, tmp);
                    appliquer(couche.a, tmp, 0, large, 0, couche.biaisA);
                    for (let i = 0; i < DF; i++) {
                        if (large[i] < 0) {
                            large[i] = 0;
                        }
                    }
                    appliquer(couche.b, large, 0, tmp, 0, null);
                    for (let i = 0; i < D; i++) {
                        x[t * D + i] += tmp[i];
                    }
                }
            }
            for (let t = 0; t < T; t++) {
                norme(x, t * D, normeFin, tmp);
                x.set(tmp, t * D);
            }
            return x;
        }

        const [versUn, versDeux, versInsertion, versSorte] = ["q1.weight", "q2.weight", "qi.weight", "s.weight"].map(matrice);
        const biaisSorte = reel("s.bias");
        const poids = reel("poids");            // par sorte : coût de la faute, fréquence du premier mot, du second
        const biaisInsertion = reel("biais_ins");
        const [un, deux, insertion, parSorte] = [new F32(DE), new F32(DE), new F32(DE), new F32(versSorte.lignes)];
        const { SORTE, INSERTIONS } = self.Candidats;
        const { FORMES, FUSIONS } = self.Preparation;

        function scalaire(a, b) {
            let s = 0;
            for (let i = 0; i < DE; i += 4) {
                s += a[i] * b[i] + a[i + 1] * b[i + 1] + a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3];
            }
            return s;
        }

        /**
         * Pour chaque mot d'un morceau (Preparation.preparer) : { garder, meilleures }, en logarithme de probabilité.
         * garder : la note du mot écrit ; meilleures : [[colonne, note], …], de la plus probable à la moins probable.
         */
        function noter(morceau, preparation) {
            const x = lire([preparation.type("<debut>"), ...morceau.types, preparation.type("<fin>")], [0, ...morceau.casse, 0]);
            return morceau.types.map((type, t) => {
                const place = (t + 1) * D;
                appliquer(versUn, x, place, un, 0, null);
                appliquer(versDeux, x, place, deux, 0, null);
                appliquer(versInsertion, x, place, insertion, 0, null);
                appliquer(versSorte, x, place, parSorte, 0, biaisSorte);
                const { formes, fusions } = morceau.places[t];
                const notes = [];
                if (!type.inconnu || !formes.length) {
                    notes.push([0, scalaire(un, vecteurDe(type)) + parSorte[SORTE.garder] + poids[1] * type.freq]);
                }
                formes.forEach((c, i) => {
                    const w = 3 * c.sorte;
                    const second = c.p2 ? scalaire(deux, vecteurDe(c.p2)) + poids[w + 2] * c.p2.freq : 0;
                    notes.push([1 + i, scalaire(un, vecteurDe(c.p1)) + second + parSorte[c.sorte] + poids[w] * c.cout + poids[w + 1] * c.p1.freq]);
                });
                fusions.forEach((c, i) => {
                    const second = c.p2 ? scalaire(deux, vecteurDe(c.p2)) : 0;
                    notes.push([1 + FORMES + i, scalaire(un, vecteurDe(c.p1)) + second + parSorte[SORTE.fusion] + poids[3 * SORTE.fusion + 1] * c.p1.freq]);
                });
                INSERTIONS.forEach((mot, i) => {
                    notes.push([1 + FORMES + FUSIONS + i, scalaire(insertion, vecteurDe(preparation.type(mot))) + parSorte[SORTE.insertion] + biaisInsertion[i]]);
                });
                notes.push([1 + FORMES + FUSIONS + INSERTIONS.length, parSorte[SORTE.suppression]]);
                let max = -1e30;
                for (const [, note] of notes) {
                    max = note > max ? note : max;
                }
                let total = 0;
                for (const [, note] of notes) {
                    total += exp(note - max);
                }
                const z = max + log(total);
                for (const note of notes) {
                    note[1] -= z;
                }
                const garder = notes[0][0] === 0 ? notes[0][1] : -1e4;
                return { garder, meilleures: notes.sort((a, b) => b[1] - a[1]).slice(0, MEILLEURES) };
            });
        }

        return { noter, vocabulaires: { formes: vocabulaire("formes"), lemmes: vocabulaire("lemmes"), etiquettes: vocabulaire("etiquettes") } };
    }

    self.Reseau = { create, assembler };
})();
