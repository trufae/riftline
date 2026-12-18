# Cockpit guide

## Walk from the VR garage

The garage menu floats about 86 cm away, slightly to your left. Aim a controller at a button or reach toward it until the white fingertip cursor appears. In both the garage and the cockpit, you can tap at about 57 cm from your seated eye position.

On the **Race** tab, select **Walk** to face the full-size car. You can also push the left stick to move straight from the menu, flick the right stick sideways to turn, or take a physical step away from the panel. Wait for the selected circuit to finish loading first.

The left stick moves relative to where you look. The right stick turns in 30° steps. Release it between turns. Press **B** or hold both pinches to return to the garage menu. If you only walked physically, stepping back to your starting point restores the panel. Your car, paint and circuit stay selected.

| VR garage | After selecting Walk |
| --- | --- |
| ![Walk beside Recenter seat and Enter cockpit](cockpit/garage-menu.jpg) | ![The selected car parked on the Alpine Crest circuit](cockpit/garage-walk.jpg) |

Choose **Enter cockpit** when you're ready to sit down. Look right for **Seat Fit** above the passenger seat. The countdown waits for **Start**. In XR passthrough, the garage keeps the miniature car in your room.

## Set your height

Sit back and choose **Recenter seat**. On the right, point at the orange slider under **Seat height**, hold the trigger and drag vertically. The dashboard follows the laser. Drag up to bring the dashboard higher into view or down to see more road. The number shows the height of your eyes relative to your seated origin, so it decreases when the dashboard rises.

Open **Driver** and tap **Laser moves dash** to change it to **Laser moves eyes**. This saves the opposite direction for both controllers. With tracked hands, lift the slider or the orange handle beside your left hip to raise your eyes. The laser setting leaves these hand controls unchanged.

**Seat Fit** and the pit menu sit about 75 cm away over the passenger seat, clear of the dashboard and mirrors. Both seat controls change and save the height immediately in 1 cm steps. The panel moves with the seat so you can keep pointing at the slider.

When the checkered flag clears, look ahead for your result above the car. Look right for the **Finish** menu. Choose **Walk** to inspect the car, **Retry** to race again or **Garage** to leave. To stop the camera rotating, open **Settings** and turn off **Motion effects**.

| Seat fit | Left seat handle |
| --- | --- |
| ![Height slider on the left of the panel](cockpit/seat-fit.jpg) | ![Short orange grip beside the driver's left knee](cockpit/seat-handle.jpg) |

| Laser up, dashboard high, seat −16 cm | Laser down, dashboard low, seat +14 cm |
| --- | --- |
| ![Lower view during the drag](cockpit/seat-low.jpg) | ![Higher view during the drag](cockpit/seat-high.jpg) |

## Explore before the countdown

The grid waits until you select **Start**. Test the pedals and steering, or get out and inspect the car. During a race, pause first with **B**.

* **Physical movement** works from Seat Fit. Stand up or step out and the cockpit gives way to the full car. Sit back at your original position to bring the controls back.
* **Walk** puts you outside facing the car. Push the left stick in the direction you want to move relative to your head. Flick the right stick for a 30° turn, then let it spring back before turning again. You can also use the sticks after stepping out physically.
* **B** or holding both pinches brings you back after using the sticks. Use **X** to recenter facing forward. Select **Start** or **Resume** when ready.

| Beside the grid | After stepping closer |
| --- | --- |
| ![Walk controls and the parked car on Alpine Crest](cockpit/walk.jpg) | ![Full-size car from beside the front wheel](cockpit/walk-close.jpg) |

These are browser renders using simulated headset positions. On your headset, **Display** shows the eye resolution and measured frame rate. Choose a pixel size to apply it immediately in VR or XR, including in the standalone app. **Native** uses the recommended eye size.

![Live resolution choices for a simulated 2064 × 2208 headset viewport](cockpit/display.jpg)

Select **Display → Graphics** to compare scenery detail, texture layers, reflections, mirrors and particles. **Dashboard FPS** puts a live reading above the race position. The menu shows the cost of the scene you are looking at. The **Driving** reading comes from racing. After a change, wait for a fresh sample and allow newly selected shaders to finish compiling.

![Graphics controls with sample timings from the desktop browser, using a simulated VR panel](cockpit/graphics.jpg)

The screenshot uses a desktop browser at 60 Hz with simulated headset controls. The 11.1 ms target is the budget for 90 Hz. CPU time measures game work and draw submission. GPU time appears when supported. Those operations can overlap.

## Adjust the mirrors

1. Aim either controller at the center or a side mirror. The orange dot shows where the ray meets the glass.
2. Hold the trigger or grip. When the edge goes green, turn your wrist or move the controller. With tracked hands, pinch and move your hand.
3. Release to save that mirror. **Reset mirrors** restores all three views for your current seat height.

Use grip when your ray crosses a menu button. The trigger still selects that button. To switch from driving to adjusting with the trigger, release the pedal first and press again while aiming at the mirror.

| Point at the glass | Hold and drag |
| --- | --- |
| ![Orange outline with the road behind](cockpit/aim.jpg) | ![Green outline with the mirror turned toward the driver](cockpit/drag.jpg) |

## See the driver

Drag the center mirror to the left and slightly down to see the helmet. The driver follows your head and reacts to cornering, braking, landings and impacts. The [generated eye texture](driver-texture.md) sits inside a full-face helmet. The game uses no camera images for the driver's appearance.

| In the adjusted mirror | Close-up of the driver model |
| --- | --- |
| ![Driver visible in the mirror after release](cockpit/reflection.jpg) | ![Balaclava and full-face racing helmet](cockpit/helmet.jpg) |

## Check damage

A corner hit can crease the bumper and the adjacent side. Each window can collect separate chips and cracks. Recovering the car keeps the damage. Pause and select **Walk** to see it up close before changing cars or starting a fresh race.

| Windshield | Left window |
| --- | --- |
| ![Fractures on the windshield after a front impact](cockpit/crash.jpg) | ![Several distinct cracks on the driver's side](cockpit/left.jpg) |

| Nose and right door | Rear and left door |
| --- | --- |
| ![Buckled hood and scuffed side](cockpit/front.jpg) | ![Scraped paint and dented rear](cockpit/back.jpg) |

The screenshots are browser renders with simulated poses and impacts. The close-up uses a separate camera to show the model that appears in the mirrors.
