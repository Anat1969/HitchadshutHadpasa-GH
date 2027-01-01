// חלקי המודל, שמותיהם וצבעיהם. הצבעים מהתקן המשותף (מקרא מבא"ת), והקרקע והקיים ניטרליים.
import { landUseColor, landUseLabel, NEUTRAL } from '../standard/urban-standard.mjs';
export const PART_STYLE = {
  ground:{ name:'קרקע', color:'#f2f0ea' },
  water:{ name:'מים', color:'#9cc3e6' },
  roads:{ name:'כבישים ושבילים', color:'#cbc8bf' },
  existing:{ name:'קיים', color:'#77746d' },
  trees:{ name:'עצים', color:'#4f8a3c' },
};
export function partStyle(key){
  if(PART_STYLE[key]) return PART_STYLE[key];
  const cat = key.replace(/^use:/, '');
  return { name:landUseLabel(cat), color:landUseColor(cat) || NEUTRAL };
}
export function partList(model, engine){
  const style = key => model.meta && model.meta[key] ? { name:model.meta[key].name, color:model.meta[key].color, f:model.meta[key].f, group:model.meta[key].group } : partStyle(key);
  return Object.entries(model.parts).filter(([, m]) => m && m.numTri() > 0).map(([key, m]) => ({ key, ...style(key), mesh:engine.mesh(m) }));
}

/** פריטי ההדפסה של תוכנית בינוי: הלוח במקומו, והבניינים בשורה לידו, על המשטח. */
export function siteGroups(model, engine){
  const list = partList(model, engine), plate = list.filter(p => p.group === 'plate'), b = model.plate.boundingBox();
  const groups = [{ name:'לוח הפיתוח', parts:plate }]; let x = b.max[0] + 6;
  for(const key of model.bodies){ const bb = model.parts[key].boundingBox(), p = list.find(q => q.key === key);
    groups.push({ name:p.name, parts:[p], move:[x - bb.min[0], b.min[1] - bb.min[1], -bb.min[2]] }); x += bb.max[0] - bb.min[0] + 4; }
  return groups;
}
