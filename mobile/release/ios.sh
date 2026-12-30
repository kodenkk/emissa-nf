#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${RUNNER_TEMP:?}" "${VERSION:?}" "${BUILD:?}"
app_id=br.com.kodenk.notapf
args=(-project iosApp/NotaPF.xcodeproj -scheme NotaPF -configuration Release
      -destination 'generic/platform=iOS' MARKETING_VERSION="$VERSION" CURRENT_PROJECT_VERSION="$BUILD")
xcodebuild -version

if [[ "${1:-}" == validate ]]; then
  xcodebuild "${args[@]}" CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY='' build
  exit 0
fi
[[ "${1:-}" == sign ]] || { echo 'Use validate ou sign.' >&2; exit 1; }
: "${IOS_DISTRIBUTION_P12_BASE64:?}" "${IOS_DISTRIBUTION_PASSWORD:?}" "${IOS_PROFILE_BASE64:?}"
work="$(mktemp -d "$RUNNER_TEMP/notapf-ios.XXXXXXXX")"
chain="$work/signing.keychain-db"
profile=''
cleanup() {
  security delete-keychain "$chain" >/dev/null 2>&1 || true
  if [[ -n "$profile" ]]; then rm -f "$profile"; fi
  rm -rf "$work"
}
trap cleanup EXIT

printf '%s' "$IOS_PROFILE_BASE64" | base64 -D > "$work/profile.mobileprovision"
printf '%s' "$IOS_DISTRIBUTION_P12_BASE64" | base64 -D > "$work/identity.p12"
unset IOS_PROFILE_BASE64 IOS_DISTRIBUTION_P12_BASE64
security cms -D -i "$work/profile.mobileprovision" > "$work/profile.plist"
get_profile() { /usr/libexec/PlistBuddy -c "Print :$1" "$work/profile.plist"; }
team="$(get_profile TeamIdentifier:0)"
uuid="$(get_profile UUID)"
[[ "$team" =~ ^[A-Z0-9]{10}$ && "$uuid" =~ ^[0-9A-Fa-f-]{36}$ &&
   "$(get_profile Entitlements:application-identifier)" == "$team.$app_id" &&
   "$(get_profile Entitlements:beta-reports-active)" == true ]] ||
  { echo 'Use um perfil de distribuição App Store Connect do NotaPF.' >&2; exit 1; }

profiles="$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"
mkdir -p "$profiles"
[[ ! -e "$profiles/$uuid.mobileprovision" ]] || { echo 'Perfil já instalado.' >&2; exit 1; }
profile="$profiles/$uuid.mobileprovision"
cp "$work/profile.mobileprovision" "$profile"
password="$(openssl rand -hex 24)"
security create-keychain -p "$password" "$chain"
security set-keychain-settings -lut 5400 "$chain"
security unlock-keychain -p "$password" "$chain"
security import "$work/identity.p12" -P "$IOS_DISTRIBUTION_PASSWORD" -k "$chain" -T /usr/bin/codesign -T /usr/bin/security
unset IOS_DISTRIBUTION_PASSWORD
rm -f "$work/identity.p12"
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$password" "$chain" >/dev/null
unset password
security list-keychains -d user -s "$chain"

if [[ -n "${IOS_USES_NON_EXEMPT_ENCRYPTION:-}" ]]; then
  [[ "$IOS_USES_NON_EXEMPT_ENCRYPTION" == YES || "$IOS_USES_NON_EXEMPT_ENCRYPTION" == NO ]] ||
    { echo 'Valor inválido de IOS_USES_NON_EXEMPT_ENCRYPTION.' >&2; exit 1; }
  args+=(INFOPLIST_KEY_ITSAppUsesNonExemptEncryption="$IOS_USES_NON_EXEMPT_ENCRYPTION")
fi
xcodebuild "${args[@]}" -archivePath "$work/NotaPF.xcarchive" \
  CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY='Apple Distribution' \
  DEVELOPMENT_TEAM="$team" PROVISIONING_PROFILE_SPECIFIER="$uuid" archive

options="$work/export.plist"
plutil -create xml1 "$options"
plutil -insert method -string app-store-connect "$options"
plutil -insert teamID -string "$team" "$options"
plutil -insert signingStyle -string manual "$options"
plutil -insert signingCertificate -string 'Apple Distribution' "$options"
plutil -insert provisioningProfiles -json "{\"$app_id\":\"$uuid\"}" "$options"
plutil -insert testFlightInternalTestingOnly -bool YES "$options"
plutil -insert manageAppVersionAndBuildNumber -bool NO "$options"
xcodebuild -exportArchive -archivePath "$work/NotaPF.xcarchive" \
  -exportOptionsPlist "$options" -exportPath "$work/ipa"

ipa="$work/ipa/NotaPF.ipa"
unzip -q "$ipa" -d "$work/inspect"
app="$work/inspect/Payload/NotaPF.app"
codesign --verify --deep --strict "$app"
[[ "$(plutil -extract CFBundleIdentifier raw "$app/Info.plist")" == "$app_id" &&
   "$(plutil -extract CFBundleShortVersionString raw "$app/Info.plist")" == "$VERSION" &&
   "$(plutil -extract CFBundleVersion raw "$app/Info.plist")" == "$BUILD" ]] ||
  { echo 'Identificador ou versão divergente no IPA.' >&2; exit 1; }
mv "$ipa" "$RUNNER_TEMP/NotaPF.ipa"
