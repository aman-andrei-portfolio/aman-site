# Contul de client

Clienții se loghează cu Google și văd statusul comenzilor. Site-ul **nu încasează plăți**:
plata se face prin transfer bancar, după ce stabiliți detaliile pe Instagram.

## Cum funcționează

1. Clientul apasă „Aleg” la un serviciu sau pachet și se loghează cu Google.
2. Completează formularul: ce vrea, username-ul de Instagram și materialele lui
   (poze de editat, clipuri, logo). Limita de fișiere depinde de opțiune (ex. 1 la „1 fotografie”).
3. Primește un **cod de comandă** (ex. `AM-K7P2Q`) și un mesaj gata scris, pe care ți-l trimite pe Instagram.
4. Cauți codul în panou, vezi tot ce a trimis și îi dai detaliile de plată.
5. Când primești banii, schimbi statusul. Clientul îl vede în cont.

## Cum gestionezi comenzile

Deschide **<https://costi1andrei.site/admin.html>**, logat cu Google pe contul tău.
Linkul apare și în pagina Cont, ca buton „Panou comenzi”. Au acces doar conturile din
variabila `ADMIN_USER_IDS` din Vercel (id-ul contului din Supabase → Authentication → Users).

- Apeși pe status (Cerere nouă, Plătită, În lucru, De verificat, Livrată, Anulată), iar clientul îl vede imediat.
- Scrii un mesaj pentru client și, la final, linkul cu fișierele, apoi apeși **Salvează**.
- Data plății se completează singură când pui „Plătită”.
- La **Fișiere pentru client** apeși „Adaugă fișiere” și alegi pozele/videoclipurile (maximum 50 MB fiecare).
  Clientul le vede în Cont, cu previzualizare și buton „Descarcă”. Doar el le poate vedea.
  Fișierele stau în Supabase → Storage → `livrari` (privat), într-un folder cu id-ul comenzii.

### Varianta avansată: direct în Supabase


Supabase → proiectul **costi1andrei website** → **Table Editor → orders**
(<https://supabase.com/dashboard/project/qjfvphhsqvutuxlxrvec/editor>).

| Coloană | Ce pui |
|---|---|
| `status` | `requested` → `paid` → `in_progress` → `review` → `delivered`. Mai există `cancelled` și `refunded`. |
| `note` | Un mesaj pe care clientul îl vede în cont (de exemplu „Am primit plata, livrez joi”). |
| `delivery_url` | Linkul către fișierele finale (Google Drive, WeTransfer etc.), doar `https://`. |

`paid_at` se completează singur când pui statusul `paid` sau mai departe.

Dacă un client îți scrie direct pe Instagram, fără să fi apăsat butonul din site, poți adăuga
tu comanda: **Insert row**, cu `user_id` luat din **Authentication → Users** (după emailul lui).

## Unde e configurat

- **Supabase** (proiect `qjfvphhsqvutuxlxrvec`, regiunea UE): baza de date și logarea.
  Schema e în `supabase/schema.sql`. Logarea cu email/telefon e oprită; merge doar Google.
- **Google Cloud** (proiectul `Aman`, Google Auth Platform): clientul OAuth pentru „Continuă cu Google”.
  Redirect URI: `https://qjfvphhsqvutuxlxrvec.supabase.co/auth/v1/callback`.
- **Vercel** (proiectul `aman-site`) → Settings → Environment Variables:
  `SITE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_USER_IDS`.

Fără aceste variabile, pagina Cont spune „în curând”, iar butoanele duc doar pe Instagram.

## Siguranță și GDPR

- Fiecare client își vede doar comenzile lui (regulă în baza de date, RLS).
  Din browser nimeni nu poate modifica statusuri sau prețuri.
- Datele stau în UE. Fonturile sunt găzduite pe site, fără Google Fonts.
- Fără cookie-uri de reclamă sau statistici, deci fără banner de cookie-uri.
- Clientul își poate descărca datele și își poate șterge contul din pagina Cont.
- Politică de confidențialitate, termeni și link ANPC SAL în subsolul fiecărei pagini.
- Headere de securitate (CSP, HSTS, anti-iframe) în `vercel.json`.

## Editorul de site-uri (`/editor.html`)

- Clientul alege un șablon (Frizerie, Cafenea/Restaurant, Salon/Beauty, Sală/Antrenor, Auto/Detailing, Cabinet/Clinică, Portofoliu)
  sau apasă **„Surprinde-mă”** (șablon, paletă de culori, font, colțuri și aranjare la întâmplare; dacă și-a scris deja textele, le păstrează și schimbă doar aspectul), își scrie textele,
  urcă poze și vede site-ul live, cu watermark „Creat cu Aman”. Textele se salvează în browser; după logare, și în cont (max. 3 site-uri).
- „Vreau site-ul” creează o comandă cu cod (149 lei / €29, din `api/_lib.js` → `site-builder`).
- În panou, comanda are linkul „Vezi site-ul în editor”. Când pui **Plătită**, clientul vede butonul
  **„Descarcă site-ul (ZIP)”** în editor și în cont. Arhiva conține `index.html`, pozele și instrucțiuni de publicare, fără watermark.
- **Locația** (pasul Contact): clientul alege locul pe o hartă interactivă (OpenStreetMap): click pe hartă, tragi pinul,
  caută adresa sau „📍 Sunt acum la afacere”. Coordonatele rămân salvate în site (și în cont, dacă e logat).
  Pe site-ul final apare harta Google cu pinul exact, plus butoanele „Indicații” și „Deschide în Google Maps”.
  Câmpul „Link Google Maps” e opțional (doar linkuri Google) și schimbă doar unde duce butonul.
- Ciorna intră automat în cont la prima modificare, dacă clientul e logat (altfel rămâne pe dispozitiv).
- Watermark-ul din previzualizare: „Creat cu Aman Web Builder” (site-ul descărcat nu îl are).
- Site-ul final arată live **„Deschis acum / Închis acum”** după program (un script mic, fără servicii externe).
- Pasul **Extra**: bară de anunț, recenzii (doar reale, pornesc goale) și întrebări frecvente (cu „Întrebări sugerate” pe domeniu).
- Fonturile titlurilor sunt reale (Oswald, Playfair Display, Bodoni Moda, Archivo Black, JetBrains Mono, Inter; licență OFL),
  găzduite în `assets/fonts/tpl/` și puse automat în ZIP. Arhiva are și date structurate pentru Google (afacere locală) și iconiță din logo.
- Șabloanele sunt în `assets/js/site-templates.js` (același cod face previzualizarea și arhiva finală).
  Un șablon nou trebuie adăugat și în regula `sites_template_check` din baza de date (vezi `supabase/schema.sql`).
- Pozele stau în spațiul privat `livrari`, folderul `sites/{id}/`.

## Conversații pe site (în loc de Instagram)

- Fiecare comandă are o conversație între tine și client: în pagina **Cont** (client) și în **Panou** (tu).
- După ce trimite o comandă, clientul e dus direct în conversație. Instagramul rămâne doar ca variantă.
- În panou, tab-ul **Necitite** arată comenzile cu mesaje noi (titlul paginii arată și numărul). Se verifică singur la 20 de secunde.
- Scrie o singură dată, sus în panou, **Detaliile tale de plată** (IBAN, titular). Rămân doar pe dispozitivul tău.
  În conversație, butonul **Detaliile de plată** completează automat mesajul cu suma, codul și IBAN-ul.
- Clienții pot trimite maximum 30 de mesaje pe oră. Conversațiile se șterg odată cu contul clientului.
- La comenzile din editor nu mai apar secțiunile de fișiere: clientul își descarcă singur site-ul după „Plătită”.

## Mesaje: întrebări pe Instagram, comenzi pe site

- Butoanele „Scrie-mi” de pe site (sus, la Întrebări, la Contact, abonamentul) duc pe **Instagram**: acolo răspunzi la întrebări.
- Pe site se scrie **doar în conversația unei comenzi**, din cont. Serverul refuză conversațiile fără comandă.
  (Conversațiile vechi de tip „Întrebare” nu mai apar la client; în panou le poți ascunde sau șterge.)
- Serverul acceptă doar conturi cu **email verificat** (`email_confirmed_at`). Google verifică emailul la logare,
  iar logarea cu email/parolă e oprită, deci boții nu pot trimite comenzi sau mesaje cu conturi false.

## Site-uri plătite și arhiva din panou

- După „Plătită”, site-ul din editor e **înghețat**: nu mai poate fi modificat (nici din editor, nici prin server),
  deci descărcarea e mereu versiunea plătită. Pentru schimbări, clientul apasă „Fă o versiune nouă”: o copie
  (cu poze) pe care o comandă separat. Ciornele plătite nu intră în limita de 3.
- În panou: „Ascunde” la fiecare comandă, „Ascunde toate finalizate” în tab-ul Finalizate și tab-ul **Arhivă**
  (de unde le readuci). Comenzile **anulate** se pot șterge definitiv; cele plătite doar se ascund (evidența încasărilor).
  Ascunderea e doar pentru tine; clientul își vede comanda în cont.

## Camera (`/camera.html`)

- Doar pe telefon: pe calculator linkurile spre cameră nu apar, iar pagina spune că e pentru telefon.
- 12 stiluri de culoare (LUT 3D calculate în `assets/js/camera.js`, aplicate prin WebGL) cu intensitate reglabilă.
- **Pro**: expunere, căldură, contrast, saturație, vignetă, granulație; grilă, nivelă, sfaturi; zoom doar dacă telefonul îl oferă.
- Formate 4:5, 1:1, 9:16, 3:4 sau Full: vizorul arată exact cadrul salvat. Temporizator 3/10 s. Lanternă și focalizare la atingere doar pe telefoanele care le permit.
- Gesturi: glisare = alt stil, apăsare lungă = original. Sugestie de stil după lumina din cadru (reguli simple; nu schimbă singur).
- „Editează o poză din galerie”: aceleași stiluri pe o poză existentă (merge și fără cameră, de ex. din browserul Instagram).
- Salvare: iPhone prin meniul de distribuire („Salvează imaginea”); Android descărcare (apare în Galerie). Nimic nu se urcă pe site.
- Necesită `camera=(self)` în `Permissions-Policy` (vercel.json). Stilurile noi se adaugă în lista `LOOKS`.

## Progresul comenzii și Înainte / după

- În Cont, fiecare comandă are o bară de progres (Cerere → Plătită → În lucru → De verificat → Livrată), după statusul din panou.
  După plată apare și „Livrare estimată” (site 3–7 zile, video 1–2 zile, foto aceeași zi sau a doua zi).
- **Înainte / după**: la comenzile foto, clientul vede un slider care compară originalul lui cu poza livrată.
  Regula: dă pozei livrate **numele originalului**, eventual cu sufix: `IMG_2041.jpg` → `IMG_2041-edit.jpg`
  (merg și `_final`, `-aman`, `-retus`, `-v2`). În panou vezi „Perechi înainte/după pentru client: N”.

## Calculatorul de preț și disponibilitatea

- **Calculator**: în formularul de comandă (Web, Video, Foto) clientul adaugă opțiuni și vede totalul estimat instant.
  Opțiunile și prețurile sunt în `api/_lib.js` → `EXTRAS` (bani/cenți pe bucată, cu maxim). **Serverul recalculează totalul**;
  comanda salvează lista în `orders.options`, iar în panou apare la „Opțiuni alese”.
- **Disponibilitate**: în panou, „Locuri libere pe săptămână” (−/+ pentru următoarele 6 săptămâni; 0 = complet; „Ascunde” = nesetat).
  Pe Acasă apare o singură linie pentru săptămâna curentă, pe Prețuri toate săptămânile setate. Fără date, nu apare nimic.
  Tabelul `availability` e accesibil doar prin server (`/api/availability`).

## Cookie-uri, securitate și obligații legale (verificat 27 noiembrie 2026)

- **Cookie-uri:** site-ul nu setează niciun cookie. În browser rămân doar date strict necesare (tabelul complet e în Confidențialitate, secțiunea 3).
  `assets/js/notice.js` arată o notificare informativă o singură dată (fără „Accept/Refuz”, pentru că nu există nimic de refuzat).
  Dacă adaugi vreodată statistici, reclame sau pixeli (Google Analytics, Meta Pixel), ai nevoie de un banner de consimțământ real, cu „Refuz” la primul nivel.
- **ANPC:** subsolul de pe Acasă are pictograma SAL de 250×50 px cu link spre platforma nouă `reclamatiisal.anpc.ro` (Ordinul ANPC 270/2026; platforma europeană SOL a fost închisă pe 20 iulie 2025).
  Pictograma e o variantă proprie (`assets/img/anpc-sal.svg`); o poți înlocui cu imaginea oficială de pe anpc.ro, la aceeași dimensiune.
- **Termeni:** prețul din calculator e estimativ și se confirmă în scris; formularul de retragere (OUG 34/2014) e inclus.
- **Securitate verificată:** tabelele și fișierele nu pot fi citite sau scrise cu cheia publică; fiecare client vede doar comenzile lui;
  înregistrarea cu email/parolă e oprită; headere de securitate active; nicio cheie secretă în istoricul git.
