/* Motion Agent: the tool definitions Claude sees (names, descriptions, JSON schemas).
   Each name matches a function in jsx/host.jsx. readOnly tools are the only ones offered in Chat mode;
   approval tools always wait for the user's OK in the panel before they run. */
'use strict';

const comp = { type: ['string', 'integer'], description: 'Composition name or id. Omit to use the active comp.' };
const layer = { type: ['string', 'integer'], description: 'Layer name or 1-based index. Prefer names: indexes shift when layers are added.' };
const color = { type: ['array', 'string'], items: { type: 'number' }, description: '[r,g,b] from 0 to 1, or "#RRGGBB".' };
const vec = (d) => ({ type: 'array', items: { type: 'number' }, description: d });
const num = (d) => ({ type: 'number', description: d });
const str = (d) => ({ type: 'string', description: d });
const bool = (d) => ({ type: 'boolean', description: d });
const prop = { type: ['string', 'array'], items: { type: ['string', 'integer'] }, description: 'Shorthand (position, scale, rotation, opacity, anchorPoint, xRotation, yRotation, orientation, positionX, positionY, pointOfInterest, zoom, sourceText, timeRemap) or a ">"-separated path of names / match names / indexes, e.g. "Effects>Gaussian Blur>Blurriness" or "ADBE Effect Parade>1>ADBE Gaussian Blur 2-0001".' };

// Fields every add_* tool accepts.
const layerCommon = {
  name: str('Layer name. Always give one.'),
  position: vec('[x,y] or [x,y,z] in comp pixels from the top-left.'),
  threeD: bool('Make it a 3D layer.'),
  parent: { type: ['string', 'integer'], description: 'Parent layer (name or index).' },
  startTime: num('Seconds.'), inPoint: num('Seconds.'), outPoint: num('Seconds.'), duration: num('Seconds the layer stays visible from its in point.'),
  opacity: num('0-100.'), scale: { type: ['array', 'number'], items: { type: 'number' }, description: 'Percent, e.g. [100,100] or 50.' },
  rotation: num('Degrees.'), blendMode: str('normal, add, screen, multiply, overlay, soft-light, color-dodge, ...'), label: { type: 'integer', description: 'Label color 0-16.' }
};
const obj = (properties, required) => ({ type: 'object', properties, required: required || [], additionalProperties: false });
const withCommon = (p) => Object.assign({ comp }, p, layerCommon);

// Quick Tools the model may use (jsx/quick.jsx, without the qt_ prefix).
const QUICK = {
  align: '{edge: left|hcenter|right|top|vcenter|bottom, to: comp|selection}',
  distribute: '{axis: h|v, gap?: px} (3+ layers, or 2+ with gap)',
  anchor: '{x, y: 0-1} moves the anchor point, not the layer',
  fit: '{mode: fit|fill|stretch} to the comp',
  ease: '{curve: [x1,y1,x2,y2] or linear or hold} on the layers\' keyframes',
  stagger: '{frames, order: top|bottom|center|random}',
  sequence: '{overlap: frames}',
  overshoot: '{amount, speed: 0-100} expression with sliders',
  bounce: '{amount, speed: 0-100} expression with sliders',
  loop: '{type: cycle|pingpong|offset|continue}',
  wiggle: '{property: position|scale|rotation|opacity, frequency, amount}',
  null: '{name} control null parented to the layers',
  rename: '{pattern: "Card ##"}',
  motion_blur: '{on}',
  trim: '{to: work|comp}',
  // Studio tools (jsx/studio.jsx). Pass layers: [] for the ones that create something new.
  cursor: '{style: arrow|hand|beam|cross|dot|ring, size, time, move, hold, click: bool, points?: [[x,y]]} a pointer that visits the layers in order and clicks them',
  proximity: '{preset: grow|shrink|lift|push|pull|tilt|fade|reveal|focus, effector?: layer, radius, inner, strength} layers react while the effector (default: the cursor) passes; {remove: true} takes it off',
  matchcut: '{incoming: [layers of scene 2], type: left|right|up|down|zoomIn|zoomOut|path, angle, duration, blur, time: the cut} "layers" is scene 1; both scenes in one comp, at their final places',
  camera_path: '{move, hold, wide: bool, shots?: [{layer or point, zoom}]} makes a new comp with one continuous camera over this comp, visiting the layers in order',
  grid: '{layout: grid|ring|sphere, columns, spacingX, spacingY, radius, animate: bool} one null with sliders (layout morphs 0-1-2, columns, turn, open) places all layers',
  rect: '{width, height, radius, color, position, name} rectangle whose size and corners stay sliders',
  glass: '{width, height, radius, refraction: 0-100, frost, tint, tintOpacity, position, name} pane that bends and blurs what is below it',
  gradient: '{colors: [a,b], angle, speed} on text or shapes; speed > 0 moves it',
  texture: '{pattern: grid|dots|lines|diagonal|cross|checker, size, color, opacity, speed} full-frame background pattern',
  pins: '{style: box|points, color, size, animate: bool} design-tool selection box, or points and handles on shape paths',
  guides: '{kind: edges|margin|circles, color, margin, animate: bool} construction lines around the layers'
};

const TOOLS = [
  // ---------------------------------------------------------------- read
  { name: 'get_project_info', readOnly: true,
    description: 'The open project: file, unsaved changes, every comp (id, size, duration, fps, layer count) and the active comp.',
    inputSchema: obj({}) },
  { name: 'list_items', readOnly: true,
    description: 'Project panel items (comps, footage, folders, solids) with ids, sizes and file paths.',
    inputSchema: obj({ type: str('all (default), comp, footage, image, video, audio, folder, solid.'), folder: str('Only items in this folder.') }) },
  { name: 'get_comp', readOnly: true,
    description: 'Comp settings and a summary of every layer (index, name, type, in/out, parent, effects, animated transform properties) plus comp markers.',
    inputSchema: obj({ comp }) },
  { name: 'get_layer', readOnly: true,
    description: 'One layer in detail: transform values, every keyframed or expression-driven property with its path, effects with their parameters, masks, text document, shape groups.',
    inputSchema: obj({ comp, layer }, ['layer']) },
  { name: 'get_property', readOnly: true,
    description: 'A property\'s value (at a time), its keyframes and its expression with any expression error.',
    inputSchema: obj({ comp, layer, property: prop, time: num('Seconds; default: current time.') }, ['layer', 'property']) },
  { name: 'list_properties', readOnly: true,
    description: 'Children of a layer or property group (names, match names, values). Use it to discover paths, e.g. property "Effects>1" lists an effect\'s parameters.',
    inputSchema: obj({ comp, layer, property: str('Group path; omit for the layer\'s top level.') }, ['layer']) },
  { name: 'find_effects', readOnly: true,
    description: 'Search installed effects by name; returns display names, match names and categories.',
    inputSchema: obj({ query: str('Part of the name, e.g. "glow", "blur", "turbulent".'), category: str('Optional category filter.') }) },
  { name: 'find_fonts', readOnly: true,
    description: 'Search installed fonts (After Effects 2024+). Returns PostScript names to pass as "font".',
    inputSchema: obj({ query: str('Part of the family or PostScript name, e.g. "Cairo", "Tajawal", "Inter".') }) },
  { name: 'review_scene', readOnly: true,
    description: 'Check a comp for common mistakes without changing it: missing files, expression errors, text that is cut or too short to read, layers outside the frame, moves without easing or too sudden, baked keyframes, dead time, repeated names. Run it before you finish, fix what matters, and run it again.',
    inputSchema: obj({ comp }) },
  { name: 'render_frame', readOnly: true,
    description: 'Render one frame of a comp and look at it. Use after visual changes to check layout, text and colors.',
    inputSchema: obj({ comp, time: num('Seconds; default: current time.'), maxSize: num('Longest side of the returned image in pixels (default 1024).') }) },

  // ---------------------------------------------------------------- comps & items
  { name: 'create_comp',
    description: 'Create a composition and open it.',
    inputSchema: obj({ name: str('Comp name.'), width: num('Default 1920.'), height: num('Default 1080.'), duration: num('Seconds, default 10.'), frameRate: num('Default 30.'), pixelAspect: num('Default 1.'), bgColor: color, folder: str('Project folder (created if missing).'), motionBlur: bool('Enable comp motion blur.'), open: bool('Open in the viewer (default true).') }, ['name']) },
  { name: 'set_comp',
    description: 'Change comp settings, the current time or the 3D renderer.',
    inputSchema: obj({ comp, name: str('New name.'), width: num(''), height: num(''), duration: num('Seconds.'), frameRate: num(''), pixelAspect: num(''), bgColor: color, motionBlur: bool(''), shutterAngle: num('Degrees, 0-720.'), shutterPhase: num(''), workAreaStart: num('Seconds.'), workAreaDuration: num('Seconds.'), time: num('Move the playhead (seconds).'), renderer: str('classic3d, advanced3d or cinema4d.') }) },
  { name: 'open_comp',
    description: 'Open a comp in the viewer (and optionally move the playhead).',
    inputSchema: obj({ comp, time: num('Seconds.') }) },
  { name: 'create_folder',
    description: 'Create a folder in the Project panel.',
    inputSchema: obj({ name: str(''), parent: str('Parent folder name.') }, ['name']) },
  { name: 'import_file',
    description: 'Import files (images, video, audio, .ai/.psd) into the project, optionally straight into a comp as layers.',
    inputSchema: obj({ path: str('Full file path.'), paths: { type: 'array', items: { type: 'string' }, description: 'Several full file paths.' }, name: str('Item name (single file).'), folder: str('Project folder (created if missing).'), sequence: bool('Import as an image sequence.'), importAs: str('footage (default), comp, compCroppedLayers (for .psd/.ai layers).'), addToComp: comp }) },

  // ---------------------------------------------------------------- layers
  { name: 'add_text',
    description: 'Add a text layer, centered on its own anchor point and placed at the comp center unless "position" is given. Arabic text is set right-to-left.',
    inputSchema: obj(withCommon({ text: str('The text. Use \\r for new lines.'), font: str('PostScript name (find_fonts).'), fontSize: num('Pixels.'), color, strokeColor: color, strokeWidth: num(''), justification: str('left, center (default), right, full.'), tracking: num(''), leading: num(''), allCaps: bool(''), fauxBold: bool(''), box: vec('[width,height] makes paragraph (box) text.'), anchorCenter: bool('Center the anchor point (default true).'), direction: str('rtl or ltr; auto for Arabic.') }), ['text']) },
  { name: 'set_text',
    description: 'Change a text layer\'s text or style.',
    inputSchema: obj({ comp, layer, text: str(''), font: str(''), fontSize: num(''), color, strokeColor: color, strokeWidth: num(''), justification: str(''), tracking: num(''), leading: num(''), allCaps: bool(''), fauxBold: bool(''), direction: str(''), anchorCenter: bool('Re-center the anchor point.'), time: num('For keyframed source text.') }, ['layer']) },
  { name: 'add_shape',
    description: 'Add a shape layer with one shape (rect, ellipse, polygon, star or bezier path) plus optional fill, stroke and trim paths. Pass "layer" to add another shape group into an existing shape layer. The shape is centered on the layer\'s position.',
    inputSchema: obj(withCommon({ layer: Object.assign({}, layer, { description: 'Existing shape layer to add this group to.' }), shape: str('rect (default), ellipse, polygon, star, path.'), size: vec('[w,h] for rect and ellipse.'), roundness: num('Corner roundness.'), points: { type: 'integer', description: 'Points for polygon/star.' }, outerRadius: num(''), innerRadius: num(''), vertices: { type: 'array', items: { type: 'array', items: { type: 'number' } }, description: 'Path points [[x,y],...] relative to the layer position.' }, inTangents: { type: 'array', items: { type: 'array', items: { type: 'number' } } }, outTangents: { type: 'array', items: { type: 'array', items: { type: 'number' } } }, closed: bool('Default true.'), fill: Object.assign({}, color, { description: 'Fill color; null for none. Default white when there is no stroke.' }), stroke: obj({ color, width: num(''), cap: str('butt, round, projecting.') }), trim: obj({ start: num('%'), end: num('%'), offset: num('Degrees.') }), offset: vec('Group position inside the layer.'), groupName: str('') })) },
  { name: 'add_solid',
    description: 'Add a solid layer (comp size by default).',
    inputSchema: obj(withCommon({ color, width: num(''), height: num('') })) },
  { name: 'add_null',
    description: 'Add a null object (for rigs and parenting).',
    inputSchema: obj(withCommon({})) },
  { name: 'add_adjustment',
    description: 'Add an adjustment layer (effects on it affect everything below).',
    inputSchema: obj(withCommon({})) },
  { name: 'add_camera',
    description: 'Add a camera. oneNode for free moves (animate position/rotation), two-node (default) to aim at a point of interest. Layers must be 3D to be seen in perspective.',
    inputSchema: obj(withCommon({ oneNode: bool(''), zoom: num('Pixels; larger = narrower lens.'), pointOfInterest: vec('[x,y,z]'), depthOfField: bool(''), focusDistance: num(''), aperture: num(''), blurLevel: num('%') })) },
  { name: 'add_light',
    description: 'Add a light (3D layers only).',
    inputSchema: obj(withCommon({ lightType: str('parallel, spot, point (default), ambient.'), color, intensity: num('%'), coneAngle: num(''), coneFeather: num(''), castsShadows: bool(''), pointOfInterest: vec('[x,y,z]') })) },
  { name: 'add_item_layer',
    description: 'Add a project item (footage, image, audio or another comp) to a comp as a layer.',
    inputSchema: obj(withCommon({ item: { type: ['string', 'integer'], description: 'Item name or id (list_items).' } }), ['item']) },
  { name: 'set_layer',
    description: 'Change layer settings: name, parent (null to unparent), timing, 3D, motion blur, blend mode, track matte, order, switches.',
    inputSchema: obj({ comp, layer, name: str(''), parent: { type: ['string', 'integer', 'null'], description: 'Parent layer, or null to unparent.' }, threeD: bool(''), startTime: num(''), inPoint: num(''), outPoint: num(''), duration: num(''), stretch: num('Time stretch %.'), enabled: bool('Video switch.'), solo: bool(''), shy: bool(''), locked: bool(''), label: { type: 'integer' }, motionBlur: bool(''), adjustmentLayer: bool(''), collapseTransformation: bool(''), blendMode: str(''), autoOrient: str('none, path, camera.'), trackMatte: obj({ layer: { type: ['string', 'integer', 'null'], description: 'Matte layer.' }, type: str('alpha (default), alphaInverted, luma, lumaInverted, none.') }), moveTo: { type: ['string', 'object'], description: '"top", "bottom", {"before": layer} or {"after": layer}.' } }, ['layer']) },
  { name: 'set_transform',
    description: 'Set static transform values (at the current time if the property is keyframed).',
    inputSchema: obj({ comp, layer, anchorPoint: vec(''), position: vec(''), scale: { type: ['array', 'number'], items: { type: 'number' } }, rotation: num(''), opacity: num(''), orientation: vec(''), xRotation: num(''), yRotation: num(''), zRotation: num(''), pointOfInterest: vec(''), time: num('') }, ['layer']) },
  { name: 'set_property',
    description: 'Set any property (effect parameters, shape properties, camera options, ...) by path.',
    inputSchema: obj({ comp, layer, property: prop, value: { description: 'Number, array, color, boolean, layer reference (for layer parameters) or {vertices,...} for paths.' }, time: num('For keyframed properties.') }, ['layer', 'property', 'value']) },
  { name: 'set_keyframes',
    description: 'Animate a property: add keyframes with an ease. ease applies to every key: easy-ease (default, AE F9), ease-out (decelerate, for entrances), ease-in (accelerate, for exits), ease-in-out (smooth moves), linear, hold. Per key, easeIn/easeOut override the AE influence (0-100) of the incoming/outgoing side; 0 makes that side linear.',
    inputSchema: obj({ comp, layer, property: prop, keys: { type: 'array', items: { type: 'object', properties: { time: num('Seconds.'), value: { description: 'Value at this key.' }, easeIn: num(''), easeOut: num(''), interpolation: str('linear, bezier or hold.') }, required: ['time', 'value'] } }, ease: str('easy-ease, ease-out, ease-in, ease-in-out, linear, hold.'), clear: bool('Remove the property\'s existing keys first.'), spatial: str('linear makes straight motion paths (no auto-bezier curves).') }, ['layer', 'property', 'keys']) },
  { name: 'set_expression',
    description: 'Set (or clear with "") an expression on a property. Returns the expression error, if any: fix it.',
    inputSchema: obj({ comp, layer, property: prop, expression: str('JavaScript expression.'), enabled: bool('') }, ['layer', 'property', 'expression']) },
  { name: 'add_effect',
    description: 'Add an effect to a layer and set its parameters. Returns every parameter with its current value.',
    inputSchema: obj({ comp, layer, effect: str('Match name (best) or English display name, e.g. "ADBE Gaussian Blur 2" or "Glow".'), name: str('Rename the effect instance.'), params: { type: 'object', description: 'Parameter name or match name -> value, e.g. {"Blurriness": 20, "Repeat Edge Pixels": true}.' } }, ['layer', 'effect']) },
  { name: 'add_mask',
    description: 'Add a mask to a layer. Coordinates are in the layer\'s own pixels (0,0 = layer top-left).',
    inputSchema: obj({ comp, layer, shape: str('rect (default), ellipse, path.'), rect: vec('[left, top, width, height] for rect/ellipse; default the whole layer.'), vertices: { type: 'array', items: { type: 'array', items: { type: 'number' } } }, inTangents: { type: 'array', items: { type: 'array', items: { type: 'number' } } }, outTangents: { type: 'array', items: { type: 'array', items: { type: 'number' } } }, closed: bool(''), mode: str('add, subtract, intersect, lighten, darken, difference, none.'), feather: { type: ['number', 'array'], items: { type: 'number' } }, expansion: num(''), opacity: num(''), inverted: bool(''), name: str('') }, ['layer']) },
  { name: 'precompose',
    description: 'Precompose layers into a new comp.',
    inputSchema: obj({ comp, layers: { type: 'array', items: { type: ['string', 'integer'] } }, name: str('New comp name.'), moveAllAttributes: bool('Default true (forced for several layers).') }, ['layers', 'name']) },
  { name: 'duplicate_layer',
    description: 'Duplicate a layer (with its keyframes and effects).',
    inputSchema: obj({ comp, layer, name: str('Name for the copy.') }, ['layer']) },
  { name: 'delete_layers',
    description: 'Delete layers. Only delete what the user asked for or what you created yourself.',
    inputSchema: obj({ comp, layers: { type: 'array', items: { type: ['string', 'integer'] } } }, ['layers']) },
  { name: 'add_marker',
    description: 'Add comp markers (or layer markers with "layer"). Pass "markers" to add many at once.',
    inputSchema: obj({ comp, layer, time: num('Seconds.'), comment: str(''), duration: num(''), label: { type: 'integer' }, markers: { type: 'array', items: { type: 'object', properties: { time: num(''), comment: str(''), duration: num(''), label: { type: 'integer' } }, required: ['time'] } } }) },
  { name: 'add_to_render_queue',
    description: 'Queue a comp for rendering (does not start the render).',
    inputSchema: obj({ comp, outputPath: str('Full output file path.'), outputTemplate: str('Output module template name.'), renderTemplate: str('Render settings template name.') }) },
  { name: 'save_project',
    description: 'Save the project (to its own file, or to "path"). Overwriting another existing file asks the user first.',
    inputSchema: obj({ path: str('Full .aep path; omit to save in place.') }) },
  // ---------------------------------------------------------------- run in the panel (Node), not in After Effects
  { name: 'list_skills', readOnly: true, runner: 'node',
    description: 'Ready-made motion recipes (built-in and the user\'s own). Check this before building something common: titles, lower thirds, beat sync, recreating a reference.',
    inputSchema: obj({}) },
  { name: 'read_skill', readOnly: true, runner: 'node',
    description: 'The full step-by-step instructions of one skill. Follow them unless the user asks for something else.',
    inputSchema: obj({ id: str('Skill id from list_skills.') }, ['id']) },
  { name: 'detect_beats', readOnly: true, runner: 'node',
    description: 'Find the beats and tempo (BPM) of a music or audio file on disk. "onsets" gives every hit with its strength (0-1); "grid" gives a steady beat grid. Times are seconds in the file.',
    inputSchema: obj({ path: str('Full path of the audio or video file (see list_items for imported files).'), mode: str('onsets (default) or grid.'), sensitivity: num('0.1-1, default 0.5. Higher finds more hits.'), minGap: num('Minimum seconds between hits, default 0.18.'), start: num('Analyze from this second.'), end: num('Analyze until this second.') }, ['path']) },
  { name: 'add_beat_markers', runner: 'node',
    description: 'Detect the beats of an audio file and add them as markers in one step: on a layer (usually the music layer) or on the comp. Returns the BPM and the marker times in comp time.',
    inputSchema: obj({ path: str('Full path of the audio file.'), comp, layer, mode: str('onsets (default) or grid.'), sensitivity: num('0.1-1.'), minStrength: num('Only hits at least this strong (0-1), for onsets.'), every: { type: 'integer', description: 'Keep every Nth beat (4 = once per bar).' }, offset: num('Seconds to add to every time (e.g. the music layer start). Defaults to the layer start time.'), label: { type: 'integer', description: 'Marker label color 0-16.' } }, ['path']) },
  { name: 'analyze_reference', readOnly: true, runner: 'node',
    description: 'Watch a reference video on disk: returns its size, fps, duration, the times of its cuts, and frames as images (evenly spaced plus one after each cut) so you can study layout, type, color, timing and motion.',
    inputSchema: obj({ path: str('Full path of the video.'), frames: { type: 'integer', description: 'How many evenly spaced frames, 1-24 (default 12).' }, start: num('From this second.'), end: num('Until this second.'), maxSize: num('Longest side of each frame in pixels (default 512).') }, ['path']) },
  // ---------------------------------------------------------------- the panel's own motion library and quick tools
  { name: 'list_motions', readOnly: true, runner: 'panel',
    description: 'The built-in motion library: tested, editable animations (text, Arabic text, logos, lower thirds, transitions, charts, camera, beats) with their settings. Prefer these over hand-made keyframes when one fits.',
    inputSchema: obj({ category: str('Optional: text, logo, transitions, social, lower, shape, camera, typography, infographics, effects, expressions, audio, arabic.') }) },
  { name: 'apply_motion', runner: 'panel',
    description: 'Apply a motion from list_motions. Motions that need layers act on "layers" (or the selection); scene motions create their own layers at "time". Everything stays editable.',
    inputSchema: obj({ motion: str('Motion id from list_motions.'), params: { type: 'object', description: 'Setting id -> value, as listed by list_motions. Omit for the defaults.' }, comp, layers: { type: 'array', items: { type: ['string', 'integer'] } }, time: num('Start time in seconds. Default: each layer\'s in point, or the playhead for scenes.'), gap: num('Seconds between layers.'), replace: bool('Replace existing animation on the same properties.') }, ['motion']) },
  { name: 'quick_tool', runner: 'panel',
    description: 'Precise layout, timing, interface-motion and design tools that respect real layer bounds: ' + Object.keys(QUICK).map((k) => k + ' ' + QUICK[k]).join('; ') + '.',
    inputSchema: obj({ tool: { type: 'string', enum: Object.keys(QUICK) }, comp, layers: { type: 'array', items: { type: ['string', 'integer'] } }, args: { type: 'object', description: 'The tool\'s own arguments, as described.' } }, ['tool', 'layers']) },
  { name: 'propose_plan', readOnly: true, runner: 'panel', modes: ['plan'],
    description: 'Show the user your plan as an editable card. Call it once, after looking at the project, instead of writing the plan as text. Nothing is changed until the user approves it.',
    inputSchema: obj({ title: str('What will be done, in a few words.'), steps: { type: 'array', items: obj({ title: str('One concrete step.'), detail: str('How: timing, easing, values.'), layers: { type: 'array', items: { type: 'string' }, description: 'Existing layers it changes.' }, creates: { type: 'array', items: { type: 'string' }, description: 'New comps or layers.' }, approval: bool('True if it deletes, overwrites, saves or runs a script.') }, ['title']) }, notes: str('Assumptions or choices the user may want to change.') }, ['title', 'steps']) },
  { name: 'report_progress', readOnly: true, runner: 'panel', modes: ['agent'],
    description: 'Only when working from an approved plan: mark a plan step as started or finished so the user can follow along.',
    inputSchema: obj({ step: { type: 'integer', description: '1-based step number.' }, status: { type: 'string', enum: ['started', 'done', 'skipped'] } }, ['step', 'status']) },
  { name: 'run_script', approval: 'always',
    description: 'Run custom ExtendScript (ES3) for what no other tool can do. The user sees the code and must approve it, so keep it short and explain why in "reason". The value of the last expression is returned. Runs as one undo step.',
    inputSchema: obj({ code: str('ExtendScript code.'), reason: str('One sentence for the user: why this script is needed.') }, ['code', 'reason']) }
];

const BY_NAME = {};
for (const t of TOOLS) BY_NAME[t.name] = t;

function forMode(mode) {
  const known = mode === 'agent' || mode === 'plan' ? mode : 'chat';
  return TOOLS.filter((t) => (known === 'agent' || t.readOnly) && (!t.modes || t.modes.indexOf(known) >= 0)).map((t) => ({
    name: t.name,
    description: t.description,
    inputSchema: t.inputSchema,
    annotations: { readOnlyHint: !!t.readOnly, destructiveHint: t.name === 'delete_layers' }
  }));
}

module.exports = { TOOLS, BY_NAME, QUICK, forMode };
