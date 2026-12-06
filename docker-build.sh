#!/bin/sh

if [ -z "${FEDISEER_APP_MAINTAINER+x}" ]; then
  echo "Maintainer must be specified using the FEDISEER_APP_MAINTAINER env variable."
  exit 1
fi

FEDISEER_API_URL=${FEDISEER_API_URL:-https://fediseer.com/api}
FEDISEER_API_VERSION=${FEDISEER_API_VERSION:-v1}
FEDISEER_APP_NAME=${FEDISEER_APP_NAME:-FediseerGUI}
FEDISEER_MAINTAINER_URL=${FEDISEER_MAINTAINER_URL:-https://github.com/unruffled3118}
FEDISEER_DEFAULT_CENSURE_LIST_FILTER_INSTANCES=${FEDISEER_DEFAULT_CENSURE_LIST_FILTER_INSTANCES:-__all__}
FEDISEER_SOURCE_CODE_LINK=${FEDISEER_SOURCE_CODE_LINK:-https://github.com/unruffled3118/FediseerGUI}
FEDISEER_DONATE_LINK=${FEDISEER_DONATE_LINK:-https://liberapay.com/Fediseer/}

escape_js() {
  printf '%s' "$1" | sed "s/'/\\\\'/g"
}

CENSURE_LIST_FILTER='['
OLD_IFS=$IFS
IFS=','
for INSTANCE in $FEDISEER_DEFAULT_CENSURE_LIST_FILTER_INSTANCES; do
  CENSURE_LIST_FILTER="$CENSURE_LIST_FILTER '$(escape_js "$INSTANCE")',"
done
IFS=$OLD_IFS
CENSURE_LIST_FILTER="$CENSURE_LIST_FILTER]"

RUNTIME_FILE=${RUNTIME_FILE:-/usr/share/nginx/html/assets/runtime-environment.js}

# Start from an empty file so restarts inside one container do not duplicate the assignments.
: > "$RUNTIME_FILE"

{
  echo "window['FEDISEER_API_URL'] = '$(escape_js "$FEDISEER_API_URL")';"
  echo "window['FEDISEER_API_VERSION'] = '$(escape_js "$FEDISEER_API_VERSION")';"
  echo "window['FEDISEER_APP_NAME'] = '$(escape_js "$FEDISEER_APP_NAME")';"
  echo "window['FEDISEER_APP_MAINTAINER'] = '$(escape_js "$FEDISEER_APP_MAINTAINER")';"
  echo "window['FEDISEER_MAINTAINER_URL'] = '$(escape_js "$FEDISEER_MAINTAINER_URL")';"
  echo "window['FEDISEER_SOURCE_CODE_LINK'] = '$(escape_js "$FEDISEER_SOURCE_CODE_LINK")';"
  echo "window['FEDISEER_DONATE_LINK'] = '$(escape_js "$FEDISEER_DONATE_LINK")';"
  echo "window['FEDISEER_DEFAULT_CENSURE_LIST_FILTER_INSTANCES'] = $CENSURE_LIST_FILTER;"
  if [ -n "${FEDISEER_APP_VERSION+x}" ]; then
    echo "window['FEDISEER_APP_VERSION'] = '$(escape_js "$FEDISEER_APP_VERSION")';"
  fi
} >> "$RUNTIME_FILE"
