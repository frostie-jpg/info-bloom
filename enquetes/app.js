(function () {
  "use strict";

  // Deux vues sur la même page : « # » = l'ensemble des balades, « #dossier » = une balade.
  const BALADES = (window.ENQUETES || { balades: [] }).balades.filter((b) => b.points.length);
  const TAGS = {
    panneau: { nom: "Panneaux", un: "panneau" },
    faune: { nom: "Oiseaux, faune", un: "oiseaux, faune" },
    pollution: { nom: "Pollution", un: "pollution" },
    chiens: { nom: "Chiens", un: "chiens" },
    autre: { nom: "Autre", un: "autre" },
  };
  const ORDRE_TAGS = Object.keys(TAGS);
  // La photo ronde de chaque balade (nom du fichier, sans extension). Sans choix : la première photo.
  const COUVERTURES = {
    "cyanoexplo1-seoul": "IMG_3674",
    "cyanoexplo2-seoul": "IMG_4227",
    "cyanoexplo3-busan": "IMG_4544",
    "cyanoexplo4-seoul": "IMG_4900",
    "cyanoexplo5-seoul": "IMG_5575",
  };
  // une perle du trajet = 20 mètres ; moins de perles, plus grosses, sur les petits écrans
  const PALIERS = [[1100, 80], [1400, 40]].map(([l, m]) => [matchMedia(`(max-width: ${l}px)`), m]);
  const perle = () => (PALIERS.find(([q]) => q.matches) || [0, 20])[1];

  const $ = (s) => document.querySelector(s);
  const el = (tag, attrs = {}, ...enfants) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const e of enfants.flat(Infinity)) if (e != null && e !== false) n.append(e);
    return n;
  };

  const km = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace(".", ",")} km` : `${m} m`);
  const duree = (min) => (min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}` : `${min} min`);
  const date = (iso) => (iso ? iso.split("-").reverse().join(".") : "");
  const heure = (h) => (h ? `${+h.slice(0, 2)} h ${h.slice(3, 5)}` : "");
  const lettres = (n) => ["zéro", "une", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf"][n] || String(n);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const plur = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;
  const tags = (p) => ORDRE_TAGS.filter((t) => p.tags.includes(t));
  const categories = (p) => (tags(p).length ? tags(p) : ["aucun"]);
  const cardinal = (deg) => ["N", "NE", "E", "SE", "S", "SO", "O", "NO"][Math.round(deg / 45) % 8];
  const medias = (b) => {
    const v = b.points.filter((p) => p.type === "video").length, n = b.points.length - v;
    return [n && plur(n, "photo"), v && plur(v, "vidéo")].filter(Boolean).join(" et ");
  };
  const couverture = (b) => (b.points.find((p) => p.id === COUVERTURES[b.dossier]) || b.points[0]).vignette;
  // couleurs d'une photo : une classe par tag, ou deux couleurs moitié-moitié
  const teinte = (p) => {
    const t = tags(p);
    return { classe: t.length > 1 ? "tag multi" : t.length ? `tag ${t[0]}` : "", style: t.length > 1 ? `--c1:var(--${t[0]});--c2:var(--${t[1]})` : null };
  };
  BALADES.forEach((b) => b.points.forEach((p) => { p.balade = b; }));

  // ------------------------------------------------------------ trajets en perles
  const METRE = 111320;
  function metres(b) {
    const k = Math.cos((b.points.find((p) => p.lat != null)?.lat || 0) * Math.PI / 180) * METRE;
    return b.points.filter((p) => p.lat != null && !p.douteux).map((p) => ({ p, x: p.lon * k, y: -p.lat * METRE }));
  }
  function etendue(b) {
    const l = metres(b), xs = l.map((q) => q.x), ys = l.map((q) => q.y);
    return l.length ? { l, x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) } : null;
  }
  function trace(b, largeurMax) {
    const e = etendue(b); if (!e) return "";
    const PERLE = perle(), m = 14;
    let reste = 0, d = "";
    const poser = (x, y) => { d += `M${(x - e.x).toFixed(1)} ${(y - e.y).toFixed(1)}h0`; };
    poser(e.l[0].x, e.l[0].y);
    for (let i = 1; i < e.l.length; i++) {
      const a = e.l[i - 1], c = e.l[i], long = Math.hypot(c.x - a.x, c.y - a.y);
      let s = PERLE - reste;
      for (; s <= long; s += PERLE) poser(a.x + (c.x - a.x) * s / long, a.y + (c.y - a.y) * s / long);
      reste = long - (s - PERLE);
    }
    const obs = e.l.filter((q) => tags(q.p).length).map((q) =>
      `<circle cx="${(q.x - e.x).toFixed(1)}" cy="${(q.y - e.y).toFixed(1)}" r="${PERLE}" style="fill:var(--${tags(q.p)[0]})"/>`).join("");
    const W = e.w + 2 * m, H = e.h + 2 * m;
    return `<svg viewBox="${-m} ${-m} ${W.toFixed(1)} ${H.toFixed(1)}"${largeurMax ? ` style="width:${(W / largeurMax * 100).toFixed(2)}%"` : ' class="secours"'} aria-hidden="true"><path d="${d}" stroke="#1d1d1b" stroke-width="${PERLE}" stroke-linecap="round" fill="none"/>${obs}</svg>`;
  }

  // ------------------------------------------------------------ vue d'ensemble
  function vueEnsemble() {
    const total = BALADES.reduce((n, b) => n + b.points.length, 0), dist = BALADES.reduce((n, b) => n + b.distance_m, 0);
    const large = Math.max(...BALADES.map((b) => (etendue(b)?.w || 0) + 28));
    const tab = el("div", { class: "tab balades" },
      el("div", { class: "entete capitale" }, "Balade"),
      el("div", { class: "entete capitale" }, `Une perle = ${perle()} mètres`),
      el("div", { class: "entete info capitale" }, "Lieu"),
      el("div", { class: "entete info duree capitale" }, "Parcours"),
      el("div", { class: "entete info fin capitale" }, "Médias"),
      BALADES.map((b) => {
        const t = el("a", { class: "trace", href: "#" + b.dossier, tabindex: "-1", "aria-hidden": "true" });
        t.innerHTML = trace(b, large);
        t.append(el("span", { class: "resume" }, `${b.ville}, ${date(b.date)}`, el("br"), `${km(b.distance_m)}, ${plur(b.points.length, "média")}`));
        const nom = el("a", { class: "nom capitale", href: "#" + b.dossier }, el("span", { class: "rond" }, el("img", { src: couverture(b), alt: "" })), el("span", { class: "libelle" }, b.titre));
        for (const n of [t, nom]) { n.addEventListener("pointerenter", () => nom.classList.add("survol")); n.addEventListener("pointerleave", () => nom.classList.remove("survol")); }
        return [nom, t,
          el("div", { class: "info capitale" }, el("span", {}, b.ville, el("br"), date(b.date))),
          el("div", { class: "info duree capitale" }, el("span", {}, duree(b.duree_min), el("br"), km(b.distance_m))),
          el("div", { class: "info fin capitale" }, String(b.points.length))];
      }));
    $("#page").replaceChildren(
      el("section", { class: "partie-page", "aria-label": "Balades" },
        el("p", { class: "constat" }, `${cap(lettres(BALADES.length))} balades, ${km(dist)}, ${total} photos et vidéos.`), tab),
      vueObservations());
  }

  function vueObservations() {
    const obs = BALADES.flatMap((b) => b.points.filter((p) => tags(p).length));
    if (!obs.length) return "";
    const villes = [...new Set(BALADES.map((b) => b.ville || "Sans lieu"))];
    const de = (t, v) => obs.filter((p) => tags(p).includes(t) && (p.balade.ville || "Sans lieu") === v);
    const presents = ORDRE_TAGS.filter((t) => obs.some((p) => tags(p).includes(t)));
    const n = (t) => obs.filter((p) => tags(p).includes(t)).length;
    const premier = [...presents].sort((a, b) => n(b) - n(a))[0];
    const poids = villes.map((v) => Math.max(1, Math.sqrt(Math.max(...presents.map((t) => de(t, v).length)) / 8)));
    const phrase = premier === "panneau" ? "montrent un panneau" : `concernent : ${TAGS[premier].un}`;
    return el("section", { class: "partie-page", "aria-label": "Observations" },
      el("p", { class: "constat" }, `${obs.length} observations. ${n(premier)} `, phrase, "."),
      el("div", { class: "tab observations", style: `grid-template-columns:minmax(172px,.42fr) ${poids.map((x) => `minmax(0,${x.toFixed(2)}fr)`).join(" ")}` },
        el("div", { class: "entete coin" }),
        villes.map((v, i) => el("div", { class: `entete lieu capitale${i === villes.length - 1 ? " fin" : ""}` }, v)),
        presents.map((t) => [
          el("div", { class: "groupe capitale" }, el("i", { class: `pastille ${t}` }), TAGS[t].nom),
          villes.map((v, i) => {
            const l = de(t, v);
            return el("div", { class: `photos${i === villes.length - 1 ? " fin" : ""}${l.length ? "" : " aucune"}` },
              el("span", { class: "mot capitale" }, `${v} ${l.length}`),
              l.map((p) => el("button", { class: "rond", type: "button", "aria-label": `${TAGS[t].un}, ${p.balade.titre}, photo ${p.n}`, onclick: () => ouvrir(p, l) },
                el("img", { src: p.vignette, alt: "", loading: "lazy" }))));
          }),
        ])));
  }

  // ------------------------------------------------------------ une balade
  const etat = { balade: null, filtres: new Set(), actif: null, visibles: [] };
  const survolPossible = matchMedia("(hover: hover)");
  let carte = null, couchePoints, coucheSelection, marqueurs = new Map();
  const visible = (p) => categories(p).some((c) => etat.filtres.has(c));

  function vueBalade(b) {
    etat.balade = b; etat.actif = null; etat.filtres = new Set([...ORDRE_TAGS, "aucun"]);
    const geo = b.points.filter((p) => p.lat != null), flous = geo.filter((p) => p.douteux).length, sans = b.points.length - geo.length;
    const notes = [
      flous && `${plur(flous, "photo")} en pointillés : position imprécise, hors du trajet.`,
      sans && `${plur(sans, "photo")} sans position.`,
    ].filter(Boolean).join(" ");
    const bouton = (signe, nom, pas) => el("button", { type: "button", "aria-label": nom, onclick: () => carte?.setZoom(carte.getZoom() + pas) }, signe);
    $("#page").replaceChildren(
      el("p", { class: "constat" }, `[${BALADES.indexOf(b) + 1}] ${b.titre}, ${b.ville}.`, el("br"), `${medias(b)} en ${km(b.distance_m)}.`),
      b.description ? el("p", { class: "constat" }, b.description) : "",
      el("div", { class: "paire" },
        el("div", { class: "cote" },
          el("div", { class: "cellule" }, el("div", { id: "carte", "aria-label": "Carte de la balade" })),
          window.L ? el("div", { class: "zoom" }, bouton("+", "Agrandir la carte", 1), bouton("–", "Réduire la carte", -1)) : null,
          el("div", { class: "legende" }, `${date(b.date)}, de ${heure(b.debut)} à ${heure(b.fin)}`,
            el("small", {}, notes, notes ? " " : "", "Fond de carte © ", el("a", { href: "https://www.openstreetmap.org/copyright", target: "_blank", rel: "noopener" }, "contributeurs OpenStreetMap")))),
        el("div", { class: "cote" },
          el("button", { class: "cellule photo", id: "photo", type: "button", onclick: () => ouvrir(etat.actif, etat.visibles) }, el("img", { alt: "" })),
          el("div", { class: "legende", id: "legende", "aria-live": "polite" }))),
      el("div", { class: "filtres", id: "filtres", role: "group", "aria-label": "Afficher" }),
      el("ol", { class: "fil", id: "fil" }),
      suite(b));
    dessinerCarte(b); dessinerFiltres(b); dessinerPoints(b); dessinerFil(b);
    activer(b.points.find((p) => p.id === COUVERTURES[b.dossier]) || b.points[0]);
  }

  function dessinerCarte(b) {
    if (carte) { carte.remove(); carte = null; }
    if (!window.L) { $("#carte").innerHTML = trace(b); return; } // sans connexion : le trajet seul
    carte = L.map("carte", { zoomControl: false, attributionControl: false, scrollWheelZoom: false, zoomSnap: .25 });
    // La molette zoome seulement après un clic sur la carte, pour ne pas bloquer le défilement de la page
    carte.on("click", () => carte.scrollWheelZoom.enable());
    carte.getContainer().addEventListener("mouseleave", () => carte?.scrollWheelZoom.disable());
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(carte);

    const geo = b.points.filter((p) => p.lat != null && !p.douteux), ll = geo.map((p) => [p.lat, p.lon]);
    if (ll.length) {
      // cadrage dans le rond : la photo la plus éloignée du centre reste à l'intérieur
      const px = ll.map((q) => L.CRS.EPSG3857.latLngToPoint(L.latLng(q), 0)), bornes = L.bounds(px), c = bornes.getCenter();
      const r = Math.max(...px.map((q) => q.distanceTo(c)), 1e-6), rayon = carte.getContainer().clientWidth * .42;
      carte.setView(L.CRS.EPSG3857.pointToLatLng(c, 0), Math.min(17.5, Math.floor(Math.log2(rayon / r) * 4) / 4), { animate: false });
    } else carte.setView([36.5, 127.8], 7);
    if (ll.length > 1) {
      L.polyline(ll, { color: "#1d1d1b", weight: 5, dashArray: "0.01 5.6", lineCap: "round", interactive: false }).addTo(carte);
      const borne = (t, q, dy) => L.marker(q, { icon: L.divIcon({ className: "", html: `<div class="borne">${t}</div>`, iconSize: [22, 22], iconAnchor: [11, dy] }), interactive: false, keyboard: false, zIndexOffset: 900 }).addTo(carte);
      borne("D", ll[0], 31); borne("A", ll[ll.length - 1], -9);
    }
    couchePoints = L.layerGroup().addTo(carte);
    coucheSelection = L.layerGroup().addTo(carte);
  }

  function dessinerPoints(b) {
    if (!carte) return;
    couchePoints.clearLayers(); coucheSelection.clearLayers(); marqueurs.clear();
    for (const p of b.points) {
      if (p.lat == null || !visible(p)) continue;
      const t = teinte(p), taille = t.classe && !p.douteux ? 19 : 13;
      const m = L.marker([p.lat, p.lon], {
        icon: L.divIcon({ className: "", html: `<div class="pt ${p.douteux ? "douteux" : t.classe}" style="${t.style || ""}" data-n="${p.n}"></div>`, iconSize: [taille, taille] }),
        zIndexOffset: t.classe ? 500 : 0, alt: `Photo ${p.n}, ${heure(p.heure)}`,
      }).addTo(couchePoints);
      m.on("mouseover", () => activer(p));
      m.on("click", () => { if (survolPossible.matches) ouvrir(p, etat.visibles); else activer(p); });
      m.getElement()?.addEventListener("focus", () => activer(p));
      marqueurs.set(p.n, m);
    }
  }

  let attente = 0;
  function activer(p) {
    if (!p || !etat.balade || etat.actif === p) return;
    etat.actif = p;
    document.querySelectorAll(".pt.actif, .fil .actif").forEach((n) => n.classList.remove("actif"));
    document.querySelectorAll(`.pt[data-n="${p.n}"], .fil [data-n="${p.n}"]`).forEach((n) => n.classList.add("actif"));
    const photo = $("#photo"), img = photo.querySelector("img");
    photo.classList.toggle("lecture", !!p.video);
    photo.setAttribute("aria-label", `Voir la photo ${p.n} en entier`);
    img.src = p.vignette;
    // la version nette ne se charge que si l'on reste sur la photo
    clearTimeout(attente);
    attente = setTimeout(() => { const g = new Image(); g.onload = () => { if (etat.actif === p) img.src = p.image; }; g.src = p.image; }, 220);
    $("#legende").replaceChildren(
      ...tags(p).map((t) => el("i", { class: `pastille ${t}` })), `[${p.n}] ${heure(p.heure)}`, tags(p).length ? `, ${tags(p).map((t) => TAGS[t].un).join(", ")}` : "",
      el("small", {}, p.lat == null ? "Sans position" : p.douteux ? "Position imprécise" : p.direction != null ? `Vue vers ${cardinal(p.direction)}` : ""));
    if (!carte) return;
    coucheSelection.clearLayers();
    if (p.lat == null) return;
    if (p.precision > 20) L.circle([p.lat, p.lon], { radius: p.precision, color: "#000", weight: 1, dashArray: "0.01 4", fillOpacity: .04, interactive: false }).addTo(coucheSelection);
    if (p.direction != null && !p.douteux) {
      // cône de la prise de vue
      const r = .0004, pt = (deg) => { const a = deg * Math.PI / 180; return [p.lat + r * Math.cos(a), p.lon + r * Math.sin(a) / Math.cos(p.lat * Math.PI / 180)]; };
      L.polygon([[p.lat, p.lon], ...[-22, -11, 0, 11, 22].map((o) => pt(p.direction + o))], { stroke: false, fillColor: "#000", fillOpacity: .25, interactive: false }).addTo(coucheSelection);
    }
  }

  function dessinerFiltres(b) {
    $("#filtres").replaceChildren(...[...ORDRE_TAGS, "aucun"].map((c) => {
      const n = b.points.filter((p) => categories(p).includes(c)).length;
      return n ? el("button", {
        class: "filtre", type: "button", "data-c": c, "aria-pressed": String(etat.filtres.has(c)),
        onclick: () => {
          etat.filtres.has(c) ? etat.filtres.delete(c) : etat.filtres.add(c);
          const garde = etat.actif; etat.actif = null;
          dessinerFiltres(b); dessinerPoints(b); dessinerFil(b); activer(garde);
          $(`#filtres [data-c="${c}"]`).focus({ preventScroll: true });
        },
      }, el("i", { class: `pastille ${c}` }), `${c === "aucun" ? "Sans tag" : TAGS[c].nom} ${n}`) : "";
    }));
  }

  function dessinerFil(b) {
    etat.visibles = b.points.filter(visible);
    let quart = null;
    $("#fil").replaceChildren(...etat.visibles.flatMap((p) => {
      const t = teinte(p), l = [], q = p.heure ? Math.floor((+p.heure.slice(0, 2) * 60 + +p.heure.slice(3, 5)) / 15) : -1;
      if (q !== quart) { quart = q; l.push(el("li", { class: "heure" }, q < 0 ? "Sans heure" : `${Math.floor(q / 4)} h ${String(q % 4 * 15).padStart(2, "0")}`)); }
      l.push(el("li", {}, el("button", {
        class: `${t.classe}${p.video ? " lecture" : ""}`, style: t.style, "data-n": p.n, type: "button",
        "aria-label": `${p.type === "video" ? "Vidéo" : "Photo"} ${p.n}, ${heure(p.heure)}`,
        onclick: () => ouvrir(p, etat.visibles), onpointerenter: () => activer(p), onfocus: () => activer(p),
      }, el("img", { src: p.vignette, alt: "", loading: "lazy" }))));
      return l;
    }));
    if (!etat.visibles.length) $("#fil").append(el("li", { class: "vide", style: "width:100%;aspect-ratio:auto" }, "Aucune photo avec ces filtres."));
  }

  // pas entre deux cellules : ceux du logo de l'accueil
  const PAS = [[161.7, 4.9], [90.5, 126.7], [166.2, 132.7], [161.3, -125.9], [99.1, -194], [220.2, 11.8], [206.3, 73.7], [172.8, -122.4]];
  function suite(b) {
    let x = 0, y = 0;
    const pts = BALADES.map((_, i) => { if (i) { x += PAS[(i - 1) % PAS.length][0]; y += PAS[(i - 1) % PAS.length][1]; } return [x, y]; });
    const ys = pts.map((q) => q[1]), haut = Math.min(...ys), k = Math.min(.32, (innerWidth - 60) / (x + 235));
    return el("nav", { class: "suite", "aria-label": "Balades", style: `--d:${235 * k}px;width:${(x + 235) * k}px;height:${(Math.max(...ys) - haut + 235) * k}px` },
      BALADES.map((c, i) => el("a", { href: "#" + c.dossier, "aria-label": c.titre, "aria-current": c === b ? "true" : null, style: `left:${(pts[i][0] + 117.5) * k}px;top:${(pts[i][1] - haut + 117.5) * k}px` },
        String(i + 1), el("img", { src: couverture(c), alt: "" }), el("span", { class: "nom" }, `${c.titre}, ${c.ville}`))));
  }

  // ------------------------------------------------------------ une photo en entier
  const vis = $("#visionneuse");
  let liste = [], vue = null, dernierFocus = null;

  function ouvrir(p, l) {
    if (!p) return;
    liste = l && l.includes(p) ? l : [p];
    dernierFocus = document.activeElement;
    vis.hidden = false; document.body.style.overflow = "hidden";
    afficher(p); $("#vis-fermer").focus();
  }
  function afficher(p) {
    vue = p;
    if (etat.balade === p.balade) activer(p);
    $("#vis-media").replaceChildren(p.video
      ? el("video", { src: p.video, poster: p.image, controls: true, autoplay: true, playsinline: true })
      : el("img", { src: p.image, alt: `Photo ${p.n}` }));
    const t = tags(p), autres = p.tags.filter((x) => !TAGS[x]);
    const lignes = [
      ["Balade", el("a", { href: "#" + p.balade.dossier, onclick: () => fermer() }, p.balade.titre)],
      [p.video ? "Vidéo" : p.type === "video" ? "Image de vidéo" : "Photo", `${p.n} / ${p.balade.points.length}`],
      ["Heure", heure(p.heure) || "–"],
      t.length || autres.length ? ["Sujet", [...t.map((x) => el("span", {}, el("i", { class: `pastille ${x}` }), TAGS[x].un)), ...autres.map((x) => el("span", {}, x))]] : null,
      ["Position", p.lat != null ? el("a", { href: `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=19/${p.lat}/${p.lon}`, target: "_blank", rel: "noopener" }, `${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}`) : "–"],
      p.precision != null ? ["Précision", `± ${Math.round(p.precision)} m${p.douteux ? ", hors trajet" : ""}`] : null,
      p.direction != null ? ["Vue vers", `${cardinal(p.direction)}, ${Math.round(p.direction)}°`] : null,
      p.alt != null ? ["Altitude", `${Math.round(p.alt)} m`] : null,
      p.duree ? ["Durée", `${Math.round(p.duree)} s`] : null,
      ["Fichier", p.fichier],
    ].filter(Boolean);
    $("#vis-infos").replaceChildren(el("dl", { class: "tab" }, lignes.map(([k, v]) => [el("dt", { class: "capitale" }, k), el("dd", { class: "fin" }, v)])));
    $("#vis-prec").hidden = $("#vis-suiv").hidden = liste.length < 2;
  }
  function fermer() {
    vis.hidden = true; document.body.style.overflow = "";
    $("#vis-media").replaceChildren();
    dernierFocus?.focus?.({ preventScroll: true });
  }
  const decaler = (d) => afficher(liste[(liste.indexOf(vue) + d + liste.length) % liste.length]);
  $("#vis-fermer").addEventListener("click", fermer);
  $("#vis-prec").addEventListener("click", () => decaler(-1));
  $("#vis-suiv").addEventListener("click", () => decaler(1));
  $("#vis-media").addEventListener("click", (e) => { if (e.target.id === "vis-media") fermer(); });
  document.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!vis.hidden) {
      if (e.key === "Escape") fermer();
      else if (e.key === "ArrowLeft") decaler(-1);
      else if (e.key === "ArrowRight") decaler(1);
      else if (e.key === "Tab") { // le clavier reste dans la photo ouverte
        const f = [...vis.querySelectorAll("a, button:not([hidden]), video")], i = f.indexOf(document.activeElement);
        e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      }
    } else if (e.key === "Escape" && etat.balade) location.hash = "";
  });

  // ------------------------------------------------------------ navigation
  let retour = 0, depuisEnsemble = false;
  function route() {
    if (!vis.hidden) fermer();
    const b = BALADES.find((x) => x.dossier === decodeURIComponent(location.hash.slice(1)));
    if (b) {
      if (depuisEnsemble) retour = scrollY;
      depuisEnsemble = false;
      vueBalade(b); scrollTo(0, 0);
      document.title = `${b.titre} — Enquête de terrain`;
    } else if (BALADES.length) {
      const avant = etat.balade;
      if (carte) { carte.remove(); carte = null; }
      clearTimeout(attente); etat.balade = null; etat.actif = null;
      vueEnsemble(); depuisEnsemble = true;
      if (avant) scrollTo(0, retour);
      document.title = "Enquête de terrain";
    } else $("#page").append(el("p", { class: "constat" }, "Aucune balade pour l’instant."));
  }
  addEventListener("hashchange", route);
  $(".site-partie").addEventListener("click", (e) => { e.preventDefault(); retour = 0; if (etat.balade) location.hash = ""; else scrollTo(0, 0); });
  PALIERS.forEach(([q]) => q.addEventListener("change", () => { if (!etat.balade) { retour = scrollY; vueEnsemble(); scrollTo(0, retour); } }));
  let largeur = innerWidth;
  addEventListener("resize", () => { if (innerWidth === largeur || !etat.balade) return; largeur = innerWidth; carte?.invalidateSize(); });
  route();
})();
