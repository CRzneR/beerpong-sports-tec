import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

/*
 * --------------------------------------------------------------------------
 * | DATENSCHUTZERKLÄRUNG (Website + Android-App)
 * | Stand: 22.12.2026
 * --------------------------------------------------------------------------
 */

export const metadata: Metadata = {
  title: "Datenschutzerklärung",
  description:
    "Datenschutzerklärung von BeerPongSportsTec (Pong Stats & Pong League): Welche Daten Website und App verarbeiten, wie lange sie gespeichert werden und welche Rechte Sie haben.",
  alternates: {
    canonical: "/datenschutz",
  },
  robots: {
    index: false,
    follow: true,
  },
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-xs font-black uppercase tracking-wider text-white">{title}</h2>
      <div className="mt-2 space-y-2">{children}</div>
    </section>
  );
}

function Bullets({ children }: { children: ReactNode }) {
  return <ul className="list-inside list-disc space-y-1">{children}</ul>;
}

function B({ children }: { children: ReactNode }) {
  return <strong className="font-semibold text-white/80">{children}</strong>;
}

const PROVIDERS: { name: string; purpose: string; data: string; location: string }[] = [
  {
    name: "Supabase",
    purpose: "Datenbank, Anmeldung, Serverfunktionen",
    data: "Konto-, Profil-, Spiel- und Kaufdaten",
    location: "Datenbank in der EU-Region eu-west; Anbieter Supabase Inc. (USA)",
  },
  {
    name: "Vercel",
    purpose: "Hosting der Website",
    data: "IP-Adresse und Abrufdaten in Protokollen",
    location: "Vercel Inc. (USA)",
  },
  {
    name: "Resend",
    purpose: "Versand der Login-E-Mails (Link bzw. Code)",
    data: "E-Mail-Adresse, Inhalt der Login-Nachricht",
    location: "Resend (USA)",
  },
  {
    name: "RevenueCat",
    purpose: "Verwaltung von Käufen in der App",
    data: "Konto-ID, Produkt, Kaufzeitpunkt, Store, Transaktions-ID",
    location: "RevenueCat Inc. (USA)",
  },
  {
    name: "Google Play",
    purpose: "Verteilung der App, Zahlungsabwicklung in der App",
    data: "Daten nach den Bedingungen von Google",
    location: "Google Ireland Limited (Irland)",
  },
  {
    name: "Stripe",
    purpose: "Zahlungsabwicklung auf der Website",
    data: "Zahlungsdaten liegen bei Stripe, wir erhalten den Kaufstatus",
    location: "Stripe Payments Europe, Ltd. (Irland)",
  },
  {
    name: "EmailJS",
    purpose: "Versand der Nachrichten aus dem Kontaktformular",
    data: "Name, E-Mail-Adresse, Nachricht",
    location: "EmailJS Pte. Ltd. (Singapur)",
  },
  {
    name: "IONOS",
    purpose: "Domain und DNS",
    data: "technische Abrufdaten der Domain",
    location: "IONOS SE (Deutschland)",
  },
];

export default function DatenschutzPage() {
  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-[#050708] px-5 py-10 text-white sm:px-6 lg:px-8 lg:py-14">
        <div className="mx-auto max-w-3xl">
          <Link
            href="/"
            className="group mb-8 inline-flex items-center gap-2 text-xs font-semibold text-white/30 transition hover:text-white"
          >
            <span aria-hidden="true" className="transition-transform group-hover:-translate-x-1">
              ←
            </span>
            Zurück zur Startseite
          </Link>

          <div className="text-[9px] font-black uppercase tracking-[0.2em] text-cyan-400">
            BeerPongSportsTec
          </div>

          <h1 className="mt-1 text-2xl font-black uppercase tracking-tight text-white sm:text-3xl">
            Datenschutzerklärung
          </h1>

          <p className="mt-3 text-xs text-white/30">Stand: 22.12.2026</p>

          <div className="mt-8 space-y-10 text-sm leading-relaxed text-white/60">
            {/* 1 VERANTWORTLICHER */}
            <Section title="1. Verantwortlicher">
              <p>
                Verantwortlich für die Verarbeitung personenbezogener Daten auf der Website
                beerpongsportstec.de und in der App BeerPongSportsTec (mit den Bereichen Pong Stats
                und Pong League) ist:
              </p>
              <p>
                Christoph Renz, BeerPong Sports Tec
                <br />
                Herzogstandstraße 7, 81539 München
                <br />
                E-Mail: kontakt@beerpongsportstec.de
              </p>
              <p>
                Kontaktdaten wie im{" "}
                <Link href="/impressum" className="text-cyan-400 hover:underline">
                  Impressum
                </Link>
                . Diese Erklärung gilt für die Website und für die Android-App. Sie beschreibt,
                welche Daten wir verarbeiten, wozu, auf welcher Rechtsgrundlage und wie lange.
              </p>
            </Section>

            {/* 2 DATEN */}
            <Section title="2. Welche Daten wir verarbeiten">
              <p>Wir verarbeiten nur Daten, die für den Betrieb von Website und App nötig sind:</p>
              <Bullets>
                <li>
                  <B>Kontodaten:</B> E-Mail-Adresse und Benutzername.
                </li>
                <li>
                  <B>Profildaten:</B> Level, Achievements, Skill-Rating und Rangliste.
                </li>
                <li>
                  <B>Spieldaten:</B> Matches mit einzelnen Würfen und Treffern, Teams, Turniere,
                  Gruppen- und K.-o.-Ergebnisse sowie Namen von Gästen.
                </li>
                <li>
                  <B>Kaufdaten:</B> Pro-Status und Angaben zum Kauf (Produkt, Zeitpunkt, Store,
                  Transaktions-ID).
                </li>
                <li>
                  <B>Technische Daten:</B> IP-Adresse, Zeitpunkt und Gerätetyp bei jedem Abruf,
                  kurzzeitig in den Protokollen unserer Hosting-Dienstleister.
                </li>
                <li>
                  <B>Kontaktdaten:</B> Name, E-Mail-Adresse und Nachricht, wenn Sie uns schreiben.
                </li>
              </Bullets>
            </Section>

            {/* 3 RECHTSGRUNDLAGEN */}
            <Section title="3. Rechtsgrundlagen">
              <p>Wir verarbeiten Daten auf diesen Grundlagen der DSGVO:</p>
              <Bullets>
                <li>
                  <B>Art. 6 Abs. 1 lit. b DSGVO (Vertrag):</B> Konto, Login, Spielfunktionen,
                  Turniere und Pro-Kauf.
                </li>
                <li>
                  <B>Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse):</B> sicherer Betrieb,
                  Schutz vor Missbrauch, Hosting, Verarbeitung von Gastnamen in Matches.
                </li>
                <li>
                  <B>Art. 6 Abs. 1 lit. c DSGVO (rechtliche Pflicht):</B> Aufbewahrung von
                  Kaufbelegen nach Steuer- und Handelsrecht.
                </li>
                <li>
                  <B>Art. 6 Abs. 1 lit. a DSGVO (Einwilligung):</B> Kontaktformular und
                  Kamerazugriff. Sie können die Einwilligung jederzeit mit Wirkung für die Zukunft
                  widerrufen.
                </li>
                <li>
                  <B>§ 25 Abs. 2 Nr. 2 TDDDG:</B> Speicherung und Zugriff auf Informationen auf
                  Ihrem Gerät, soweit sie für die Anmeldung und den Dienst unbedingt erforderlich
                  sind.
                </li>
              </Bullets>
            </Section>

            {/* 4 SICHERHEIT */}
            <Section title="4. Sicherheit">
              <p>
                Die Übertragung zwischen Ihrem Gerät und unseren Servern ist per TLS verschlüsselt.
                In der Datenbank sorgen Zugriffsregeln (Row-Level-Security) dafür, dass jeder Nutzer
                nur die Daten sieht und ändert, die für ihn vorgesehen sind. Geheime Schlüssel
                liegen ausschließlich auf den Servern und nie in der App. Passwörter speichern wir
                nie im Klartext. Die Anmeldung läuft über einen Link oder Code per E-Mail, auf der
                Website alternativ mit Passwort.
              </p>
            </Section>

            {/* 5 HOSTING / DIENSTLEISTER */}
            <Section title="5. Hosting, Backend und Dienstleister">
              <p>
                Wir setzen die folgenden Dienstleister ein. Mit den Auftragsverarbeitern bestehen
                Verträge nach Art. 28 DSGVO.
              </p>
              <div className="overflow-x-auto rounded-lg border border-white/10">
                <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                  <thead className="bg-white/5 text-white/80">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Dienstleister</th>
                      <th className="px-3 py-2 font-semibold">Zweck</th>
                      <th className="px-3 py-2 font-semibold">Daten</th>
                      <th className="px-3 py-2 font-semibold">Sitz / Region</th>
                    </tr>
                  </thead>
                  <tbody>
                    {PROVIDERS.map((p) => (
                      <tr key={p.name} className="border-t border-white/10 align-top">
                        <td className="px-3 py-2 font-semibold text-white/80">{p.name}</td>
                        <td className="px-3 py-2">{p.purpose}</td>
                        <td className="px-3 py-2">{p.data}</td>
                        <td className="px-3 py-2">{p.location}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p>Die Google Search Console nutzen wir ohne Skript und ohne Cookie auf der Website.</p>
            </Section>

            {/* 6 REGISTRIERUNG */}
            <Section title="6. Registrierung, Login und Nutzerkonto">
              <p>
                Für ein Konto brauchen wir Ihre E-Mail-Adresse und einen Benutzernamen. Auf der
                Website können Sie sich alternativ mit Passwort anmelden.
              </p>
              <Bullets>
                <li>
                  <B>Website:</B> Sie erhalten einen Anmeldelink per E-Mail (Magic Link) oder
                  melden sich mit E-Mail-Adresse und Passwort an.
                </li>
                <li>
                  <B>App:</B> Sie erhalten einen einmaligen Code per E-Mail und geben ihn in der App
                  ein.
                </li>
              </Bullets>
              <p>
                Die Login-E-Mail versendet unser Dienstleister Resend. Link und Code sind nur kurz
                gültig. Die Sitzung speichern wir auf Ihrem Gerät (siehe Abschnitt 10), damit Sie
                angemeldet bleiben. Der Benutzername ist für Mitspieler und in Ranglisten sichtbar.
                Wählen Sie deshalb keinen Namen, der Sie ungewollt identifiziert.
              </p>
              <p>
                Für die Prüfung der App durch App-Stores und für Tester gibt es einzelne Konten mit
                Passwort-Anmeldung. Sie sind nicht für die Öffentlichkeit bestimmt.
              </p>
            </Section>

            {/* 7 PROFILE / MATCHES */}
            <Section title="7. Spielerprofile, Matches und Turniere">
              <p>
                In Pong Stats speichern wir jeden Wurf eines Matches als eigenes Ereignis, damit
                Statistiken, Level, Achievements und Skill-Rating berechnet werden können. In Pong
                League speichern wir Turniere, Teams, Gruppen und Ergebnisse.
              </p>
              <Bullets>
                <li>
                  <B>Sichtbarkeit:</B> Mitspieler und Turnierteilnehmer sehen die gemeinsamen
                  Matches und Ergebnisse. In der Weltrangliste erscheinen Benutzername und Rang.
                </li>
                <li>
                  <B>Gäste:</B> Für Gäste speichern wir nur einen Namen. Gäste, die Sie anlegen,
                  bleiben als „Meine Gäste“ für Sie wiederverwendbar. Matches, an denen kein
                  registrierter Spieler beteiligt ist, werden nicht gespeichert.
                </li>
                <li>
                  <B>Statistiken zurücksetzen:</B> Das ist keine Löschung der zugrunde liegenden
                  Daten.
                </li>
              </Bullets>
            </Section>

            {/* 8 PRO-KAUF */}
            <Section title="8. Pro-Kauf und Zahlung">
              <p>
                Pro ist ein einmaliger Kauf, sobald er angeboten wird. Er schaltet erweiterte
                Auswertungen und die K.-o.-Phase frei.
              </p>
              <Bullets>
                <li>
                  <B>In der App:</B> Sie zahlen über Google Play. Die Zahlung wickelt Google ab, wir
                  erhalten keine Zahlungsdaten. RevenueCat verwaltet den Kauf und meldet uns den
                  Status. Dorthin übermitteln wir Ihre Konto-ID, dazu kommen Produkt, Kaufzeitpunkt,
                  Store und Transaktions-ID.
                </li>
                <li>
                  <B>Auf der Website:</B> Sie zahlen über Stripe. Zahlungsdaten liegen bei Stripe.
                  Wir erhalten den Kaufstatus und die Angaben für den Beleg.
                </li>
                <li>
                  <B>Was wir speichern:</B> Ihren Pro-Status und einen Kaufdatensatz. Bei einer
                  Erstattung entziehen wir Pro wieder.
                </li>
              </Bullets>
              <p>
                Rechtsgrundlage ist die Vertragserfüllung (Art. 6 Abs. 1 lit. b DSGVO), für Belege
                die gesetzliche Aufbewahrungspflicht (lit. c).
              </p>
            </Section>

            {/* 9 KAMERA */}
            <Section title="9. Kamera (QR-Code-Scan)">
              <p>
                Die App fragt nach Zugriff auf die Kamera, damit Sie QR-Codes scannen können, um
                einem Match oder Turnier beizutreten. Die Kamera wird nur dann genutzt, wenn Sie den
                Scanner öffnen. Es werden keine Fotos oder Videos gespeichert oder übertragen. Den
                Zugriff können Sie jederzeit in den Systemeinstellungen Ihres Geräts widerrufen.
                Ohne Kamera können Sie den Code oder Link auch von Hand eingeben.
              </p>
            </Section>

            {/* 10 SPEICHERUNG AUF DEM GERÄT */}
            <Section title="10. Speicherung auf Ihrem Gerät">
              <Bullets>
                <li>
                  <B>Website:</B> Cookies und lokaler Speicher (localStorage) halten Ihre
                  Login-Sitzung. Sie sind technisch notwendig (§ 25 Abs. 2 Nr. 2 TDDDG). Es gibt
                  keine Tracking- oder Werbe-Cookies.
                </li>
                <li>
                  <B>App:</B> Die App speichert lokal Ihre Anmeldung, Einstellungen,
                  zwischengespeicherte Schalterwerte für einzelne Funktionen und Matches, die wegen
                  fehlender Verbindung noch nicht gesendet wurden. Diese Matches gehen automatisch
                  hinaus, sobald Sie wieder online sind.
                </li>
              </Bullets>
              <p>Sie löschen die lokalen Daten durch Abmelden oder durch Deinstallieren der App.</p>
            </Section>

            {/* 11 KONTAKT */}
            <Section title="11. Kontaktaufnahme">
              <p>
                Wenn Sie uns über das Kontaktformular schreiben, verarbeiten wir Name,
                E-Mail-Adresse und Nachricht, um Ihre Anfrage zu beantworten. Das Formular versendet
                über EmailJS. Mit dem Absenden willigen Sie in die Speicherung Ihrer Angaben zur
                Bearbeitung der Anfrage ein (Art. 6 Abs. 1 lit. a DSGVO). Schreiben Sie uns direkt
                per E-Mail, gilt Art. 6 Abs. 1 lit. b oder f DSGVO. Wir löschen die Anfrage, sobald
                sie erledigt ist und keine Aufbewahrungspflicht besteht.
              </p>
            </Section>

            {/* 12 DRITTLÄNDER */}
            <Section title="12. Übermittlung in Drittländer">
              <p>
                Unsere Datenbank liegt in der EU-Region eu-west. Einige Dienstleister (Supabase,
                Vercel, Resend, RevenueCat) sind US-Unternehmen oder haben US-Mutterkonzerne, sodass
                Daten dorthin gelangen oder von dort zugänglich sein können. EmailJS hat seinen Sitz
                in Singapur; auch dorthin können Daten gelangen. Die Übermittlung stützt sich auf
                den Angemessenheitsbeschluss zum EU-US Data Privacy Framework, soweit der Anbieter
                zertifiziert ist, andernfalls auf Standardvertragsklauseln der EU-Kommission (Art.
                46 DSGVO). Eine Kopie der Klauseln können Sie bei uns anfordern.
              </p>
            </Section>

            {/* 13 SPEICHERDAUER / LÖSCHUNG */}
            <Section title="13. Speicherdauer und Löschung">
              <p>
                Wir speichern Ihre Daten, solange Ihr Konto besteht. Login-Links, Codes und
                Bestätigungslinks sind nur kurz gültig (der Bestätigungslink zur Kontolöschung 60
                Minuten). Protokolle bei Hosting-Dienstleistern werden nach kurzer Zeit gelöscht.
              </p>
              <p>
                <B>Konto löschen:</B>
              </p>
              <Bullets>
                <li>
                  In der App: Profil, ganz nach unten, „Konto löschen“, und zur Bestätigung den
                  Benutzernamen eintippen.
                </li>
                <li>
                  Auf der Website: unter{" "}
                  <Link href="/konto-loeschen" className="text-cyan-400 hover:underline">
                    beerpongsportstec.de/konto-loeschen
                  </Link>{" "}
                  die E-Mail-Adresse eingeben und den Bestätigungslink anklicken.
                </li>
                <li>Ohne Zugriff auf Ihre E-Mail: über kontakt@beerpongsportstec.de.</li>
              </Bullets>
              <p>
                <B>Was gelöscht wird:</B> Login, Spielerprofil (der Name wird anonymisiert),
                Achievements, Pro-Freischaltung und von Ihnen angelegte Gäste.
              </p>
              <p>
                <B>Was bleibt:</B> Matches und Statistiken, an denen andere beteiligt waren,
                erscheinen weiter als „Gelöschter Spieler“. Turniere werden von Ihnen als
                Veranstalter abgekoppelt. Kaufbelege bewahren wir ohne Kontobezug so lange auf, wie
                das Steuer- und Handelsrecht es verlangt (in der Regel 8 Jahre ab Ende des
                Kalenderjahres, § 147 AO, § 257 HGB).
              </p>
            </Section>

            {/* 14 KEINE WERBUNG */}
            <Section title="14. Keine Werbung, kein Tracking">
              <p>
                Website und App enthalten keine Werbung, keine Werbe-ID und keine Analyse- oder
                Tracking-Dienste. Wir erstellen keine Nutzerprofile zu Werbezwecken und treffen
                keine automatisierten Entscheidungen mit rechtlicher Wirkung.
              </p>
            </Section>

            {/* 15 RECHTE */}
            <Section title="15. Ihre Rechte und Aufsichtsbehörde">
              <p>
                Sie haben das Recht auf Auskunft (Art. 15), Berichtigung (Art. 16), Löschung (Art.
                17), Einschränkung der Verarbeitung (Art. 18) und Datenübertragbarkeit (Art. 20).
                Sie können der Verarbeitung auf Grundlage berechtigter Interessen widersprechen
                (Art. 21) und erteilte Einwilligungen jederzeit widerrufen. Schreiben Sie dazu an
                kontakt@beerpongsportstec.de.
              </p>
              <p>
                Sie können sich bei einer Aufsichtsbehörde beschweren. Für uns ist das Bayerische
                Landesamt für Datenschutzaufsicht (BayLDA), Promenade 18, 91522 Ansbach,{" "}
                <a
                  href="https://www.lda.bayern.de"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-cyan-400 hover:underline"
                >
                  www.lda.bayern.de
                </a>{" "}
                zuständig.
              </p>
            </Section>

            {/* 16 ÄNDERUNGEN */}
            <Section title="16. Änderungen dieser Erklärung">
              <p>
                Wir passen diese Erklärung an, wenn sich Funktionen oder Dienstleister ändern, etwa
                beim Start weiterer Plattformen. Es gilt die jeweils hier veröffentlichte Fassung,
                Stand 22.12.2026.
              </p>
            </Section>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
