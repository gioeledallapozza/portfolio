# Architettura

Made by: Gioele Dalla Pozza · 2026-11-04: prima stesura · 2026-11-06: accorciato (S-06b) · 2026-11-06: A-10 e loader (S-14) · 2026-11-06: Work guidato dallo scroll (S-15, S-16) · 2026-11-27: configuratore come web component (A-01, A-09) · 2026-11-27: particelle sopra l'anello (S-10b) · 2026-11-28: movimento delle particelle (S-10c) · 2026-11-28: Home e Configure (S-10d) · 2026-11-28: viaggio delle particelle (S-10e)

Il **come**, solo ciò che il codice da solo non spiega: valori, durate, formule e nomi vivono nel codice. Il **cosa** è in `SPEC.md`.

## 1. Stack e dipendenze

Versioni esatte, senza `^`, uguali a quelle risolte nel lockfile del configuratore degli orologi. Per ogni altra dipendenza si chiede.

- **Runtime:** react, react-dom 19.3.0 · three 0.186.0 · @react-three/fiber 9.7.0 · @fontsource/chakra-petch, @fontsource/geist-mono 5.3 (nel bundle solo i pesi usati)
- **Dev:** vite 8.3.0, @vitejs/plugin-react 6.1.1 · typescript 5.9.3 · eslint 10.10.0 con typescript-eslint 8.70.0 e react-hooks 7.1.1 · prettier 3.9.7 · @vitejs/plugin-basic-ssl 2.3.0 (HTTPS in sviluppo, per WebGPU dal telefono) · @types di react e three · husky 9 · @commitlint/cli e config-conventional 21 · semantic-release 25
- Node 24 in `.nvmrc`, `pnpm@12.11.2` in `packageManager`.

## 2. Struttura

- `src/sections.ts`: l'elenco ordinato delle sezioni, da cui nascono nav, pagina, sezione attiva e scene del canvas; una sezione nuova = un componente in `sections/`, una riga qui ed eventualmente una scena in `three/scenes/`.
- `src/content/projects.ts`: unica fonte dei progetti (testi, link, stack); un'immagine 16:9 per progetto in `public/projects/`.
- `src/styles/tokens.css`: unica fonte di colori e font, letta anche dal canvas; ogni altro CSS è importato dal suo componente.
- `src/loader/`: `phases.ts` raccoglie le fasi pesate, `loader.ts` è la schermata; una cosa nuova da attendere è un `addPhase` dove si carica, senza toccare il loader. `src/motion/`: funzioni di movimento pure, condivise da HTML e canvas (A-10).
- `src/three/`: `tsl/` blocchi TSL puri (forma, rumore, colore) e i colori di `tokens.css` per il canvas; `materials/` factory che li compongono e restituiscono materiale e uniform tipizzati; `textures/` texture disegnate su canvas 2D; `scenes/<sezione>/` cosa c'è in scena e il collegamento con l'HTML, col movimento in un file a parte (`useCarousel`, `travel.ts`), così si legge senza la scena; `inspector/` solo in sviluppo (`?inspector`, import dinamico fuori dalla build), unica eccezione a N-10.
- `src/configure/`: l'unico codice che parla con `<product-3d>` (URL, leve iniziali, import, tipi del tag), così un cambio dell'API dell'engine tocca solo qui. Il modulo si importa prima di rendere il tag: con React 19 `levers` e `texts` arrivano come proprietà solo se l'elemento è già definito, altrimenti diventano attributi. `?configure-test` apre una pagina di prova, solo in sviluppo come `?inspector`, con un interruttore che porta lo stage sopra di essa per confrontare le particelle con l'anello vero, e i due comandi delle particelle; lì le particelle copiano camera e riquadro del suo elemento.

## 3. Render

- Il loader è HTML statico con lo stile inline, così è a schermo prima del JavaScript; `tokens.css` è linkato da `index.html` e il woff2 di Chakra Petch è in preload, così colori e font del loader sono pronti al primo frame (N-10).
- Le fasi si registrano al caricamento dei moduli: il totale è noto dal primo frame, quindi la percentuale vera non torna indietro; quella mostrata la insegue ma non arriva a 100 prima del tempo minimo.
- La scena si compila sotto il loader con `compileAsync`, mostrata tutta solo per quella chiamata: fuori schermo è nascosta, three salterebbe shader e texture e li pagherebbe all'arrivo su Work.
- Se scade il tempo massimo lo stage si smonta: meglio la griglia per tutta la visita del carosello che la sostituisce sotto gli occhi (F-23).
- Il canvas e le scene arrivano con `React.lazy`, e solo se una sezione ha una scena: il testo HTML si disegna prima di three.js (N-01).
- Se `renderer.init()` fallisce il canvas non si monta e Work resta la griglia (N-03).
- Niente tone mapping: WebGPURenderer lo applica a tutto il frame, e le card devono avere i colori delle immagini HTML del dettaglio.
- `eventSource` è la radice della pagina, così i puntatori arrivano alla scena anche sotto l'HTML.
- Ogni scena segue il rettangolo della sua sezione con lo scroll e fuori schermo non si disegna.
- Le particelle hanno scena e camera loro, perché la camera di R3F la muovono Stage e Work: un `useFrame` a priorità 1 prende il disegno del canvas, prima la scena della pagina e poi i punti sopra, senza clear. Quando il loro riquadro è fuori schermo fa solo il disegno che R3F farebbe da sé, così Work resta identico e il canvas non lavora di più. `setViewOffset` dà il frustum della camera al riquadro: dentro la proiezione è quella della posa, fuori continua.
- Glb, campionamento e compilazione dei punti sono una fase del loader, registrata in `App.tsx` perché il modulo delle particelle è lazy: all'uscita l'anello c'è già.
- Posa della Home: in Home l'elemento non esiste ancora, quindi la camera non può copiarlo. Ha il fov dell'engine (costante in `src/configure/`, controllata contro `ready` in sviluppo) e una distanza sua, quella che fa toccare alla sfera d'ingombro il lato più stretto del riquadro: niente formule dell'engine da inseguire. Gira la camera, non i punti, così punti e raggio del cursore restano nello stesso spazio. Il giro è lento e continuo, perché accanto al nome non deve rubargli l'attenzione a ogni scatto; la variante a scatti resta dietro una costante per confrontarle. Parte all'uscita del loader, così il primo sguardo è sempre in tre quarti, e con reduced motion resta fermo lì.
- Viaggio verso Configure (S-10e): un valore 0 → 1 letto dallo scroll a ogni frame, senza stato, così avanti e indietro sono la stessa strada e lo scroll non si blocca mai. Arriva a 1 quando il riquadro di Configure è tutto in vista, così il link della nav atterra sempre a viaggio finito, anche in verticale dove il riquadro è sotto il testo; l'altezza è `clientHeight`, che sul telefono non cambia con la barra. La curva ha velocità nulla ai capi: le particelle partono attaccate al riquadro della Home e arrivano attaccate a quello di Configure, senza scatti. Finestra e posa si interpolano a parte, la prima dà posto e misura sullo schermo, la seconda l'inquadratura dentro; la posa in coordinate sferiche attorno al punto guardato, così la camera resta dritta e l'angolo prende la via più corta. Il giro si ferma appena parte il viaggio: se rallentasse soltanto, con lo scroll fermo a metà la via più corta potrebbe scavalcare i 180° e l'anello salterebbe. Prima di `ready` la destinazione è la vista dell'engine, frontale e dritta (`FRONT`), con la distanza della Home sul riquadro di Configure: all'arrivo di `ready` cambia solo un po' la distanza, invece di una rotazione davanti agli occhi. Con reduced motion niente volo ma una dissolvenza legata allo scroll.
- Ciclo di vita di `<product-3d>`: il modulo si importa all'avvio (A-09), l'elemento si crea solo a loader uscito, nascosto e con le leve iniziali, perché il loader non lo aspetta e la sua compilazione non deve rubare tempo alla scena del portfolio. Il suo avvio blocca comunque il thread per qualche centinaio di millisecondi (più di un secondo su un telefono lento) e `requestIdleCallback` non lo sposta, perché a loader uscito il browser è subito libero. Crearlo all'inizio del loader nasconderebbe quel costo, ma sul telefono ruba tempo alla compilazione della scena e il loader dura circa un secondo in più.
- Le particelle si muovono in un compute TSL, che il backend WebGL2 di three esegue col transform feedback (provato, non dedotto): basta che ogni punto legga e scriva solo i suoi dati. Il viaggio dalla nuvola all'anello è una funzione senza stato di `assembly`, così a 1 ogni punto è esattamente sul suo campione e lo scroll avanti e indietro è reversibile; molla e inerzia tengono solo lo scostamento che il cursore spinge, che a cursore via torna a 0. Il cursore diventa un raggio della camera delle particelle, che ha già `setViewOffset`, quindi vale dentro e fuori dal riquadro.
- `assembly` e `breathing` sono gli unici comandi da fuori (scroll, rivelazione, pagina di prova); reduced motion non li scrive ma li annulla nello shader, così nessuno se li contende.

## 4. Pagina e Work

- Un URL con ancora scorre sotto il loader, prima dell'uscita, così le fette scoprono già quella sezione.
- `Typed`: il testo trasparente conta già come disegnato, quindi l'LCP non aspetta la fine (N-01); niente pseudo-elementi, perché Chrome toglierebbe gli spazi dal nome accessibile. Le animazioni restano in pausa finché la sezione non entra in vista (`entered`, mai prima che il loader sia uscito), così i ritardi partono da lì e un unico `Typed` serve ogni sezione (F-34).
- Un solo markup per griglia e carosello: per progetto un `<button>` e un `<dialog>` chiuso, sempre nella pagina, così il testo resta indicizzabile e raggiungibile da tastiera anche col 3D (N-06).
- La griglia è la vista di partenza e la scena la sostituisce sotto il loader, a scena pronta: se il 3D fallisce o non arriva in tempo resta la griglia. Finché il loader copre, la pagina è `inert` e lo scroll è bloccato, così focus e scroll non finiscono in una pagina che non si vede.
- `Work.tsx` e la scena parlano via DOM (eventi, focus, attributi), senza stato React condiviso.
- Work col 3D è un binario più alto dello schermo con dentro un pin sticky: la card la sceglie lo scroll nativo, senza intercettare la rotella né librerie, così touch, tastiera e scrollbar funzionano da soli; la scena segue il pin (`data-scene`), non la sezione. Il prisma segue lo scroll in modo continuo, con un minimo di inseguimento perché gli scatti della rotella non saltino; scorrendo, le card si muovono sotto un mouse fermo, quindi il raycast si ripete a ogni movimento e l'hover segue la card che c'è sotto.
- Il prisma gira in modo che le card scorrano lungo il lato lungo dello schermo: rullo sui telefoni, giostra sugli schermi larghi, così le vicine restano in vista.
- Con pochi progetti le card si ripetono fino a riempire il giro, così la sequenza non si spezza.
- La camera entra nella card finché riempie lo schermo: l'ultimo fotogramma del canvas è il primo del dettaglio.
- Titolo sul vetro: disegnato su un canvas 2D fuori dalla pagina, dopo il caricamento del font, e usato come texture nella stessa scena del prisma, senza un secondo canvas (A-02); nell'ingresso si ridisegna con `decode` di `scramble.ts`, lo stesso glitch del loader.
- Vetro: il colore che lo tinge viene da una mipmap più grossa dell'immagine letta nello stesso punto, così ogni zona prende il colore di ciò che ha sotto; lo spessore è una lastra vera (`glassShape.ts`) col contorno dello sdf, e le card di spalle alla camera si nascondono. Un materiale per copia, così hover, focus e apertura toccano una card sola; lo shader è lo stesso e si compila una volta (`renderer._pipelines` resta costante). L'apertura è in `glassOpen.ts` per provarne varianti, e l'ingresso in `glassEnter.ts` sulle stesse fette (A-10); a uOpen = 1 l'apertura lascia l'immagine nitida con una cornice di vetro ai bordi dello schermo, che il dettaglio ridisegna in CSS col colore medio dell'immagine (calcolato da `showDetail`, il CSS non legge i pixel): canvas e dialog sono una scena sola.

## 5. Decisioni

- **A-01** Un solo canvas fisso dietro la pagina per il portfolio. Unica eccezione il configuratore: è un cliente come gli altri, col suo canvas, sopra la pagina e mai dentro quello R3F.
- **A-02** Tutto il testo in HTML; nel canvas solo copie decorative di testo già presente nell'HTML (accessibilità, SEO, LCP).
- **A-03** Contenuti in un file TS, niente CMS.
- **A-04** Vetro simulato in TSL (F-24), senza trasmissione reale.
- **A-05** WebGPURenderer con fallback WebGL2; niente componenti drei che usano GLSL.
- **A-06** Deploy con l'integrazione Git di Vercel (push e PR → anteprima, `main` → produzione); GitHub Actions solo per controlli e versioni.
- **A-07** Versioni con semantic-release, solo tag e GitHub Release: `package.json` resta `0.0.0` e il bot non committa su `main`.
- **A-08** Scroll fluido in CSS, senza librerie.
- **A-09** Il configuratore è il web component `<product-3d>`, caricato dalla CDN con import dinamico, l'URL in una sola costante: niente pacchetto npm, niente file dell'engine nel repo. Si carica all'avvio, senza che il loader lo aspetti: il sito è piccolo e Configure è subito sotto Home. Porta il suo three.js, quindi due copie nella pagina sono previste.
- **A-10** Il movimento del sito è fatto di tre effetti, ognuno sempre per le stesse cose, così ogni effetto dice che tipo di cosa sta succedendo: scrittura a macchina per i testi HTML, glitch di caratteri per i testi "di sistema" (loader, titoli sulle card), fette di vetro per i passaggi di scena (uscita del loader, apertura e ingresso delle card).

## 6. Debito

- R3F 9.7.0 usa `THREE.Clock`, deprecato in three 0.186, e chiede react < 19.3 (avviso di pnpm): resta finché non si aggiorna fiber.
- Chrome headless perde il device WebGPU anche con una pagina minima: i test automatici usano `?webgl` con `--use-angle=gl` (con SwiftShader il configuratore scende a poster), WebGPU si prova su hardware vero. Il dev server a volte lascia appesa in headless la richiesta di `three.core` pre-bundlato e il loader scade: le verifiche automatiche girano su `pnpm preview`.
- `el.camera` è solo la camera di `ready`: se il riquadro di `<product-3d>` è più stretto di circa 0,8 volte la sua altezza, a ogni resize l'engine ricalcola la distanza senza dirlo e le particelle sbagliano scala. Non succede se il riquadro resta largo almeno ~0,8 volte l'altezza; altrimenti serve all'engine un evento o un `camera` aggiornato (S-10h). L'engine lo ha già nel suo repo: quando arriva sulla CDN (oggi v0.1.0) questo debito si chiude.
- Durante lo scroll il canvas fisso si ridisegna un frame dopo lo scroll del compositore, quindi particelle e scene restano indietro di un frame rispetto all'HTML; vale anche per Work, e a pagina ferma non c'è. Si corregge solo cambiando A-08 (scroll guidato da JavaScript): da valutare se si vede su hardware vero.
- Le immagini di Car e Watch restano 3840×2160 per scelta (circa 44 MB ciascuna in GPU con le mipmap); se i telefoni non reggono, texture KTX2 compresse (loader già in three).
