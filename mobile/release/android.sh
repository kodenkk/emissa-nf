#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${RUNNER_TEMP:?}" "${VERSION:?}" "${BUILD:?}"
bundle=androidApp/build/outputs/bundle/release/androidApp-release.aab
tool="${BUNDLETOOL_JAR:-$RUNNER_TEMP/bundletool.jar}"

check_bundle() {
  if [[ ! -f "$tool" ]]; then
    curl -fsSL --retry 2 -o "$tool" \
      https://github.com/google/bundletool/releases/download/1.18.3/bundletool-all-1.18.3.jar
  fi
  local expected=a099cfa1543f55593bc2ed16a70a7c67fe54b1747bb7301f37fdfd6d91028e29
  [[ "$(openssl dgst -sha256 -r < "$tool" | cut -d ' ' -f1)" == "$expected" ]] ||
    { echo 'SHA-256 inesperado do bundletool.' >&2; exit 1; }
  java -jar "$tool" validate --bundle="$bundle" >/dev/null
  local manifest
  manifest="$(java -jar "$tool" dump manifest --bundle="$bundle")"
  [[ "$manifest" == *'package="br.com.kodenk.notapf"'* &&
     "$manifest" == *"android:versionCode=\"$BUILD\""* &&
     "$manifest" == *"android:versionName=\"$VERSION\""* ]] ||
    { echo 'Pacote ou versão divergente no AAB.' >&2; exit 1; }
  echo "NotaPF $VERSION ($BUILD) · bundle válido"
}

case "${1:-}" in
  build)
    ./gradlew --no-daemon :androidApp:bundleRelease "-PnotaVersion=$VERSION" "-PnotaBuild=$BUILD"
    check_bundle
    ;;
  check) check_bundle ;;
  sign)
    : "${ANDROID_UPLOAD_P12_BASE64:?}" "${ANDROID_UPLOAD_PASSWORD:?}" \
      "${ANDROID_UPLOAD_ALIAS:?}" "${ANDROID_UPLOAD_SHA256:?}"
    keys="$(mktemp -d "$RUNNER_TEMP/notapf-sign.XXXXXXXX")"
    trap 'rm -f "$keys/upload.p12"; rmdir "$keys"' EXIT
    printf '%s' "$ANDROID_UPLOAD_P12_BASE64" | base64 --decode > "$keys/upload.p12"
    unset ANDROID_UPLOAD_P12_BASE64
    store=(-keystore "$keys/upload.p12" -storetype PKCS12 -storepass:env ANDROID_UPLOAD_PASSWORD)
    actual="$(keytool -exportcert "${store[@]}" -alias "$ANDROID_UPLOAD_ALIAS" | sha256sum | cut -d ' ' -f1)"
    expected="$(printf '%s' "$ANDROID_UPLOAD_SHA256" | tr -d ':' | tr 'A-F' 'a-f')"
    [[ "$actual" == "$expected" ]] || { echo 'Certificado de envio incorreto.' >&2; exit 1; }
    signed="$RUNNER_TEMP/NotaPF.aab"
    jarsigner "${store[@]}" -signedjar "$signed" "$bundle" "$ANDROID_UPLOAD_ALIAS"
    jarsigner -verify -strict "${store[@]}" "$signed" "$ANDROID_UPLOAD_ALIAS"
    unset ANDROID_UPLOAD_PASSWORD
    bundle="$signed"
    check_bundle
    ;;
  *) echo 'Use build, check ou sign.' >&2; exit 1 ;;
esac
