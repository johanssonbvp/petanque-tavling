#!/bin/sh
# Bygger Petanque Tävling.app och lägger den i mappen Program (i din hemmapp).
# Kör om skriptet efter varje ändring i webbfilerna eller i main.js.
set -e
cd "$(dirname "$0")"
NAMN="Petanque Tavling"   # filnamn utan å/ä/ö
APP="${1:-$HOME/Applications/$NAMN.app}"

# Byt aldrig ut appen medan den körs (annars kan den krascha och du kan tappa osparat)
if pgrep -f "$APP/Contents/MacOS" >/dev/null; then
  echo "Petanque Tävling körs. Avsluta den (Cmd+Q) och kör skriptet igen."
  exit 1
fi

# 1. Kopiera webbfilerna (programmet) till mappen "webb"
rm -rf webb && mkdir webb
cp ../index.html ../app.js ../logik.js ../stil.css webb/

# 2. Rita ikonen
rm -rf ikon.iconset && mkdir ikon.iconset
swift ikon.swift ikon.iconset
iconutil -c icns ikon.iconset -o ikon.icns
rm -rf ikon.iconset

# 3. Börja med en kopia av Electron och byt ut innehållet
rm -rf "$APP"
mkdir -p "$(dirname "$APP")"
cp -R node_modules/electron/dist/Electron.app "$APP"
mv "$APP/Contents/MacOS/Electron" "$APP/Contents/MacOS/$NAMN"
rm -rf "$APP/Contents/Resources/default_app.asar"
mkdir "$APP/Contents/Resources/app"
cp package.json main.js preload.js "$APP/Contents/Resources/app/"
cp -R webb "$APP/Contents/Resources/app/webb"
cp ikon.icns "$APP/Contents/Resources/ikon.icns"

# 4. Namn, ikon och identitet
P="$APP/Contents/Info.plist"
plutil -replace CFBundleExecutable -string "$NAMN" "$P"
plutil -replace CFBundleName -string "$NAMN" "$P"
plutil -replace CFBundleDisplayName -string "Petanque Tävling" "$P"
plutil -replace CFBundleIdentifier -string "se.swissbucholz.app" "$P"
plutil -replace CFBundleIconFile -string "ikon" "$P"
plutil -replace CFBundleShortVersionString -string "1.0.0" "$P"
plutil -replace CFBundleVersion -string "1.0.0" "$P"
plutil -remove ElectronAsarIntegrity "$P" 2>/dev/null || true

# 5. Signera lokalt, annars vägrar macOS starta den ändrade appen
codesign --force --deep --sign - "$APP"
echo "Klart: $APP"
