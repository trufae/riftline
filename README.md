# Riftline

An original seated racing game for Quest 3, built with Three.js and WebXR like the neighboring r3 project. Race five rivals for two laps. All textures, audio and game code load from the game server.

![Riftline car and circuit selector](docs/garage.jpg)

## Start playing

Use Node.js 22 or newer and npm. In this directory, install dependencies once with `npm ci` on a fresh checkout. Pick one launch command and leave it running.

- **USB** — Connect a developer-mode Quest with USB debugging authorized. Run `npm run quest` with ADB installed. It starts the HTTPS server on port 5183, forwards the port and opens Quest Browser. If the server is already running, run `adb reverse tcp:5183 tcp:5183` and open [the local game](https://localhost:5183) on Quest.
- **Wi-Fi** — Run `npm run dev:vr` and open the printed HTTPS network address in Quest Browser on the same network. This serves the static build.
- **Desktop** — Run `npm run dev` and open [the local game](https://localhost:5183). Choose **Start race**.

The launch scripts use OpenSSL and a local self-signed certificate. The browser may show a certificate warning. A trusted HTTPS host can also serve the contents of `dist/`. The development and USB scripts listen on all network interfaces. Use them on a trusted network.

Pick a car with the arrows next to the model name. Choose a circuit, time of day, weather, transmission and difficulty. In Quest Browser, sit facing forward with room to move your hands, choose **Enter VR**, then grip both sides of the rim for half a second. The three stunt tracks include jumps and full cockpit inversions. Start on Alpine Crest for a conventional course.

![Cockpit with high beams on in Ion District](docs/race.jpg)

## Quest controls

| Action | Bare hands or Touch controllers |
| --- | --- |
| Grab | Bring your palm to a control. Orange means in reach. Pinch thumb and index finger, curl your fingers, or hold the grip or trigger. Green indicates a grab. |
| Steer | Turn the wheel at 9 and 3 o’clock. Either hand can steer alone. Around 78 degrees in either direction gives full input. |
| Accelerate and brake | Hold the rim about 40 cm forward of the headset to coast. Push about 5 cm to accelerate or pull 5 cm to brake. Reach uses live headset depth. The game cannot detect nearby furniture. |
| Automatic | Pull the right side of the wheel or the silver stick toward you to brake while steering with your left hand. With Touch you can also hold right grip and squeeze the right trigger. |
| Manual | Release the right hand, grab the silver stick and push forward about 6 cm for one upshift or pull back for a downshift. Return to center to rearm. The clutch is automatic and unsafe downshifts are rejected. |
| Reverse | Stop, then keep the wheel or silver stick pulled toward you for 0.4 seconds. Pull to back up when the dash shows **R**. In manual, a downshift from first at rest also selects R. Push forward to brake and hold the wheel forward to leave reverse. The trigger and calibrated brake pedal always brake. |
| Handbrake | Keep your left hand on the wheel and lift your free right hand about 20 cm above the hub, or grab the short lever and lift it. Lower to release. |
| Cockpit buttons | Tap LOW or HI under the map with your index fingertip or controller to toggle the headlights. A/M changes transmission. Low beams start on at night. |
| Recovery | Hold both open hands above eye level for just over a second or press Y. |
| Recenter | Face forward and hold both pinches above eye level for just over a second or press X. |
| Finish | Let go and grip both sides again to restart. Exit immersive mode or press B for the garage. |

**Pedals.** Meta describes [leg and foot tracking as estimated](https://developers.meta.com/vr/essentials/horizon-os-immersive-features/). The headset alone cannot reliably distinguish two seated pedal presses here. For physical foot controls, bind the right accelerator to W and the left brake to S on keyboard-style pedals. For pedals exposed to the browser as a gamepad with separate axes or buttons, open **Settings → Foot pedals**. Activate the device, release both pedals, choose **Calibrate**, then fully press and release the right pedal followed by the left. The browser must receive input from the device running the game. USB port forwarding alone does not forward pedals attached to the server.

The seated driver’s knees, ankles and shoes follow the pedals. The animation uses the car’s throttle and brake inputs and does not measure your legs.

**Desktop.** WASD or arrows drive. Hold S or Down through a stop to reverse, then W or Up to brake and drive forward. Q/E shift, Space pulls the handbrake, L/K switch low and high beams, T changes transmission, R recovers, P pauses, M toggles sound and Escape returns to the garage. Click console switches or drag to look. Enter retries a finished race.

## Cars and races

| Car | Drivetrain | Character |
| --- | --- | --- |
| Vector RS | Twin-turbo V6, six gears | Agile all-rounder |
| Bison GT | Cross-plane V8, six gears | Highest torque, longer gearing |
| Vela R10 | V10, seven gears | Most grip and fastest steering response |

The Bison GT is selected by default. All cars initially use the V8 sound. Nine loops from [a recorded GranTurismo S V8](https://commons.wikimedia.org/wiki/File:Maserati_GranTurismo_S_Exhaust.ogg) blend with simulated exhaust pulses, intake, shifts and turbo sound. Disable **V8 sound on every car** in Settings for individual firing patterns.

| Circuit | Length | Setting |
| --- | --- | --- |
| Alpine Crest | 2.81 km | Mountain pass with a 32 m climb and switchbacks |
| Neon Harbor | 2.50 km | Night street race through illuminated towers |
| Porto Sole | 2.42 km | Narrow streets, balconies, shops and bell towers |
| Ion District | 4.17 km | Cyberpunk skyline and glowing rail arches |
| Frostwood Run | 3.82 km | Snowy forest, timber gates and pines |
| Sugar Rush | 4.49 km | Rainbow arches, peppermint trees and giant doughnuts |

Each of the last three has four blue turbo pads, two full-width launch ramps and a vertical loop. Aim for the chevrons. The loop has magnetic assistance at low speeds. Openings in the guardrails lead to breakable shop fronts, trees or candy props. Structural walls and distant set dressing stay in place.

Dynamic weather brings snow to Alpine Crest and Frostwood Run, with rain and fog on the other routes. Fixed Snow works on every circuit. Snow lowers both braking and cornering grip. The four time settings change sky, sun direction, fog and light color. Choose a time, then open **Settings** to tune sunlight intensity and the blue-to-yellow balance. Each time of day remembers its own adjustments. The defaults are 100% sunlight and 0% color shift.

**Rookie** adds pre-corner braking, slower rivals and reduced damage. **Sport** is the default with full pedal control. **Expert** raises rival pace and collision damage. Difficulty and best laps by track, car and difficulty are saved locally.

## Rendering and build

Settings can disable the three live mirrors, moving reflections, ray-traced reflections, extended draw distance, particles, boost streaks, suspension motion intensity and the swinging fox. For better performance, try disabling ray-traced reflections and extended distance first. The renderer combines rasterization with an updating environment cubemap and a secondary reflection ray against simplified nearby vehicles, storefronts and vegetation. Each mirror reflects the live viewer position across its own glass. Each eye samples the reflection using its own sightline and the depth of the reflected scenery. The mirrors share a budget of one scene capture per frame, prioritizing the direction you face. The scene uses a mix of scanned material maps, photography, generated meshes and procedural detailing.

The 120 Hz physics simulation models combined tire forces, load transfer, assisted steering, banking and yaw, oriented-box contact impulses, ballistic ramps and a track-relative loop. Suspension and the charm use damped springs. These are arcade physics. Vehicle deformation and building destruction are localized. Physical Quest comfort, sustained frame rate and peripheral compatibility still need hardware evaluation.

- `npm run build` creates the static build in `dist/`.
- `npm start` serves the build locally.
- `npm test` runs the focused simulation and gesture checks.

See [asset credits and licenses](public/licenses/assets.md).
