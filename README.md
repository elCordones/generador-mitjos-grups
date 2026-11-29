# Generador de Mitjos Grups de Desdoblament (Primària)

Aplicació web **100% local** per a centres d'Educació Primària que genera automàticament els **mitjos grups de desdoblament (Grup A i Grup B)** cada trimestre, garantint la màxima privacitat de les dades de l'alumnat.

> Inspirat en [GeCo (Generador d'Equips Cooperatius)](https://jjdeharo.github.io/geco/) de Juan José de Haro, adaptat específicament a la dinàmica trimestral de desdoblaments a Primària.

## Privacitat total
Encara que l'obris des de GitHub Pages o des d'una carpeta local al teu ordinador, **tot el processament es fa exclusivament dins del teu navegador** (`localStorage`). Cap nom ni dada d'alumne s'envia mai a cap servidor.

## Funcionalitats principals
1. **Equilibri entre sexes** (`Nena` / `Nen` / `Altre`).
2. **Equilibri d'autonomia i suports**: 3 nivells (`Autònom/a`, `Ajuda puntual`, `Necessita suport`) i etiquetes pedagògiques opcionals (`Referent positiu`, `Poc autònom (no NESE)`, `Atenció / Impulsivitat`, `Vetlladora`, `Nouvingut/da`, `NESE`), amb opció d'agrupar l'alumnat amb vetlladora al mateix mig grup.
3. **Renovació trimestral i Matriu del curs**: Minimitza repeticions respecte al trimestre anterior (~50% de barreja òptima), evita repeticions acumulades al 3r trimestre i mostra una matriu N×N de coincidències del curs.
4. **Relacions (`No junts` i `Anar junts`)**: Separa incompatibilitats (amb detecció de cicles impossibles en 2 grups) i manté juntes les parelles amb afinitat.
5. **Edició ràpida i ajust manual**: Botons d'un sol clic per editar la llista, importació del trimestre anterior enganxant els 2 blocs (`A` i `B`), arrossegar o intercanviar alumnes amb **previsualització d'impacte en directe** i botó **↩ Desfés**.
6. **Connexió amb Google Sheets, Mode pissarra i Privacitat**:
   - Enganxa cel·les directament des de **Google Sheets** o Excel i exporta/copia amb 1 clic en format **TSV per a Google Sheets** (en 2 columnes paral·leles o taula completa).
   - **Mode pissarra / porta**: oculta nivells d'autonomia i etiquetes internes quan projectes o imprimeixes per a la porta de l'aula.
   - **Tema Clar / Fosc / Dispositiu** i disseny responsiu per a ordinador, tauleta i mòbil.

## Com utilitzar-la
- **En línia (via GitHub Pages, 100% client-side)**: Obre l'enllaç publicat del repositori des de qualsevol navegador.
- **En local sense internet**: Descarrega el repositori (`Code` → `Download ZIP`), descomprimeix-lo i obre `index.html` amb Chrome, Brave o Firefox.

## Desenvolupament i proves
```bash
node --test tests/solver.test.js
```

## Llicència
- **Autoria**: David Cordones (2026)
- **Codi font**: GNU Affero General Public License v3.0 (AGPL v3)
- **Continguts**: [Creative Commons Reconeixement-CompartirIgual 4.0 Internacional (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/)
