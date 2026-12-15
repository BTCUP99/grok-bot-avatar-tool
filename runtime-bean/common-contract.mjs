// Each signed release is pinned by patch.mjs before these private names are used.
// The 0.78 releases share bindings; 0.79.4 and 1.0.1 share the reviewed renderer helpers.
const nativeBindings = Object.freeze({
  rendererEntry: 'function Xg(e,t,n,r,i={}){',
  exportStart: 'export{Nn as $',
  playerEngine: 'a=eo({body:t.body}),o=t.state===void 0?null:go(a,t.state,',
  playerWithState: 'a=eo({body:t.body,avatarState:()=>t.state}),o=t.state===void 0?null:go(a,t.state,',
  probes: 'go as stateController,lo as stateDefinitions,Wr as quaternionEuler,Oo as eyeLayout,dc as geometry',
});
const nativeBindings0794 = Object.freeze({
  ...nativeBindings,
  rendererEntry: 'function Qg(e,t,n,r,i={}){',
  exportStart: 'export{In as $',
});
const helperNames0794 = Object.freeze({Dp:'kp',kp:'jp',jp:'Np',Hp:'Wp',Hg:'Wg'});
const nativeBindings130 = Object.freeze({
  rendererEntry: 'function Wg(e,t,n,r,i={}){',
  exportStart: 'export{On as $',
  playerEngine: 'a=Qa({body:t.body}),o=t.state===void 0?null:uo(a,t.state,',
  playerWithState: 'a=Qa({body:t.body,avatarState:()=>t.state}),o=t.state===void 0?null:uo(a,t.state,',
  probes: 'uo as stateController,io as stateDefinitions,Hr as quaternionEuler,Co as eyeLayout,ic as geometry',
});
const helperNames130 = Object.freeze({
  // Native shape catalogs, geometry constructors, and eye layout.
  Hs:'Fs', cc:'tc', vc:'dc', Cc:'gc', Fc:'Oc', xc:'mc', Oo:'Co',
  // Surface projection, eye contours, path conversion, and SVG assembly.
  dc:'ic', ko:'wo', tl:'Yc', nu:'Xl', jp:'kp', Hp:'Bp', Dp:'Tp', kp:'Dp', Hg:'Ig',
  eo:'Qa',
});
const nativeBindings1113 = Object.freeze({
  rendererEntry: 'function FQ(e,t,n,r,i={}){',
  exportStart: 'export{g5 as $',
  playerEngine: 'a=lB({body:t.body}),o=t.state===void 0?null:xB(a,t.state,',
  playerWithState: 'a=lB({body:t.body,avatarState:()=>t.state}),o=t.state===void 0?null:xB(a,t.state,',
  probes: 'xB as stateController,hB as stateDefinitions,QL as quaternionEuler,NB as eyeLayout,CH as geometry,cR as nativeBodies',
  // The bundled API keys for the engine, pointer, palette and SVG changed together.
  offlineExports: Object.freeze({P:'Ci', L:'Ei', D:'hi', O:'gi'}),
});
const helperNames1113 = Object.freeze({
  Hs:'ZV', cc:'vH', vc:'jH', Cc:'IH', z:'eH', Fc:'JH', xc:'PH', Oo:'NB',
  dc:'CH', ko:'FB', tl:'bU', nu:'DW', jp:'hY', Hp:'kY', Dp:'dY', kp:'pY', Hg:'DQ',
  eo:'lB',
});

export function commonBindings(version) {
  if (version === '0.78.4' || version === '0.78.5') return nativeBindings;
  if (version === '0.79.4' || version === '1.0.1') return nativeBindings0794;
  if (version === '1.3.0') return nativeBindings130;
  if (version === '1.11.3') return nativeBindings1113;
  throw Error('No native renderer contract for Grok Bot ' + version);
}

// Translate only our injected materials. In 0.79.4, several old names still
// exist but refer to different functions, so changing the vendor module is unsafe.
export function bindCommonHelpers(source, version) {
  commonBindings(version);
  if (version === '0.78.4' || version === '0.78.5') return source;
  const names = version === '1.11.3' ? helperNames1113
    : version === '1.3.0' ? helperNames130 : helperNames0794;
  const identifiers = new RegExp('\\b(?:' + Object.keys(names).join('|') + ')\\b', 'g');
  return source.replace(identifiers, name => names[name]);
}

export function patchCommon({version, source, shape, appearance, usesLibrary, read, replace, libraryCharacters}) {
  const bindings = commonBindings(version);
  let adapted = source;
  let material;
  let dispatch;
  if (usesLibrary) {
    const definitions = read('library-runtime.js').replaceAll('__LIBRARY_CHARACTERS__', JSON.stringify(libraryCharacters));
    material = [
      read('milkcat-shape.js'), read('neon-shape.js'),
      read('../avatar-designs/catalog-shapes.js'), read('../avatar-designs/fantasy-shapes.js'), definitions,
    ].join('\n');
    dispatch = 'if(e.body.startsWith(`robot_`))return libraryNativeSvg(e,t,n,r,i);if(e.body===`neonNight`)return neonNativeSvg(e,t,n,r,i);';
  } else {
    const body = 'e.body===`' + shape + '`';
    const condition = shape === 'neonNight' ? body : body + '&&e.bodies.length===1&&e.morph==null';
    dispatch = 'if(' + condition + ')return ' + appearance.renderer + '(e,t,n,r,i);';
    material = (shape === 'neonNight' ? read('milkcat-shape.js') + '\n' : '') + read(appearance.source);
  }
  adapted = replace(adapted, bindings.rendererEntry, bindings.rendererEntry + dispatch, 'shape renderer');
  adapted = replace(adapted, bindings.exportStart, bindCommonHelpers(material, version) + '\n' + bindings.exportStart, 'shape geometry');
  if (usesLibrary) {
    adapted = replace(adapted, bindings.playerEngine, bindings.playerWithState, 'per-player activity state');
  }
  return adapted;
}

// Use the engine's complete roster (including seasonal bodies) when available.
// Older reviewed adapters used the same fixed set of 25 bodies.
export function originalBodyNames(native) {
  return native.nativeBodies ?? ['sphere','bean','pebble','egg','squircle','tablet','capsule','cylinder','hex','gem','crystal','wedge','shield','dome','arch','cloud','teardrop','leaf','square','sparkle','clover','starFlower','heartChubby','house','star6'];
}

// Offline inspection uses the exact helper and common module from the same
// verified archive. The additions only name bindings for the offline checks.
export async function loadCommonModule({archive, contract}, source, extraExports = '') {
  const {probes, offlineExports} = commonBindings(contract.version);
  const dataURL = value => 'data:text/javascript;base64,' + Buffer.from(value).toString('base64');
  const importPath = './' + contract.helper;
  if (!source.includes(importPath)) throw Error('Pinned native module has no import of ' + contract.helper);
  const helper = archive.read('dist/renderer/assets/' + contract.helper);
  const resolved = source.replaceAll(importPath, dataURL(helper));
  const exports = extraExports ? probes + ',' + extraExports : probes;
  try {
    const native = await import(dataURL(resolved + '\nexport {' + exports + '};'));
    if (!offlineExports) return native;
    const aliases = {};
    for (const [key, exported] of Object.entries(offlineExports)) {
      if (typeof native[exported] !== 'function') throw Error('Missing avatar export: ' + exported);
      aliases[key] = native[exported];
    }
    return {...native, ...aliases};
  } catch (error) {
    // Node normally includes the entire data URL in its stack trace.
    throw Error('Cannot load the ' + contract.version + ' native renderer: ' +
      String(error.message).replace(/data:text\/javascript;base64,[A-Za-z0-9+/=]+/g, '[native module]').slice(0, 400));
  }
}
