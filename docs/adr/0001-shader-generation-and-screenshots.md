# ADR 0001: Shader generation and screenshots

Status: Proposed

This ADR preserves the investigation and proposal below as a historical
snapshot; its counts and descriptions of the current iteration may have
changed.

## Current iteration

`npm run screenshots` now uses headless Chromium instead of the native `gl`
binding. It renders files under `public/shaders` at 512 x 288 and 288 x 512,
at time 4 seconds with the mouse at (0, 0). Landscape images retain the
existing `public/screenshots/<shader>.png` path; portrait images use
`<shader>.portrait.png`. The gallery currently displays the landscape image,
with its aspect ratio preserved.

The generator resolves includes locally and needs the `lygia/` directory at
the repository root for shaders that use it. That directory is git-ignored and
must be supplied separately. Puppeteer's installed Chromium must also be
available. Use `npm run screenshots -- --shader arches/01.frag` for one shader,
or `npm run screenshots -- --output-dir /path/to/output` to avoid overwriting
existing images. Successful renders overwrite their matching files; failed
renders leave existing files in place and make the command exit nonzero.
The shaders converted for glslViewer use desktop GLSL 1.20 and are also rendered
by the screenshot generator through WebGL. Shaders that use GLSL ES 3 still
require WebGL 2; the viewer selects the matching Three.js shader version.

An in-place run rendered both sizes for 47 of 79 shaders. The remaining 32
reported failures, and their previous landscape images were left in place.
The browser renderer does not yet match the viewer's preprocessing or handle
every shader, so those images may be stale. Further compatibility and visual
comparison work is still needed.

The reported failures include:

- Desktop GLSL versions and language features that the WebGL renderer does not
  support, as well as type and loop restrictions in WebGL's GLSL dialect.
- Active texture and texture-resolution uniforms for which the renderer has no
  input. It reports these instead of rendering with missing textures.
- A missing Lygia include (`lygia/draw/crossSDF`) and fragments that require
  other shader stages, lack a `main`, or refer to undeclared inputs.

After correcting fragment syntax and the Lygia include paths, validation into a
temporary directory renders 71 of 79 shaders in both sizes. The remaining
failures are:

- `audio-reactive/exp1.frag` and `audio-reactive/exp2.frag` use audio and image
  texture uniforms such as `u_tex0` and `u_tex1`; the generator does not
  provide those textures or their resolution uniforms.
- `blog/2-pixelate.frag` needs `u_texture_0`, and
  `joji test drive/01.frag` uses texture inputs including `u_tex0`, `u_tex1`
  and `u_tex2`. The intended source assets are not identified by the generator.
  These are unbound inputs; this does not establish whether the assets exist
  elsewhere.
- `soft/mesh/cube.frag` requires a matching vertex stage and mesh attributes.
  `soft/mesh/gptTesselation.frag` contains several shader stages rather than one
  standalone fragment shader.
- `soft/mesh gradient/mesh.frag` relies on a matching vertex shader and
  undeclared context inputs (`u_darken_top`, `resolution`, and
  `u_shadow_power`). `soft/mesh gradient/noise.frag` is a helper without
  `main`, not a standalone shader.

These validation images were not written over the gallery screenshots.

The 25 previously modified fragments now compile in glslViewer's GLSL 1.20
context; `soft/mesh/cube.frag` requires its accompanying `cube.vert`. The
fullscreen screenshot pipeline still renders 71 of 79 shaders; all 142 images
from those successful renders were byte-identical to the pre-conversion output
at time 4. The eight failures above remain. To also run the opt-in glslViewer
integration checks, use `GLSLVIEWER_TEST=1 node --test tests/screenshots.test.js`.

## Initial investigation snapshot

The gallery loads `public/data/shaders.json`, displays each entry's image, and
opens `viewer.html` with the entry's shader filename. The two npm commands
operate independently:

1. `npm run generate` recursively finds lowercase `.frag` files **only under
   `public/shaders`** and writes their title, shader path and expected PNG path
   to `public/data/shaders.json`. It does not render or check the images.
2. `npm run screenshots` runs `scripts/generate_screenshots_with_three.js`,
   which independently walks the same directory and attempts to write matching
   PNGs under `public/screenshots`.

The inventory observed while writing this plan is 79 `.frag` files under
`public/shaders`, 79 manifest entries, and 79 corresponding PNGs. There are no
missing or stale entries or unmatched PNGs within that scope. This is a
filename-level check, **not** evidence that the PNGs were generated correctly
or show the right shader. All 79 PNG headers report 512 x 512.

There are also 13 `.frag` files elsewhere under `public`, including files in
`public/rave` and `public/punctual`. Neither command discovers them. Some
appear to be libraries or parts of livecoding projects, so treating every one
as an independently renderable gallery item would need investigation. Other
formats, such as `.glsl`, `.hydra`, and `.punctual`, are also outside the
current pipeline; they should not automatically be assumed to be compatible.

## Initial findings

- The configured Three.js screenshot script creates two GL contexts, renders
  using `context`, but reads pixels from the separate `gl` context. It then
  refers to an undefined `ctx`. These are code-level defects; the loop catches
  each failure, logs it, and continues to `Done.` without setting a failing
  process exit status. Existing PNGs can therefore remain in place and make a
  failed run look complete.
- The script hard-codes a 512 x 512 render and resolution uniform, time 4.0,
  and a full-screen plane. It passes shader text directly to Three.js, without
  the viewer's Lygia resolution and version-directive handling. A scan found
  include directives in 71 of the 79 files, sampler declarations in 9, and
  `u_mouse` references in 10; source references alone do not prove those inputs
  are all active. Some shaders may need textures, geometry, or other inputs
  rather than a generic full-screen render.
- The gallery sets images to `width: 100%` **and** `height: 90%` of their grid
  cell, so their displayed shape can be distorted independently of the PNG
  dimensions. The viewer instead sizes its canvas and `u_resolution` to the
  browser window. A square capture and a non-square viewer can therefore show
  different compositions even without CSS distortion.
- `scripts/generate_screenshots_with_puppeteer.js` is an alternative, not the
  npm command. It expects a running server at a hard-coded URL, uses a 512 x 512
  viewport, and waits for `window.__shaderReady`. The viewer sets that flag
  after a render call, not after verifying shader compilation or image
  correctness. It loads Three.js and the Lygia resolver from remote URLs,
  fetches shaders using a `public/shaders` URL, and does not check the fetch
  response. The Vite base is `/livecode/`; paths and availability must be
  verified in both development and production rather than assumed.
- `scripts/puppeteer2.js` is another unregistered experiment using a local
  file URL and disabled browser security. The glslViewer shell script currently
  writes a command list rather than running the commented-out renderer. Neither
  establishes a working replacement for the npm command.

These initial findings were based on source and asset inspection before the
browser rendering experiment described above.

## Decisions before changing behavior

1. **Coverage:** The current iteration is limited to `public/shaders`; decide
   later whether selected work from other directories or formats should appear.
2. **Target appearance:** The current iteration uses small landscape and
   portrait captures, with uncropped landscape images in the gallery. Compare
   them with the viewer before considering the visual result final.
3. **Capture inputs:** Choose a reproducible time, mouse position and defaults
   for audio and textures, and decide how to represent shaders requiring
   unsupported inputs. A static image cannot faithfully represent every
   interactive or animated shader.
4. **Existing assets:** Decide whether regeneration may overwrite existing
   PNGs and whether generated files remain committed. Do not remove stale or
   failed outputs automatically without an explicit policy.

## Proposed iterations

1. **Establish a baseline.** Inventory candidates by directory and format,
   review representative existing PNGs beside their live renders, and test the
   actual commands in a safe temporary output location. Record failures and
   distinguish missing files from failed or visually incorrect renders.
2. **Agree on scope and dimensions.** Resolve the decisions above using a few
   representative shaders: a simple standalone fragment, an include-heavy
   fragment, an interactive or texture-dependent one, and any intended
   out-of-tree candidates. Compare square and target-aspect captures.
3. **Make rendering reliable.** Choose one supported rendering path based on
   those experiments; align shader preprocessing, resolution, and inputs with
   the intended viewer. Report individual failures and exit nonzero when any
   required item fails. Preserve existing PNGs on failed renders and make the
   final count of rendered, skipped, and failed items explicit.
4. **Align discovery and display.** Share or otherwise verify the discovery and
   path mapping used by the manifest and screenshots. Fix gallery sizing to
   match the agreed preserve/crop policy; verify viewer and asset URLs in dev
   and production, including the configured base path and filenames with
   spaces. Add supported sources only after their rendering requirements are
   understood.
5. **Validate and document.** Add focused checks for nested paths, missing
   inputs, failures, manifest-to-image coverage, PNG dimensions, and aspect
   ratio. Run the normal build and test representative captures visually
   against the viewer. Document prerequisites, exact commands, scope, dimensions,
   deterministic inputs, and failure handling.

## Acceptance criteria

- Every item in the agreed scope is accounted for as rendered or explicitly
  skipped/failed with a reason; failed required items make the command fail.
- Each manifest image path resolves to the intended successfully rendered PNG;
  stale files cannot conceal a failed current run.
- Generated PNG pixel dimensions match the agreed width and height, the shader
  resolution matches the render buffer, and gallery display follows the agreed
  aspect-ratio policy.
- Representative images are visually checked against the viewer at the same
  aspect ratio and controlled inputs, including at least one shader with
  includes and one with additional input requirements.
- The workflow works under the configured Vite base in development and the
  production build, with unsupported shader types clearly reported.

## TODO

#### fix the following issue when running npm run dev

```text
  ➜  press h + enter to show help
Files in the public directory are served at the root path.
Instead of /public/shaders/soft/grad1.frag, use /shaders/soft/grad1.frag.
Files in the public directory are served at the root path.
Instead of /public/shaders/color/exp20.frag, use /shaders/color/exp20.frag.
```

#### put all screenshots in flat hierarchy under screenshots folder

add other folder names to file name if needed, tags, date etc as well
