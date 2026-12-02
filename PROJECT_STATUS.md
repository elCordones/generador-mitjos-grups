# Generador de Mitjos Grups (Desdoblaments Primària) - Estat i Documentació

## 1. Descripció i Especificacions del Projecte
- **Objectiu principal**: Aplicació web 100% local (sense enviament de dades a cap servidor) per generar mitjos grups de desdoblament (Grup A / Grup B) cada trimestre a centres d'Educació Primària, optimitzant l'equilibri pedagògic i minimitzant la repetició de companys respecte a trimestres anteriors.
- **Públic destinatari / Usuaris**: Mestres tutors, equips docents i equips directius de centres d'Educació Primària.
- **Stack tecnològic**: HTML5 semàntic (amb `<dialog>`, `<details>`, `<search>`), CSS3 modern (`@layer`, CSS Grid, `@container`, `:has()`, `light-dark()`, `@media print`), JavaScript Vanilla (compatible amb `file://` i servidor local), persistència local amb `localStorage` i exportació/importació JSON, CSV i TSV (Google Sheets).
- **Criteris pedagògics i algorítmics**:
  1. **Relacions (`Incompatibilitats` i `Afinitats`)**: Prioritat màxima per separar parelles incompatibles (`≠ No junts`, amb detector de cicles senars impossibles en 2 grups) i respectar parelles que convé que vagin juntes (`🤝 Anar junts`, ex. nouvingut amb referent).
  2. **Equilibri de gènere/sexe**: Distribució equitativa de nenes, nens i altre entre Grup A i Grup B.
  3. **Equilibri d'autonomia i suports**: Classificació en 4 nivells d'autonomia (`✦ Referent positiu`, `★ Autònom/a`, `◐ Ajuda puntual`, `✚ Poc autònom / Suport`) i 3 etiquetes independents (`NESE`, `Vetllador/a`, `Nouvingut/da`), amb opció d'agrupar l'alumnat amb `Vetllador/a` al mateix mig grup.
  4. **No repetició amb trimestres anteriors i Matriu del curs**: Matriu de coincidències ponderada (~50% renovació òptima respecte al trimestre anterior + historial complet per al 3r trimestre) i visualitzador en matriu N×N del curs.
  5. **Ajust manual intel·ligent**: Edició ràpida en 1 clic a la taula, fixació (`A`/`B`), arrossegar i deixar anar, botó `Canvia` amb previsualització d'impacte en directe i `↩ Desfés`.
  6. **Privacitat, multiidioma i connexió Google Sheets**: Selector d'idioma (`Català / Castellano / Euskara / Galego / English`, amb detecció automàtica de l'idioma del navegador i reserva en català), selector de tema (`Dispositiu / Clar / Fosc`), `Mode pissarra / porta` (oculta etiquetes internes en pantalla, impressió i exportació) i exportació/còpia TSV directa per a Google Sheets (2 columnes A | B o taula completa).
- **Arquitectura i fitxers clau**:
  - `index.html`: Estructura principal accessible, selector d'idioma i tema, pestanyes mòbils, diàlegs natius i peu de pàgina minimalista (David Cordones, 2026).
  - `favicon.svg`: Icona SVG representativa dels dos mitjos grups equilibrats.
  - `styles.css`: Sistema de disseny clar/fosc/dispositiu d'alt contrast, responsive (320px–1440px+) i impressió/PDF.
  - `i18n.js`: Sistema de traducció 100% local (compatible amb `file://` i Node.js) amb diccionaris complets en 5 idiomes (`ca`, `es`, `eu`, `gl`, `en`), detecció de l'idioma del navegador, terminologia educativa adaptada a cada territori i classes d'exemple localitzades.
  - `app.js`: Motor d'optimització (Simulated Annealing multi-arrencada + 2-opt), gestió multiclasse, historial, matriu, importació/exportació multiidioma Google Sheets TSV/CSV i renderitzat reactiu.
  - `tests/solver.test.js`: 13 proves unitàries amb `node:test` (algorisme, cicles, historial, matriu, detecció d'idioma, paritat de diccionaris i importació/exportació multiidioma).
  - `.gitignore`: Exclusió de fitxers temporals i del sistema.
  - `README.md`: Guia ràpida d'ús per al professorat.
  - `PROJECT_STATUS.md`: Documentació viva de seguiment i continuïtat.

## 2. Estat Actual i Punt de Control (Darrera sessió: 2026-12-02)
- **Estat general**: Funcional, multiidioma (5 idiomes), responsiu i verificat.
- **Publicació**:
  - Repositori: `https://github.com/elCordones/generador-mitjos-grups` (branca `main`)
  - Web pública (100% client-side): `https://elcordones.github.io/generador-mitjos-grups/`
- **Funcionalitats completades**:
  - [x] Motor d'optimització amb incompatibilitats, afinitats (`Anar junts`), sexe, autonomia, etiquetes (`Vetlladora`/`Nouvingut`/`NESE`) i historial multi-trimestre.
  - [x] Edició ràpida en 1 clic (`seg-group`) amb possibilitat de desmarcar la icona d'autonomia activa (`Sense definir`), importació del trimestre anterior en 2 blocs (`A` i `B`), enganxat multiidioma des de Google Sheets/Excel/Esfer@/Séneca/Inika/Xade i matriu visual de coincidències del curs.
  - [x] Suport multiidioma complet en **Català, Castellà, Euskera, Gallec i Anglès** (`i18n.js`), amb detecció automàtica de l'idioma del navegador (fallback català), persistència a `localStorage` (`mitjos_grups_lang_v1`), terminologia educativa adaptada i classe d'exemple localitzada.
  - [x] Previsualització d'impacte en directe en intercanviar alumnes + `↩ Desfés` (fins a 20 passos).
  - [x] `Mode pissarra / porta` per ocultar dades sensibles en projectar o imprimir.
  - [x] Exportació / còpia directa en format TSV per a Google Sheets (2 columnes paral·leles o taula completa), CSV, text i JSON.
  - [x] Selector de tema `Dispositiu / Clar / Fosc`, pestanyes mòbils (`<= 1180px`) i vista targeta en pantalles estretes (`<= 720px`).
  - [x] Diàleg d'ajuda ampliat amb guia breu de totes les funcionalitats en els 5 idiomes.
  - [x] Validació amb 13 proves unitàries a `tests/solver.test.js` i verificació via `file://` a Chrome headless (5 idiomes, 320px, 768px, 1024px, 1440px: 0 desbordaments, 0 excepcions).
- **Punt exacte on ens hem quedat**:
  - Sessió tancada (`2026-12-02`) amb el suport multiidioma complet (`ca`, `es`, `eu`, `gl`, `en`) implementat, verificat (13/13 tests unitaris + Chrome headless via `file://`) i publicat a GitHub i GitHub Pages (commit funcional `36b3a9d`).
- **Canvis recents d'aquesta sessió (2026-12-02)**:
  - Creat `i18n.js` amb diccionaris complets sincronitzats per a Català, Castellà, Euskera, Gallec i Anglès, detecció automàtica de `navigator.languages` (fallback `ca`), terminologia pedagògica adaptada per territori i 5 classes d'exemple de 24 alumnes (`DEMO_DATA`).
  - Afegit selector directe `#lang-select` a `index.html` i estils a `styles.css`, amb atributs declaratius `data-i18n*` i preservació del peu de llicenciament (`© David Cordones · 2026`, `AGPL v3`, `CC BY-SA 4.0`).
  - Integrat canvi d'idioma reactiu en calent a `app.js`, sincronització intel·ligent dels noms per defecte dels grups (`Mig Grup A / B`, etc.) sense trepitjar noms personalitzats, parser `parsePastedLine` multiidioma i exportació TSV/CSV/dates/ordenació localitzades.
  - Ampliat `tests/solver.test.js` de 9 a 13 proves unitàries i actualitzat `README.md`.
- **Decisions tècniques i incidències conegudes**:
  - Compatible amb obertura directa via `file://` (patró IIFE/UMD a `i18n.js` i `app.js`, sense `fetch` ni dependències externes ni CORS de mòduls ES) i via GitHub Pages (100% client-side en local al navegador).
  - Al parser multiidioma `parsePastedLine`, la comprovació d'autonomia `puntual` (ex. *Uneko laguntza*, *Ajuda puntual*) s'avalua abans que `suport` per evitar col·lisions amb termes generals de suport (*laguntza*, *apoyo*).
  - En equips Windows on l'extensió `.html` apunti a un Edge eliminat, obrir `index.html` amb Chrome, Brave o Firefox.

## 3. Full de Ruta d'Implementació (Roadmap / Propers Passos)
- **Millores futures i backlog**:
  - [ ] Suport opcional per a 3 subgrups (terços de classe) en tallers específics.
