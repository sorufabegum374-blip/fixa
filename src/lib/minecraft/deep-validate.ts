// Deep validation: cross-file references, Molang, Script API and GLSL checks. Pure and dependency-free.
// Errors always start with the path of the file that needs fixing, so the AI repair loop can target it.
import type { PackFile } from './pack';
import { VIBRANT_FILE, VV_MIN_ENGINE, olderThan, parseEngineVersion } from './autofix';
import { VV_SCHEMA } from './vv-schema';

export interface DeepReport { errors: string[]; warnings: string[] }
const parse = (s: string): any => { try { return JSON.parse(s); } catch { return undefined; } };
const obj = (v: unknown): Record<string, any> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, any>) : {});

function lev(a: string, b: string) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length]!;
}
/** Closest known name within 2 edits, or undefined when the name is known or nothing is close (so new valid names are never flagged). */
function near(name: string, known: Iterable<string>) {
  if (name.length < 7) return undefined; let best: string | undefined, bd = 3;
  for (const k of known) { if (k === name) return undefined; const d = lev(name, k); if (d < bd) { bd = d; best = k; } }
  return best;
}
const set = (s: string) => new Set(s.split(/\s+/).filter(Boolean));

const ENTITY = set(`minecraft:health minecraft:attack minecraft:movement minecraft:movement.basic minecraft:movement.fly minecraft:movement.hover minecraft:movement.skip minecraft:movement.sway minecraft:movement.glide
minecraft:navigation.walk minecraft:navigation.fly minecraft:navigation.swim minecraft:navigation.climb minecraft:navigation.float minecraft:navigation.generic minecraft:collision_box minecraft:physics minecraft:type_family
minecraft:loot minecraft:scale minecraft:nameable minecraft:knockback_resistance minecraft:follow_range minecraft:jump.static minecraft:jump.dynamic minecraft:can_climb minecraft:is_baby minecraft:variant minecraft:mark_variant
minecraft:skin_id minecraft:pushable minecraft:push_through minecraft:fire_immune minecraft:breathable minecraft:burns_in_daylight minecraft:inventory minecraft:equipment minecraft:equippable minecraft:healable
minecraft:tameable minecraft:rideable minecraft:leashable minecraft:interact minecraft:ambient_sound_interval minecraft:despawn minecraft:persistent minecraft:instant_despawn minecraft:damage_sensor minecraft:environment_sensor
minecraft:timer minecraft:behavior.random_stroll minecraft:behavior.look_at_player minecraft:behavior.random_look_around minecraft:behavior.float minecraft:behavior.melee_attack minecraft:behavior.nearest_attackable_target
minecraft:behavior.hurt_by_target minecraft:behavior.panic minecraft:behavior.follow_owner minecraft:behavior.follow_parent minecraft:behavior.avoid_mob_type minecraft:behavior.breed minecraft:behavior.tempt
minecraft:behavior.move_towards_target minecraft:behavior.ranged_attack minecraft:behavior.random_swim minecraft:behavior.random_fly minecraft:behavior.leap_at_target minecraft:behavior.stomp_attack minecraft:behavior.charge_attack`);
const ITEM = set(`minecraft:icon minecraft:display_name minecraft:max_stack_size minecraft:damage minecraft:durability minecraft:wearable minecraft:repairable minecraft:food minecraft:cooldown minecraft:enchantable minecraft:hand_equipped
minecraft:glint minecraft:can_destroy_in_creative minecraft:use_modifiers minecraft:throwable minecraft:projectile minecraft:shooter minecraft:block_placer minecraft:fuel minecraft:custom_components minecraft:tags
minecraft:liquid_clipped minecraft:interact_button minecraft:allow_off_hand minecraft:digger minecraft:record minecraft:bundle_interaction minecraft:storage_item minecraft:dyeable minecraft:compostable minecraft:should_despawn
minecraft:stacked_by_data minecraft:use_animation minecraft:damage_absorption minecraft:entity_placer minecraft:icon_texture`);
const BLOCK = set(`minecraft:geometry minecraft:material_instances minecraft:light_emission minecraft:light_dampening minecraft:destructible_by_mining minecraft:destructible_by_explosion minecraft:friction minecraft:flammable
minecraft:map_color minecraft:loot minecraft:collision_box minecraft:selection_box minecraft:display_name minecraft:transformation minecraft:placement_filter minecraft:tick minecraft:custom_components minecraft:tags
minecraft:crafting_table minecraft:unit_cube minecraft:queued_ticking minecraft:random_ticking minecraft:redstone_conductivity minecraft:item_visual minecraft:support minecraft:destruction_particles`);
const MATH = set('abs acos asin atan atan2 ceil clamp cos die_roll die_roll_integer exp floor hermite_blend lerp lerprotate ln max min min_angle mod pi pow random random_integer round sin sqrt trunc sign inverse_lerp ease_in_quad ease_out_quad ease_in_out_quad ease_in_cubic ease_out_cubic ease_in_out_cubic ease_in_quart ease_out_quart ease_in_out_quart ease_in_quint ease_out_quint ease_in_out_quint ease_in_sine ease_out_sine ease_in_out_sine ease_in_expo ease_out_expo ease_in_out_expo ease_in_circ ease_out_circ ease_in_out_circ ease_in_back ease_out_back ease_in_out_back ease_in_elastic ease_out_elastic ease_in_out_elastic ease_in_bounce ease_out_bounce ease_in_out_bounce');
const QUERY = set(`query.is_on_ground query.is_sneaking query.is_sprinting query.is_moving query.is_alive query.health query.max_health query.target_x_rotation query.target_y_rotation query.head_x_rotation query.head_y_rotation
query.anim_time query.life_time query.modified_move_speed query.ground_speed query.vertical_speed query.is_baby query.variant query.mark_variant query.skin_id query.is_in_water query.is_riding query.has_target query.time_stamp
query.delta_time query.is_on_fire query.is_swimming query.is_jumping query.is_sleeping query.body_y_rotation query.yaw_speed query.walk_distance query.position query.is_using_item query.is_eating query.blocking query.is_gliding query.is_levitating query.is_spectator query.state_time query.time_of_day query.entity_biome_has_any_tags
query.main_hand_item_use_duration query.main_hand_item_max_duration query.position_delta query.base_swing_duration query.equipped_item_any_tag query.is_charged query.is_tamed query.is_sitting query.is_angry`);
const EVENTS = set(`playerJoin playerLeave playerSpawn entityDie entityHurt entitySpawn entityRemove entityHitEntity entityHitBlock itemUse itemUseOn itemStartUse itemStopUse itemCompleteUse itemReleaseUse playerBreakBlock
playerPlaceBlock playerInteractWithBlock playerInteractWithEntity chatSend buttonPush leverAction pressurePlatePush projectileHitBlock projectileHitEntity explosion blockExplode effectAdd dataDrivenEntityTrigger weatherChange
worldInitialize gameRuleChange playerGameModeChange playerDimensionChange pistonActivate targetBlockHit tripWireTrip entityLoad playerEmote entityHealthChanged scriptEventReceive`);
const ID = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;
const root = (p: string) => (p.includes('/') ? p.split('/')[0] + '/' : '');

export function deepValidate(files: PackFile[], kind: string): DeepReport {
  const r = kind === 'java' ? deepJava(files) : deepBedrock(files);
  return { errors: [...new Set(r.errors)], warnings: [...new Set(r.warnings)] };
}

// ───────────────────────── Bedrock ─────────────────────────
function checkMolang(path: string, json: any, errors: string[], warnings: string[]) {
  const seen = new Set<string>();
  const walk = (v: unknown) => {
    if (typeof v === 'string') {
      if (!/\b(?:query|math|variable|temp|context)\.[a-z_]|\b[qvtc]\.[a-z_]{2,}/i.test(v) || seen.has(v)) return; seen.add(v);
      const bal = (o: string, c: string) => v.split(o).length !== v.split(c).length;
      if (bal('(', ')') || bal('[', ']')) errors.push(`${path}: Molang "${v.slice(0, 60)}" has unbalanced brackets.`);
      for (const m of v.matchAll(/\bmath\.(\w+)/gi)) if (!MATH.has(m[1]!.toLowerCase())) warnings.push(`${path}: Molang function math.${m[1]} is not in Fixa's list (check the spelling; newer game versions add functions).`);
      for (const m of v.matchAll(/\bquery\.(\w+)/gi)) { const n = 'query.' + m[1]!.toLowerCase(), s = near(n, QUERY); if (s) warnings.push(`${path}: "${n}" is not a known query, did you mean ${s}?`); }
    } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(json);
}

function deepBedrock(files: PackFile[]): DeepReport {
  const errors: string[] = [], warnings: string[] = [];
  const js = files.filter((f) => /\.json$/.test(f.path)).map((f) => ({ f, j: parse(f.content) })).filter((x) => x.j !== undefined);
  const ids = { entity: new Map<string, string>(), item: new Map<string, string>(), block: new Map<string, string>(), geo: new Set<string>(), anim: new Set<string>(), ctrl: new Set<string>(), render: new Set<string>(), iconKeys: new Set<string>(), terrainKeys: new Set<string>() };
  const checkId = (path: string, id: unknown, what: string) => {
    if (typeof id !== 'string' || !ID.test(id)) errors.push(`${path}: ${what} identifier "${String(id)}" must look like namespace:name (lowercase).`);
    else if (id.startsWith('minecraft:')) errors.push(`${path}: custom ${what} must not use the "minecraft:" namespace (${id}).`);
  };
  const components = (path: string, comps: Record<string, any>, known: Set<string>, label: string) => {
    for (const k of Object.keys(comps)) {
      if (!k.includes(':')) { errors.push(`${path}: ${label} component "${k}" needs a namespace (e.g. minecraft:${k}).`); continue; }
      if (k.startsWith('minecraft:')) { const s = near(k, known); if (s) warnings.push(`${path}: unknown ${label} component "${k}", did you mean ${s}?`); }
    }
  };

  // pass 1: collect definitions
  for (const { f, j } of js) {
    const p = f.path;
    const ent = j['minecraft:entity'], it = j['minecraft:item'], bl = j['minecraft:block'];
    if (ent?.description) { const id = ent.description.identifier; checkId(p, id, 'entity'); if (typeof id === 'string') { if (ids.entity.has(id)) errors.push(`${p}: entity ${id} is already defined in ${ids.entity.get(id)}.`); ids.entity.set(id, p); } }
    if (it?.description) { const id = it.description.identifier; checkId(p, id, 'item'); if (typeof id === 'string') ids.item.set(id, p); }
    if (bl?.description) { const id = bl.description.identifier; checkId(p, id, 'block'); if (typeof id === 'string') ids.block.set(id, p); }
    for (const g of Array.isArray(j['minecraft:geometry']) ? j['minecraft:geometry'] : []) { const id = g?.description?.identifier; if (typeof id === 'string') ids.geo.add(id); }
    for (const k of Object.keys(j)) if (/^geometry\./.test(k)) ids.geo.add(k.split(':')[0]!);
    for (const k of Object.keys(obj(j.animations))) ids.anim.add(k);
    for (const k of Object.keys(obj(j.animation_controllers))) { ids.ctrl.add(k); ids.anim.add(k); }
    for (const k of Object.keys(obj(j.render_controllers))) ids.render.add(k);
    if (/item_texture\.json$/.test(p)) for (const k of Object.keys(obj(j.texture_data))) ids.iconKeys.add(k);
    if (/terrain_texture\.json$/.test(p)) for (const k of Object.keys(obj(j.texture_data))) ids.terrainKeys.add(k);
  }
  const known = (id: string) => id.startsWith('minecraft:') || ids.item.has(id) || ids.block.has(id) || ids.entity.has(id);
  const lootPaths = new Set(files.map((f) => f.path));

  // pass 2: validate
  for (const { f, j } of js) {
    const p = f.path; checkMolang(p, j, errors, warnings);
    const ent = j['minecraft:entity'], cl = j['minecraft:client_entity'], it = j['minecraft:item'], bl = j['minecraft:block'];
    if (ent) {
      components(p, obj(ent.components), ENTITY, 'entity');
      for (const g of Object.values(obj(ent.component_groups))) components(p, obj(g), ENTITY, 'entity');
      const lt = ent.components?.['minecraft:loot']?.table;
      if (typeof lt === 'string' && !lootPaths.has(lt) && !files.some((x) => x.path.endsWith('/' + lt))) errors.push(`${p}: loot table "${lt}" does not exist.`);
      if (!cl && !js.some((x) => x.j['minecraft:client_entity']?.description?.identifier === ent.description?.identifier)) warnings.push(`${p}: entity ${ent.description?.identifier} has no client_entity (it will render with the default model).`);
    }
    if (cl?.description) {
      const d = cl.description;
      // A client entity for a vanilla identifier (minecraft:player, minecraft:zombie, ...) overrides the vanilla one and
      // may use vanilla geometry, animations and controllers that are not in this pack. Custom entities may also reuse
      // the shared vanilla humanoid/player assets. Those references are valid.
      const override = typeof d.identifier === 'string' && d.identifier.startsWith('minecraft:');
      const vanillaAsset = (id: string) => override || /^(?:geometry|animation|controller\.animation)\.(?:humanoid|player)\b|^geometry\.cape$/.test(id);
      for (const [k, g] of Object.entries(obj(d.geometry))) if (typeof g === 'string' && !vanillaAsset(g) && !ids.geo.has(g)) errors.push(`${p}: geometry "${g}" (key ${k}) is not defined in any models file.`);
      for (const [k, a] of Object.entries(obj(d.animations))) if (typeof a === 'string' && !vanillaAsset(a) && !ids.anim.has(a)) errors.push(`${p}: animation "${a}" (key ${k}) is not defined.`);
      for (const rc of Array.isArray(d.render_controllers) ? d.render_controllers : []) { const n = typeof rc === 'string' ? rc : Object.keys(obj(rc))[0]; if (n && !override && !n.startsWith('controller.render.default') && !ids.render.has(n)) errors.push(`${p}: render controller "${n}" is not defined.`); }
      if (!override && !js.some((x) => x.j['minecraft:entity']?.description?.identifier === d.identifier)) warnings.push(`${p}: client entity ${d.identifier} has no matching server entity.`);
    }
    if (it) {
      components(p, obj(it.components), ITEM, 'item');
      const ic = it.components?.['minecraft:icon'];
      const key = typeof ic === 'string' ? ic : ic?.textures?.default ?? ic?.texture;
      if (typeof key === 'string' && ids.iconKeys.size && !ids.iconKeys.has(key)) errors.push(`${p}: icon "${key}" is missing from item_texture.json.`);
      if (!ic) warnings.push(`${p}: item ${it.description?.identifier} has no minecraft:icon (it will show a missing texture).`);
    }
    if (bl) {
      components(p, obj(bl.components), BLOCK, 'block');
      for (const inst of Object.values(obj(bl.components?.['minecraft:material_instances']?.mappings ?? bl.components?.['minecraft:material_instances']))) { const t = obj(inst)['texture']; if (typeof t === 'string' && ids.terrainKeys.size && !ids.terrainKeys.has(t)) errors.push(`${p}: block texture "${t}" is missing from terrain_texture.json.`); }
      const g = bl.components?.['minecraft:geometry']; const gid = typeof g === 'string' ? g : g?.identifier; if (typeof gid === 'string' && !gid.startsWith('minecraft:') && !ids.geo.has(gid)) errors.push(`${p}: block geometry "${gid}" is not defined.`);
    }
    for (const [name, c] of Object.entries(obj(j.animation_controllers))) {
      const states = obj(c?.states); if (c?.initial_state && !states[c.initial_state] && c.initial_state !== 'default') errors.push(`${p}: controller ${name} initial_state "${c.initial_state}" is not a state.`);
      for (const [sn, st] of Object.entries(states)) for (const t of Array.isArray(st?.transitions) ? st.transitions : []) for (const target of Object.keys(obj(t))) if (!states[target]) errors.push(`${p}: controller ${name} state "${sn}" transitions to missing state "${target}".`);
    }
    const sr = j['minecraft:spawn_rules']; if (sr?.description?.identifier && !ids.entity.has(sr.description.identifier)) errors.push(`${p}: spawn rule targets unknown entity ${sr.description.identifier}.`);
    const shaped = j['minecraft:recipe_shaped'], shapeless = j['minecraft:recipe_shapeless'], any = shaped ?? shapeless;
    if (any) {
      if (!any.description?.identifier) errors.push(`${p}: recipe has no description.identifier.`);
      const res = Array.isArray(any.result) ? any.result[0] : any.result, rid = typeof res === 'string' ? res : res?.item;
      if (typeof rid === 'string' && !known(rid)) errors.push(`${p}: recipe result "${rid}" is not a known item or block.`);
      if (shaped) {
        const pat: string[] = Array.isArray(shaped.pattern) ? shaped.pattern : [], key = obj(shaped.key);
        if (!pat.length || pat.length > 3 || pat.some((row) => typeof row !== 'string' || row.length > 3)) errors.push(`${p}: shaped recipe pattern must be 1-3 rows of up to 3 characters.`);
        for (const ch of new Set(pat.join('').replace(/ /g, ''))) if (!key[ch]) errors.push(`${p}: pattern uses "${ch}" but key has no entry for it.`);
        for (const [ch, v] of Object.entries(key)) { const id = typeof v === 'string' ? v : obj(v)['item']; if (typeof id === 'string' && !known(id)) errors.push(`${p}: key "${ch}" uses unknown item "${id}".`); }
      } else for (const ing of Array.isArray(shapeless.ingredients) ? shapeless.ingredients : []) { const id = typeof ing === 'string' ? ing : ing?.item; if (typeof id === 'string' && !known(id)) errors.push(`${p}: ingredient "${id}" is not a known item or block.`); }
    }
    for (const pool of Array.isArray(j.pools) ? j.pools : []) for (const e of Array.isArray(pool?.entries) ? pool.entries : []) if (e?.type === 'item' && typeof e.name === 'string' && !known(e.name)) errors.push(`${p}: loot entry "${e.name}" is not a known item or block.`);
  }
  checkVibrant(files, errors, warnings);
  for (const f of files) {
    if (/\.lang$/.test(f.path)) f.content.split(/\r?\n/).forEach((l, i) => { if (l.trim() && !l.trim().startsWith('#') && !l.includes('=')) warnings.push(`${f.path}: line ${i + 1} is not in key=value form.`); });
    if (/(^|\/)scripts\/.+\.js$/.test(f.path)) deepScript(f, files, errors, warnings);
  }
  return { errors, warnings };
}

// ───────────────────────── Vibrant Visuals ─────────────────────────
// Checks follow Microsoft's Vibrant Visuals docs and validator rules: the "pbr" capability (a pack with "raytraced"
// also activates Vibrant Visuals, but only on RTX devices) and min_engine_version 1.21.120+ (CHKMANIF134 is an Error),
// plus the identifiers that atmospherics/lighting/color_grading/water files define and biomes reference.
const VV_JSON = /(^|\/)(?:atmospherics|lighting|color_grading|water|pbr|cubemaps|local_lighting)\/[^/]+\.json$/i;
const VV_REFS = ['atmosphere_identifier', 'color_grading_identifier', 'lighting_identifier', 'water_identifier'];
const TEXTURE_SET_KEYS = ['color', 'normal', 'heightmap', 'metalness_emissive_roughness', 'metalness_emissive_roughness_subsurface'];

/**
 * Compares the JSON key paths of a Vibrant Visuals file with a pack that was tested in game. Minecraft silently
 * ignores keys it does not know, so an invented key (for example water.shallow_color) looks fine but does nothing.
 * Only warnings: the reference is one real pack, not Microsoft's complete schema.
 */
const SCHEMA_CATS = /(^|\/)(atmospherics|lighting|local_lighting|color_grading|water|pbr|cubemaps)\/[^/]+\.json$|\.client_biome\.json$/i;
export function unknownVibrantKeys(category: string, json: unknown): string[] {
  const allowed = VV_SCHEMA[category]; if (!allowed) return [];
  const set = new Set(allowed), bad: string[] = [];
  const visit = (v: unknown, pre: string, depth: number) => {
    if (!v || typeof v !== 'object' || Array.isArray(v) || depth > 6) return;
    const parent = pre.split('.').pop();
    for (const [k, x] of Object.entries(v)) {
      const n = /^\d+(\.\d+)?$/.test(k) || parent === 'minecraft:local_light_settings' ? '*' : k, p = pre ? `${pre}.${n}` : n;
      if (k === 'format_version' && !pre) continue;
      if (!set.has(p)) { bad.push(p); continue; } // report the first unknown level only
      visit(x, p, depth + 1);
    }
  };
  visit(json, '', 0);
  return bad;
}
function checkVibrantSchema(files: PackFile[], warnings: string[]) {
  for (const f of files) {
    if (f.encoding || !SCHEMA_CATS.test(f.path)) continue;
    const category = /\.client_biome\.json$/i.test(f.path) ? 'client_biome' : f.path.match(SCHEMA_CATS)?.[2]?.toLowerCase();
    const j = parse(f.content); if (!category || !j) continue;
    const bad = unknownVibrantKeys(category, j);
    if (bad.length) warnings.push(`${f.path}: ${bad.length} key(s) are not in the known ${category} format and Minecraft will probably ignore them: ${bad.slice(0, 6).map((k) => k.replace(/^minecraft:[a-z_]+\./, '')).join(', ')}${bad.length > 6 ? ', …' : ''}.`);
  }
}

function checkVibrant(files: PackFile[], errors: string[], warnings: string[]) {
  const vv = files.filter((f) => VIBRANT_FILE.test(f.path));
  if (!vv.length) return;
  checkVibrantSchema(files, warnings);
  const paths = new Set(files.map((f) => f.path));
  for (const r of new Set(vv.map((f) => root(f.path)))) {
    const mf = files.find((f) => f.path === r + 'manifest.json'), m = mf ? parse(mf.content) : undefined;
    if (!mf || !m || !(Array.isArray(m.modules) && m.modules.some((x: any) => x?.type === 'resources'))) continue;
    const caps: unknown[] = Array.isArray(m.capabilities) ? m.capabilities : [];
    const pbr = caps.includes('pbr'), rt = caps.includes('raytraced');
    if (!pbr && !rt) errors.push(`${mf.path}: Vibrant Visuals files are present but the manifest has no "pbr" capability, so Minecraft will ignore them.`);
    else if (!pbr) warnings.push(`${mf.path}: Vibrant Visuals is only activated through "raytraced" (RTX devices only). Add the "pbr" capability for cross-platform support.`);
    if (pbr) {
      const raw = m.header?.min_engine_version, v = parseEngineVersion(raw);
      if (v ? olderThan(v, VV_MIN_ENGINE) : raw === undefined) errors.push(`${mf.path}: the "pbr" capability needs min_engine_version 1.21.120 or higher (${v ? 'found ' + v.join('.') : 'it is missing'}).`);
    }
  }
  // The tested pack names its default files exactly like this; other names are only used through biome references.
  for (const r of new Set(vv.map((f) => root(f.path)))) {
    for (const [dir, name] of [['atmospherics', 'atmospherics.json'], ['lighting', 'global.json'], ['color_grading', 'color_grading.json']] as const) {
      const has = (n: string) => paths.has(`${r}${dir}/${n}`);
      if (vv.some((f) => f.path.startsWith(`${r}${dir}/`)) && !has(name)) warnings.push(`${r}${dir}/${name} is missing. The tested pack uses this exact file name for its default ${dir.replace('_', ' ')} settings; other file names may only apply to biomes that reference them.`);
    }
  }
  const defined = new Set<string>();
  for (const f of vv) {
    if (!VV_JSON.test(f.path) || f.encoding) continue;
    const j = parse(f.content); if (!j || typeof j !== 'object') continue;
    for (const v of Object.values(j)) { const id = obj(v)['description']?.identifier; if (typeof id === 'string') { defined.add(id); if (!ID.test(id)) warnings.push(`${f.path}: identifier "${id}" should look like namespace:name (lowercase).`); } }
  }
  // Only compared when this pack defines identifiers at all, so an unfamiliar file layout never causes false alarms.
  if (defined.size) for (const f of files) {
    if (!/\.client_biome\.json$/.test(f.path)) continue;
    const j = parse(f.content); if (!j) continue;
    const walk = (v: unknown): void => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) {
        if (VV_REFS.includes(k) && typeof x === 'string') { if (!x.startsWith('minecraft:') && !defined.has(x)) warnings.push(`${f.path}: ${k} "${x}" is not defined in any Vibrant Visuals file of this pack.`); }
        else walk(x);
      }
    };
    walk(j);
  }
  for (const f of vv) {
    if (!/\.texture_set\.json$/i.test(f.path)) continue;
    const set = parse(f.content)?.['minecraft:texture_set'];
    if (!set || typeof set !== 'object') { warnings.push(`${f.path}: missing the "minecraft:texture_set" object.`); continue; }
    const dir = f.path.replace(/[^/]+$/, '');
    for (const k of TEXTURE_SET_KEYS) { const v = set[k]; if (typeof v === 'string' && !['png', 'tga'].some((e) => paths.has(`${dir}${v}.${e}`))) warnings.push(`${f.path}: ${k} texture "${v}" does not exist next to this file.`); }
  }
}

function deepScript(f: PackFile, files: PackFile[], errors: string[], warnings: string[]) {
  const src = f.content;
  const mod = files.find((x) => x.path === root(f.path) + 'manifest.json'), deps = new Set<string>(((parse(mod?.content ?? '') ?? {}).dependencies ?? []).map((d: any) => d?.module_name).filter(Boolean));
  for (const m of src.matchAll(/from\s+['"](@minecraft\/[\w-]+)['"]/g)) if (mod && !deps.has(m[1]!)) errors.push(`${f.path}: imports ${m[1]} but ${mod.path} has no dependency on it.`);
  if (/\bworld\.events\b/.test(src)) errors.push(`${f.path}: world.events was removed; use world.afterEvents / world.beforeEvents.`);
  for (const m of src.matchAll(/\b(?:after|before)Events\.(\w+)/g)) { const s = near(m[1]!, EVENTS); if (s) warnings.push(`${f.path}: "${m[1]}" is not a known event, did you mean ${s}?`); }
  const code = src.replace(/^\s*import[\s\S]*?from\s*['"][^'"]+['"]\s*;?/gm, '').replace(/^\s*import\s*['"][^'"]+['"]\s*;?/gm, '').replace(/\bexport\s+default\s+/g, '').replace(/\bexport\s+/g, '');
  try { new Function('(async()=>{' + code + '\n})'); } catch (e) { if ((e as Error).name === 'SyntaxError') errors.push(`${f.path}: JavaScript syntax error: ${(e as Error).message}.`); }
}

// ───────────────────────── Java (GLSL + options) ─────────────────────────
const GLSL_TYPES = 'float|int|bool|uint|vec[234]|ivec[234]|bvec[234]|mat[234](?:x[234])?|sampler[123]D|samplerCube|void';
const BUILTIN = set(`radians degrees sin cos tan asin acos atan pow exp log exp2 log2 sqrt inversesqrt abs sign floor ceil fract mod min max clamp mix step smoothstep length distance dot cross normalize faceforward reflect refract
matrixCompMult lessThan lessThanEqual greaterThan greaterThanEqual equal notEqual any all not texture2D texture2DLod texture2DProj texture texelFetch textureLod textureSize ftransform main true false if else for while do return
break continue discard in out inout uniform varying attribute const highp mediump lowp flat smooth struct layout precision centroid noperspective transpose inverse determinant outerProduct dFdx dFdy fwidth round trunc
floatBitsToInt intBitsToFloat isnan isinf bitfieldExtract ${GLSL_TYPES.replace(/[|]/g, ' ').replace(/\[[^\]]*\]|\(\?:[^)]*\)\??/g, ' ')} vec2 vec3 vec4 ivec2 ivec3 ivec4 bvec2 bvec3 bvec4 mat2 mat3 mat4 sampler2D sampler3D samplerCube`);
const SWIZZLE = /^[xyzwrgbastpq]{1,4}$/;

function deepJava(files: PackFile[]): DeepReport {
  const errors: string[] = [], warnings: string[] = [];
  const progs = files.filter((f) => /^shaders\/.+\.(vsh|fsh|gsh|glsl)$/.test(f.path));
  const options = new Set<string>();
  for (const f of progs) for (const m of f.content.matchAll(/^\s*(?:\/\/)?\s*#define\s+([A-Z][A-Z0-9_]*)\b/gm)) options.add(m[1]!);
  for (const f of progs) {
    const code = f.content.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
    const declared = new Set<string>();
    for (const m of code.matchAll(/^\s*#\s*define\s+(\w+)/gm)) declared.add(m[1]!);
    for (const m of code.matchAll(new RegExp(`\\b(?:${GLSL_TYPES})\\s+((?:\\w+(?:\\s*\\[[^\\]]*\\])?(?:\\s*=[^;,)]*)?\\s*,\\s*)*\\w+)`, 'g'))) for (const n of m[1]!.split(',')) { const id = n.trim().match(/^\w+/); if (id) declared.add(id[0]); }
    for (const m of code.matchAll(/\bstruct\s+(\w+)/g)) declared.add(m[1]!);
    for (const m of code.matchAll(/\b(\w+)\s+(\w+)\s*[;=,)]/g)) if (declared.has(m[1]!)) declared.add(m[2]!); // struct-typed variables
    const body = code.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n').replace(/"[^"]*"/g, ' ');
    const flagged = new Set<string>();
    for (const m of body.matchAll(/(^|[^.\w])([A-Za-z_]\w*)\b(?!\s*:)/g)) {
      const n = m[2]!;
      if (declared.has(n) || BUILTIN.has(n) || n.startsWith('gl_') || SWIZZLE.test(n) || /^\d/.test(n) || options.has(n)) continue;
      flagged.add(n);
    }
    if (flagged.size) warnings.push(`${f.path}: possibly undeclared identifier(s): ${[...flagged].slice(0, 6).join(', ')}.`);
  }
  const props = files.find((f) => f.path === 'shaders/shaders.properties'), lang = files.find((f) => f.path === 'shaders/lang/en_US.lang');
  if (props) {
    props.content.split(/\r?\n/).forEach((l, i) => { const t = l.trim(); if (t && !t.startsWith('#') && !/^[\w.[\]:<>-]+\s*=/.test(t)) warnings.push(`${props.path}: line ${i + 1} is not key=value.`); });
    const res = props.content.match(/^\s*shadowMapResolution\s*=\s*(\d+)/m); if (res && (+res[1]! & (+res[1]! - 1)) !== 0) warnings.push(`${props.path}: shadowMapResolution ${res[1]} should be a power of two.`);
    for (const m of props.content.matchAll(/^\s*(?:screen(?:\.\w+)?|sliders)\s*=\s*(.+)$/gm)) for (const o of m[1]!.split(/\s+/)) if (/^[A-Z][A-Z0-9_]+$/.test(o) && !options.has(o)) errors.push(`${props.path}: option ${o} is listed in the menu but no shader #defines it.`);
  }
  if (lang && options.size) { const labelled = new Set([...lang.content.matchAll(/^\s*option\.(\w+)\s*=/gm)].map((m) => m[1]!)); const miss = [...options].filter((o) => !labelled.has(o)); if (miss.length) warnings.push(`${lang.path}: no label for option(s) ${miss.slice(0, 5).join(', ')}.`); }
  return { errors, warnings };
}
