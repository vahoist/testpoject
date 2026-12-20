/**
 * Administrative-centre reference points for UkraineAlarm "State"-level region IDs
 * (as returned by https://siren.pp.ua/api/v3/regions). They are used only to place a
 * labelled regional-alert reference on the map; they are never target locations.
 * Coordinates: OpenStreetMap (ODbL 1.0).
 */
export interface RegionReference {
  name: string
  center: string
  latitude: number
  longitude: number
}

export const STATE_REFERENCES: Record<string, RegionReference> = {
  '3': { name: 'Khmelnytskyi oblast', center: 'Khmelnytskyi', latitude: 49.4229, longitude: 26.9871 },
  '4': { name: 'Vinnytsia oblast', center: 'Vinnytsia', latitude: 49.2331, longitude: 28.4682 },
  '5': { name: 'Rivne oblast', center: 'Rivne', latitude: 50.6199, longitude: 26.2517 },
  '8': { name: 'Volyn oblast', center: 'Lutsk', latitude: 50.7472, longitude: 25.3258 },
  '9': { name: 'Dnipropetrovsk oblast', center: 'Dnipro', latitude: 48.4647, longitude: 35.0462 },
  '10': { name: 'Zhytomyr oblast', center: 'Zhytomyr', latitude: 50.2547, longitude: 28.6587 },
  '11': { name: 'Zakarpattia oblast', center: 'Uzhhorod', latitude: 48.6208, longitude: 22.2879 },
  '12': { name: 'Zaporizhzhia oblast', center: 'Zaporizhzhia', latitude: 47.8397, longitude: 35.1390 },
  '13': { name: 'Ivano-Frankivsk oblast', center: 'Ivano-Frankivsk', latitude: 48.9226, longitude: 24.7111 },
  '14': { name: 'Kyiv oblast', center: 'Kyiv', latitude: 50.4501, longitude: 30.5234 },
  '15': { name: 'Kirovohrad oblast', center: 'Kropyvnytskyi', latitude: 48.5079, longitude: 32.2623 },
  '16': { name: 'Luhansk oblast', center: 'Luhansk', latitude: 48.5740, longitude: 39.3078 },
  '17': { name: 'Mykolaiv oblast', center: 'Mykolaiv', latitude: 46.9750, longitude: 31.9946 },
  '18': { name: 'Odesa oblast', center: 'Odesa', latitude: 46.4825, longitude: 30.7233 },
  '19': { name: 'Poltava oblast', center: 'Poltava', latitude: 49.5883, longitude: 34.5514 },
  '20': { name: 'Sumy oblast', center: 'Sumy', latitude: 50.9077, longitude: 34.7981 },
  '21': { name: 'Ternopil oblast', center: 'Ternopil', latitude: 49.5535, longitude: 25.5948 },
  '22': { name: 'Kharkiv oblast', center: 'Kharkiv', latitude: 49.9935, longitude: 36.2304 },
  '23': { name: 'Kherson oblast', center: 'Kherson', latitude: 46.6354, longitude: 32.6169 },
  '24': { name: 'Cherkasy oblast', center: 'Cherkasy', latitude: 49.4444, longitude: 32.0598 },
  '25': { name: 'Chernihiv oblast', center: 'Chernihiv', latitude: 51.4982, longitude: 31.2893 },
  '26': { name: 'Chernivtsi oblast', center: 'Chernivtsi', latitude: 48.2911, longitude: 25.9357 },
  '27': { name: 'Lviv oblast', center: 'Lviv', latitude: 49.8397, longitude: 24.0297 },
  '28': { name: 'Donetsk oblast', center: 'Donetsk', latitude: 48.0159, longitude: 37.8028 },
  '31': { name: 'Kyiv city', center: 'Kyiv', latitude: 50.4501, longitude: 30.5234 },
  '564': { name: 'Zaporizhzhia city', center: 'Zaporizhzhia', latitude: 47.8397, longitude: 35.1390 },
  '926': { name: 'Mykolaiv city', center: 'Mykolaiv', latitude: 46.9750, longitude: 31.9946 },
  '1293': { name: 'Kharkiv city', center: 'Kharkiv', latitude: 49.9935, longitude: 36.2304 },
  '9999': { name: 'Autonomous Republic of Crimea', center: 'Simferopol', latitude: 44.9521, longitude: 34.1024 }
}

/** UkraineAlarm test region; never shown. */
export const IGNORED_REGION_IDS = new Set(['0'])
