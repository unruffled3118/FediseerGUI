import {FilterSpecialValueAllInstances} from "../app/shared/constants";

function getEnvironmentVariable<T>(variable: string, defaultValue: T): T {
  if (typeof window === 'undefined') {
    return defaultValue;
  }

  const value = (window as unknown as Record<string, unknown>)[variable];
  if (typeof value === 'undefined') {
    return defaultValue;
  }

  return value as T;
}

export const environment = {
  apiUrl: getEnvironmentVariable('FEDISEER_API_URL', 'https://fediseer.com/api'),
  apiVersion: getEnvironmentVariable('FEDISEER_API_VERSION', 'v1'),
  appName: getEnvironmentVariable('FEDISEER_APP_NAME', 'FediseerGUI'),
  appVersion: getEnvironmentVariable('FEDISEER_APP_VERSION', '0.21.0'),
  maintainer: getEnvironmentVariable('FEDISEER_APP_MAINTAINER', 'unruffled@duck.com'),
  maintainerUrl: getEnvironmentVariable('FEDISEER_MAINTAINER_URL', 'https://github.com/unruffled3118'),
  defaultCensuresListInstanceFilter: getEnvironmentVariable('FEDISEER_DEFAULT_CENSURE_LIST_FILTER_INSTANCES', [FilterSpecialValueAllInstances]),
  sourceCodeLink: getEnvironmentVariable('FEDISEER_SOURCE_CODE_LINK', 'https://github.com/unruffled3118/FediseerGUI'),
  donateLink: getEnvironmentVariable('FEDISEER_DONATE_LINK', 'https://liberapay.com/Fediseer/'),
  production: true,
};
