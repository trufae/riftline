# Riftline

An original seated racing game for Quest 3, built with Three.js and WebXR like the neighboring r3 project. Race five rivals or chase your best lap solo. Play standalone on the headset or in a browser.

![Porsche 911 GT3 R on Frostwood Run](docs/garage.jpg)

## Standalone Quest 3 APK

Use Make, npm and Node.js 22.12+ on the 22.x line or Node.js 24+. Run `make apk` to install dependencies and build `dist-metavr/Riftline.apk`. To sideload it, connect a developer-mode Quest 3 over USB, authorize debugging in the headset and run

```sh
adb install -r dist-metavr/Riftline.apk
```

Unplug USB and open **Riftline** under **Unknown Sources** in the headset library. The APK includes the game and assets and opens directly in the VR garage. It needs no browser, network or computer to play. Rebuild on the same machine to reuse the local debug signing key for updates.

The APK uses the experimental [IWER Native runtime](https://meta-quest.github.io/immersive-web-emulation-runtime/native.html). It plays the same per-car engine recordings as the browser. Synthesized effects, body tracking, keyboard input and foot-camera pairing are available only in the browser build.

## Play in a browser

Use Node.js 22 or newer and npm. In this directory, install dependencies once with `npm ci` on a fresh checkout. Pick one launch command and leave it running.

- **USB** — Connect a developer-mode Quest with USB debugging authorized. Run `npm run quest` with ADB installed. It starts the HTTPS server on port 5183, forwards the port and opens Quest Browser. If the server is already running, run `adb reverse tcp:5183 tcp:5183` and open [the local game](https://localhost:5183) on Quest.
- **Wi-Fi** — Run `npm run dev:vr` and open the printed HTTPS network address in Quest Browser on the same network. This serves the static build.
- **Desktop** — Run `npm run dev` and open [the local game](https://localhost:5183). Choose **Start race**.

The launch scripts use OpenSSL and a local self-signed certificate. The browser may show a certificate warning. A trusted HTTPS host can also serve the contents of `dist/`. The development and USB scripts listen on all network interfaces. Use them on a trusted network.

Sit comfortably facing forward, with room to move your hands. Choose **Start race** for Web, **Enter VR** for an immersive circuit or **Enter XR** for mixed reality on a compatible headset. Drag the car to orbit it on Web. In the headset garage, use the arrows to change cars, touch a circuit, tap the race options to cycle them, or open **Settings** and **Driver**. Choose **Enter cockpit**, then select **Start** on the Seat Fit panel when you’re ready. Steering, grabbing the wheel and pressing A leave the countdown on hold. The three stunt tracks include jumps and full cockpit inversions. Start on Alpine Crest for a conventional course.

![Cockpit with high beams on in Ion District](docs/race.jpg)

## Seated setup and display modes

The [illustrated cockpit guide](docs/cockpit.md) shows the seat handle, mirror controls, driver and crash damage.

- **Walk from the VR garage** on the **Race** tab. Select **Walk** to face the car, use the sticks directly or step away from the panel. The left stick moves relative to your head. Flick the right stick sideways for 30° turns. Press **B** or hold both pinches to return to the menu.
- **Explore from the cockpit** while the grid is waiting or paused. Stand up or step out of the seat to see the full car, then return to the same seat. You can also select **Walk** and use the same controls as in the garage. The car stays still until you select **Start** or resume a paused race. After the finish, leaving a walk returns you to the overhead view.
- **Seat fit** appears on your right before driving. Sit back and tap **Recenter seat** to use your current seated position. Aim at **Seat height** and hold a trigger. The dashboard follows your laser up or down. To move your eyes in the direction of the laser instead, open **Driver** and switch **Laser moves dash** to **Laser moves eyes**. With tracked hands, drag the slider or grab the orange handle beside your left hip. Lift your hand to raise the seat. The view and saved height change immediately in 1 cm steps. The initial setting is −4 cm. The game saves the height adjustment, and each new session uses a fresh seated origin. Press X facing forward to reset direction too.
- **Modes** are available in the headset garage and pit menu. Tap **MENU** under the map, press B or pinch both hands near your chest for a second to pause. Choose **Web**, **VR** or **XR** to switch while keeping your race. Choose **Garage** to leave that race. On Web, use the buttons at the top right. If the browser requires a fresh gesture, tap the requested mode again on the web page.
- **Pause and adjust controls** with MENU, B or two pinches near your chest. Choose **Settings** for throttle and transmission, graphics and sound, or **Driver** for pedals and seat fit. **Resume** continues your current race. On Web, **Settings** pauses immediately. Close the dialog, then choose **Resume**.
- **XR body** is available under **Driver** or on the seat and pit panels. Choose **Room** to hide the virtual suit and see your lap and footwell through a fixed opening. Choose **Virtual** for the animated driver. The side windows also show your surroundings. This uses [Quest Browser passthrough](https://developers.meta.com/vr/documentation/web/webxr-mixed-reality/) on compatible devices. The passthrough compositor keeps camera images private and uses a fixed opening for your lap. The wheel, dashboard and road remain virtual.
- **Mirrors** can be adjusted individually. The center and side mirrors start aimed for your saved seat height. Point either controller at the glass until you see an orange dot. Hold the trigger or grip to turn the edge green, then turn your wrist or drag. If a menu button is in the way, use grip. With bare hands, pinch and move your hand. You can also grab near the glass. Release to save. **Reset mirrors** restores all three angles.

## Quest controls

**Meta Touch** works from your lap by default. Point at menus and squeeze a trigger, or press **A** on the Race tab to enter the cockpit. Release the trigger after selecting a menu item. You can try the steering and pedals in Seat Fit before starting.

| Input | Action |
| --- | --- |
| Both controllers at the wheel | Reach to 9 and 3 o’clock. A short pulse confirms contact. Turn both arms together without pressing any buttons. Keep one controller at the rim while you reposition the other for a tighter turn. The triggers and grips keep working. |
| Either thumbstick while driving | Both horizontal positions add together. Hold one stick fully left or right for 180° of wheel rotation. Push the other stick the same way to reach 360°, even at rest or in reverse. Equal opposite inputs cancel. |
| Right trigger | Accelerate. In reverse, brake and hold to return to first. |
| Left trigger | Brake. Hold firmly for 0.4 seconds at rest to reverse. |
| Left / right grip | Shift down / up. Release between shifts. When a mirror is highlighted, hold grip or trigger to adjust it in Seat Fit, the pit menu or during a race. |
| A | Enter the cockpit, resume or retry. During a race hold for the handbrake. |
| B | Leave a walk, open the pit menu or resume. Return to the garage from Seat Fit or Finish. |
| X / Y | Recenter / recover. |
| Left thumbstick click | Switch between the cockpit and a third-person chase view while driving. The pit menu opens in the cockpit. Resume to return to your chosen view. |
| Right thumbstick click | Cycle low beams, high beams and off. |

Both controllers must be connected to drive this way. Supported controllers vibrate during slides, impacts and landings. Turn off **Touch controller driving** in Settings for one-handed grabs and push/pull throttle with controllers. Bare hands always use the virtual wheel.

### Virtual wheel

| Action | Bare hands or Touch controllers |
| --- | --- |
| Grab | Bring your palm to a control. Orange means in reach. Pinch thumb and index finger, curl your fingers, or hold the grip or trigger. Green indicates a grab. |
| Steer | Start at 9 and 3 o’clock. Either hand can steer alone. The rim turns a full 360° each way. Use small movements for ordinary bends and regrip one hand at a time for tight turns. |
| Accelerate and brake | Hold the rim about 40 cm forward of the headset to coast. Push about 5 cm to accelerate or pull 5 cm to brake. Reach uses live headset depth. The game cannot detect nearby furniture. |
| Stick throttle | In Settings, enable **Right-hand stick throttle**. Steer with your left hand and grip the silver stick with your right. Push about 6 cm for full gas. Pull to brake, then hold at rest for reverse. Release to coast. The wheel only steers, and the wheel’s right −/+ buttons handle manual shifts. |
| Automatic in wheel mode | Pull the right side of the wheel or the silver stick toward you to brake while steering with your left hand. With Touch you can also hold right grip and squeeze the right trigger. |
| Manual in wheel mode | Release the right hand, grab the silver stick and push forward about 6 cm for one upshift or pull back for a downshift. Return to center to rearm. The clutch is automatic and unsafe downshifts are rejected. |
| Reverse | Stop, then keep the wheel or silver stick pulled toward you for 0.4 seconds. Pull to back up when the dash shows **R**. In manual, a downshift from first at rest also selects R. Push forward to brake and hold the wheel forward to leave reverse. The trigger and calibrated brake pedal always brake. |
| Handbrake | Keep your left hand on the wheel and lift your free right hand about 20 cm above the hub, or grab the short lever and lift it. Lower to release. |
| Buttons | Touch through the face of a button and withdraw before tapping again. You can also point and pinch or press a trigger on the floating menus. LOW and HI control headlights. A/M changes transmission. MENU opens the pit menu. |
| Seat handle | Grab the orange bar beside your left hip. Lift to raise the seat or lower your hand to move it down. |
| Wheel buttons | Use a free fingertip. The large left button opens the pit menu. On the right, −/+ shift gears and the orange button switches headlights. |
| Recovery | Hold both open hands above eye level for just over a second or press Y. |
| Recenter | Face forward and hold both pinches above eye level for just over a second or press X. |
| Finish | Choose Retry to restart. Tap Garage or press B for the garage. |

**Pedals.** Meta describes [leg and foot tracking as estimated](https://developers.meta.com/vr/essentials/horizon-os-immersive-features/). The headset alone cannot reliably distinguish two seated pedal presses here. For physical foot controls, bind the right accelerator to W and the left brake to S on keyboard-style pedals. For pedals exposed to the browser as a gamepad with separate axes or buttons, open **Settings → Foot pedals** on Web or **Driver → Calibrate pedals** in the headset. Activate the device, release both pedals, choose **Calibrate**, then fully press and release the right pedal followed by the left. The browser must receive input from the device running the game. USB port forwarding alone does not forward pedals attached to the server.

**Optional foot camera** lets a fixed laptop or phone camera measure separate right and left pedal gestures.

1. Choose **Pair camera** in **Settings** on Web or **Driver** in the headset. On the camera device open `/feet.html` on the same game server. On a laptop running the game server, use [the local camera page](https://localhost:5183/feet.html). On a phone, use the server’s trusted HTTPS network address.
2. Enter the eight-digit code, choose **Use camera** and allow access. Frame both feet with one shoe on either side of the center line. Keep the camera still.
3. Choose **Calibrate**, follow the four prompts, then check each meter. Keep the page visible. Move your right foot to accelerate and your left to brake while holding the wheel. Recalibrate if the camera or your seat moves.
4. The page compares each shoe with the calibrated poses locally. Only two pedal values and the pairing code go to the server. Missing updates release the camera inputs after 250 ms. Use **Stop** on the camera page or **Disconnect camera** in the game. Pairing requires the included development or preview server. A static file host alone cannot relay the values.

The driver has a torso, harness and articulated arms, knees and ankles. In the mirrors, a full-face helmet follows your head and reacts to braking, turns, landings and collisions. The balaclava uses a generated texture. It never samples your camera. In Seat Fit, try each trigger to preview the left brake foot and right accelerator foot. During a race, the driver braces in corners and the boots flex separately from the knees. When enabled in Settings, VR and XR request the optional [WebXR body-tracking feature](https://immersive-web.github.io/body-tracking/). If the browser supplies lower-body poses, joint movement relative to the seated calibration also influences the virtual knees, ankles and toes. **Driver** shows availability. Estimated poses never command the car. When unavailable, pedal and steering inputs continue to animate the driver. If you enable body poses during a session, reenter the session to request the feature.

**Desktop.** WASD or arrows drive. Hold S or Down through a stop to reverse, then W or Up to brake and drive forward. Press **V** or click **Chase** or **Cockpit** to switch views. Q/E shift, Space pulls the handbrake, L/K switch low and high beams, T changes transmission, R recovers, P or Escape pauses and resumes, and M toggles sound. Choose Garage to leave the race. Click console switches or drag to look. Enter retries a finished race.

## Cars and races

Choose **Setup** beside the car name on Web or in the VR garage, Seat Fit or pit menu. Each car remembers its tires and suspension. Try **Winter + Soft** on snow, **Studded + Balanced** on ice, **Wet** in rain or **Road + Firm** for smooth dry corners. See the [setup guide](docs/setup.md) for braking distances, dry speeds and the effect of each suspension preset. On Web, open **Settings** to tune during a race.

Choose **Race** beside the lap count on Web or under **Event** in the headset to race five rivals over two laps. Each car has its own body, wheelbase, track widths, wheels and collision dimensions. The hood and rear deck you see from the seat come from the garage model. The six drivers on the grid always have different cars. Rivals vary in how hard they accelerate, how late they brake and how much speed they carry through a bend. A quicker driver can start behind a more cautious one and challenge for the lead.

Choose **Time trial** to drive two laps alone. Timing starts when you cross the line. Your fastest lap becomes a blue ghost on the next lap, including on future runs. The ghost fades as you approach it and has no collisions. The gap on the windshield and map display compares elapsed time at the same point on the circuit. Negative means you're ahead. Best runs are saved locally for each circuit, car, weather setting and difficulty.

Your time and position lock in as you cross the finish line. The car coasts for up to 40 metres before a checkered flag sweeps across the screen and a short fanfare plays. The camera circles your car from above as confetti falls. The result shows your position and race time or your best lap in a time trial. Choose **Retry** to line up again or **Garage** to change cars.

| Crossing the line | Finish view |
| --- | --- |
| ![Checkered squares sweeping across the cockpit](docs/cockpit/finish-flag.jpg) | ![Confetti above the Porsche on Alpine Crest](docs/cockpit/finish-orbit.jpg) |

For a stationary finish view, turn off **Motion effects** in the headset or **Boost streaks, body motion and finish orbit** on Web. **Particles** controls confetti. The sound toggle also mutes the fanfare.

![All seven in-game cars from the front quarter, side and rear quarter](docs/lineup.jpg)

Use **Paint** beside the car name to pick any color on Web. The **Race** and **Driver** panels in the headset offer ten swatches. Each car remembers its own finish. Choose **Factory** in Settings on Web or next to the headset swatches to restore the original color. Paint applies to the body, hood and mirror housings while the racing stripes retain their own colors.

| Car | Drivetrain | Character |
| --- | --- | --- |
| Vector RS | Twin-turbo V6, six gears | Agile all-rounder |
| Bison GT | Cross-plane V8, six gears | Strong torque, longer gearing |
| Vela R10 | V10, seven gears | High grip and quick steering |
| Porsche 911 GT3 R | Flat-six, six gears | High cornering grip |
| Ford Mustang GT3 | V8, six gears | Strong acceleration and a stable steering rack |
| Ferrari 296 GT3 | Twin-turbo V6, six gears | Quickest steering |
| 1969 Mustang Boss 429 | V8, four gears | Gunmetal fastback, broad torque and a looser rear end |

The four real-car designs use original geometry, liveries and arcade tuning. The reference photographs in the selector show the real cars in their own colors. See [photo credits](public/licenses/assets.md#garage-photos).

The Bison GT is selected by default. Each car has its own set of [recorded engine loops](public/licenses/assets.md#engine-recordings). The recordings are tuned to approximate each drivetrain. RPM controls pitch and blends between loops. Throttle, lifting off and gear changes shape the volume and tone. The browser also simulates exhaust pulses, cabin reflections and turbo spool on the two twin-turbo cars. To use the Bison everywhere, enable **V8 sound on every car** in Settings.

| Circuit | Length | Setting | Ambient sound |
| --- | --- | --- | --- |
| Alpine Crest | 2.81 km | Pine shadows, meadows and chalets on a 32 m climb | Ridge wind, distant bells and birds |
| Neon Harbor | 2.50 km | Waterfront cranes and city lights on rippling water | Waves, gulls and a ship horn |
| Porto Sole | 2.42 km | Balconies, festival flags and lanterns over narrow streets | Bell towers and cicadas |
| Ion District | 4.17 km | Neon chevrons, rail arches and a high-rise skyline | Electrical hum and passing traffic |
| Frostwood Run | 3.82 km | Snowy pines, lit cabins and timber gates | Birdsong and rustling branches |
| Sugar Rush | 4.49 km | Confetti, rainbow fireworks, glossy lollipops and gingerbread houses | Glass chimes and bubbles |

See [all six circuits before and after the scenery update](docs/circuits.md) for matching views from the road and the real-world photo references.

Select a circuit to preview it. You can change your selection while scenery loads, or press Start to join the grid as soon as the selected circuit is ready. The garage theme keeps playing across circuit changes and fades out when you enter the cockpit or go for a walk. If the browser starts silently, click or tap anywhere in the garage to enable sound. The sound toggle controls both music and effects.

The ambience crossfades when you change circuits, softens at speed and fades out on pause. Snow brings stronger gusts to any circuit.

Each of the last three circuits has four blue turbo pads, two full-width launch ramps and a vertical loop. Aim for the chevrons. Chaining boosts can carry you past 400 km/h, so start braking early after the loop. The loop has magnetic assistance at low speeds. Openings in the guardrails lead to breakable shop fronts, trees or candy props. Structural walls and distant set dressing stay in place.

[Sugar Rush](docs/circuits/sugar-rainbow.jpg) showers the course with confetti and launches a rainbow firework every eight seconds. Disable **Particles** to turn off both effects.

Tan sections of the map mark dirt on Alpine Crest and Frostwood Run. Loose gravel reduces grip, increases rolling resistance and changes tire noise. Dry wheels throw dust and pebbles, while rain suppresses dust. Choose clear weather on Frostwood to see the ruts under the snow. Brake earlier in the wet and leave extra room on snow.

The Vector and Vela drive all four wheels. The other cars drive the rear wheels. Each uses its own weight distribution, center of gravity, tire radius, wheelbase, aerodynamic drag and downforce. The brakes shift effort toward the loaded axle. Acceleration and braking share grip with steering, so easing off the pedals can help you turn. Mass and yaw inertia also affect how far a hit pushes or spins the car. These settings are tuned for gameplay.

**Crash damage.** Bumpers absorb light knocks. Stronger impacts dent the metal and scrape the paint where you hit. A hard blow can reduce engine power and crack the windshield, rear glass or either side window in several places. Pause and choose **Walk** to check the car where it stopped. Recovery keeps the damage. Changing cars or starting a new race repairs it.

**Drifting.** Turn into a bend and tap the handbrake (**A** on Touch or **Space** on desktop). Release it, keep some throttle on and steer gently against the slide. More throttle holds a wider angle. Lift and unwind the steering to regain grip. On dry asphalt, smoke trails the slipping wheels. Check the mirrors to see it from the cockpit.

Choose **Light Rain**, **Rain** or **Heavy Rain** in the garage. Heavier rain speeds up the wipers, cuts visibility and reduces grip on Road tires. Try Wet tires for steady or heavy rain. Previous Rain time-trial ghosts are available under Heavy Rain.

**Cloudy** adds moving cloud cover with dry-road grip. Dynamic weather brings snow to Alpine Crest and Frostwood Run, with rain and fog on the other routes. Fixed Snow and Ice work on every circuit. Snow lowers both braking and cornering grip. The four time settings change sky, sun direction, fog and light color. Choose a time, then open **Settings** to tune sunlight intensity and the blue-to-yellow balance. Each time of day remembers its own adjustments. The defaults are 100% sunlight and 0% color shift.

**Rookie** brakes early, slows rivals and reduces damage. **Sport** eases off the throttle and helps brake if you approach a bend too fast. If you hold a tight turn beyond the tires’ grip, both modes ease off the gas and apply light braking near full lock. Unwind the wheel to accelerate out of the bend. You control the steering, and the help pauses during a handbrake drift. **Expert** leaves braking to you and raises rival pace and collision damage. After a turbo pad, braking deploys an air brake to shed excess speed even during a jump. Difficulty and best laps by track, car and difficulty are saved locally.

**Corner guide** shows the direction and suggested entry speed when you're approaching a bend too fast. The cue turns red and says **BRAKE** as you reach the braking zone. The guide accounts for weather, surface and car grip. Switch it off in Settings for an unobstructed view.

**Slipstream** on the straights by lining up behind a fast rival. The green cue means drag has dropped. Close the gap and pull out to pass before the turn. Rivals can use the same tactic.

## Rendering and build

See [measurements for all six circuits](docs/performance.md) and how to reproduce the stereo profile.

Open **Display** in the headset garage, Seat Fit or the pit menu. On Web, open **Settings** and scroll to **Display**. Choices are saved on this device.

| Setting | How it works |
| --- | --- |
| Resolution | **Native** (default) uses the window’s device pixels or the headset’s recommended eye size. Choose a width of 1024, 1280, 1536, 1920 or 2304 pixels. Each button shows the matching height for your display. Changes apply live, per eye in VR and XR. Sizes above native are downsampled and cost more GPU time. |
| Frame rate target | 72, 80, 90 (default) or 120 fps. Web caps rendering at this rate. In a headset the game requests the closest supported refresh rate. The runtime decides the actual rate. |
| Edge detail | **Full** uses full detail across the view. **Balanced** (default) and **Performance** progressively reduce work near the edges on headsets that support fixed foveation. |

The headset panel shows the rendered pixels per eye, headset refresh when reported and measured game FPS. **Driving** is the last sample taken during a race. If the game falls behind for two samples, it updates the mirrors and environment reflections less often to leave more time for the eye views. Try lowering resolution or choosing **Performance** if driving FPS stays low.

Open **Display → Graphics** in the [headset menu](docs/cockpit.md), or **Settings → Graphics and sound** on Web. High scenery and full texture detail are the defaults. Reduced scenery shortens the viewing distance, removes individual grass blades and simplifies trees sooner. Simple textures keep color, signs, window views and weather cues, skipping extra surface relief and roughness layers. Moving reflections, local reflection rays and live mirrors have separate switches. The meter updates each second. Enable **Dashboard FPS** to keep an eye on it during a lap.

Settings can disable neon glow, the three live mirrors, moving reflections, ray-traced reflections, extended draw distance, particles, boost streaks, suspension motion intensity and the swinging fox. For better performance, try disabling ray-traced reflections and extended distance first. The renderer combines rasterization with an updating environment cubemap and a secondary reflection ray against simplified nearby vehicles, storefronts and vegetation. Each mirror reflects the live viewer position across its own glass. Each eye samples the reflection using its own sightline and the depth of the reflected scenery. The mirrors share a budget of one scene capture per frame, prioritizing the direction you face.

The sun has a soft halo and rays that fade under cloud cover. The garage, walking view and race share a cached sun shadow map for nearby scenery. The sun casts tree shadows across the road, bodywork and cockpit. Try morning and afternoon on Alpine Crest to see them change direction. The map updates as you travel, change the lighting or knock down roadside objects. Height maps add relief to asphalt, gravel ruts, buildings and trees. The forests use instanced conifers with tapered trunks and staggered branches. Distant trees switch to simpler 3D crowns, and snow settles on the upper branches.

The 120 Hz physics simulation models combined tire forces, load transfer, assisted steering, banking and yaw, oriented-box contact impulses, ballistic ramps and a track-relative loop. Suspension and the charm use damped springs. These are arcade physics. Vehicle deformation and building destruction are localized. Physical Quest comfort, sustained frame rate and peripheral compatibility still need hardware evaluation.

- `npm run build` creates the static build in `dist/`.
- `npm start` serves the build locally.
- `node tools/ambience.mjs` regenerates the seven original sound loops in `public/assets/ambience.wav`.
- `node tools/garage.mjs` regenerates the 150 BPM garage theme in `public/assets/garage.wav`.
- `node tools/victory.mjs` regenerates the finish fanfare in `public/assets/victory.wav`.
- `npm test` runs the simulation, gesture, rendering and audio checks.

See [asset credits and licenses](public/licenses/assets.md).
