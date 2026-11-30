# Passi

Made by: Gioele Dalla Pozza · 2026-11-04: prima stesura · 2026-11-06: accorciato (S-06b) · 2026-11-06: S-14…S-16 fatti · 2026-11-27: S-09b fatto, S-10 diviso in S-10a e S-10b · 2026-11-27: S-10b diviso in S-10b…S-10h, S-10b fatto · 2026-11-28: S-10a segnato, S-10c fatto · 2026-11-28: S-10d fatto · 2026-11-28: S-10e fatto · 2026-11-29: S-10f fatto · 2026-11-30: S-10g fatto · 2026-11-30: S-10h fatto, S-09 tolto (F-33 tra i Won't) · 2026-11-30: S-10i aperto

L'**ordine** del lavoro. Il **cosa** è in `SPEC.md`, il **come** in `ARCHITECTURE.md`; la storia dei passi fatti è in git.

Un passo alla volta, su `dev`: aggiorna nello stesso commit i documenti che cambiano, non parte se una sua Q è aperta, si chiude con staging e riepilogo file per file, e il commit lo autorizza Gioele.

## v1: primo rilascio

| Passo   | Obiettivo                                                      | Requisiti                    |
| ------- | -------------------------------------------------------------- | ---------------------------- |
| S-01 ✓  | Documenti                                                      | tutti                        |
| S-02 ✓  | Scheletro e CI/CD                                              | N-03, N-09…N-11, A-05…A-07   |
| S-03 ✓  | Vercel, dominio e regola su `main` (Gioele)                    | A-06                         |
| S-04 ✓  | Nav e Home                                                     | F-01…F-04, N-04, N-06, N-07  |
| S-05 ✓  | `projects.ts`, griglia e dettaglio                             | F-22, F-23, F-25, F-26       |
| S-06 ✓  | Carosello su prisma e zoom nel dettaglio                       | F-20…F-22, N-02, N-04, N-06  |
| S-06b ✓ | Pulizia dei documenti                                          | tutti                        |
| S-08 ✓  | Card di vetro col titolo sempre visibile                       | F-24, A-02, A-04             |
| S-07 ✓  | About, Contact, link a Cal.com, meta, OG e favicon; Lighthouse | F-30…F-32, N-01, N-07…N-09   |
| S-07b ✓ | Ingresso di About e Contact                                    | F-34, N-04                   |
| S-14 ✓  | Schermata di caricamento                                       | F-05, F-23, N-01, N-04, A-10 |
| S-15 ✓  | Work guidato dallo scroll e rullo                              | F-20, F-21, N-04, N-06       |
| S-16 ✓  | Ingresso di Work                                               | F-35, N-04, A-10             |

Poi prova su iPhone e Safari, e PR `dev` → `main` per la v0.4.0.

## v2

| Passo   | Obiettivo                                                                                                                                                                                                                                       | Requisiti        |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| S-09b ✓ | Configuratore come web component su CDN (repo dell'engine, Gioele)                                                                                                                                                                              | A-01, A-09       |
| S-10a ✓ | Prova minima del configuratore, solo in sviluppo                                                                                                                                                                                                | F-11, A-09       |
| S-10b ✓ | Particelle allineate sopra l'anello vero, nella pagina di prova                                                                                                                                                                                 | F-11             |
| S-10c ✓ | Effetto delle particelle                                                                                                                                                                                                                        | F-10, F-11       |
| S-10d ✓ | Layout di Home e Configure                                                                                                                                                                                                                      | F-01, F-10, F-12 |
| S-10e ✓ | Viaggio delle particelle con lo scroll                                                                                                                                                                                                          | F-11             |
| S-10f ✓ | Rivelazione reversibile e ripieghi; tollera lo scarto di un frame durante lo scroll (Debito)                                                                                                                                                    | F-11             |
| S-10g ✓ | Testi e comandi di Configure                                                                                                                                                                                                                    | F-12             |
| S-10h ✓ | Mobile; se il canvas del portfolio non parte o il loader scade ma l'engine è pronto, l'anello vero compare subito senza particelle (dissolvenza semplice) e i comandi sono attivi: il configuratore non sparisce mai per colpa delle particelle | F-10…F-12        |
| S-10i   | iPhone e Safari: pannello di diagnosi, poi le correzioni che ne escono                                                                                                                                                                          | N-12, F-05, F-11 |
| S-11    | Luce del cursore                                                                                                                                                                                                                                | F-40             |
| S-12    | Minigioco nascosto                                                                                                                                                                                                                              | F-41             |
| S-13    | Rifinitura del vetro                                                                                                                                                                                                                            | F-24             |
