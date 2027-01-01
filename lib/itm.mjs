// מ-WGS84 (קו אורך, קו רוחב) לרשת ישראל החדשה (ITM). בלי הזזת דאטום, כמו ב-PLANS-GH (plans-model.js, wgs2itm):
// שני המודלים נבנו כך, ולכן הם מתיישבים זה על זה. להשוואה חזותית, לא למדידה.
const D = Math.PI / 180, A = 6378137, F = 1 / 298.257222101;   // GRS80
export function wgsToItm(lng, lat){
  const e2 = F * (2 - F), phi = lat * D, lon = lng * D;
  // 2. מרקטור רוחבי
  const k0 = 1.0000067, lon0 = 35.2045169444444 * D, lat0 = 31.7343936111111 * D, FE = 219529.584, FN = 626907.39;
  const e4 = e2 * e2, e6 = e4 * e2, ep2 = e2 / (1 - e2);
  const Mf = q => A * ((1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * q - (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * q) + (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * q) - (35 * e6 / 3072) * Math.sin(6 * q));
  const n = A / Math.sqrt(1 - e2 * Math.sin(phi) ** 2), t = Math.tan(phi) ** 2, c = ep2 * Math.cos(phi) ** 2, a = (lon - lon0) * Math.cos(phi);
  const E = FE + k0 * n * (a + (1 - t + c) * a ** 3 / 6 + (5 - 18 * t + t * t + 72 * c - 58 * ep2) * a ** 5 / 120);
  const Nn = FN + k0 * (Mf(phi) - Mf(lat0) + n * Math.tan(phi) * (a * a / 2 + (5 - t + 9 * c + 4 * c * c) * a ** 4 / 24 + (61 - 58 * t + t * t + 600 * c - 330 * ep2) * a ** 6 / 720));
  return [E, Nn];
}
