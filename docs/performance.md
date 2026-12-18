# Rendering measurements

For the most useful reading on the headset, open **Display → Graphics** and enable **Dashboard FPS**. Drive the same section each time and compare the readings after the first few seconds. Pausing stops the race physics. The large menu reading measures the current scene and **Driving** preserves the last race sample until you change a graphics option.

At 90 Hz, the frame budget is 11.1 ms. The panel reports CPU submission time, draws and triangles across all passes. If the runtime exposes [WebGL timer queries](https://registry.khronos.org/webgl/extensions/EXT_disjoint_timer_query_webgl2/), the panel also reports sampled GPU time. The game checks for finished results without waiting. CPU and GPU work can overlap.

## Desktop measurements

These tests used headless Chrome on a Mac. The final six-circuit sample used commit `499e67f`. They cannot establish sustained headset FPS. The baseline was commit `34b0772`, with the new mountain skyline, rooms and wood materials already in place. Both runs used the same six-car grid, 36 warm-up frames and 90 measured frames per configuration. Each step advances the simulation by 1/90 second. The cars are still on the starting grid during this sample.

The test submits a one-pixel readback after each frame to prevent the browser from queueing the whole run. Synchronized time includes that wait. GPU time comes from independent queries around the render passes. Values can vary with shader compilation, system load and driver scheduling.


### High quality across all six circuits

Both columns of each comparison use two simulated 2064 × 2208 views. The left value is the baseline. The right value includes the rendering changes and new effects. Draw and triangle counts are per frame, summed across both eyes and the offscreen passes.

| Circuit | Triangles | Draws | CPU ms | GPU ms | Synchronized ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Alpine Crest | 2,709,374 → 1,465,399 | 878 → 555 | 5.05 → 3.91 | 9.75 → 8.12 | 14.94 → 12.82 |
| Neon Harbor | 1,170,232 → 913,480 | 794 → 579 | 4.88 → 4.08 | 8.98 → 7.97 | 14.17 → 12.68 |
| Porto Sole | 1,250,269 → 920,750 | 889 → 582 | 4.94 → 3.84 | 9.82 → 8.27 | 14.99 → 12.66 |
| Ion District | 1,516,216 → 1,084,856 | 785 → 596 | 5.02 → 4.24 | 9.06 → 8.46 | 14.26 → 13.16 |
| Frostwood Run | 2,464,487 → 1,356,102 | 799 → 619 | 5.13 → 4.11 | 9.64 → 8.08 | 14.61 → 12.94 |
| Sugar Rush | 1,856,403 → 1,388,685 | 751 → 563 | 4.62 → 3.87 | 8.76 → 7.86 | 13.58 → 12.39 |

Across these equally weighted runs, average submitted triangles fell by 35.0%, draw calls by 28.6%, CPU submission time by 18.9% and GPU time by 13.0%.

### Where Alpine Crest spent GPU time

| Pass | GPU ms | Triangles | Draws |
| --- | ---: | ---: | ---: |
| Both eyes | 8.83 → 7.68 | 2,006,062 → 1,328,132 | 748 → 494 |
| Mirrors | 0.77 → 0.36 | 535,918 → 97,920 | 99 → 45 |
| Moving reflections | 0.15 → 0.08 | 167,394 → 39,347 | 31 → 17 |

The main view took the largest share. The road previously submitted the entire lap, including every verge and guardrail. Nearby trees also forced whole forest sections into the most detailed mesh. Road draws now use a moving span of indices, with matching strips batched by material. Tree detail changes individually. The sky and water draw after opaque objects so covered pixels can fail the depth test before shading.

Mirrors and cube captures share a schedule, except during setup and mirror adjustments. They use simpler trees and skip distant scenery. The car lighting pass skips invisible glows and batches matching lamps. Idle smoke and debris stop uploading buffers. Dry asphalt skips snow samples.

### Tuning options on Alpine Crest

Each row changes one option from high quality unless marked as combined. These are separate runs, so small timing differences can be noise.

| Change | CPU ms | GPU ms | Draws | Triangles |
| --- | ---: | ---: | ---: | ---: |
| High, 2064 × 2208 | 3.99 | 8.16 | 555 | 1,465,399 |
| Reduced scenery | 3.76 | 7.93 | 518 | 1,056,575 |
| Simple textures | 3.85 | 7.99 | 555 | 1,465,399 |
| Moving reflections off | 3.42 | 7.89 | 539 | 1,426,052 |
| Live mirrors off | 3.05 | 7.96 | 507 | 1,367,471 |
| Reduced scenery, simple textures and moving reflections off | 3.24 | 7.67 | 501 | 1,015,317 |
| High, 1536 × 1643 | 3.88 | 8.01 | 555 | 1,465,399 |

In this run, lowering pixel count alone produced little change. Turning off mirrors saved the most CPU time of the individual switches. Check actual driving readings on the headset before choosing a setting.

## Reproduce the comparison

The optional harness uses Chrome and Playwright. Start the development server and run the profile in a separate terminal. The test injects its instrumentation into the local browser tab and leaves the game bundle unchanged.

```sh
npm run dev -- --host 127.0.0.1
```

```sh
npm install --no-save --package-lock=false playwright
node tools/render-profile.mjs https://127.0.0.1:5183/ 012345 high
node tools/render-profile.mjs https://127.0.0.1:5183/ 0 high,scenery,textures,reflections,mirrors,reduced 2064
```

The first command after installation renders a 1280 × 720 desktop view of each track. The second uses a pair of simulated eye cameras on Alpine Crest with 2064 × 2208 pixels each. The stereo test omits the headset compositor, head tracking, thermal throttling and foveation. The final numeric argument sets the simulated eye width. Omit it for a mono run.
