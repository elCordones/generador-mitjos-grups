<div align="center">
  <img src="favicon.svg" alt="Logo Generador de Mitjos Grups" width="96" height="96">

  <h1>Generador de Mitjos Grups · Desdoblaments Primària</h1>

  <p>
    <strong>Aplicació web multilingüe i 100 % local per generar mitjos grups de desdoblament (Grup A i Grup B) equilibrats cada trimestre a Educació Primària.</strong>
  </p>

  <p>
    <a href="https://elcordones.github.io/generador-mitjos-grups/"><img src="https://img.shields.io/badge/Demo-GitHub%20Pages-2563eb?style=flat-square&logo=githubpages&logoColor=white" alt="Demo GitHub Pages"></a>
    <img src="https://img.shields.io/badge/Idiomes-CA%20%C2%B7%20ES%20%C2%B7%20EU%20%C2%B7%20GL%20%C2%B7%20EN-0ea5e9?style=flat-square" alt="5 idiomes">
    <img src="https://img.shields.io/badge/Privacitat-100%25%20Local-10b981?style=flat-square" alt="Privacitat 100% Local">
    <a href="LICENSE"><img src="https://img.shields.io/badge/Codi-AGPL%20v3-f97316?style=flat-square&logo=gnu&logoColor=white" alt="Llicència codi AGPL v3"></a>
    <a href="https://creativecommons.org/licenses/by-sa/4.0/"><img src="https://img.shields.io/badge/Continguts-CC%20BY--SA%204.0-64748b?style=flat-square&logo=creativecommons&logoColor=white" alt="CC BY-SA 4.0"></a>
  </p>

  <p>
    <a href="https://elcordones.github.io/generador-mitjos-grups/"><strong>🌐 Obrir l'Aplicació en directe</strong></a>
    &nbsp;·&nbsp;
    <a href="#-guia-ràpida-dús"><strong>🚀 Guia d'ús</strong></a>
    &nbsp;·&nbsp;
    <a href="https://github.com/elCordones/generador-mitjos-grups/issues"><strong>🐛 Informar d'un error o millora</strong></a>
  </p>
</div>

---

## 📸 Vista prèvia de l'aplicació

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/home-dark.png">
    <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/home-light.png">
    <img src="docs/screenshots/home-light.png" alt="Pantalla principal del Generador de Mitjos Grups amb Grup A i Grup B equilibrats" width="100%">
  </picture>
</p>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/matrix-history-light.png" alt="Matriu trimestral de coincidències N×N del curs" width="100%">
      <br>
      <sub><b>Renovació trimestral i Matriu N×N de coincidències del curs</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/board-mode-light.png" alt="Mode pissarra i porta amb ocultació de dades sensibles" width="100%">
      <br>
      <sub><b>Mode pissarra / porta (oculta etiquetes internes en projectar o imprimir)</b></sub>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="docs/screenshots/sheets-export-light.png" alt="Exportació en 1 clic a Google Sheets, CSV, text i JSON" width="85%">
      <br>
      <sub><b>Integració directa amb Google Sheets (copiar/enganxar TSV en 2 columnes o taula completa)</b></sub>
    </td>
  </tr>
</table>

---

## 🎯 Què és i a qui s'adreça?

**Generador de Mitjos Grups** és una eina docent oberta dissenyada específicament per als desdoblaments trimestrals (Grup A i Grup B) a **Educació Primària**. Inspirat en [GeCo (Generador d'Equips Cooperatius)](https://jjdeharo.github.io/geco/) de Juan José de Haro, calcula combinacions òptimes que equilibren sexe, nivells d'autonomia, suports educatius, relacions interpersonals i rotació al llarg dels tres trimestres.

* **Destinataris:** Mestres tutors/es, equips de cicle, coordinació pedagògica i caps d'estudis d'Educació Primària.
* **Privacitat total (RGPD):** Tant si s'obre des de GitHub Pages com en local (`file://`), **tot el càlcul i l'emmagatzematge tenen lloc exclusivament al navegador del dispositiu** (`localStorage`). Cap nom ni dada d'alumne surt mai a cap servidor.

---

## 🌍 Idiomes integrats

| Idioma | Codi | Detecció automàtica | Classe d'exemple localitzada |
| :--- | :---: | :---: | :---: |
| **Català** *(per defecte)* | `ca` | Sí (inclou `va` / `val`) | Sí |
| **Castellà** | `es` | Sí | Sí |
| **Euskera** | `eu` | Sí | Sí |
| **Gallec** | `gl` | Sí | Sí |
| **Anglès** | `en` | Sí | Sí |

---

## ✨ Funcionalitats principals

* **Equilibri integral de l'aula:** Repartiment ponderat per sexe (`Nena` / `Nen` / `Altre`), **4 nivells d'autonomia** (`✦ Referent positiu`, `★ Autònom/a`, `◐ Ajuda puntual`, `✚ Poc autònom / Suport`) i **etiquetes independents** (`NESE`, `Vetllador/a`, `Nouvingut/da`), amb opció d'agrupar l'alumnat amb vetllador/a al mateix mig grup.
* **Renovació trimestral i Matriu N×N del curs:** Minimitza repeticions respecte al trimestre anterior (~50 % de barreja òptima), evita coincidències acumulades al 3r trimestre i mostra visualment la matriu de coincidències del curs.
* **Gestió de relacions (`No junts` i `Anar junts`):** Separa incompatibilitats (amb detecció automàtica de cicles impossibles en 2 grups) i manté juntes les parelles amb afinitat pedagògica.
* **Ajust manual amb impacte en directe i `↩ Desfés`:** Permet arrossegar o intercanviar alumnes veient a l'instant com varia l'equilibri i les restriccions, amb historial de fins a 20 passos reversibles.
* **Mode pissarra / porta:** Amaga els nivells d'autonomia i les etiquetes sensibles amb un clic per poder projectar a la PDI o imprimir el llistat per a la porta de l'aula.
* **Connexió àgil amb Google Sheets i Excel:** Importació ràpida enganxant llistes o blocs del trimestre anterior (`A` i `B`) i exportació en 1 clic en **TSV per a Google Sheets** (2 columnes paral·leles o taula completa), CSV, text i JSON.
* **Tema Clar / Fosc / Dispositiu 🌓** i interfície *responsive* adaptada a ordinadors, tauletes i mòbils.

---

## 🚀 Guia ràpida d'ús

### Opció 1: Directament en línia (GitHub Pages · 100 % client-side)
1. Obre **[https://elcordones.github.io/generador-mitjos-grups/](https://elcordones.github.io/generador-mitjos-grups/)** des de Chrome, Brave, Firefox, Edge o Safari.
2. Carrega la classe d'exemple o enganxa el llistat de l'alumnat des de Google Sheets/Excel i fes clic a **Generar mitjos grups**.

### Opció 2: Execució en local sense connexió (`file://`)
1. Clona o descarrega aquest repositori:
   ```bash
   git clone https://github.com/elCordones/generador-mitjos-grups.git
   ```
2. Fes **doble clic sobre [`index.html`](index.html)** per obrir-la directament al navegador (zero dependències, zero servidor).

---

<details>
<summary><strong>🧱 Arquitectura tècnica, estructura i proves unitàries</strong></summary>

Aplicació desenvolupada en **HTML5, CSS3 i Vanilla JavaScript** pur (patró IIFE/UMD compatible amb obertura directa via `file://` sense restriccions CORS de mòduls ES ni pas de compilació).

```text
generador-mitjos-grups/
├── index.html          # Estructura semàntica accessible + Open Graph + detecció precoç de tema/idioma
├── styles.css          # Sistema de disseny responsive, Mode Clar/Fosc i estils d'impressió
├── i18n.js             # Motor multiidioma complet (ca, es, eu, gl, en) i classes d'exemple
├── app.js              # Motor d'optimització (solver), matriu trimestral, drag & drop i exportació
├── favicon.svg         # Icona vectorial del projecte
├── tests/
│   └── solver.test.js  # Bateria de 13 proves unitàries del solver i parser multiidioma
├── docs/
│   └── screenshots/    # Captures HD clar/fosc i vistes funcionals
└── LICENSE             # Text complet de la llicència GNU AGPL v3
```

### Executar les proves unitàries
```bash
node --test tests/solver.test.js
```

</details>

---

## 📄 Llicència i autoria

© **David Cordones · 2026**

* **Codi font:** Llicenciat sota [**GNU AGPL v3**](LICENSE).
* **Continguts i recursos pedagògics:** Llicenciats sota [**Creative Commons BY-SA 4.0**](https://creativecommons.org/licenses/by-sa/4.0/).
