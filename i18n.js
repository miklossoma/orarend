// Hallgatói feliratok angolul és németül. A magyar szöveg a kulcs; a felület kész szövegeit itt cseréljük le,
// az órarend és a segédanyagok tartalma úgy jelenik meg, ahogy a táblázatban és az admin oldalon szerepel.
const PROGRAMS = {
  hu: { label: '🇭🇺 Magyar', table: 'magyar', locale: 'hu-HU' },
  en: { label: '🇬🇧 English', table: 'angol', locale: 'en-GB' },
  de: { label: '🇩🇪 Deutsch', table: 'nemet', locale: 'de-DE' },
};
const PROGRAM_KEY = 'orarend.program';
let program = (() => { try { const p = localStorage.getItem(PROGRAM_KEY); return PROGRAMS[p] ? p : 'hu'; } catch { return 'hu'; } })();
// a feliratok nyelve a beállításokban a képzéstől függetlenül is választható; alapból a képzés nyelve
const LANG_KEY = 'orarend.lang';
const studentLang = () => { try { const l = localStorage.getItem(LANG_KEY); return PROGRAMS[l] ? l : program; } catch { return program; } };
let uiLang = studentLang();
const LOCALE = () => PROGRAMS[uiLang].locale;

// [magyar, angol, német]
const WORDS = [
  ['Mentés másik telefonra', 'Move to another phone', 'Auf ein anderes Handy übertragen'],
  ['A kód a megszerzett achievementjeidet őrzi. Tedd el például magadnak küldött üzenetben, és az új telefonon illeszd be alul.', 'The code stores the achievements you have earned. Keep it, for example in a message to yourself, and paste it below on your new phone.', 'Der Code speichert deine erworbenen Achievements. Bewahre ihn z. B. in einer Nachricht an dich selbst auf und füge ihn unten auf dem neuen Handy ein.'],
  ['Mentési kód készítése', 'Create backup code', 'Sicherungscode erstellen'], ['Kód másolása', 'Copy code', 'Code kopieren'], ['Visszaállítás kódból', 'Restore from code', 'Aus Code wiederherstellen'],
  ['Mentési kód', 'Backup code', 'Sicherungscode'], ['Ide másold a mentési kódot', 'Paste your backup code here', 'Sicherungscode hier einfügen'],
  ['Még nincs menthető achievment.', 'No achievements to save yet.', 'Noch keine Achievements zum Sichern.'], ['A kód a vágólapra került.', 'Code copied.', 'Code kopiert.'],
  ['Jelöld ki és másold ki a kódot.', 'Select and copy the code.', 'Markiere und kopiere den Code.'], ['Hibás vagy hiányos kód.', 'Wrong or incomplete code.', 'Falscher oder unvollständiger Code.'], ['Ezek már mind megvannak.', 'You already have all of these.', 'Die hast du bereits alle.'],
  ['Belgyógyászat 5. év', 'Internal Medicine, Year 5', 'Innere Medizin, 5. Jahr'],
  ['Csoportom', 'My group', 'Meine Gruppe'], ['Napi', 'Day', 'Tag'], ['Heti', 'Week', 'Woche'], ['Havi', 'Month', 'Monat'],
  ['Anyagok', 'Materials', 'Materialien'], ['Tételsor', 'Exam topics', 'Prüfungsthemen'], ['Üzenetek', 'Messages', 'Nachrichten'],
  ['Beállítások', 'Settings', 'Einstellungen'], ['Előző', 'Previous', 'Zurück'], ['Következő', 'Next', 'Weiter'],
  ['Ugrás a mai napra', 'Go to today', 'Zum heutigen Tag'], ['Betöltés…', 'Loading…', 'Wird geladen…'],
  ['Add meg a jelszót', 'Enter the password', 'Passwort eingeben'],
  ['A jelszót az oktatásszervezőtől kaptad. Elég egyszer beírni.', 'You received the password from the course organiser. You only need to enter it once.', 'Das Passwort hast du von der Kursorganisation erhalten. Du musst es nur einmal eingeben.'],
  ['Jelszó', 'Password', 'Passwort'], ['Belépés', 'Sign in', 'Anmelden'], ['Hibás jelszó, próbáld újra.', 'Wrong password, try again.', 'Falsches Passwort, versuche es erneut.'],
  ['Ellenőrzés…', 'Checking…', 'Wird geprüft…'], ['👩‍⚕️ Oktatók', '👩‍⚕️ Teaching staff', '👩‍⚕️ Dozierende'],
  ['Melyik alcsoportba tartozol?', 'Which subgroup are you in?', 'In welcher Untergruppe bist du?'],
  ['Válaszd ki a betűjeledet és a feledet (pl. E/1).', 'Choose your letter and half (e.g. E/1).', 'Wähle deinen Buchstaben und deine Hälfte (z. B. E/1).'],
  ['Melyik csoportokba tartozol?', 'Which groups are you in?', 'In welchen Gruppen bist du?'], ['Jelöld be mindet.', 'Tick all that apply.', 'Wähle alle zutreffenden.'],
  ['Mentés', 'Save', 'Speichern'], ['Válaszd ki a csoportodat!', 'Please choose your group!', 'Bitte wähle deine Gruppe!'],
  ['Ehhez a képzéshez még nincs feltöltve órarend.', 'No timetable has been uploaded for this programme yet.', 'Für diesen Studiengang wurde noch kein Stundenplan hochgeladen.'],
  ['Képzés', 'Programme', 'Studiengang'], ['Az app nyelve', 'App language', 'Sprache der App'], ['Csak a feliratok nyelve változik, az órarend nem.', 'Only the labels change, not the timetable.', 'Nur die Beschriftungen ändern sich, nicht der Stundenplan.'], ['Csoport módosítása', 'Change group', 'Gruppe ändern'],
  ['Ezen a napon nincs órád itt.', 'You have no classes on this day.', 'An diesem Tag hast du keine Veranstaltungen.'],
  ['Ebben a hónapban nincs órád itt.', 'You have no classes this month.', 'In diesem Monat hast du keine Veranstaltungen.'],
  ['Az órarend frissült.', 'The timetable has been updated.', 'Der Stundenplan wurde aktualisiert.'],
  ['Időpont', 'Time', 'Zeit'], ['Típus', 'Type', 'Art'], ['Helyszín', 'Location', 'Ort'], ['Oktató', 'Lecturer', 'Dozent/in'], ['Csoport', 'Group', 'Gruppe'], ['Nyelv', 'Language', 'Sprache'],
  ['Időpont: ', 'Time: ', 'Zeit: '], ['Típus: ', 'Type: ', 'Art: '], ['Helyszín: ', 'Location: ', 'Ort: '], ['Oktató: ', 'Lecturer: ', 'Dozent/in: '], ['Csoport: ', 'Group: ', 'Gruppe: '], ['Nyelv: ', 'Language: ', 'Sprache: '],
  ['Előadás', 'Lecture', 'Vorlesung'], ['Szeminárium', 'Seminar', 'Seminar'], ['Gyakorlat', 'Practical', 'Praktikum'], ['Külső gyakorlat', 'External placement', 'Externes Praktikum'],
  ['Ebédszünet', 'Lunch break', 'Mittagspause'], ['egész nap', 'all day', 'ganztägig'], ['egész\nnap', 'all\nday', 'ganz-\ntägig'],
  ['Bezárás', 'Close', 'Schließen'], ['Mégse', 'Cancel', 'Abbrechen'], ['Csatlakozás (Zoom)', 'Join (Zoom)', 'Teilnehmen (Zoom)'],
  ['A térkép most nem tölthető be.', 'The map cannot be loaded right now.', 'Die Karte kann gerade nicht geladen werden.'],
  ['Térkép', 'Map', 'Karte'], ['Mutasd', 'Show', 'Zeigen'], ['mindenki', 'everyone', 'alle'], ['🗺️ Térkép', '🗺️ Map', '🗺️ Karte'], ['Bőrklinika', 'Dermatology Clinic', 'Hautklinik'],
  ['Még nincs feltöltött segédanyag.', 'No materials have been uploaded yet.', 'Noch keine Materialien vorhanden.'],
  ['Általános segédanyagok', 'General materials', 'Allgemeine Materialien'],
  ['Videó', 'Video', 'Video'], ['Egyéb', 'Other', 'Sonstiges'], ['Link megnyitása', 'Open link', 'Link öffnen'], ['Megnyitás / mentés', 'Open / save', 'Öffnen / speichern'],
  ['PDF megnyitása', 'Open PDF', 'PDF öffnen'], ['Mentés / megnyitás', 'Save / open', 'Speichern / öffnen'], ['Megosztás / megnyitás másik appban', 'Share / open in another app', 'Teilen / in anderer App öffnen'],
  ['Próbáld újra', 'Try again', 'Erneut versuchen'], ['A tételsor még nincs feltöltve.', 'The exam topics have not been uploaded yet.', 'Die Prüfungsthemen wurden noch nicht hochgeladen.'],
  ['Tételsor PDF mentése / megnyitása', 'Save / open the exam topics PDF', 'Prüfungsthemen als PDF speichern / öffnen'],
  ['Még nem kaptál üzenetet.', 'You have no messages yet.', 'Du hast noch keine Nachrichten.'], ['Új üzenet', 'New message', 'Neue Nachricht'], ['Mindenkinek', 'To everyone', 'An alle'],
  ['Reggeli email', 'Morning e-mail', 'Morgen-E-Mail'],
  ['A gomb megnyitja az űrlapot: a módosításhoz küldd be. Leiratkozás után újabb beolvasás nem kapcsolja vissza a levelet.', 'The button opens the form: submit it to make the change. After unsubscribing, scanning again does not turn the e-mail back on.', 'Die Taste öffnet das Formular: Sende es ab, um die Änderung zu speichern. Nach dem Abmelden schaltet erneutes Scannen die E-Mail nicht wieder ein.'],
  ['Nem kérek reggeli összefoglaló emailt', 'Stop the morning summary e-mail', 'Morgen-E-Mail abbestellen'],
  ['Mégis kérem a reggeli emailt', 'Send me the morning e-mail again', 'Morgen-E-Mail wieder erhalten'],
  ['Az app letöltése', 'Get the app', 'App herunterladen'],
  ['Mutasd meg a kódot: a telefon kamerájával beolvasva megnyílik az app.', 'Show this code: scanning it with a phone camera opens the app.', 'Zeige den Code: Mit der Handykamera gescannt öffnet er die App.'],
  ['▦ QR-kód az app letöltéséhez', '▦ QR code to get the app', '▦ QR-Code zum Herunterladen'], ['A QR-kódhoz most internet kell.', 'You need an internet connection for the QR code.', 'Für den QR-Code wird Internet benötigt.'],
  ['Hozzáadás a főképernyőhöz', 'Add to home screen', 'Zum Startbildschirm hinzufügen'],
  ['Az app ikonja a telefon kezdőképernyőjére kerül, és onnan appként nyílik meg.', 'The app icon is placed on your home screen and opens like an app.', 'Das App-Symbol erscheint auf dem Startbildschirm und öffnet sich wie eine App.'],
  ['Mutasd a lépéseket', 'Show the steps', 'Schritte anzeigen'], ['⬇ Hozzáadás', '⬇ Add', '⬇ Hinzufügen'], ['⬇ Hozzáadás a főképernyőhöz', '⬇ Add to home screen', '⬇ Zum Startbildschirm'],
  ['Tedd a főképernyőre, és appként nyílik meg.', 'Add it to your home screen and it opens like an app.', 'Lege sie auf den Startbildschirm, dann öffnet sie sich wie eine App.'], ['Most nem', 'Not now', 'Jetzt nicht'],
  ['Hozzáadás iPhone-on', 'Adding on iPhone', 'Hinzufügen auf dem iPhone'], ['Értem', 'Got it', 'Verstanden'], ['Hozzáadás', 'Add', 'Hinzufügen'],
  ['Koppints a Megosztás ikonra (négyzet felfelé mutató nyíllal), vagy előbb a ••• gombra.', 'Tap the Share icon (square with an upward arrow), or first the ••• button.', 'Tippe auf das Teilen-Symbol (Quadrat mit Pfeil nach oben) oder zuerst auf •••.'],
  ['Válaszd a „Főképernyőhöz adás” lehetőséget.', 'Choose “Add to Home Screen”.', 'Wähle „Zum Home-Bildschirm“.'], ['Jobb felül koppints a „Hozzáadás” gombra.', 'Tap “Add” at the top right.', 'Tippe oben rechts auf „Hinzufügen“.'],
  ['Ha Messengerből vagy e-mailből nyitottad meg, először válaszd a „Megnyitás Safariban” lehetőséget.', 'If you opened it from Messenger or e-mail, first choose “Open in Safari”.', 'Wenn du sie aus Messenger oder E-Mail geöffnet hast, wähle zuerst „In Safari öffnen“.'],
  ['📷 Jelenléti QR-kód beolvasása', '📷 Scan attendance QR code', '📷 Anwesenheits-QR-Code scannen'], ['Jelenléti QR-kód beolvasása', 'Scan attendance QR code', 'Anwesenheits-QR-Code scannen'],
  ['A kamera az óra napján használható.', 'The camera can be used on the day of the class.', 'Die Kamera kann am Tag der Veranstaltung verwendet werden.'],
  ['QR-kód beolvasása', 'Scan QR code', 'QR-Code scannen'], ['Irányítsd a kamerát a kivetített kódra.', 'Point the camera at the projected code.', 'Richte die Kamera auf den projizierten Code.'],
  ['A kamera nem indítható el. Engedélyezd a kamerahasználatot a böngésző beállításaiban, majd próbáld újra.', 'The camera cannot be started. Allow camera access in your browser settings and try again.', 'Die Kamera kann nicht gestartet werden. Erlaube den Kamerazugriff in den Browser-Einstellungen und versuche es erneut.'],
  ['Ez nem jelenléti QR-kód.', 'This is not an attendance QR code.', 'Das ist kein Anwesenheits-QR-Code.'],
  ['Ez a kód már lejárt. Olvasd be a most kivetített kódot (és ellenőrizd a telefon óráját).', 'This code has expired. Scan the code currently projected (and check your phone’s clock).', 'Dieser Code ist abgelaufen. Scanne den aktuell angezeigten Code (und prüfe die Uhr deines Handys).'],
  ['Ez a kód nem a mai órához tartozik.', 'This code does not belong to a class today.', 'Dieser Code gehört nicht zu einer heutigen Veranstaltung.'],
  ['Ez a kód nem a te alcsoportod órájához tartozik.', 'This code belongs to another subgroup’s class.', 'Dieser Code gehört zu einer anderen Untergruppe.'],
  ['Kód beolvasva', 'Code scanned', 'Code gescannt'], ['1. Jelenléti űrlap megnyitása', '1. Open the attendance form', '1. Anwesenheitsformular öffnen'], ['2. Beküldtem', '2. I have submitted it', '2. Abgesendet'], ['Később', 'Later', 'Später'],
  ['Küldd be a jelenléti űrlapot, majd térj vissza ide: az achievment magától megérkezik. A jelenlétet csak a beküldött űrlap igazolja.', 'Submit the attendance form, then come back here: the achievement arrives automatically. Only a submitted form confirms your attendance.', 'Sende das Anwesenheitsformular ab und komm dann hierher zurück: Die Auszeichnung erscheint automatisch. Nur ein abgesendetes Formular bestätigt die Anwesenheit.'],
  ['Próba – ez nem kerül a gyűjteményedbe', 'Test – this is not added to your collection', 'Test – kommt nicht in deine Sammlung'],
  ['Beküldve. Ehhez az órához nem jár achievment.', 'Submitted. There is no achievement for this class.', 'Abgesendet. Für diese Veranstaltung gibt es keine Auszeichnung.'],
  ['Ezt az órát már teljesítetted.', 'You have already completed this class.', 'Diese Veranstaltung hast du bereits abgeschlossen.'],
  ['Az első teljesített órád!', 'Your first completed class!', 'Deine erste abgeschlossene Veranstaltung!'], ['Mérföldkő!', 'Milestone!', 'Meilenstein!'],
  ['Még nem szerezted meg', 'Not earned yet', 'Noch nicht erhalten'], ['Az eredményeid ezen a készüléken tárolódnak.', 'Your results are stored on this device.', 'Deine Ergebnisse werden auf diesem Gerät gespeichert.'],
  ['Az órák egyharmada megvan', 'One third of the classes done', 'Ein Drittel der Veranstaltungen geschafft'], ['Az órák kétharmada megvan', 'Two thirds of the classes done', 'Zwei Drittel der Veranstaltungen geschafft'], ['Minden óra megvan', 'All classes done', 'Alle Veranstaltungen geschafft'],
  ['⭐ Achievment az oktatónak', '⭐ Award for the lecturer', '⭐ Auszeichnung für die Lehrperson'], ['Az oktató most nem fogad achievmentet.', 'The lecturer is not accepting awards at the moment.', 'Die Lehrperson nimmt derzeit keine Auszeichnungen an.'],
  ['Most nem érhető el (nincs internet?).', 'Not available right now (no internet?).', 'Derzeit nicht verfügbar (kein Internet?).'],
  ['Küldés', 'Send', 'Senden'], ['Küldés…', 'Sending…', 'Wird gesendet…'], ['Elküldve, köszönjük!', 'Sent, thank you!', 'Gesendet, danke!'],
  ['Próba óra', 'Test class', 'Testveranstaltung'],
  ['Nem késtél el!', 'You were on time!', 'Du warst pünktlich!'], ['Szuper volt az óra!', 'Great class!', 'Super Stunde!'], ['Új dolgokat tanultam!', 'I learned new things!', 'Ich habe Neues gelernt!'],
  ['Érdekes beteget láttunk!', 'We saw an interesting patient!', 'Wir haben einen interessanten Fall gesehen!'], ['Jól magyarázol!', 'You explain well!', 'Du erklärst gut!'], ['Nem hadarsz!', 'You don’t rush your words!', 'Du sprichst nicht zu schnell!'],
  ['Lényegre törő!', 'Straight to the point!', 'Auf den Punkt!'], ['Hasznos volt!', 'It was useful!', 'Es war nützlich!'], ['Jó válaszokat kaptam a kérdéseimre!', 'My questions were answered well!', 'Meine Fragen wurden gut beantwortet!'],
  ['Ötletes megoldások!', 'Clever solutions!', 'Einfallsreiche Lösungen!'], ['Erre még nem is gondoltam!', 'I had never thought of that!', 'Daran hatte ich noch nie gedacht!'], ['Több órát veled!', 'More classes with you!', 'Mehr Stunden mit dir!'],
  ['Jó a humorod!', 'Great sense of humour!', 'Toller Humor!'], ['Ilyen orvos szeretnék lenni!', 'I want to be a doctor like you!', 'So ein Arzt möchte ich werden!'], ['Ha nem te, akkor ki?', 'If not you, then who?', 'Wenn nicht du, wer dann?'],
  ['Ezt az órát rád szabták!', 'This class was made for you!', 'Diese Stunde ist wie für dich gemacht!'],
];
// változó részt tartalmazó feliratok: [minta, angol, német]; a $1… a magyar szöveg megfelelő darabja
const PATTERNS = [
  [/^Visszaállítva: (\d+) óra$/, 'Restored: $1 classes', 'Wiederhergestellt: $1 Veranstaltungen'],
  [/^(.+) mutatása a térképen$/, 'Show $1 on the map', '$1 auf der Karte zeigen'],
  [/^Blokk (\d+)$/, 'Block $1', 'Block $1'],
  [/^(.+) · Mindenkinek$/, '$1 · To everyone', '$1 · An alle'],
  [/^Következő óra: (.+)$/, 'Next class: $1', 'Nächste Veranstaltung: $1'],
  [/^📎 Anyagok \((\d+)\)$/, '📎 Materials ($1)', '📎 Materialien ($1)'],
  [/^Új üzenetek \((\d+)\)$/, 'New messages ($1)', 'Neue Nachrichten ($1)'],
  [/^(\S+) Videó( \(\d+\))?$/, '$1 Video$2', '$1 Video$2'], [/^(\S+) Egyéb( \(\d+\))?$/, '$1 Other$2', '$1 Sonstiges$2'],
  [/^Videó lejátszása \((.+)\)$/, 'Play video ($1)', 'Video abspielen ($1)'], [/^Hang lejátszása \((.+)\)$/, 'Play audio ($1)', 'Audio abspielen ($1)'], [/^Fájl megnyitása \((.+)\)$/, 'Open file ($1)', 'Datei öffnen ($1)'],
  [/^Teljesítve · (.+)$/, 'Completed · $1', 'Abgeschlossen · $1'], [/^Jelenléti QR-kód beolvasása: (.+)$/, 'Scan attendance QR code: $1', 'Anwesenheits-QR-Code scannen: $1'],
  [/^(\d+) teljesített óra!$/, '$1 classes completed!', '$1 Veranstaltungen abgeschlossen!'], [/^Új achievment: (.+)$/, 'New achievement: $1', 'Neue Auszeichnung: $1'],
  [/^Az órák (egyharmada|kétharmada): (\d+) \/ (\d+)$/, 'Classes: $2 / $3', 'Veranstaltungen: $2 / $3'], [/^Minden óra: (\d+) \/ (\d+)$/, 'All classes: $1 / $2', 'Alle Veranstaltungen: $1 / $2'],
  [/^⭐ Értékeld: (.+)$/, '⭐ Rate: $1', '⭐ Bewerte: $1'], [/^Achievment – (.+)$/, 'Award – $1', 'Auszeichnung – $1'],
  [/^(.+) · legfeljebb (\d+) választható, nem kötelező$/, '$1 · choose up to $2, optional', '$1 · höchstens $2 wählbar, freiwillig'],
  [/^Kiválasztva: (.+)$/, 'Selected: $1', 'Ausgewählt: $1'], [/^Legfeljebb (\d+) választható\. Vedd le az egyik jelölést\.$/, 'You can choose up to $1. Remove one first.', 'Höchstens $1 wählbar. Entferne zuerst eine Auswahl.'],
  [/^Nem sikerült elküldeni \((.+)\)\. Próbáld újra\.$/, 'Could not send ($1). Try again.', 'Senden fehlgeschlagen ($1). Versuche es erneut.'],
  [/^(A|B|G|Tx) épület$/, 'Building $1', 'Gebäude $1'], [/^(A|B|G|Tx) épület, földszint$/, 'Building $1, ground floor', 'Gebäude $1, Erdgeschoss'],
  [/^(A|B|G|Tx) épület, magasföldszint$/, 'Building $1, raised ground floor', 'Gebäude $1, Hochparterre'], [/^(A|B|G|Tx) épület, 2\. emelet$/, 'Building $1, 2nd floor', 'Gebäude $1, 2. Stock'],
  [/^(A|B|G|Tx) épület, 2\. emelet, déli szárny$/, 'Building $1, 2nd floor, south wing', 'Gebäude $1, 2. Stock, Südflügel'], [/^(A|B|G|Tx) épület, 2\. emelet, északi szárny$/, 'Building $1, 2nd floor, north wing', 'Gebäude $1, 2. Stock, Nordflügel'],
  [/^Nem sikerült betölteni az órarendet\. (.*)$/, 'The timetable could not be loaded. $1', 'Der Stundenplan konnte nicht geladen werden. $1'],
];
const WORD_MAP = new Map(WORDS.map(([hu, en, de]) => [hu, { en, de }]));
function tr(text) {
  if (uiLang === 'hu' || !text) return text;
  const [, lead, core, tail] = String(text).match(/^(\s*)([\s\S]*?)(\s*)$/);
  const word = WORD_MAP.get(String(text)) || WORD_MAP.get(core);
  if (word) return WORD_MAP.has(String(text)) ? word[uiLang] : lead + word[uiLang] + tail;
  for (const [re, en, de] of PATTERNS) if (re.test(core)) return lead + core.replace(re, uiLang === 'en' ? en : de) + tail;
  return text;
}

// A megjelenő szövegeket figyeli és fordítja; az eredeti magyar szöveget megjegyzi, hogy nyelvváltáskor visszaállítható legyen.
const ATTRS = ['placeholder', 'title', 'aria-label'];
const originals = new WeakMap();
function translateNode(node, key, get, set) {
  let seen = originals.get(node);
  if (!seen) originals.set(node, seen = {});
  const now = get();
  if (!seen[key] || seen[key].out !== now) seen[key] = { hu: now };
  const out = tr(seen[key].hu);
  seen[key].out = out;
  if (out !== now) set(out);
}
function translateTree(root) {
  if (root.nodeType === 3) return translateNode(root, 'text', () => root.nodeValue, v => root.nodeValue = v);
  if (root.nodeType !== 1 || /^(SCRIPT|STYLE|SVG|CANVAS)$/i.test(root.nodeName)) return;
  for (const a of ATTRS) if (root.hasAttribute(a)) translateNode(root, a, () => root.getAttribute(a), v => root.setAttribute(a, v));
  for (const child of root.childNodes) translateTree(child);
}
function setLang(lang) {
  uiLang = PROGRAMS[lang] ? lang : 'hu';
  document.documentElement.lang = uiLang;
  document.title = tr('Belgyógyászat 5. év');
  translateTree(document.body);
}
new MutationObserver(list => {
  for (const m of list) {
    if (m.type === 'childList') m.addedNodes.forEach(translateTree);
    else if (m.type === 'characterData') translateTree(m.target);
    else translateTree(m.target);
  }
}).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
setLang(studentLang());
