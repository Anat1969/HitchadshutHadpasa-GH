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
  return Object.entries(model.parts).filter(([, m]) => m && m.numTri() > 0).map(([key, m]) => ({ key, ...partStyle(key), mesh:engine.mesh(m) }));
}
