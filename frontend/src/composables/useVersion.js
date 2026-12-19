import { useAutoUpdatePwa } from '@greenborn/vue-greenborn-sso-front'
import { version as buildVersion } from '../../package.json'

// Instancia única de useAutoUpdatePwa (vue-greenborn-sso-front >= 1.9.0), equivalente al store
// `version` del SGI pero sin Pinia (este proyecto no lo usa).
export const autoUpdate = useAutoUpdatePwa({
  versionUrl: '/version.json',
  currentVersion: buildVersion,
})
