/* =========================================================
   1. USTAWIENIA WYGLĄDU STRONY
========================================================= */

function zastosujUstawieniaWygladu() {
    const trescStrony = document.querySelector(".tresc-strony");
    const ukladStrony = document.querySelector(".uklad-strony");

    if (!trescStrony || !ukladStrony) return;

    const rozmiarTekstu = localStorage.getItem("rozmiarTekstu") || "normalny";
    const szerokoscStrony = localStorage.getItem("szerokoscStrony") || "standardowa";
    const kolorStrony = localStorage.getItem("kolorStrony") || "jasny";

    // Rozmiar tekstu
    trescStrony.classList.remove("tekst-maly", "tekst-duzy");

    if (rozmiarTekstu === "maly") {
        trescStrony.classList.add("tekst-maly");
    } else if (rozmiarTekstu === "duzy") {
        trescStrony.classList.add("tekst-duzy");
    }

    // Szerokość strony
    ukladStrony.classList.remove("strona-szeroka");

    if (szerokoscStrony === "szeroka") {
        ukladStrony.classList.add("strona-szeroka");
    }

    // Jasny / ciemny motyw
    document.body.classList.toggle("tryb-ciemny", kolorStrony === "ciemny");

    // Synchronizacja przycisków wyboru
    document.querySelectorAll('input[name="rozmiar"]').forEach(radio => {
        radio.checked = radio.value === rozmiarTekstu;
    });

    document.querySelectorAll('input[name="szerokosc"]').forEach(radio => {
        radio.checked = radio.value === szerokoscStrony;
    });

    document.querySelectorAll('input[name="kolor"]').forEach(radio => {
        radio.checked = radio.value === kolorStrony;
    });
}


// Zapisywanie ustawień po zmianie
document.addEventListener("change", function (event) {
    const element = event.target;

    if (element.matches('input[name="rozmiar"]')) {
        localStorage.setItem("rozmiarTekstu", element.value);
        zastosujUstawieniaWygladu();
    }

    if (element.matches('input[name="szerokosc"]')) {
        localStorage.setItem("szerokoscStrony", element.value);
        zastosujUstawieniaWygladu();
    }

    if (element.matches('input[name="kolor"]')) {
        localStorage.setItem("kolorStrony", element.value);
        zastosujUstawieniaWygladu();
    }
});


/* =========================================================
   2. PANEL WYGLĄDU
========================================================= */

document.addEventListener("click", function (event) {
    if (event.target.closest("#menu-toggle")) {
        document.getElementById("panel-menu")?.classList.toggle("otwarte");
    }

    const panelWygladu = document.getElementById("panel-wygladu");

    if (!panelWygladu) return;

    if (event.target.closest("#wyglad-toggle")) {
        panelWygladu.classList.toggle("otwarty");
    }

    if (event.target.closest("#zamknij-wyglad")) {
        panelWygladu.classList.remove("otwarty");
    }
});


/* =========================================================
   3. MENU NARZĘDZIA
========================================================= */

document.addEventListener("click", function (event) {
    const przycisk = event.target.closest(".narzedzia-button");
    const panel = document.getElementById("panel-narzedzi");

    if (!przycisk || !panel) return;

    panel.classList.toggle("otwarte");
});



/* =========================================================
   4. INFORMACJE O UŻYTKOWNIKU
========================================================= */

// Live Server korzysta z portu 5500, a na serwerze frontend i API maja wspolny adres.
const API_URL = window.location.port === "5500"
    ? `${window.location.protocol}//${window.location.hostname}:3000`
    : window.location.origin;

let zalogowanyUzytkownik = null;
let sprawdzenieSesji = Promise.resolve();

function pokazZalogowanegoUzytkownika(nick) {
    const przyciskRejestracji = document.getElementById("utworzenie-k");
    const przyciskLogowania = document.getElementById("logowanie-k");
    const nickUzytkownika = document.getElementById("nick-uzytkownika");
    const przyciskWylogowania = document.getElementById("wyloguj");
    const mojeArtykuly = document.getElementById("moje-artykuly");
    const doAkceptacji = document.getElementById("do-akceptacji");
    const zalogowany = Boolean(nick);

    if (przyciskRejestracji) przyciskRejestracji.hidden = zalogowany;
    if (przyciskLogowania) przyciskLogowania.hidden = zalogowany;

    if (nickUzytkownika) {
        nickUzytkownika.textContent = nick || "";
        nickUzytkownika.hidden = !zalogowany;
    }

    if (przyciskWylogowania) przyciskWylogowania.hidden = !zalogowany;
    if (mojeArtykuly) mojeArtykuly.hidden = !zalogowany;
    if (doAkceptacji) doAkceptacji.hidden = !zalogowany || !zalogowanyUzytkownik?.is_admin;
    ustawLinkCzytaj();
}

async function pobierzSesje() {
    const odpowiedz = await fetch(API_URL + "/me", {
        credentials: "include",
        cache: "no-store"
    });

    if (odpowiedz.status === 401) {
        zalogowanyUzytkownik = null;
    } else {
        const dane = await odpowiedz.json();
        if (!odpowiedz.ok) {
            throw new Error(dane.error || "Nie udało się sprawdzić konta.");
        }
        zalogowanyUzytkownik = dane.user;
    }

    pokazZalogowanegoUzytkownika(zalogowanyUzytkownik?.username);
    return zalogowanyUzytkownik;
}

async function wyslijJSON(endpoint, dane, metoda = "POST") {
    const odpowiedz = await fetch(API_URL + endpoint, {
        method: metoda,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dane)
    });

    const wynik = await odpowiedz.json().catch(() => ({}));
    if (!odpowiedz.ok) {
        throw new Error(wynik.error || "Nie udało się wykonać operacji.");
    }
    return wynik;
}

window.addEventListener("pageshow", function (event) {
    if (event.persisted) {
        sprawdzenieSesji = pobierzSesje().catch(() => {});
    }
});

document.addEventListener("submit", async function (event) {
    const formularz = event.target;
    if (formularz.id !== "formularz-logowania" &&
        formularz.id !== "formularz-rejestracji") return;

    event.preventDefault();

    const przycisk = formularz.querySelector('button[type="submit"]');
    if (przycisk.disabled) return;

    const komunikat = formularz.querySelector('[role="status"]');
    const dane = new FormData(formularz);
    const rejestracja = formularz.id === "formularz-rejestracji";
    const haslo = dane.get("password");

    komunikat.textContent = "";
    przycisk.disabled = true;

    try {
        if (rejestracja) {
            if (haslo !== dane.get("password_confirmation")) {
                throw new Error("Podane hasła muszą być takie same.");
            }
            if (Array.from(haslo).length < 15 ||
                new TextEncoder().encode(haslo).length > 72) {
                throw new Error("Hasło musi mieć co najmniej 15 znaków i maksymalnie 72 bajty.");
            }
        }

        await sprawdzenieSesji;

        if (rejestracja) {
            await wyslijJSON("/register", {
                username: dane.get("username").trim(),
                email: dane.get("email").trim(),
                password: haslo
            });
            window.location.assign("account_login.html?registered=1");
        } else {
            await wyslijJSON("/login", {
                email: dane.get("email").trim(),
                password: haslo,
                remember: dane.has("zapamietaj")
            });
            const uzytkownik = await pobierzSesje();
            if (!uzytkownik) {
                throw new Error("Nie udało się zapisać sesji. Sprawdź ustawienia ciasteczek i adres backendu.");
            }
            window.location.assign("main_page.html");
        }
    } catch (error) {
        komunikat.textContent = error instanceof TypeError
            ? "Nie można połączyć się z backendem. Sprawdź, czy jest uruchomiony."
            : error.message;
    } finally {
        przycisk.disabled = false;
    }
});

document.addEventListener("click", async function (event) {
    const przycisk = event.target.closest("#wyloguj");
    if (!przycisk || przycisk.disabled) return;

    const komunikat = document.getElementById("komunikat-konta");
    komunikat.hidden = true;
    przycisk.disabled = true;

    try {
        await sprawdzenieSesji;
        await wyslijJSON("/logout", {});
        zalogowanyUzytkownik = null;
        pokazZalogowanegoUzytkownika(null);
        window.location.assign("main_page.html");
    } catch (error) {
        komunikat.textContent = error instanceof TypeError
            ? "Nie można połączyć się z backendem."
            : error.message;
        komunikat.hidden = false;
    } finally {
        przycisk.disabled = false;
    }
});


/* =========================================================
   5. DANE ZDJĘĆ ARTYKUŁU
========================================================= */

const obrazyArtykulu = new Map();
let licznikObrazow = 0;

let zapisywanyArtykulID = null;
let ostatniZapisArtykulu = null;
let trwaZapisArtykulu = false;

function odczytajObraz(znacznik) {
    if (/^\d+$/.test(znacznik)) {
        return obrazyArtykulu.get(Number(znacznik));
    }

    try {
        const pola = znacznik.split("|").map(decodeURIComponent);
        if (pola.length !== 4) return null;
        const [adres, opis, podpis, polozenie] = pola;
        return { adres, opis, podpis, polozenie };
    } catch {
        return null;
    }
}

// Po uploadzie adres pliku i jego opis staja sie czescia tresci artykulu.
function zapiszZnacznikiObrazow(tresc) {
    return tresc.replace(/\[\[OBRAZ:(\d+)\]\]/g, function (znacznik, id) {
        const obraz = obrazyArtykulu.get(Number(id));
        if (!obraz) {
            throw new Error("Nie znaleziono zdjęcia " + id + ". Dodaj je ponownie w edytorze.");
        }
        if (obraz.plik) return znacznik;

        const pola = [obraz.adres, obraz.opis || "", obraz.podpis || "", obraz.polozenie || "srodek"];
        return "[[OBRAZ:" + pola.map(encodeURIComponent).join("|") + "]]";
    });
}

// Po pierwszej edycji starsze zdjecia tez maja swoje miejsce w tresci.
function dodajZnacznikiStarszychZdjec(artykul) {
    if (artykul.images_in_content) return artykul.content;

    const adresy = new Set(
        [...artykul.content.matchAll(/^\s*\[\[OBRAZ:([^\]]+)\]\]\s*$/gm)]
            .map(wynik => odczytajObraz(wynik[1])?.adres)
    );
    let tresc = artykul.content;
    for (const obraz of artykul.images || []) {
        if (adresy.has(obraz.url)) continue;
        const pola = [obraz.url, "", "", "srodek"];
        tresc += "\n[[OBRAZ:" + pola.map(encodeURIComponent).join("|") + "]]\n";
        adresy.add(obraz.url);
    }
    return tresc;
}

function aktualizujListeZdjec() {
    const lista = document.getElementById("zdjecia-w-tresci");
    const pole = document.getElementById("tresc-artykulu");
    if (!lista || !pole) return;

    lista.replaceChildren();
    const znaczniki = new Set(
        [...pole.value.matchAll(/\[\[OBRAZ:([^\]]+)\]\]/g)].map(wynik => wynik[1])
    );
    for (const znacznik of znaczniki) {
        const obraz = odczytajObraz(znacznik);
        if (!obraz) continue;
        const wpis = document.createElement("p");
        const opis = document.createElement("span");
        opis.textContent = (obraz.podpis || obraz.opis || obraz.plik?.name || "Zdjęcie") + " ";
        const usun = document.createElement("button");
        usun.type = "button";
        usun.textContent = "Usuń z artykułu";
        usun.disabled = trwaZapisArtykulu;
        usun.addEventListener("click", function () {
            if (trwaZapisArtykulu) return;
            pole.value = pole.value.replace(/\[\[OBRAZ:([^\]]+)\]\]/g,
                (calosc, id) => id === znacznik ? "" : calosc);
            aktualizujPodglad();
        });
        wpis.append(opis, usun);
        lista.appendChild(wpis);
    }
}

function zablokujEdytor(zablokowany) {
    trwaZapisArtykulu = zablokowany;
    document.querySelectorAll(".edytor-artykulu input, .edytor-artykulu textarea, .edytor-artykulu button, .edytor-artykulu select")
        .forEach(pole => { pole.disabled = zablokowany; });
}

async function zapiszArtykul() {
    if (trwaZapisArtykulu) return;

    const poleTytulu = document.getElementById("tytul-artykulu");
    const poleTresci = document.getElementById("tresc-artykulu");
    const komunikat = document.getElementById("komunikat-artykulu");
    const etykieta = document.getElementById("etykieta-zapisu");
    const title = poleTytulu.value.trim();
    const tresc = poleTresci.value.trim();
    const category = document.getElementById("kategoria-artykulu")?.value || "";

    zablokujEdytor(true);
    etykieta.textContent = "Zapisywanie…";
    komunikat.textContent = "";

    try {
        if (new URLSearchParams(window.location.search).get("id") && !zapisywanyArtykulID) {
            throw new Error("Najpierw wczytaj artykuł. Odśwież stronę, aby ponowić pobieranie.");
        }
        if (Array.from(title).length < 3 || Array.from(title).length > 200) {
            throw new Error("Tytuł musi mieć od 3 do 200 znaków.");
        }
        if (!tresc || Array.from(tresc).length > 100000) {
            throw new Error("Treść musi mieć od 1 do 100000 znaków.");
        }
        if (category && !kategorie.includes(category)) {
            throw new Error("Wybierz kategorię z listy.");
        }

        const trescPoczatkowa = zapiszZnacznikiObrazow(tresc);
        const identyfikatory = new Set(
            [...tresc.matchAll(/\[\[OBRAZ:(\d+)\]\]/g)].map(wynik => Number(wynik[1]))
        );
        const doWyslania = [...identyfikatory]
            .map(id => obrazyArtykulu.get(id))
            .filter(obraz => obraz.plik);

        await sprawdzenieSesji;
        if (!await pobierzSesje()) {
            throw new Error("Zaloguj się, aby zapisać artykuł.");
        }

        if (!zapisywanyArtykulID) {
            const wynik = await wyslijJSON("/articles", {
                title,
                content: trescPoczatkowa,
                category
            });
            zapisywanyArtykulID = wynik.article.id;
            ostatniZapisArtykulu = { title, content: trescPoczatkowa, category };
        } else if (doWyslania.length === 0 &&
                   ostatniZapisArtykulu?.title === title &&
                   ostatniZapisArtykulu?.content === trescPoczatkowa &&
                   ostatniZapisArtykulu?.category === category) {
            komunikat.textContent = "Brak nowych zmian do zapisania.";
            return;
        }

        // Backend przyjmuje do 5 plikow w jednym zadaniu.
        for (let start = 0; start < doWyslania.length; start += 5) {
            const partia = doWyslania.slice(start, start + 5);
            const formularz = new FormData();
            partia.forEach(obraz => formularz.append("images", obraz.plik));

            komunikat.textContent = "Wysyłanie zdjęć " +
                (start + 1) + "–" + (start + partia.length) + " z " + doWyslania.length + "…";

            const odpowiedz = await fetch(API_URL + "/articles/" + zapisywanyArtykulID + "/images", {
                method: "POST",
                credentials: "include",
                body: formularz
            });
            const wynik = await odpowiedz.json().catch(() => ({}));
            if (!odpowiedz.ok) {
                throw new Error(wynik.error || "Nie udało się wysłać zdjęć.");
            }
            if (!Array.isArray(wynik.images) || wynik.images.length !== partia.length) {
                throw new Error("Backend zwrócił nieprawidłową listę zdjęć.");
            }

            partia.forEach(function (obraz, indeks) {
                const adresPodgladu = obraz.adres;
                obraz.adres = wynik.images[indeks].url;
                obraz.plik = null;
                URL.revokeObjectURL(adresPodgladu);
            });
            aktualizujPodglad();
        }

        const content = zapiszZnacznikiObrazow(tresc);
        if (Array.from(content).length > 100000) {
            throw new Error("Treść wraz z opisami zdjęć przekracza 100000 znaków. Skróć ją i ponów zapis.");
        }

        if (ostatniZapisArtykulu.title !== title || ostatniZapisArtykulu.content !== content ||
            ostatniZapisArtykulu.category !== category) {
            await wyslijJSON("/articles/" + zapisywanyArtykulID, { title, content, category }, "PUT");
            ostatniZapisArtykulu = { title, content, category };
        }

        poleTytulu.value = title;
        poleTresci.value = content;
        aktualizujPodglad();

        const adres = new URL(window.location.href);
        adres.searchParams.set("id", zapisywanyArtykulID);
        window.history.replaceState(null, "", adres);
        wyswietlanyArtykulID = zapisywanyArtykulID;
        historiaDostepna = true;
        ustawLinkCzytaj();

        komunikat.textContent = "Zapisano artykuł nr " + zapisywanyArtykulID +
            ". Oczekuje na akceptację administratora.";
    } catch (error) {
        const blad = error instanceof TypeError
            ? "Nie można połączyć się z backendem."
            : error.message;
        komunikat.textContent = zapisywanyArtykulID
            ? "Artykuł nr " + zapisywanyArtykulID + " istnieje już w bazie. " + blad +
              " Możesz ponowić zapis na tej stronie."
            : blad;
    } finally {
        zablokujEdytor(false);
        etykieta.textContent = zapisywanyArtykulID ? "Zapisz zmiany" : "Wyślij do akceptacji";
    }
}

async function wczytajArtykulDoEdycji() {
    const id = new URLSearchParams(window.location.search).get("id");
    if (!id) return;

    const komunikat = document.getElementById("komunikat-artykulu");
    zablokujEdytor(true);
    try {
        if (!/^[1-9]\d*$/.test(id)) throw new Error("Nieprawidłowy numer artykułu.");
        await sprawdzenieSesji;

        const odpowiedz = await fetch(API_URL + "/articles/" + id + "/edit", {
            credentials: "include",
            cache: "no-store"
        });
        const wynik = await odpowiedz.json();
        if (!odpowiedz.ok) throw new Error(wynik.error || "Nie udało się pobrać artykułu.");

        const artykul = wynik.article;
        zapisywanyArtykulID = artykul.id;
        ostatniZapisArtykulu = { title: artykul.title, content: artykul.content, category: artykul.category || "" };
        document.getElementById("tytul-artykulu").value = artykul.title;
        document.getElementById("tresc-artykulu").value = artykul.content;
        const poleKategorii = document.getElementById("kategoria-artykulu");
        if (poleKategorii) poleKategorii.value = artykul.category || "";

        // Obsluga starszych znacznikow zawierajacych ID zdjecia z bazy.
        for (const obraz of artykul.images || []) {
            obrazyArtykulu.set(obraz.id, { adres: obraz.url, polozenie: "srodek" });
            licznikObrazow = Math.max(licznikObrazow, obraz.id);
        }
        document.getElementById("tresc-artykulu").value = dodajZnacznikiStarszychZdjec(artykul);

        document.getElementById("etykieta-zapisu").textContent = "Zapisz zmiany";
        wyswietlanyArtykulID = artykul.id;
        historiaDostepna = true;
        ustawLinkCzytaj();
        const naglowek = document.querySelector(".tworzenie-artykulu h1");
        const opis = document.querySelector(".opis-tworzenia");
        if (naglowek) naglowek.textContent = "Edytowanie artykułu";
        if (opis) opis.textContent = "Zmień tytuł lub treść. Zapisana edycja będzie wymagała ponownej akceptacji administratora.";
        document.title = "Edytowanie: " + artykul.title + " — Dynamopedia";
        komunikat.textContent = "Wczytano artykuł nr " + artykul.id +
            (artykul.status === "pending" ? ". Oczekuje na akceptację." : ".");
        aktualizujPodglad();
    } catch (error) {
        komunikat.textContent = error instanceof TypeError
            ? "Nie można połączyć się z backendem."
            : error.message;
    } finally {
        zablokujEdytor(false);
    }
}

document.addEventListener("click", function (event) {
    if (event.target.closest("#zapisz-artykul")) zapiszArtykul();
});


/* =========================================================
   6. POMOCNICZE FUNKCJE EDYTORA
========================================================= */

// Wstawianie tekstu w miejscu kursora
function wstawTekstDoEdytora(tekst) {
    const pole = document.getElementById("tresc-artykulu");

    if (!pole) return;

    const start = pole.selectionStart;
    const koniec = pole.selectionEnd;

    pole.setRangeText(tekst, start, koniec, "end");

    pole.focus();
    aktualizujPodglad();
}


// Zabezpieczenie tekstu przed interpretacją jako HTML
function zabezpieczHTML(tekst) {
    return String(tekst).replace(/[&<>"]/g, znak => {
        const znaki = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;"
        };

        return znaki[znak];
    });
}


// Sprawdzenie bezpiecznego adresu internetowego
function bezpiecznyAdres(adres) {
    try {
        const url = new URL(adres);

        return ["http:", "https:"].includes(url.protocol)
            ? url.href
            : null;
    } catch {
        return null;
    }
}


/* =========================================================
   7. FORMATOWANIE TEKSTU
========================================================= */

function formatujTekst(tekst) {
    let wynik = zabezpieczHTML(tekst);

    // Pogrubienie
    wynik = wynik.replace(
        /'''([\s\S]+?)'''/g,
        "<strong>$1</strong>"
    );

    // Kursywa
    wynik = wynik.replace(
        /''([\s\S]+?)''/g,
        "<em>$1</em>"
    );

    // Podkreślenie
    wynik = wynik.replace(
        /&lt;u&gt;([\s\S]+?)&lt;\/u&gt;/g,
        "<u>$1</u>"
    );

    // Linki wewnętrzne Dynamopedii [[Tytuł|opis]] lub [[Tytuł]]
    wynik = wynik.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, function (_, tytulHTML, opis) {
        const tytul = tytulHTML.trim()
            .replace(/&amp;/g, "&")
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/&quot;/g, '"');

        const etykieta = (opis || tytulHTML).trim();

        if (!tytul) return "";

        const adres = "main_page.html?tytul=" + encodeURIComponent(tytul);

        return `<a href="${adres}">${etykieta}</a>`;
    });

    // Linki: [https://adres.pl opis]
    wynik = wynik.replace(
        /\[(https?:\/\/[^\s\]]+)(?:\s+([^\]]+))?\]/g,
        function (_, adres, opis) {
            const bezpiecznyURL = bezpiecznyAdres(adres);

            if (!bezpiecznyURL) {
                return opis || adres;
            }

            return `<a href="${zabezpieczHTML(bezpiecznyURL)}" target="_blank" rel="noopener noreferrer">${opis || adres}</a>`;
        }
    );

    return wynik;
}


/* =========================================================
   8. PRZYGOTOWANIE PODGLĄDU ARTYKUŁU
========================================================= */

function przygotujPodglad(tekst) {
    const linie = tekst.split("\n");

    let wynik = "";
    let listaOtwarta = false;
    let sekcjaZdjeciaOtwarta = false;

    function zamknijListe() {
        if (listaOtwarta) {
            wynik += "</ul>";
            listaOtwarta = false;
        }
    }

    function zamknijSekcjeZdjecia() {
        if (sekcjaZdjeciaOtwarta) {
            wynik += "</div>";
            sekcjaZdjeciaOtwarta = false;
        }
    }

    linie.forEach(linia => {
        const tresc = linia.trim();

        // Pusta linia
        if (!tresc) {
            zamknijListe();
            return;
        }

        // Znacznik zdjęcia
        const znacznikZdjecia = tresc.match(/^\[\[OBRAZ:([^\]]+)\]\]$/);

        if (znacznikZdjecia) {
            zamknijListe();

            const obraz = odczytajObraz(znacznikZdjecia[1]);

            if (obraz) {
                const adres = obraz.adres.startsWith("/uploads/")
                    ? new URL(obraz.adres, API_URL).href
                    : obraz.adres;
                const adresZdjecia = obraz.plik && adres.startsWith("blob:")
                    ? adres
                    : bezpiecznyAdres(adres);
                if (!adresZdjecia) return;

                const polozenie = ["lewo", "srodek", "prawo"].includes(obraz.polozenie)
                    ? obraz.polozenie
                    : "srodek";
                const opis = zabezpieczHTML(obraz.opis || "");
                const podpis = obraz.podpis
                    ? `<figcaption>${zabezpieczHTML(obraz.podpis)}</figcaption>`
                    : "";

                zamknijSekcjeZdjecia();
                sekcjaZdjeciaOtwarta = true;
                wynik += `
                    <div class="sekcja-zdjecia">
                        <figure class="zdjecie-artykulu polozenie-${polozenie}">
                            <img src="${zabezpieczHTML(adresZdjecia)}"
                                 alt="${opis}">
                            ${podpis}
                        </figure>
                `;
            }

            return;
        }

        // Nagłówki w formacie == tekst ==
        const naglowekWiki = tresc.match(/^==\s*(.*?)\s*==$/);

        if (naglowekWiki) {
            zamknijListe();
            wynik += `<h2>${formatujTekst(naglowekWiki[1])}</h2>`;
            return;
        }

        // Nagłówki w formacie Markdown
        const naglowekMarkdown = tresc.match(/^(#{1,3})\s+(.+)$/);

        if (naglowekMarkdown) {
            zamknijListe();

            const poziom = naglowekMarkdown[1].length + 1;

            wynik += `<h${poziom}>${formatujTekst(naglowekMarkdown[2])}</h${poziom}>`;
            return;
        }

        // Element listy
        if (/^[*-]\s+/.test(tresc)) {
            if (!listaOtwarta) {
                wynik += "<ul>";
                listaOtwarta = true;
            }

            const elementListy = tresc.replace(/^[*-]\s+/, "");

            wynik += `<li>${formatujTekst(elementListy)}</li>`;
            return;
        }

        // Zwykły akapit
        zamknijListe();
        wynik += `<p>${formatujTekst(tresc)}</p>`;
    });

    zamknijListe();
    zamknijSekcjeZdjecia();

    return wynik;
}


/* =========================================================
   9. AUTOMATYCZNA AKTUALIZACJA PODGLĄDU
========================================================= */

function aktualizujPodglad() {
    const poleTytulu = document.getElementById("tytul-artykulu");
    const poleTresci = document.getElementById("tresc-artykulu");

    const podgladTytulu = document.getElementById("podglad-tytulu");
    const podgladTresci = document.getElementById("podglad-tresci");

    if (!poleTytulu || !poleTresci || !podgladTytulu || !podgladTresci) {
        return;
    }

    podgladTytulu.textContent =
        poleTytulu.value.trim() || "Tytuł artykułu";

    podgladTresci.innerHTML =
        przygotujPodglad(poleTresci.value);
    aktualizujListeZdjec();
}


// Aktualizacja podczas pisania
document.addEventListener("input", function (event) {
    if (
        event.target.matches("#tytul-artykulu") ||
        event.target.matches("#tresc-artykulu")
    ) {
        aktualizujPodglad();
    }
});


/* =========================================================
   10. PRZYCISKI FORMATOWANIA
========================================================= */

document.addEventListener("click", function (event) {
    const przycisk = event.target.closest("[data-format]");

    if (!przycisk) return;

    const pole = document.getElementById("tresc-artykulu");

    if (!pole) return;

    const format = przycisk.dataset.format;

    const zaznaczonyTekst = pole.value.substring(
        pole.selectionStart,
        pole.selectionEnd
    );

    let tekstDoWstawienia = "";

    switch (format) {
        case "bold":
            tekstDoWstawienia = `'''${zaznaczonyTekst || "pogrubiony tekst"}'''`;
            break;

        case "italic":
            tekstDoWstawienia = `''${zaznaczonyTekst || "pochylony tekst"}''`;
            break;

        case "underline":
            tekstDoWstawienia = `<u>${zaznaczonyTekst || "podkreślony tekst"}</u>`;
            break;

        case "heading":
            tekstDoWstawienia = `== ${zaznaczonyTekst || "Nagłówek"} ==`;
            break;

        case "list":
            tekstDoWstawienia = `* ${zaznaczonyTekst || "Element listy"}`;
            break;

                    case "internal-link": {
            const tytul = prompt("Podaj tytuł artykułu, do którego ma prowadzić link:");

            if (!tytul || !tytul.trim()) return;

            const opis = prompt(
                "Podaj tekst wyświetlany w linku:",
                zaznaczonyTekst || tytul.trim()
            );

            if (opis === null) return;

            tekstDoWstawienia = `[[${tytul.trim()}|${opis.trim() || tytul.trim()}]]`;
            break;
        }

        case "link": {
            const adres = prompt("Podaj adres strony:");

            if (!adres) return;

            const bezpiecznyURL = bezpiecznyAdres(adres);

            if (!bezpiecznyURL) {
                alert("Podany adres jest nieprawidłowy.");
                return;
            }

            const opis = zaznaczonyTekst || bezpiecznyURL;

            tekstDoWstawienia = `[${bezpiecznyURL} ${opis}]`;
            break;
        }

       case "image": {
            const panelZdjecia = document.getElementById("panel-dodawania-zdjecia");

            if (!panelZdjecia) {
                console.error("Nie znaleziono panelu dodawania zdjęcia!");
                return;
            }

            panelZdjecia.hidden = false;
            panelZdjecia.classList.add("otwarty");

            break;
        }

        default:
            return;
    }

    wstawTekstDoEdytora(tekstDoWstawienia);
});


/* =========================================================
   11. PANEL DODAWANIA ZDJĘĆ
========================================================= */

document.addEventListener("click", function (event) {
    const panel = document.querySelector(".panel-dodawania-zdjecia");

    if (!panel) return;

    // Anulowanie dodawania zdjęcia
    if (event.target.closest("#anuluj-zdjecie")) {
    panel.classList.remove("otwarty");
    panel.hidden = true;
}

    // Dodawanie zdjęcia
    if (event.target.closest("#wstaw-zdjecie")) {
        dodajZdjecie();
    }
});


/* =========================================================
   12. DODAWANIE ZDJĘCIA DO ARTYKUŁU
========================================================= */

function dodajZdjecie() {
    const polePliku = document.getElementById("plik-zdjecia");
    const poleURL = document.getElementById("url-zdjecia");
    const poleOpisu = document.getElementById("opis-zdjecia");
    const polePodpisu = document.getElementById("podpis-zdjecia");
    const polePolozenia = document.getElementById("polozenie-zdjecia");

    if (!polePliku || !poleURL) return;

    const plik = polePliku.files[0];
    const adresURL = poleURL.value.trim();

    let adresZdjecia = "";

    // Zdjęcie z komputera
    if (plik) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(plik.type) &&
            !/\.(jpe?g|png|webp)$/i.test(plik.name)) {
            alert("Wybierz zdjęcie JPG, PNG lub WebP.");
            return;
        }
        if (plik.size === 0 || plik.size > 5 * 1024 * 1024) {
            alert("Zdjęcie musi mieć od 1 bajtu do 5 MiB.");
            return;
        }

        adresZdjecia = URL.createObjectURL(plik);
    }

    // Zdjęcie z adresu internetowego
    else if (adresURL) {
        adresZdjecia = bezpiecznyAdres(adresURL);

        if (!adresZdjecia) {
            alert("Podany adres zdjęcia jest nieprawidłowy.");
            return;
        }
    }

    else {
        alert("Wybierz zdjęcie z komputera lub podaj jego adres URL.");
        return;
    }

    const id = ++licznikObrazow;

    const polozenie = polePolozenia?.value || "srodek";

    obrazyArtykulu.set(id, {
        adres: adresZdjecia,
        plik: plik || null,
        opis: poleOpisu?.value.trim() || "",
        podpis: polePodpisu?.value.trim() || "",
        polozenie: polozenie
    });

    // Wstawienie znacznika zdjęcia do treści
    wstawTekstDoEdytora(`\n[[OBRAZ:${id}]]\n`);

    // Wyczyszczenie formularza
    polePliku.value = "";
    poleURL.value = "";

    if (poleOpisu) poleOpisu.value = "";
    if (polePodpisu) polePodpisu.value = "";

    if (polePolozenia) {
        polePolozenia.value = "srodek";
    }

    // Zamknięcie panelu
    const panel = document.getElementById("panel-dodawania-zdjecia");

    if (panel) {
        panel.classList.remove("otwarty");
        panel.hidden = true;
    }
}


// Odczyt artykułów i wyszukiwanie na istniejącej stronie głównej.
let wyswietlanyArtykulID = null;
let historiaDostepna = false;

// Publiczne pliki frontendu dostępne w widoku źródła.
const plikiZrodlowe = [
    "main_page.html", "account_login.html", "account_creation.html",
    "tworzenie_artykulu.html", "kategorie.html", "kontakt.html",
    "ostatnie_zmiany.html", "o_dynamopedii.html", "polityka.html",
    "pomoc_jak_zaczac.html", "zasady_pisania_artykulow.html",
    "header.html", "navbar.html", "footer.html", "style_program.css", "scripts.js"
];

function uzupelnijWyszukiwarke() {
    const pole = document.querySelector('.wyszukiwarka input[name="q"]');
    if (pole) pole.value = new URLSearchParams(window.location.search).get("q") || "";
}

function ustawLinkCzytaj() {
    const parametry = new URLSearchParams(window.location.search);
    const aktualnyPlik = (window.location.pathname || "/main_page.html").split("/").pop() || "main_page.html";
    const plikZrodla = parametry.get("zrodlo") || aktualnyPlik;
    const link = document.querySelector(".navbar .od-prawej a");
    if (link && wyswietlanyArtykulID) {
        link.href = "main_page.html?id=" + encodeURIComponent(wyswietlanyArtykulID);
    } else if (link) {
        link.href = plikiZrodlowe.includes(plikZrodla) && plikZrodla.endsWith(".html")
            ? plikZrodla : "main_page.html";
    }
    const linkZrodla = document.getElementById("link-zrodla");
    if (linkZrodla) {
        linkZrodla.href = wyswietlanyArtykulID
            ? "main_page.html?zrodlo=artykul&id=" + encodeURIComponent(wyswietlanyArtykulID)
            : "main_page.html?zrodlo=" + encodeURIComponent(plikZrodla);
    }
    const historia = document.getElementById("historia-artykulu");
    const linkHistorii = document.getElementById("link-historii");
    if (historia) historia.hidden = !historiaDostepna || !zalogowanyUzytkownik;
    if (linkHistorii && wyswietlanyArtykulID) {
        linkHistorii.href = "main_page.html?historia=" + encodeURIComponent(wyswietlanyArtykulID);
    }
}

async function pobierzDaneArtykulow(endpoint) {
    const odpowiedz = await fetch(API_URL + endpoint, {
        credentials: "include",
        cache: "no-store"
    });
    const dane = await odpowiedz.json();
    if (!odpowiedz.ok) {
        const blad = new Error(dane.error || "Nie udało się pobrać artykułów.");
        blad.status = odpowiedz.status;
        throw blad;
    }
    return dane;
}

function przyciskiWlasnegoArtykulu(artykul) {
    const przyciski = document.createElement("div");
    przyciski.className = "przyciski-edytora";
    const edytuj = document.createElement("a");
    edytuj.href = "tworzenie_artykulu.html?id=" + encodeURIComponent(artykul.id);
    edytuj.textContent = "Edytuj";
    const usun = document.createElement("button");
    usun.type = "button";
    usun.textContent = "Usuń artykuł";
    const komunikat = document.createElement("span");
    komunikat.setAttribute("role", "status");
    usun.addEventListener("click", () => usunArtykul(artykul, usun, komunikat));
    const historia = document.createElement("a");
    historia.href = "main_page.html?historia=" + encodeURIComponent(artykul.id);
    historia.textContent = "Historia";
    const zrodlo = document.createElement("a");
    zrodlo.href = "main_page.html?zrodlo=artykul&id=" + encodeURIComponent(artykul.id);
    zrodlo.textContent = "Kod źródłowy";
    przyciski.append(edytuj, historia, zrodlo, usun, komunikat);
    return przyciski;
}

async function usunArtykul(artykul, przycisk, komunikat) {
    if (przycisk.disabled) return;
    if (!window.confirm(`Usunąć artykuł „${artykul.title}”? Usunięte zostaną także jego zdjęcia i historia wersji.`)) return;

    przycisk.disabled = true;
    komunikat.textContent = "Usuwanie…";
    try {
        const odpowiedz = await fetch(API_URL + "/articles/" + encodeURIComponent(artykul.id), {
            method: "DELETE",
            credentials: "include"
        });
        if (!odpowiedz.ok) {
            const dane = await odpowiedz.json().catch(() => ({}));
            throw new Error(odpowiedz.status === 401
                ? "Sesja wygasła. Zaloguj się ponownie."
                : dane.error || "Nie udało się usunąć artykułu.");
        }
        window.location.assign("main_page.html?moje=1&usunieto=1");
    } catch (blad) {
        komunikat.textContent = blad instanceof TypeError
            ? "Nie udało się połączyć z backendem. Spróbuj ponownie."
            : blad.message;
        przycisk.disabled = false;
    }
}

// Ten sam wygląd treści dla czytelnika i podglądu administratora.
function przygotujTrescArtykulu(artykul) {
    const tresc = document.createElement("div");
    tresc.className = "tresc-podgladu";

    // Starsze artykuły mogą odwoływać się do zdjęć przez ich ID.
    obrazyArtykulu.clear();
    (artykul.images || []).forEach(obraz => {
        obrazyArtykulu.set(obraz.id, { adres: obraz.url, polozenie: "srodek" });
    });
    tresc.innerHTML = przygotujPodglad(artykul.content);

    // Tylko starsze, jeszcze nieedytowane artykuly mialy zdjecia poza trescia.
    if (artykul.images_in_content) return tresc;

    // Zdjęcia bez znacznika w treści pokaż pod starszym artykułem.
    const pokazaneZdjecia = new Set(
        Array.from(tresc.querySelectorAll("img"), obraz => obraz.src)
    );
    (artykul.images || []).forEach(obraz => {
        const adres = obraz.url.startsWith("/uploads/")
            ? new URL(obraz.url, API_URL).href
            : bezpiecznyAdres(obraz.url);
        if (!adres || pokazaneZdjecia.has(adres)) return;

        const ramka = document.createElement("figure");
        ramka.className = "zdjecie-artykulu polozenie-srodek";
        const zdjecie = document.createElement("img");
        zdjecie.src = adres;
        zdjecie.alt = "Zdjęcie do artykułu: " + artykul.title;
        zdjecie.loading = "lazy";
        ramka.appendChild(zdjecie);
        tresc.appendChild(ramka);
        pokazaneZdjecia.add(adres);
    });
    return tresc;
}

function wyswietlOdczytArtykulu(miejsce, artykul) {
    wyswietlanyArtykulID = artykul.id;
    historiaDostepna = Boolean(zalogowanyUzytkownik &&
        (zalogowanyUzytkownik.id === artykul.author_id || zalogowanyUzytkownik.is_admin));
    ustawLinkCzytaj();
    document.title = artykul.title + " — Dynamopedia";
    const naglowek = document.createElement("h1");
    naglowek.textContent = artykul.title;
    miejsce.replaceChildren(naglowek, przygotujTrescArtykulu(artykul));
    miejsce.appendChild(przygotujKategorieArtykulu(artykul.category));
    if (zalogowanyUzytkownik?.id === artykul.author_id) {
        miejsce.appendChild(przyciskiWlasnegoArtykulu(artykul));
    }
}

async function zaakceptujArtykul(artykul, przycisk, komunikat) {
    if (przycisk.disabled) return;
    przycisk.disabled = true;
    komunikat.textContent = "Akceptowanie…";
    try {
        await wyslijJSON("/admin/articles/" + encodeURIComponent(artykul.id) + "/approve", {
            updated_at: artykul.updated_at
        });
        window.location.assign("main_page.html?moderacja=1&zatwierdzono=1");
    } catch (blad) {
        komunikat.textContent = blad instanceof TypeError
            ? "Nie udało się połączyć z backendem. Spróbuj ponownie."
            : blad.message;
        przycisk.disabled = false;
    }
}

async function wczytajArtykulyDoAkceptacji(glowna) {
    const sekcja = document.createElement("section");
    sekcja.className = "sekcja-glowna panel-akceptacji";
    const naglowek = document.createElement("h1");
    naglowek.textContent = "Artykuły do akceptacji";
    const komunikat = document.createElement("p");
    komunikat.setAttribute("role", "status");
    komunikat.textContent = "Ładowanie…";
    sekcja.append(naglowek, komunikat);
    glowna.replaceChildren(sekcja);
    document.title = "Do akceptacji — Dynamopedia";

    try {
        await sprawdzenieSesji;
        if (!zalogowanyUzytkownik) throw new Error("Zaloguj się jako administrator.");
        if (!zalogowanyUzytkownik.is_admin) throw new Error("Wymagane uprawnienia administratora.");

        const page = new URLSearchParams(window.location.search).get("page") || "1";
        const dane = await pobierzDaneArtykulow("/admin/articles/pending?page=" + encodeURIComponent(page));
        const artykuly = dane.articles || [];
        komunikat.textContent = artykuly.length
            ? "Nowe artykuły i zapisane edycje czekające na akceptację. Rozwiń tytuł, aby sprawdzić treść i zdjęcia."
            : "Nie ma artykułów oczekujących na akceptację.";
        if (new URLSearchParams(window.location.search).get("zatwierdzono") === "1") {
            komunikat.textContent = "Artykuł został opublikowany. " + komunikat.textContent;
        }

        artykuly.forEach(artykul => {
            const podglad = document.createElement("details");
            podglad.className = "sekcja-glowna";
            const tytul = document.createElement("summary");
            tytul.textContent = artykul.title;
            const autor = document.createElement("p");
            autor.textContent = "Autor: użytkownik nr " + artykul.author_id;
            const przyciski = document.createElement("div");
            przyciski.className = "przyciski-edytora";
            const przycisk = document.createElement("button");
            przycisk.type = "button";
            przycisk.className = "zapisz-button";
            przycisk.textContent = "Akceptuj";
            const wynik = document.createElement("span");
            wynik.setAttribute("role", "status");
            przycisk.addEventListener("click", () => zaakceptujArtykul(artykul, przycisk, wynik));
            const historia = document.createElement("a");
            historia.href = "main_page.html?historia=" + encodeURIComponent(artykul.id);
            historia.textContent = "Historia";
            const zrodlo = document.createElement("a");
            zrodlo.href = "main_page.html?zrodlo=artykul&id=" + encodeURIComponent(artykul.id);
            zrodlo.textContent = "Kod źródłowy";
            przyciski.append(historia, zrodlo, przycisk, wynik);
            podglad.append(tytul, autor, przygotujTrescArtykulu(artykul),
                przygotujKategorieArtykulu(artykul.category), przyciski);
            sekcja.appendChild(podglad);
        });
        dodajStronyArtykulow(sekcja, dane);
    } catch (blad) {
        komunikat.textContent = blad instanceof TypeError
            ? "Nie udało się połączyć z backendem. Spróbuj ponownie później."
            : blad.message;
    }
}

async function wczytajHistorieArtykulu(glowna, id) {
    const sekcja = document.createElement("section");
    sekcja.className = "sekcja-glowna";
    const naglowek = document.createElement("h1");
    naglowek.textContent = "Historia artykułu";
    const komunikat = document.createElement("p");
    komunikat.setAttribute("role", "status");
    komunikat.textContent = "Ładowanie…";
    sekcja.append(naglowek, komunikat);
    glowna.replaceChildren(sekcja);
    document.title = "Historia artykułu — Dynamopedia";

    try {
        if (!/^[1-9]\d*$/.test(id)) throw new Error("Nieprawidłowe ID artykułu.");
        await sprawdzenieSesji;
        if (!zalogowanyUzytkownik) throw new Error("Zaloguj się, aby zobaczyć historię artykułu.");

        const dane = await pobierzDaneArtykulow("/articles/" + encodeURIComponent(id) + "/versions");
        const wersje = dane.versions || [];
        wyswietlanyArtykulID = id;
        historiaDostepna = true;
        ustawLinkCzytaj();
        naglowek.textContent = wersje.length ? "Historia: " + wersje[0].title : "Historia artykułu nr " + id;
        document.title = naglowek.textContent + " — Dynamopedia";
        komunikat.textContent = wersje.length
            ? "Wersje od najnowszej. Rozwiń wpis, aby zobaczyć zapisany tytuł i treść. Zdjęcia nie mają osobnych kopii w historii."
            : "Brak zapisanych wersji tego artykułu.";

        wersje.forEach(wersja => {
            const podglad = document.createElement("details");
            podglad.className = "sekcja-glowna";
            const wpis = document.createElement("summary");
            const data = new Date(wersja.created_at);
            const kiedy = Number.isNaN(data.getTime()) ? "Data nieznana" : data.toLocaleString("pl-PL");
            const kto = wersja.username || "Użytkownik nr " + wersja.editor_id;
            wpis.textContent = `Wersja nr ${wersja.id} — ${kiedy} — ${kto}`;
            const tytul = document.createElement("h2");
            tytul.textContent = wersja.title;
            podglad.append(wpis, tytul, przygotujTrescArtykulu({
                ...wersja, images: dane.images || [], images_in_content: true
            }));
            podglad.appendChild(przygotujKategorieArtykulu(wersja.category));
            sekcja.appendChild(podglad);
        });
    } catch (blad) {
        komunikat.textContent = blad instanceof TypeError
            ? "Nie udało się połączyć z backendem. Spróbuj ponownie później."
            : blad.message;
    }
}

async function pobierzArtykulDoZrodla(id) {
    try {
        return (await pobierzDaneArtykulow("/articles/" + id)).article;
    } catch (blad) {
        if (blad.status !== 404) throw blad;
        await sprawdzenieSesji;
        if (!zalogowanyUzytkownik) throw blad;
    }
    // Oczekujący artykuł może obejrzeć jego autor albo administrator.
    const endpoint = zalogowanyUzytkownik.is_admin
        ? "/admin/articles/" + id : "/articles/" + id + "/edit";
    return (await pobierzDaneArtykulow(endpoint)).article;
}

async function wczytajKodZrodlowy(glowna, parametry) {
    const sekcja = document.createElement("section");
    const naglowek = document.createElement("h1");
    naglowek.textContent = "Kod źródłowy";
    const komunikat = document.createElement("p");
    komunikat.setAttribute("role", "status");
    komunikat.textContent = "Ładowanie…";
    sekcja.append(naglowek, komunikat);
    glowna.replaceChildren(sekcja);
    document.title = "Kod źródłowy — Dynamopedia";

    try {
        const plik = parametry.get("zrodlo");
        let kod;
        if (plik === "artykul") {
            const id = parametry.get("id") || "";
            if (!/^[1-9]\d*$/.test(id)) throw new Error("Nieprawidłowe ID artykułu.");
            const artykul = await pobierzArtykulDoZrodla(id);
            await sprawdzenieSesji;
            wyswietlanyArtykulID = artykul.id;
            historiaDostepna = Boolean(zalogowanyUzytkownik &&
                (zalogowanyUzytkownik.id === artykul.author_id || zalogowanyUzytkownik.is_admin));
            naglowek.textContent = "Kod źródłowy: " + artykul.title;
            kod = artykul.content;
            komunikat.textContent = "Treść zapisana w bazie, ze znacznikami formatowania, linków i zdjęć. Możesz ją zaznaczyć i skopiować.";
        } else {
            if (!plikiZrodlowe.includes(plik)) throw new Error("Nieznany plik źródłowy.");
            const odpowiedz = await fetch(plik, { cache: "no-store" });
            if (!odpowiedz.ok) throw new Error("Nie udało się pobrać pliku źródłowego.");
            kod = await odpowiedz.text();
            naglowek.textContent = "Kod źródłowy: " + plik;
            komunikat.textContent = "Zawartość pliku strony. Możesz ją zaznaczyć i skopiować.";
        }

        // Wartość pola jest zwykłym tekstem, więc kod nie zostanie wykonany.
        const pole = document.createElement("textarea");
        pole.className = "kod-zrodlowy";
        pole.readOnly = true;
        pole.spellcheck = false;
        pole.setAttribute("aria-label", naglowek.textContent);
        pole.value = kod;
        sekcja.appendChild(pole);
        document.title = naglowek.textContent + " — Dynamopedia";
        ustawLinkCzytaj();
    } catch (blad) {
        komunikat.textContent = blad instanceof TypeError
            ? "Nie udało się połączyć z serwerem. Spróbuj ponownie później."
            : blad.message;
    }

}

function dodajStronyArtykulow(miejsce, dane) {
    if (dane.page <= 1 && !dane.has_more) return;
    const nawigacja = document.createElement("nav");
    nawigacja.className = "przyciski-edytora";
    nawigacja.setAttribute("aria-label", "Strony artykułów");

    function dodajLink(tekst, numer) {
        const adres = new URL(window.location.href);
        adres.searchParams.set("page", numer);
        adres.searchParams.delete("usunieto");
        adres.searchParams.delete("zatwierdzono");
        const link = document.createElement("a");
        link.href = adres.href;
        link.textContent = tekst;
        nawigacja.appendChild(link);
    }

    if (dane.page > 1) dodajLink("Poprzednia", dane.page - 1);
    const opis = document.createElement("span");
    opis.textContent = "Strona " + dane.page;
    nawigacja.appendChild(opis);
    if (dane.has_more) dodajLink("Następna", dane.page + 1);
    miejsce.appendChild(nawigacja);
}

async function wczytajListeLubArtykul() {
    const glowna = document.querySelector("main.strona-glowna");
    if (!glowna) return;

    const parametry = new URLSearchParams(window.location.search);
    if (parametry.has("zrodlo")) {
        await wczytajKodZrodlowy(glowna, parametry);
        return;
    }
    if (parametry.has("historia")) {
        await wczytajHistorieArtykulu(glowna, parametry.get("historia"));
        return;
    }
    if (parametry.get("moderacja") === "1") {
        await wczytajArtykulyDoAkceptacji(glowna);
        return;
    }
    const id = parametry.get("id");
    const tytulArtykulu = (parametry.get("tytul") || "").trim();
    const fraza = (parametry.get("q") || "").trim();
    const moje = parametry.get("moje") === "1";
    const losowa = parametry.get("losowa") === "1";
    const odczyt = losowa || id !== null || tytulArtykulu !== "";
    const sekcja = document.createElement("section");
    sekcja.className = "sekcja-glowna";

    if (odczyt || fraza || moje) {
        glowna.replaceChildren(sekcja);
    } else {
        // Powitanie i pozostała treść strony głównej zostają na miejscu.
        glowna.insertBefore(sekcja, glowna.querySelector(".sekcja-glowna"));
    }

    const naglowek = document.createElement(odczyt || fraza || moje ? "h1" : "h2");
    naglowek.textContent = odczyt ? "Artykuł" : moje ? "Moje artykuły" : fraza ? `Wyniki wyszukiwania: ${fraza}` : "Najnowsze artykuły";
    const komunikat = document.createElement("p");
    komunikat.setAttribute("role", "status");
    komunikat.textContent = "Ładowanie…";
    sekcja.append(naglowek, komunikat);
    if (fraza && !odczyt) document.title = `Wyszukiwanie: ${fraza} — Dynamopedia`;
    if (moje && !odczyt) document.title = "Moje artykuły — Dynamopedia";

    try {
        if (odczyt) {
            let artykul;
            if (losowa) {
                artykul = (await pobierzDaneArtykulow("/articles/random")).article;
            } else if (id !== null) {
                if (!/^[1-9]\d*$/.test(id)) throw new Error("Nieprawidłowe ID artykułu.");
                const dane = await pobierzDaneArtykulow("/articles/" + encodeURIComponent(id));
                artykul = dane.article;
            } else {
                const dane = await pobierzDaneArtykulow("/articles?title=" + encodeURIComponent(tytulArtykulu));
                const znaleziony = (dane.articles || [])[0];
                if (znaleziony) {
                    artykul = (await pobierzDaneArtykulow("/articles/" + encodeURIComponent(znaleziony.id))).article;
                }
            }
            if (!artykul) throw new Error("Nie znaleziono opublikowanego artykułu.");
            if (losowa) {
                window.history.replaceState(null, "", "main_page.html?id=" + encodeURIComponent(artykul.id));
            }
            await sprawdzenieSesji;
            wyswietlOdczytArtykulu(sekcja, artykul);
            return;
        }

        if (moje) {
            await sprawdzenieSesji;
            if (!zalogowanyUzytkownik) throw new Error("Zaloguj się, aby zobaczyć swoje artykuły.");
        }
        const zapytanie = new URLSearchParams({ page: parametry.get("page") || "1" });
        if (fraza && !moje) zapytanie.set("q", fraza);
        const dane = await pobierzDaneArtykulow((moje ? "/articles/mine" : "/articles") + "?" + zapytanie);
        const artykuly = dane.articles || [];
        komunikat.textContent = artykuly.length
            ? `Wyświetlono artykułów: ${artykuly.length}.`
            : moje ? "Nie masz jeszcze żadnych artykułów." : fraza ? "Nie znaleziono artykułów dla podanej frazy." : "Nie ma jeszcze opublikowanych artykułów.";
        if (moje && parametry.get("usunieto") === "1") {
            komunikat.textContent = "Artykuł został usunięty. " + komunikat.textContent;
        }

        const lista = document.createElement("ul");
        lista.className = "lista-artykulow";
        artykuly.forEach(artykul => {
            const element = document.createElement("li");
            const link = document.createElement("a");
            link.href = (moje && artykul.status !== "published" ? "tworzenie_artykulu.html?id=" : "main_page.html?id=") + encodeURIComponent(artykul.id);
            link.textContent = artykul.title;
            element.appendChild(link);
            if (moje) {
                const status = document.createElement("span");
                status.textContent = artykul.status === "published" ? " — opublikowany" : " — oczekuje na akceptację";
                element.append(status, przyciskiWlasnegoArtykulu(artykul));
            }
            lista.appendChild(element);
        });
        sekcja.appendChild(lista);
        dodajStronyArtykulow(sekcja, dane);
    } catch (blad) {
        komunikat.textContent = blad instanceof TypeError
            ? "Nie udało się połączyć z backendem. Spróbuj ponownie później."
            : blad.message;
    }
}

async function wczytajOstatnieZmiany() {
    if (!document.getElementById("ostatnie-zmiany")) return;
    const komunikat = document.getElementById("komunikat-zmian");
    const lista = document.getElementById("lista-zmian");
    const strony = document.getElementById("strony-zmian");
    lista.replaceChildren();
    strony.replaceChildren();

    try {
        const numer = new URLSearchParams(window.location.search).get("page") || "1";
        const page = Number(numer);
        if (!/^[1-9]\d*$/.test(numer) || !Number.isSafeInteger(page) || page > 4294967295) {
            throw new Error("Nieprawidłowy numer strony.");
        }
        await sprawdzenieSesji;
        const admin = Boolean(zalogowanyUzytkownik?.is_admin);
        const endpoint = admin ? "/admin/recent-changes" : "/recent-changes";
        const dane = await pobierzDaneArtykulow(endpoint + "?page=" + page);
        const zmiany = dane.changes || [];
        komunikat.textContent = zmiany.length
            ? "Utworzenia i zapisane edycje artykułów, od najnowszej zmiany. " +
              (admin ? "Widoczne są także artykuły oczekujące na akceptację." : "Lista dotyczy opublikowanych artykułów.")
            : "Brak zmian na tej stronie.";

        zmiany.forEach(zmiana => {
            const element = document.createElement("li");
            const opis = document.createElement("span");
            const data = new Date(zmiana.created_at);
            const kiedy = Number.isNaN(data.getTime()) ? "Data nieznana" : data.toLocaleString("pl-PL");
            const kto = zmiana.username || "Użytkownik nr " + zmiana.editor_id;
            const co = zmiana.kind === "created" ? "Utworzono artykuł" : "Zapisano edycję";
            opis.textContent = `${kiedy} — ${kto} — ${co}: `;
            const link = document.createElement("a");
            link.href = zmiana.status === "published"
                ? "main_page.html?id=" + encodeURIComponent(zmiana.article_id)
                : "main_page.html?moderacja=1";
            link.textContent = zmiana.title;
            element.append(opis, link);
            if (zmiana.status !== "published") {
                const status = document.createElement("span");
                status.textContent = " — oczekuje na akceptację";
                element.appendChild(status);
            }
            lista.appendChild(element);
        });

        if (page > 1) {
            const poprzednia = document.createElement("a");
            poprzednia.href = "ostatnie_zmiany.html?page=" + (page-1);
            poprzednia.textContent = "Nowsze zmiany";
            strony.appendChild(poprzednia);
        }
        if (dane.has_more) {
            const nastepna = document.createElement("a");
            nastepna.href = "ostatnie_zmiany.html?page=" + (page+1);
            nastepna.textContent = "Starsze zmiany";
            strony.appendChild(nastepna);
        }
    } catch (blad) {
        komunikat.textContent = blad instanceof TypeError
            ? "Nie udało się połączyć z backendem. Spróbuj ponownie później."
            : blad.message;
    }
}

/* =========================================================
   13. INICJALIZACJA STRONY
========================================================= */

document.addEventListener("DOMContentLoaded", function () {
    const poleKategorii = document.getElementById("kategoria-artykulu");
    if (poleKategorii) {
        sortujAlfabetycznie(kategorie).forEach(kategoria => {
            const opcja = document.createElement("option");
            opcja.value = kategoria;
            opcja.textContent = kategoria;
            poleKategorii.appendChild(opcja);
        });
    }
    zastosujUstawieniaWygladu();
    aktualizujPodglad();
    uzupelnijWyszukiwarke();
    ustawLinkCzytaj();

    // Naglowek jest pobierany osobno i moze pojawic sie po sprawdzeniu sesji.
    const naglowek = document.getElementById("naglowek");
    if (naglowek) {
        new MutationObserver(function () {
            pokazZalogowanegoUzytkownika(zalogowanyUzytkownik?.username);
            uzupelnijWyszukiwarke();
        }).observe(naglowek, { childList: true });
    }

    sprawdzenieSesji = pobierzSesje().catch(() => {});
    wczytajListeLubArtykul();
    wczytajOstatnieZmiany();

    const navbar = document.getElementById("navbar");
    if (navbar) {
        new MutationObserver(ustawLinkCzytaj).observe(navbar, { childList: true });
    }

    if (document.getElementById("tytul-artykulu")) {
        wczytajArtykulDoEdycji();
    }

    const komunikatLogowania = document.getElementById("komunikat-logowania");
    if (komunikatLogowania &&
        new URLSearchParams(window.location.search).get("registered") === "1") {
        komunikatLogowania.textContent = "Konto zostało utworzone. Możesz się zalogować.";
    }
});


/* =========================================================
   14. DRUKOWANIE ARTYKUŁU
========================================================= */

document.addEventListener("click", function (event) {
    if (event.target.closest("#drukuj-artykul")) {
        window.print();
    }
});

/* =========================================================
   15. WYŚWIETLANIE KATEGORII I ARTYKUŁÓW
========================================================= */

const kategorie = [
    "Układ elektryczny",
    "Układ hydrauliczny",
    "Układ mechaniczny",
    "Klasyczna teoria sterowania"
];

const parametrKategorii = new URLSearchParams(window.location.search);
const wybranaKategoria = parametrKategorii.get("kategoria");

const tytul = document.getElementById("tytul-kategorii");
const zawartosc = document.getElementById("zawartosc-kategorii");

function sortujAlfabetycznie(elementy) {
    return [...elementy].sort((a, b) =>
        a.localeCompare(b, "pl", { sensitivity: "base" })
    );
}

function przygotujKategorieArtykulu(kategoria) {
    const opis = document.createElement("p");
    opis.textContent = kategoria ? "Kategoria: " : "Kategoria: Bez kategorii";
    if (kategoria) {
        const link = document.createElement("a");
        link.href = "kategorie.html?kategoria=" + encodeURIComponent(kategoria);
        link.textContent = kategoria;
        opis.appendChild(link);
    }
    return opis;
}

function wyswietlKategorie() {
    tytul.textContent = "Kategorie";

    const lista = document.createElement("ul");
    lista.className = "lista-kategorii";

    sortujAlfabetycznie(kategorie).forEach(kategoria => {
        const element = document.createElement("li");
        const link = document.createElement("a");

        link.href = `kategorie.html?kategoria=${encodeURIComponent(kategoria)}`;
        link.textContent = kategoria;

        element.appendChild(link);
        lista.appendChild(element);
    });

    zawartosc.replaceChildren(lista);
}

async function wyswietlArtykuly(nazwaKategorii) {
    tytul.textContent = `Kategoria: ${nazwaKategorii}`;
    document.title = `Kategoria: ${nazwaKategorii} — Dynamopedia`;

    const powrot = document.createElement("a");
    powrot.href = "kategorie.html";
    powrot.textContent = "Wszystkie kategorie";
    const opis = document.createElement("p");
    opis.setAttribute("role", "status");
    opis.textContent = "Ładowanie artykułów…";
    zawartosc.replaceChildren(powrot, opis);

    try {
        const zapytanie = new URLSearchParams({
            category: nazwaKategorii,
            page: parametrKategorii.get("page") || "1"
        });
        const dane = await pobierzDaneArtykulow("/articles?" + zapytanie);
        const artykuly = dane.articles || [];
        opis.textContent = artykuly.length
            ? "Opublikowane artykuły w tej kategorii, alfabetycznie."
            : "Brak artykułów na tej stronie kategorii.";
        const lista = document.createElement("ul");
        lista.className = "lista-artykulow";
        artykuly.forEach(artykul => {
            const element = document.createElement("li");
            const link = document.createElement("a");
            link.href = "main_page.html?id=" + encodeURIComponent(artykul.id);
            link.textContent = artykul.title;
            element.appendChild(link);
            lista.appendChild(element);
        });
        zawartosc.appendChild(lista);
        dodajStronyArtykulow(zawartosc, dane);
    } catch (blad) {
        opis.textContent = blad instanceof TypeError
            ? "Nie udało się połączyć z backendem. Spróbuj ponownie później."
            : blad.message;
    }
}

if (tytul && zawartosc) {
    if (wybranaKategoria && kategorie.includes(wybranaKategoria)) {
        wyswietlArtykuly(wybranaKategoria);
    } else if (wybranaKategoria) {
        tytul.textContent = "Nie znaleziono kategorii";

        const informacja = document.createElement("p");
        informacja.textContent = "Wybrana kategoria nie istnieje.";

        zawartosc.replaceChildren(informacja);
    } else {
        wyswietlKategorie();
    }
}
